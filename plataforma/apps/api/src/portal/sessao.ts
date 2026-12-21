import { randomBytes } from 'node:crypto';
import type { Papel, Usuario } from '@sst/contracts';
import type { NextFunction, Request, Response } from 'express';
import type { Banco } from '../banco.ts';
import { hashToken } from '../cripto.ts';
import { ErroHttp } from '../erros.ts';

declare module 'express-serve-static-core' {
  interface Request {
    usuario?: Usuario;
  }
}

export const COOKIE_SESSAO = 'sst_sessao';
export const DURACAO_SESSAO_MS = 12 * 60 * 60 * 1000;

export function lerCookie(req: Request, nome: string): string | null {
  for (const parte of (req.get('cookie') ?? '').split(';')) {
    const i = parte.indexOf('=');
    if (i > 0 && parte.slice(0, i).trim() === nome) return decodeURIComponent(parte.slice(i + 1).trim());
  }
  return null;
}

/** Cria a sessão: o cookie leva 32 bytes aleatórios; o banco guarda só o SHA-256. */
export async function abrirSessao(banco: Banco, req: Request, res: Response, userId: string) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + DURACAO_SESSAO_MS);
  await banco.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt } });
  // Limpeza oportunista das sessões vencidas.
  await banco.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  res.cookie(COOKIE_SESSAO, token, {
    httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/api', maxAge: DURACAO_SESSAO_MS,
  });
}

export async function encerrarSessao(banco: Banco, req: Request, res: Response) {
  const token = lerCookie(req, COOKIE_SESSAO);
  if (token) await banco.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  res.clearCookie(COOKIE_SESSAO, { httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/api' });
}

export function autenticarUsuario(banco: Banco) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const token = lerCookie(req, COOKIE_SESSAO);
    if (!token) throw new ErroHttp(401, 'UNAUTHENTICATED');
    const sessao = await banco.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: { select: { id: true, name: true, email: true, role: true, active: true } } },
    });
    if (!sessao || sessao.expiresAt < new Date() || !sessao.user.active) throw new ErroHttp(401, 'UNAUTHENTICATED');
    const { active: _a, ...usuario } = sessao.user;
    req.usuario = usuario;
    next();
  };
}

/** Autorização sempre no servidor: a interface só esconde o que a API já recusa. */
export const exigirPapel = (...papeis: readonly Papel[]) => (req: Request, _res: Response, next: NextFunction) => {
  if (!req.usuario || !papeis.includes(req.usuario.role)) throw new ErroHttp(403, 'FORBIDDEN');
  next();
};

/**
 * Proteção contra CSRF além do SameSite=Strict: pedidos que alteram estado precisam vir da origem do
 * portal. Sem cabeçalho Origin, aceita só Sec-Fetch-Site: same-origin.
 */
export function conferirOrigem(origens: readonly string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const origem = req.get('origin');
    const ok = origem ? origens.includes(origem) : req.get('sec-fetch-site') === 'same-origin';
    if (!ok) throw new ErroHttp(403, 'ORIGIN_REJECTED');
    next();
  };
}
