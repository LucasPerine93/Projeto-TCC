import type { NextFunction, Request, Response } from 'express';
import type { Banco } from '../banco.ts';
import { hashToken } from '../cripto.ts';
import { ErroHttp } from '../erros.ts';

export type DispositivoAutenticado = { id: string; siteId: string; areaId: string; simulated: boolean };

declare module 'express-serve-static-core' {
  interface Request {
    dispositivo?: DispositivoAutenticado;
  }
}

/**
 * Bearer token do dispositivo. O banco guarda só o SHA-256; a busca é pela chave única do hash,
 * então não há comparação de string feita pela aplicação. Credencial separada da senha do painel local.
 */
export function autenticarDispositivo(banco: Banco) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const [esquema, token] = (req.get('authorization') ?? '').split(' ');
    if (esquema !== 'Bearer' || !token) throw new ErroHttp(401, 'DEVICE_UNAUTHORIZED');
    const dispositivo = await banco.device.findUnique({
      where: { tokenHash: hashToken(token) },
      select: { id: true, siteId: true, areaId: true, simulated: true, active: true },
    });
    if (!dispositivo?.active) throw new ErroHttp(401, 'DEVICE_UNAUTHORIZED');
    req.dispositivo = dispositivo;
    next();
  };
}

/** O deviceId do corpo precisa ser o mesmo do token: um token não fala por outra placa. */
export function conferirDeviceId(req: Request, deviceId: string): DispositivoAutenticado {
  const d = req.dispositivo!;
  if (d.id !== deviceId) throw new ErroHttp(403, 'DEVICE_MISMATCH');
  return d;
}
