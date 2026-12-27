// Abre o portal em um dos históricos simulados, sem o simulador ao vivo e sem tocar no banco de desenvolvimento.
//
//   npm run portal:historico                     histórico normal de 60 dias
//   npm run portal:demonstracao                  CENÁRIO MONTADO (D-83): nunca citar como resultado
//   npm run portal:demonstracao -- --antes       a versão antiga do portal (tag portal-antes) com os mesmos dados
//   ... -- --zerar                               joga fora o que foi feito na cópia e começa de novo (use entre um participante e outro)
//
// Cada versão trabalha em uma cópia própria do banco: o original nunca muda. Ctrl+C encerra tudo.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import '../../apps/api/src/ambiente.ts';
import { exigir } from '../../apps/api/src/ambiente.ts';
import { criarBanco } from '../../apps/api/src/banco.ts';
import { AGORA_CENARIO } from '../../apps/edge-sim/src/historico/demonstracao.ts';
import { horaLocal, inicioDoDia, TURNOS } from '../../packages/contracts/src/turnos.ts';

const NOVA = path.resolve(import.meta.dirname, '../..');
const REPO = path.resolve(NOVA, '..');
const PASTA_ANTES = path.resolve(REPO, '../portal-antes');
const TAG = 'portal-antes';

const demonstracao = process.argv.includes('--demonstracao');
const antes = process.argv.includes('--antes');
const zerar = process.argv.includes('--zerar');
const original = demonstracao ? 'sst_edge_demonstracao' : 'sst_edge_historico';
const copia = `${original}_${antes ? 'antes' : 'uso'}`;
const [API, WEB] = antes ? [4030, 5191] : [4020, 5190];

const url = (nome: string) => {
  const u = new URL(exigir('DATABASE_URL'));
  u.pathname = `/${nome}`;
  return u.toString();
};
function rodar(comando: string, cwd: string, env: NodeJS.ProcessEnv = process.env) {
  const r = spawnSync(comando, { cwd, env, shell: true, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`Falhou: ${comando}\n${r.stdout}${r.stderr}`);
  return r.stdout;
}

const postgres = criarBanco(url('postgres'));
const existe = async (nome: string) => (await postgres.$queryRaw<unknown[]>`SELECT 1 FROM pg_database WHERE datname = ${nome}`).length > 0;
try {
  if (!(await existe(original))) {
    console.log(`Criando o histórico ${original}. Leva cerca de um minuto, só na primeira vez.`);
    rodar(`npm run historico -- ${demonstracao ? '--demonstracao' : `--banco=${original}`}`, NOVA);
  }
  if (zerar || !(await existe(copia))) {
    // Nomes fixos deste arquivo, nunca vindos de fora.
    await postgres.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${copia}" WITH (FORCE)`);
    await postgres.$executeRawUnsafe(`CREATE DATABASE "${copia}" TEMPLATE "${original}"`);
    console.log(`Cópia nova: ${copia}.`);
  }
} finally {
  await postgres.$disconnect();
}

const raiz = antes ? path.join(PASTA_ANTES, 'plataforma') : NOVA;
if (antes) {
  if (!existsSync(raiz)) {
    console.log(`Preparando a versão antiga em ${PASTA_ANTES}. Leva alguns minutos, só na primeira vez.`);
    rodar(`git worktree add --detach "${PASTA_ANTES}" ${TAG}`, REPO);
  }
  if (!existsSync(path.join(raiz, 'node_modules'))) rodar('npm ci --no-audit --no-fund', raiz);
  if (!existsSync(path.join(raiz, 'apps/api/src/gerado/prisma'))) rodar('npx prisma generate', path.join(raiz, 'apps/api'), { ...process.env, DATABASE_URL: url(copia) });
} else {
  rodar('npx prisma migrate deploy', path.join(NOVA, 'apps/api'), { ...process.env, DATABASE_URL: url(copia) });
}

// O relógio para no fim do último dia de trabalho do histórico; no cenário, na hora combinada.
const banco = criarBanco(url(copia));
let agora = AGORA_CENARIO.getTime();
try {
  if (!demonstracao) {
    const [ultimo] = await banco.$queryRaw<{ em: Date }[]>`SELECT max("capturedAt") AS em FROM "DetectionEvent"`;
    agora = inicioDoDia(horaLocal(ultimo!.em).dia) + Math.max(...TURNOS.map((t) => t.fimH)) * 3_600_000;
  }
  await banco.$executeRaw`UPDATE "Device" SET "lastSeenAt" = ${new Date(agora)}`;
} finally {
  await banco.$disconnect();
}

const env = {
  ...process.env, DATABASE_URL: url(copia), API_PORT: String(API), API_HOST: '127.0.0.1', WEB_ORIGIN: `http://localhost:${WEB}`, LOG_LEVEL: 'warn',
  PORTA_WEB: String(WEB), RELOGIO_INICIO: String(agora), RELOGIO_PARTIDA: String(Date.now()),
};
const relogio = pathToFileURL(path.join(import.meta.dirname, 'relogio.mjs')).href;
const filhos: ChildProcess[] = [
  spawn(process.execPath, ['--import', relogio, '--import', 'tsx', 'src/servidor.ts'], { cwd: path.join(raiz, 'apps/api'), env, stdio: 'inherit' }),
  spawn(process.execPath, [path.join(import.meta.dirname, 'web.mjs')], { cwd: path.join(raiz, 'apps/web'), env, stdio: 'inherit' }),
];
let encerrando = false;
const encerrar = (codigo: number) => {
  if (encerrando) return;
  encerrando = true;
  for (const f of filhos) f.kill();
  process.exitCode = codigo;
};
for (const f of filhos) f.on('exit', (c) => encerrar(c ?? 0));
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => encerrar(0));

const { dia, hora, minuto } = horaLocal(agora);
console.log(`
${demonstracao ? 'CENÁRIO MONTADO para demonstração. Nunca citar como resultado.' : 'Histórico simulado de 60 dias.'}
Versão:   ${antes ? `antiga (tag ${TAG})` : 'nova'}
Banco:    ${copia} (cópia de ${original}; o de desenvolvimento não é usado)
Relógio:  ${dia.split('-').reverse().join('/')}, ${String(hora).padStart(2, '0')}:${String(minuto).padStart(2, '0')}
Abrir:    http://localhost:${WEB}/app   (os mesmos usuários de demonstração)
Encerrar: Ctrl+C
`);
