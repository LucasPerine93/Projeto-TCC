import { pino } from 'pino';
import { exigir } from './ambiente.ts';
import { criarApp } from './app.ts';
import { criarBanco } from './banco.ts';

const log = pino({ level: process.env.LOG_LEVEL ?? 'info' });
const banco = criarBanco(exigir('DATABASE_URL'));
const porta = Number(process.env.API_PORT ?? 4000);
// Padrão: só esta máquina. Para receber a placa real pela rede local, defina API_HOST=0.0.0.0.
const host = process.env.API_HOST ?? '127.0.0.1';
const servidor = criarApp({ banco, log }).listen(porta, host, (erro?: Error) => {
  if (erro) {
    log.fatal({ erro }, `não foi possível abrir a porta ${porta}`);
    process.exit(1);
  }
  log.info(`API em http://${host}:${porta}`);
});

for (const sinal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sinal, () => servidor.close(() => void banco.$disconnect().then(() => process.exit(0))));
}
