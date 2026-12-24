import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import type { Banco } from './banco.ts';
import { rotasBorda, type OpcoesBorda } from './edge/rotas.ts';
import { ErroHttp } from './erros.ts';
import { limiteInteresseDoAmbiente, rotasInteresse } from './interesse/rotas.ts';
import { rotasAuth } from './portal/auth.ts';
import { rotasPortal } from './portal/rotas.ts';
import { Barramento } from './tempo-real/barramento.ts';

export type OpcoesApp = {
  banco: Banco;
  log: Logger;
  borda?: OpcoesBorda;
  barramento?: Barramento;
  /** Origens aceitas em pedidos do portal que alteram estado. Padrão: WEB_ORIGIN. */
  origens?: readonly string[];
  tentativasLogin?: number;
  pulsoSseMs?: number;
  /** Envios do formulário de interesse por IP por hora. Padrão: INTERESSE_LIMITE_HORA ou 30. */
  limiteInteresse?: number;
};

const CABECALHOS_DE_IP = new Set(['x-forwarded-for', 'x-real-ip', 'forwarded', 'cf-connecting-ip', 'true-client-ip']);
const semIp = (h: Record<string, unknown> = {}) => Object.fromEntries(Object.entries(h).filter(([k]) => !CABECALHOS_DE_IP.has(k)));

export function criarApp({ banco, log, borda, barramento = new Barramento(), origens, tentativasLogin, pulsoSseMs, limiteInteresse }: OpcoesApp) {
  const origensPortal = origens ?? [process.env.WEB_ORIGIN ?? 'http://localhost:5173'];
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 'loopback');
  app.use(pinoHttp({
    logger: log,
    redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
    // O IP do visitante não vai para o log (aviso de privacidade do formulário de interesse).
    serializers: { req: ({ remoteAddress: _a, remotePort: _p, ...req }) => ({ ...req, headers: semIp(req.headers) }) },
  }));
  app.use(helmet());

  app.get('/api/v1/health', async (_req, res) => {
    try {
      await banco.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', database: 'ok' });
    } catch (erro) {
      log.error({ erro }, 'banco indisponível');
      res.status(503).json({ status: 'degraded', database: 'unavailable' });
    }
  });
  app.use('/api/v1/edge', rotasBorda(banco, barramento, borda));
  app.use('/api/v1/auth', rotasAuth(banco, { origens: origensPortal, ...(tentativasLogin && { tentativasLogin }) }));
  app.use('/api/v1/interesse', rotasInteresse(banco, { origens: origensPortal, limite: limiteInteresse ?? limiteInteresseDoAmbiente(), log }));
  app.use('/api/v1/portal', rotasPortal(banco, barramento, { origens: origensPortal, ...(pulsoSseMs && { pulsoSseMs }) }));

  app.use((_req, res) => void res.status(404).json({ error: 'NOT_FOUND' }));
  const tratarErro: ErrorRequestHandler = (erro, req, res, _next) => {
    if (erro instanceof ErroHttp) {
      res.status(erro.status).json({ error: erro.codigo, ...(erro.detalhe !== undefined && { detail: erro.detalhe }) });
      return;
    }
    // Erros do body-parser: corpo grande demais ou JSON malformado. Nada foi gravado.
    if (erro?.type === 'entity.too.large') return void res.status(413).json({ error: 'PAYLOAD_TOO_LARGE' });
    if (erro?.type === 'entity.parse.failed') return void res.status(400).json({ error: 'INVALID_JSON' });
    req.log.error({ erro }, 'erro não tratado');
    // 503: a borda trata como falha transitória e mantém tudo pendente para reenviar.
    res.status(503).json({ error: 'INTERNAL_ERROR' });
  };
  app.use(tratarErro);
  return app;
}
