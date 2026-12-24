import { pino } from 'pino';
import { exigir } from './ambiente.ts';
import { criarApp } from './app.ts';
import { criarBanco } from './banco.ts';
import { apagarInteressadosVencidos } from './interesse/rotas.ts';
import { aplicarRetencao } from './portal/gemeo.ts';
import { problemasDeProducao } from './producao.ts';

const log = pino({ level: process.env.LOG_LEVEL ?? 'info' });
// Em produção, não sobe com senhas e tokens de exemplo nem com o portal apontado para localhost.
const problemas = problemasDeProducao();
if (problemas.length) {
  log.fatal(`a API recusou subir em produção:\n- ${problemas.join('\n- ')}\nTroque esses valores no .env do servidor.`);
  process.exit(1);
}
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

// Contatos do formulário de interesse: apagados de vez 12 meses depois de criados. Uma vez ao subir e depois a cada dia.
const apagarContatos = () =>
  apagarInteressadosVencidos(banco).then((n) => n && log.info(`retenção: ${n} contatos com mais de 12 meses apagados`)).catch((erro) => log.error({ erro }, 'retenção dos contatos falhou'));
void apagarContatos();
setInterval(apagarContatos, 24 * 3_600_000).unref();

for (const sinal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sinal, () => servidor.close(() => void banco.$disconnect().then(() => process.exit(0))));
}
