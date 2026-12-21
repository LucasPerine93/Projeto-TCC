import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import type { Banco } from './banco.ts';

export function criarApp({ banco, log }: { banco: Banco; log: Logger }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(pinoHttp({ logger: log, redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'] }));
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

  app.use((_req, res) => void res.status(404).json({ error: 'NOT_FOUND' }));
  const tratarErro: ErrorRequestHandler = (erro, _req, res, _next) => {
    log.error({ erro }, 'erro não tratado');
    res.status(500).json({ error: 'INTERNAL_ERROR' });
  };
  app.use(tratarErro);
  return app;
}
