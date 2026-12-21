import { pino } from 'pino';
import { exigir } from './ambiente.ts';
import { criarApp } from './app.ts';
import { criarBanco } from './banco.ts';
import { aplicarRetencao } from './portal/gemeo.ts';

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

// Retenção das posições (P22, provisória): a cada hora, apaga as amostras com mais de 24 h.
const retencao = setInterval(() => {
  aplicarRetencao(banco).then((n) => n && log.info(`retenção: ${n} posições antigas apagadas`)).catch((erro) => log.error({ erro }, 'retenção falhou'));
}, 3_600_000);
retencao.unref();

for (const sinal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sinal, () => servidor.close(() => void banco.$disconnect().then(() => process.exit(0))));
}
