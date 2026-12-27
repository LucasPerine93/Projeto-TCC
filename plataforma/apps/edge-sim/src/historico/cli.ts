// Histórico SIMULADO de 60 dias, em tempo acelerado, com as regras da placa simulada.
//
//   npm run historico                      no banco de desenvolvimento
//   npm run historico -- --banco=<nome>    em outro banco do mesmo PostgreSQL (criado, migrado e semeado se preciso)
//   npm run historico -- --demonstracao    CENÁRIO MONTADO (demonstracao.ts), em banco próprio: sst_edge_demonstracao
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { exigir } from '@sst/api/ambiente';
import { criarBanco } from '@sst/api/banco';
import { calcularTempoEmRisco } from '@sst/api/risco';
import { semear } from '@sst/api/seed';
import { CENARIO, gravarDemonstracao } from './demonstracao.ts';
import { gravarHistorico } from './gravar.ts';

const url = new URL(exigir('DATABASE_URL'));
const demonstracao = process.argv.includes('--demonstracao');
const nome = process.argv.find((a) => a.startsWith('--banco='))?.slice('--banco='.length) ?? (demonstracao ? 'sst_edge_demonstracao' : undefined);
if (nome) {
  if (!/^[a-z0-9_]+$/.test(nome)) throw new Error('Nome de banco inválido: use letras minúsculas, números e _.');
  url.pathname = `/${nome}`;
}
const m = spawnSync('npx prisma migrate deploy', { cwd: path.resolve(import.meta.dirname, '../../../api'), shell: true, encoding: 'utf8', env: { ...process.env, DATABASE_URL: url.toString() } });
if (m.status !== 0) throw new Error(`Banco indisponível. O Docker está no ar?\n${m.stdout}${m.stderr}`);
const banco = criarBanco(url.toString());
try {
  await semear(banco);
  const r = await (demonstracao ? gravarDemonstracao : gravarHistorico)(banco, exigir('SEED_DEVICE_ID'));
  // O total vem da mesma conta da API, lida do banco, não do gerador.
  const t = await calcularTempoEmRisco(banco, r.de, r.ate);
  const min = (s: number | null) => (s === null ? 'sem dado' : (s / 60).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  if (demonstracao) console.log(`CENÁRIO MONTADO para demonstração, até ${CENARIO.agora.slice(0, 16)}. Nunca citar como resultado.`);
  console.log(`DADOS SIMULADOS · banco ${url.pathname.slice(1)} · ${r.eventos} registros · ${r.janelas} janelas de 1 min\n`);
  console.log('Dia         Semana  Em risco  Sem verif.  Observado  Situação   (minutos)');
  const semana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' });
  for (const [i, d] of t.porDia.entries()) {
    const g = r.dias[i]!;
    const situacao = g.falha ? `incompleto: placa parada ${Math.round((+g.falha.ate - +g.falha.de) / 60_000)} min` : g.operacao ? '' : 'sem operação';
    console.log(`${d.dia}  ${semana.format(new Date(`${d.dia}T12:00:00Z`)).padEnd(6)}  ${min(d.riscoS).padStart(8)}  ${min(d.semVerificacaoS).padStart(10)}  ${String(d.observadoS / 60).padStart(9)}  ${situacao}`);
  }
  console.log(`\nTotal: ${min(t.total.riscoS)} min em risco. ${t.porZona.map((z) => `${z.nome}: ${min(z.riscoS)}`).join(' · ')}`);
  console.log(`Parcelas: ${Object.entries(t.total.parcelas ?? {}).map(([p, s]) => `${p}: ${min(s)}`).join(' · ')}`);
} finally {
  await banco.$disconnect();
}
