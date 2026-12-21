import { z } from 'zod';
import { PosicaoMetros, Versao, ZoneId } from './comum.ts';
import { validarPoligono } from './geometria.ts';

export const Severidade = z.enum(['LOW', 'MEDIUM', 'HIGH']);
export type Severidade = z.infer<typeof Severidade>;
export const CodigoEpi = z.enum(['HELMET', 'VEST']);
export type CodigoEpi = z.infer<typeof CodigoEpi>;

export const PoligonoXZ = z
  .array(PosicaoMetros)
  .max(64)
  .superRefine((vertices, ctx) => {
    const erro = validarPoligono(vertices);
    if (erro) ctx.addIssue({ code: 'custom', message: erro });
  });

export const ZonaVigente = z.object({
  zoneId: ZoneId,
  version: Versao,
  name: z.string().min(1).max(80),
  severity: Severidade,
  /** Zona de risco: a presença já é observada, independentemente do EPI. */
  restricted: z.boolean(),
  polygonXZ: PoligonoXZ,
  requiredEpi: z.array(CodigoEpi),
});
export type ZonaVigente = z.infer<typeof ZonaVigente>;
