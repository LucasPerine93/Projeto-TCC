import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { CENARIOS, tabela, type Resultado } from './cenarios.ts';
import { subirServidorDeEnsaio } from './servidor.ts';

// Uso: npm run sim:cenario -- F4      |  npm run sim:cenario -- todos [--m 200]
const args = process.argv.slice(2);
const pedidos = (args.filter((a) => /^(F[1-6]|todos)$/i.test(a)).map((a) => a.toUpperCase()));
const iM = args.indexOf('--m');
const m = iM >= 0 ? Number(args[iM + 1]) : 200;
const ids = pedidos.length === 0 || pedidos.includes('TODOS') ? Object.keys(CENARIOS) : pedidos;

const s = await subirServidorDeEnsaio();
const resultados: Resultado[] = [];
try {
  for (const id of ids) {
    process.stdout.write(`${id} ${CENARIOS[id]!.falha}… `);
    const r = await CENARIOS[id]!.rodar(s, m);
    resultados.push(r);
    console.log(r.ok ? 'OK' : 'FALHOU');
  }
} finally {
  await s.fechar();
}
const quando = new Date().toISOString();
const md = `# Ensaios F1 a F6 no simulador

Gerado por \`npm run sim:cenario -- ${args.join(' ') || 'todos'}\` em ${quando} (UTC), com M = ${m} eventos por falha.

> **Resultado do simulador, não da placa.** Valida a lógica de Outbox, ACK parcial e deduplicação com a API e o PostgreSQL reais.
> Não substitui o ensaio E4 na Arduino UNO Q (TCC 4.1.5, pendência P18). T_rec depende da espera configurada para o ensaio (t0 = 0,1 s, tMax = 1 s).

${tabela(resultados)}

Perda = (M − M_servidor) / M. Duplicidade = (linhas − UUIDs distintos) / UUIDs distintos. Critério: perda = 0, duplicidade = 0, Outbox sem pendências e a condição específica de cada falha.
`;
console.log(`\n${tabela(resultados)}`);
const destino = path.resolve(import.meta.dirname, '../../../../docs/ensaios');
mkdirSync(destino, { recursive: true });
writeFileSync(path.join(destino, 'F1-F6-simulador.md'), md);
console.log(`\nRelatório: docs/ensaios/F1-F6-simulador.md`);
process.exitCode = resultados.every((r) => r.ok) ? 0 : 1;
