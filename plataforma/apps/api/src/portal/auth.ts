import { createHash } from 'node:crypto';
import { PedidoLogin } from '@sst/contracts';
import express, { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import type { Banco } from '../banco.ts';
import { conferirSenha, hashSenha } from '../cripto.ts';
import { ErroHttp } from '../erros.ts';
import { validar } from '../validar.ts';
import { auditar } from './auditoria.ts';
import { abrirSessao, autenticarUsuario, conferirOrigem, encerrarSessao } from './sessao.ts';

export type OpcoesAuth = { origens: readonly string[]; tentativasLogin?: number };

// Hash de referência: usuário inexistente custa o mesmo tempo que senha errada.
let hashFicticio: Promise<string> | null = null;

export function rotasAuth(banco: Banco, { origens, tentativasLogin = 10 }: OpcoesAuth) {
  const r = Router();
  r.use(express.json({ limit: '8kb' }));
  r.use(conferirOrigem(origens));

  // 10 tentativas por 15 minutos por IP e e-mail; acertos não contam.
  const limite = rateLimit({
    windowMs: 15 * 60_000,
    limit: tentativasLogin,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => createHash('sha256').update(`${ipKeyGenerator(req.ip ?? '')}|${String(req.body?.email ?? '').toLowerCase()}`).digest('hex'),
    handler: (_req, res) => void res.status(429).json({ error: 'RATE_LIMITED' }),
  });

  r.post('/login', limite, async (req, res) => {
    const { email, senha } = validar(PedidoLogin, req.body);
    const usuario = await banco.user.findUnique({ where: { email: email.toLowerCase() } });
    hashFicticio ??= hashSenha('referencia-de-tempo');
    const ok = await conferirSenha(usuario?.passwordHash ?? (await hashFicticio), senha);
    if (!usuario || !ok || !usuario.active) {
      await auditar(banco, usuario?.id ?? null, 'LOGIN_FAILED', 'User', usuario?.id ?? null);
      throw new ErroHttp(401, 'INVALID_CREDENTIALS');
    }
    await abrirSessao(banco, req, res, usuario.id);
    await auditar(banco, usuario.id, 'LOGIN', 'User', usuario.id);
    res.json({ id: usuario.id, name: usuario.name, email: usuario.email, role: usuario.role });
  });

  r.post('/logout', async (req, res) => {
    await encerrarSessao(banco, req, res);
    res.status(204).end();
  });

  r.get('/me', autenticarUsuario(banco), (req, res) => void res.json(req.usuario));
  return r;
}
