// Roteiro de demonstração para a banca (TCC 4.1.7), de ponta a ponta, com dados simulados.
//
//   npm run demo                 apresentação: sobe tudo e espera Enter entre os passos
//   npm run demo -- --auto       roda sozinho, confere cada passo e grava docs/ensaios/demo-roteiro.md
//   npm run demo -- --auto --capturas   também grava as telas em docs/screenshots/fase-f/demo/
//
// Usa as portas de desenvolvimento (API 4000, web 5173, placa simulada 4100, torre 4200): pare o "npm run dev" antes.
// O banco é só dele (sst_edge_roteiro), refeito do zero a cada execução. O de desenvolvimento não é lido nem alterado (D-107).
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { pontoEmPoligono, ROTULO_EPI, ROTULO_STATUS_ACAO, ROTULO_TIPO, type EventoDetalhe, type EventoResumo, type Gemeo, type IncidenteDetalhe, type PaginaEventos, type Planta, type ZonaPlanta } from '@sst/contracts';

const RAIZ = path.resolve(import.meta.dirname, '../..');
const args = new Set(process.argv.slice(2));
const AUTO = args.has('--auto') || !process.stdin.isTTY;
const CAPTURAS = args.has('--capturas');

const PORTA_API = 4000;
const WEB = 'http://localhost:5173';
const API = `http://127.0.0.1:${PORTA_API}`;
const SIM = 'http://127.0.0.1:4100';
const TORRE = 'http://127.0.0.1:4200';

// ---------- saída ----------
const c = process.stdout.isTTY ? { b: (s: string) => `\x1b[1m${s}\x1b[22m`, d: (s: string) => `\x1b[2m${s}\x1b[22m`, ok: (s: string) => `\x1b[32m${s}\x1b[39m`, er: (s: string) => `\x1b[31m${s}\x1b[39m` } : { b: (s: string) => s, d: (s: string) => s, ok: (s: string) => s, er: (s: string) => s };
const dizer = (s = '') => console.log(s);
const hora = (t = Date.now()) => new Date(t).toISOString().slice(11, 22);
const metros = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const xz = (p: { x: number; z: number }) => `(X ${metros(p.x)} m; Z ${metros(p.z)} m)`;
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Conferencia = { passo: number; o: string; ok: boolean; detalhe: string };
const conferencias: Conferencia[] = [];
let passoAtual = 0;
function conferir(o: string, ok: boolean, detalhe = '') {
  conferencias.push({ passo: passoAtual, o, ok, detalhe });
  dizer(`  ${ok ? c.ok('✓') : c.er('✗')} ${o}${detalhe ? c.d(` · ${detalhe}`) : ''}`);
}

const leitor = AUTO ? null : readline.createInterface({ input: process.stdin, output: process.stdout });
async function pausa(texto = 'Enter para o próximo passo') {
  if (leitor) await leitor.question(c.d(`\n  ${texto} › `));
}
function cabecalho(n: number, titulo: string) {
  passoAtual = n;
  dizer(`\n${c.b(`Passo ${n} de 10 · ${titulo}`)}`);
}

// ---------- processos ----------
const filhos: ChildProcess[] = [];
const LOG = path.join(os.tmpdir(), `sst-demo-${Date.now()}.log`);
function subir(nome: string, comando: string, env: Record<string, string> = {}) {
  const fd = openSync(LOG, 'a');
  const p = spawn(comando, { cwd: RAIZ, shell: true, stdio: ['ignore', fd, fd], env: { ...process.env, FORCE_COLOR: '0', ...env } });
  p.on('exit', (code) => code && !encerrando && dizer(c.er(`  ${nome} saiu com código ${code}; veja ${LOG}`)));
  filhos.push(p);
}
let encerrando = false;
function encerrar() {
  if (encerrando) return;
  encerrando = true;
  for (const p of filhos) {
    if (!p.pid || p.exitCode !== null) continue;
    if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(p.pid), '/T', '/F'], { stdio: 'ignore' });
    else p.kill('SIGTERM');
  }
  leitor?.close();
}
process.on('SIGINT', () => {
  encerrar();
  process.exit(130);
});

const portaOcupada = (porta: number) =>
  new Promise<boolean>((r) => {
    const s = net.connect({ port: porta, host: 'localhost' });
    s.once('connect', () => (s.destroy(), r(true)));
    s.once('error', () => r(false));
  });

async function aguardar(url: string, prazoMs = 90_000) {
  const fim = Date.now() + prazoMs;
  while (Date.now() < fim) {
    try {
      if ((await fetch(url, { signal: AbortSignal.timeout(2000) })).ok) return;
    } catch {
      /* ainda subindo */
    }
    await esperar(500);
  }
  throw new Error(`${url} não respondeu em ${prazoMs / 1000} s. Log: ${LOG}`);
}

// ---------- placa simulada (controle local) ----------
type EstadoPlaca = {
  rede: 'ONLINE' | 'OFFLINE'; sinal: 'VERDE' | 'AMBAR' | 'VERMELHO'; zonas: Record<string, string>;
  outbox: { PENDING: number; SYNCED: number; FAILED: number }; configVersion: string | null;
  pessoa: null | { trackRef: string; posicao: { x: number; z: number }; chegou: boolean; zonas: { zoneId: string; estado: string }[] };
  envio: { aceitos: number; duplicados: number; rejeitados: number; falhas: number };
};
const placa = async (): Promise<EstadoPlaca> => (await fetch(`${SIM}/estado`)).json() as Promise<EstadoPlaca>;
const controlar = async (caminho: string, metodo = 'POST', corpo?: unknown) => {
  const r = await fetch(`${SIM}${caminho}`, { method: metodo, headers: { 'Content-Type': 'application/json' }, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  if (!r.ok) throw new Error(`${metodo} ${caminho}: ${r.status} ${await r.text()}`);
  return r.json();
};
type Epi = 'PRESENT' | 'NOT_DETECTED' | 'UNKNOWN';
const mover = (p: { x: number; z: number }, helmet: Epi, vest: Epi, extra: { velocidade?: number; teleporte?: boolean } = {}) =>
  controlar('/roteiro/pessoa', 'POST', { x: p.x, z: p.z, helmet, vest, velocidade: 1.2, ...extra });

async function ate<T>(ler: () => Promise<T>, cond: (v: T) => boolean, prazoMs = 20_000, passoMs = 100): Promise<T | null> {
  const fim = Date.now() + prazoMs;
  while (Date.now() < fim) {
    const v = await ler();
    if (cond(v)) return v;
    await esperar(passoMs);
  }
  return null;
}
const chegar = () => ate(placa, (e) => !!e.pessoa?.chegou, 30_000);

// ---------- portal (como o técnico de segurança do trabalho) ----------
let cookie = '';
async function portal<T>(caminho: string, metodo = 'GET', corpo?: unknown): Promise<T> {
  const r = await fetch(`${API}/api/v1${caminho}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', Origin: WEB, ...(cookie && { Cookie: cookie }) },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const sessao = r.headers.get('set-cookie');
  if (sessao) cookie = sessao.split(';')[0]!;
  if (!r.ok) throw new Error(`${metodo} ${caminho}: ${r.status} ${await r.text()}`);
  return r.json() as Promise<T>;
}
async function eventosDesde(de: string): Promise<EventoResumo[]> {
  const todos: EventoResumo[] = [];
  let cursor: string | null = null;
  do {
    const q = new URLSearchParams({ de, dispositivo: process.env.SEED_DEVICE_ID!, limite: '200', ...(cursor && { cursor }) });
    const p: PaginaEventos = await portal<PaginaEventos>(`/portal/eventos?${q}`);
    todos.push(...p.itens);
    cursor = p.proximoCursor;
  } while (cursor);
  return todos;
}

// ---------- geometria do piso ----------
const dentroDe = (p: { x: number; z: number }, z: ZonaPlanta) => pontoEmPoligono(p, z.polygonXZ);
function pontoLivre(planta: Planta, perto: { x: number; z: number }) {
  const { widthM: w, lengthM: l } = planta.piso;
  let melhor: { x: number; z: number } | null = null;
  for (let x = 0.5; x <= w - 0.5; x += 0.25) {
    for (let z = 0.5; z <= l - 0.5; z += 0.25) {
      const folga = [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.35], [0, -0.35]].every(([dx, dz]) => !planta.zonas.some((zn) => zn.active && dentroDe({ x: x + dx!, z: z + dz! }, zn)));
      if (folga && (!melhor || Math.hypot(x - perto.x, z - perto.z) < Math.hypot(melhor.x - perto.x, melhor.z - perto.z))) melhor = { x, z };
    }
  }
  return melhor;
}
function interior(zona: ZonaPlanta, outras: ZonaPlanta[]) {
  const n = zona.polygonXZ.length;
  const centro = { x: zona.polygonXZ.reduce((a, v) => a + v.x, 0) / n, z: zona.polygonXZ.reduce((a, v) => a + v.z, 0) / n };
  const candidatos = [centro];
  for (let r = 0.25; r < 3; r += 0.25) for (let a = 0; a < 8; a++) candidatos.push({ x: centro.x + r * Math.cos((a * Math.PI) / 4), z: centro.z + r * Math.sin((a * Math.PI) / 4) });
  return candidatos.find((p) => dentroDe(p, zona) && !outras.some((o) => o.active && o.id !== zona.id && dentroDe(p, o))) ?? null;
}

// ---------- capturas de tela (opcional) ----------
type Navegador = { capturar: (nome: string, url: string, espera?: number) => Promise<void>; fechar: () => Promise<void> };
async function abrirNavegador(): Promise<Navegador> {
  const { chromium } = await import('@playwright/test');
  const pasta = path.join(RAIZ, 'docs/screenshots/fase-f/demo');
  mkdirSync(pasta, { recursive: true });
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const contextos = await Promise.all(
    [1440, 390].map(async (w) => {
      const ctx = await b.newContext({ viewport: { width: w, height: w > 800 ? 900 : 844 }, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', colorScheme: 'dark' });
      const p = await ctx.newPage();
      await p.goto(`${WEB}/app/entrar`);
      await p.getByLabel('E-mail').fill(process.env.SEED_TECNICO_EMAIL!);
      await p.getByLabel('Senha').fill(process.env.SEED_TECNICO_PASSWORD!);
      await p.getByRole('button', { name: 'Entrar' }).click();
      await p.waitForURL(/\/app$/);
      return { w, p };
    }),
  );
  return {
    async capturar(nome, url, espera = 1500) {
      for (const { w, p } of contextos) {
        await p.goto(url);
        await p.evaluate(() => document.fonts.ready);
        await p.waitForTimeout(espera);
        await p.screenshot({ path: path.join(pasta, `${nome}-${w}.png`) });
      }
    },
    fechar: () => b.close(),
  };
}

// ---------- banco próprio ----------
const BANCO = 'sst_edge_roteiro'; // nome fixo, nunca vindo de fora: é apagado a cada execução
/** Aponta tudo o que vier depois para o banco do roteiro e o apaga. O "preparar" cria de novo, com as zonas originais. */
function prepararBancoProprio() {
  const env = path.join(RAIZ, '.env');
  if (!existsSync(env)) copyFileSync(path.join(RAIZ, '.env.example'), env);
  process.loadEnvFile(env);
  const url = new URL(process.env.DATABASE_URL!);
  url.pathname = `/${BANCO}`;
  process.env.DATABASE_URL = url.toString();
  const docker = (...a: string[]) => {
    const r = spawnSync('docker', ['compose', ...a], { cwd: RAIZ, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`O banco do roteiro não ficou pronto. O Docker Desktop está aberto e com "Engine running"?\n${r.stderr ?? r.error?.message ?? ''}`);
  };
  docker('up', '-d', '--wait');
  docker('exec', '-T', 'postgres', 'sh', '-c', `psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres -c 'DROP DATABASE IF EXISTS "${BANCO}" WITH (FORCE)'`);
}

// ---------- roteiro ----------
async function principal() {
  dizer(c.b('Confere · roteiro de demonstração (TCC 4.1.7)'));
  dizer(c.d('Tudo aqui é simulado: a placa é o edge-sim e a pessoa é uma cápsula movida pelo roteiro.'));

  const ocupadas = [];
  for (const porta of [PORTA_API, 5173, 4100, 4200]) if (await portaOcupada(porta)) ocupadas.push(porta);
  if (ocupadas.length) throw new Error(`Portas em uso: ${ocupadas.join(', ')}. Pare o "npm run dev" (ou o que estiver nelas) e rode de novo.`);

  dizer('\nPreparando o ambiente (Docker, migrações, seed)…');
  prepararBancoProprio();
  const prep = spawnSync('npm run preparar', { cwd: RAIZ, shell: true, stdio: AUTO ? 'pipe' : 'inherit' });
  if (prep.status !== 0) throw new Error(`"npm run preparar" falhou.\n${prep.stdout ?? ''}${prep.stderr ?? ''}`);

  const dados = mkdtempSync(path.join(os.tmpdir(), 'sst-demo-placa-'));
  // Sem o --watch do "npm run dev": uma mudança em node_modules reiniciava a API no meio do roteiro.
  subir('api', 'npm exec -w @sst/api -- node --import tsx src/servidor.ts');
  subir('web', 'npm run dev -w @sst/web');
  subir('placa', 'npm run dev -w @sst/edge-sim', { SIM_ROTEIRO: '1', SIM_DATA_DIR: dados });
  subir('torre', 'npm run dev -w @sst/signal-sim');
  dizer(c.d(`Subindo API, portal, placa simulada e torre. Log dos serviços: ${LOG}`));
  await Promise.all([aguardar(`${API}/api/v1/health`), aguardar(WEB), aguardar(`${SIM}/estado`), aguardar(TORRE)]);
  const configurada = await ate(placa, (e) => e.configVersion !== null, 30_000, 500);
  if (!configurada) throw new Error('A placa simulada não recebeu a configuração da API.');

  const inicio = new Date().toISOString();
  const tecnico = await portal<{ id: string; name: string }>('/auth/login', 'POST', { email: process.env.SEED_TECNICO_EMAIL, senha: process.env.SEED_TECNICO_PASSWORD });
  const planta = await portal<Planta>('/portal/planta');
  const ativas = planta.zonas.filter((z) => z.active);
  const zonaB = ativas.find((z) => z.restricted && z.requiredEpi.includes('HELMET'));
  const zonaA = ativas.find((z) => z !== zonaB && !z.restricted && z.requiredEpi.includes('VEST') && z.requiredEpi.join() !== zonaB?.requiredEpi.join());
  if (!zonaA || !zonaB) throw new Error('O roteiro precisa de duas zonas ativas com EPIs diferentes: uma de risco que exija capacete e outra, comum, que exija colete. Confira o seed.');
  const pA = interior(zonaA, ativas);
  const pB = interior(zonaB, ativas);
  const portaA = pA && pontoLivre(planta, pA);
  const portaB = pB && pontoLivre(planta, pB);
  if (!pA || !pB || !portaA || !portaB) throw new Error('Não achei pontos livres no piso para o roteiro.');
  const nav = CAPTURAS ? await abrirNavegador() : null;

  dizer(`\nPronto. Abra para acompanhar:`);
  dizer(`  Portal (técnico):  ${WEB}/app/piso   ${c.d(`${process.env.SEED_TECNICO_EMAIL} / ${process.env.SEED_TECNICO_PASSWORD}`)}`);
  dizer(`  Torre simulada:    ${TORRE}`);
  dizer(`  Site:              ${WEB}/#pixel-ao-piso`);
  await pausa('Enter para começar');

  // 1
  cabecalho(1, 'Câmera, modelo e calibração');
  dizer('  Na placa, a tela local mostra a câmera, o modelo e a tela de calibração. Esta plataforma recebe o resultado:');
  dizer(`  piso de ${metros(planta.piso.widthM)} × ${metros(planta.piso.lengthM)} m, com os quatro pontos de referência nos cantos (0; 0), (${metros(planta.piso.widthM)}; 0), (${metros(planta.piso.widthM)}; ${metros(planta.piso.lengthM)}) e (0; ${metros(planta.piso.lengthM)}).`);
  dizer(`  Configuração vigente na placa: ${configurada.configVersion}. A seção "Do pixel ao piso" do site mostra a homografia H.`);
  conferir('a placa simulada tem a configuração do servidor', !!configurada.configVersion, configurada.configVersion!);
  await pausa();

  // 2
  cabecalho(2, 'Uma pessoa caminhando, em metros');
  // Atravessa o piso com os EPIs presentes: nenhuma zona tem o que sinalizar.
  await mover(portaB, 'PRESENT', 'PRESENT', { teleporte: true });
  await mover(portaA, 'PRESENT', 'PRESENT', { velocidade: 0.8 });
  dizer('  O ponto de referência é a base dos pés no plano do chão. A cápsula no Piso 3D segue estas posições:');
  for (let i = 0; i < 5; i++) {
    const e = await placa();
    dizer(`    ${hora()}  ${e.pessoa!.trackRef}  ${xz(e.pessoa!.posicao)}`);
    await esperar(600);
  }
  await chegar();
  const visto = await ate(() => portal<Gemeo>('/portal/gemeo'), (g) => g.rastros.some((r) => r.amostras.some((a) => a.trackRef.startsWith('demo-'))), 10_000, 500);
  conferir('o Piso 3D do portal recebe a posição da pessoa do roteiro', !!visto);
  await nav?.capturar('02-piso-pessoa', `${WEB}/app/piso`, 2500);
  await pausa();

  // 3
  cabecalho(3, 'Duas zonas métricas com requisitos diferentes');
  const epi = (z: ZonaPlanta) => z.requiredEpi.map((c) => (c === 'HELMET' ? 'capacete' : 'colete')).join(' e ') || 'nenhum EPI';
  for (const z of [zonaA, zonaB]) {
    dizer(`  ${c.b(z.id)} ${z.name} · versão ${z.version} · exige ${epi(z)}${z.restricted ? ' · zona de risco' : ''}`);
    dizer(c.d(`    polígono em metros: ${z.polygonXZ.map((v) => `(${metros(v.x)}; ${metros(v.z)})`).join(' ')}`));
  }
  conferir('as duas zonas exigem EPIs diferentes', zonaA.requiredEpi.join() !== zonaB.requiredEpi.join(), `${zonaA.id}: ${epi(zonaA)} · ${zonaB.id}: ${epi(zonaB)}`);
  await nav?.capturar('03-zonas', `${WEB}/app/ajustes/zonas`);
  await pausa();

  // 4
  cabecalho(4, `Variando o colete dentro de ${zonaA.id}: filtro de tempo e "sem verificação"`);
  await mover(pA, 'PRESENT', 'PRESENT');
  await chegar();
  const antes4 = (await placa()).outbox;
  const total = (o: EstadoPlaca['outbox']) => o.PENDING + o.SYNCED + o.FAILED;
  dizer(`  Em ${xz(pA)}, com colete. Agora o colete some por 0,8 s, menos que a persistência de 1,5 s:`);
  await mover(pA, 'PRESENT', 'NOT_DETECTED');
  const suspeito = await ate(placa, (e) => e.pessoa?.zonas.some((z) => z.zoneId === zonaA.id && z.estado === 'SUSPEITO') ?? false, 3000, 50);
  await esperar(800);
  await mover(pA, 'PRESENT', 'PRESENT');
  await esperar(2200);
  const depoisFalha = (await placa()).outbox;
  conferir('a falha curta passou por SUSPEITO e voltou a NORMAL sem gerar registro', !!suspeito && total(depoisFalha) === total(antes4), `registros na fila da placa: ${total(antes4)} → ${total(depoisFalha)}`);
  dizer('  Agora o detector não consegue verificar o colete (oclusão, baixa confiança) por 3 s:');
  await mover(pA, 'PRESENT', 'UNKNOWN');
  const indet = await ate(placa, (e) => e.pessoa?.zonas.some((z) => z.zoneId === zonaA.id && z.estado === 'INDETERMINADO') ?? false, 5000, 50);
  const e4 = await placa();
  conferir('incerteza sustentada virou "sem verificação", nunca "sem colete"', !!indet && total(e4.outbox) === total(depoisFalha) + 1);
  conferir('a torre continua verde: incerteza não aciona a sinalização', e4.sinal === 'VERDE', `torre ${e4.sinal}`);
  await esperar(1000);
  await mover(pA, 'PRESENT', 'PRESENT');
  await pausa();

  // 5
  cabecalho(5, `Zona de risco sem capacete: torre na placa`);
  await mover(portaB, 'PRESENT', 'PRESENT');
  await chegar();
  dizer(`  Na entrada de ${zonaB.id}, sem capacete. A decisão é da placa, com a configuração em cache:`);
  await mover(pB, 'NOT_DETECTED', 'PRESENT');
  const tSuspeito = await ate(placa, (e) => e.pessoa?.zonas.some((z) => z.zoneId === zonaB.id && z.estado === 'SUSPEITO') ?? false, 15_000, 50);
  const t0 = Date.now();
  if (tSuspeito) dizer(`    ${hora(t0)}  SUSPEITO   dentro de ${zonaB.id}, sem capacete`);
  const confirmado = await ate(placa, (e) => e.sinal === 'VERMELHO', 6000, 50);
  const t1 = Date.now();
  if (confirmado) dizer(`    ${hora(t1)}  CONFIRMADO ${((t1 - t0) / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s depois; torre e LED da zona em vermelho`);
  conferir('a condição só confirmou depois da persistência e a torre ficou vermelha', !!tSuspeito && !!confirmado && t1 - t0 >= 1400, `torre ${confirmado?.sinal ?? '?'} · zona ${confirmado?.zonas[zonaB.id] ?? '?'}`);
  await chegar();
  await nav?.capturar('05-torre-vermelha', TORRE, 1200);
  await pausa();

  // 6
  cabecalho(6, 'O registro da ocorrência');
  const achado = await ate(() => eventosDesde(inicio), (l) => l.some((e) => e.eventType === 'ZONE_INTRUSION' && e.zone?.id === zonaB.id), 15_000, 500);
  const resumo = achado?.find((e) => e.eventType === 'ZONE_INTRUSION' && e.zone?.id === zonaB.id);
  if (!resumo) throw new Error('O registro da zona de risco não chegou ao servidor.');
  const ev = await portal<EventoDetalhe>(`/portal/eventos/${resumo.eventId}`);
  dizer(`  UUID           ${ev.eventId}`);
  dizer(`  Tipo           ${ROTULO_TIPO[ev.eventType]} · capturado ${ev.capturedAt} · recebido ${ev.receivedAt}`);
  dizer(`  Posição        ${xz(ev.position!)}`);
  dizer(`  Zona           ${ev.zone!.id} ${ev.zone!.name}, versão ${ev.zone!.version} · calibração v${ev.homographyVersion} · modelo ${ev.modelVersion}`);
  dizer(`  EPIs           capacete: ${ROTULO_EPI[ev.ppe.helmet].toLowerCase()} · colete: ${ROTULO_EPI[ev.ppe.vest].toLowerCase()}`);
  dizer(`  Rastro         ${ev.trackRef} (temporário, sem identidade)`);
  dizer(c.d(`  ${WEB}/app/ocorrencias/${ev.eventId}`));
  conferir('o registro tem UUID, posição dentro da zona, zona e versão', !!ev.position && dentroDe(ev.position, zonaB) && ev.zone!.version === zonaB.version);
  await nav?.capturar('06-caso', `${WEB}/app/ocorrencias/${ev.eventId}`);
  await pausa();

  // 7
  cabecalho(7, 'Tratativa e ação');
  const prazo = new Date(Date.now() + 24 * 3_600_000).toISOString();
  const inc = await portal<{ id: string }>('/portal/incidentes', 'POST', { title: `Entrada em ${zonaB.name.toLowerCase()} sem capacete`, eventIds: [ev.eventId], assignedToId: tecnico.id, dueAt: prazo });
  await portal('/portal/incidentes/' + inc.id + '/acoes', 'POST', { kind: 'INSPECTION', description: `Conferir a sinalização de uso de capacete no acesso a ${zonaB.id}`, ownerId: tecnico.id, dueAt: prazo });
  const detalheInc = await portal<IncidenteDetalhe>(`/portal/incidentes/${inc.id}`);
  const painel = await portal<{ tratativas: { abertas: number } }>('/portal/painel');
  dizer(`  Tratativa aberta, responsável ${tecnico.name}, prazo de 24 h. Ação: inspeção, situação ${detalheInc.acoesLista[0] ? ROTULO_STATUS_ACAO[detalheInc.acoesLista[0].status].toLowerCase() : '?'}.`);
  dizer(`  Painel: ${painel.tratativas.abertas} tratativa(s) em aberto.  ${c.d(`${WEB}/app/tratativas/${inc.id}`)}`);
  conferir('a tratativa está em andamento, com uma ação pendente', detalheInc.status === 'IN_PROGRESS' && detalheInc.acoesLista.length === 1 && detalheInc.acoesLista[0]!.status === 'PENDING');
  await nav?.capturar('07-tratativa', `${WEB}/app/tratativas/${inc.id}`);
  await pausa();

  // 8
  cabecalho(8, 'Sem conexão com o servidor');
  await controlar('/rede/cair');
  const inicioOffline = new Date().toISOString();
  dizer('  A rede caiu. A pessoa sai da zona e volta, ainda sem capacete:');
  await mover(portaB, 'NOT_DETECTED', 'PRESENT');
  await chegar();
  const verde = await ate(placa, (e) => e.sinal === 'VERDE', 5000);
  dizer(`    ${hora()}  saiu de ${zonaB.id}: torre ${verde?.sinal ?? '?'} (fim registrado, na fila da placa)`);
  await mover(pB, 'NOT_DETECTED', 'PRESENT');
  const vermelhoOffline = await ate(placa, (e) => e.sinal === 'VERMELHO', 15_000, 50);
  await chegar();
  const off = await placa();
  dizer(`    ${hora()}  voltou: torre ${off.sinal}, rede ${off.rede}, ${off.outbox.PENDING} registro(s) esperando a rede`);
  const noServidorOffline = (await eventosDesde(inicioOffline)).length;
  conferir('sem rede, a placa continua detectando e sinalizando', off.rede === 'OFFLINE' && !!verde && !!vermelhoOffline && off.sinal === 'VERMELHO');
  conferir('os registros esperam na placa e não chegam ao servidor', off.outbox.PENDING >= 2 && noServidorOffline === 0, `${off.outbox.PENDING} esperando · ${noServidorOffline} no servidor`);
  await nav?.capturar('08-torre-sem-rede', TORRE, 1200);
  await pausa();

  // 9
  cabecalho(9, 'A rede volta: sincronização sem duplicar');
  const envioAntes = (await placa()).envio;
  await controlar('/rede/perder-respostas', 'POST', { n: 1 });
  dizer('  Para provar a idempotência, a primeira resposta do servidor se perde no caminho: o lote chega, mas a placa não recebe a confirmação e reenvia.');
  await controlar('/rede/voltar');
  const sincronizada = await ate(placa, (e) => e.outbox.PENDING === 0 && e.envio.duplicados > envioAntes.duplicados, 30_000, 250);
  const envioDepois = (await placa()).envio;
  dizer(`  Reenvio: ${envioDepois.aceitos - envioAntes.aceitos} aceito(s), ${envioDepois.duplicados - envioAntes.duplicados} reconhecido(s) como duplicata, ${envioDepois.falhas - envioAntes.falhas} resposta(s) perdida(s).`);
  conferir('a fila da placa esvaziou depois do reenvio', !!sincronizada);
  await mover(portaB, 'PRESENT', 'PRESENT');
  await chegar();
  await ate(placa, (e) => e.outbox.PENDING === 0 && e.sinal === 'VERDE', 15_000, 250);
  await esperar(1500);
  const naPlaca = ((await controlar('/outbox/ids', 'GET')) as { eventos: { eventId: string; status: string }[] }).eventos;
  const noServidor = await eventosDesde(inicio);
  const idsServidor = new Set(noServidor.map((e) => e.eventId));
  const faltando = naPlaca.filter((e) => !idsServidor.has(e.eventId));
  conferir('todo registro gravado na placa está no servidor (perda = 0)', faltando.length === 0 && naPlaca.every((e) => e.status === 'SYNCED'), `${naPlaca.length} na placa · ${faltando.length} faltando`);
  conferir('nenhuma linha repetida no servidor (duplicidade = 0)', idsServidor.size === noServidor.length && noServidor.length === naPlaca.length, `${noServidor.length} linhas · ${idsServidor.size} UUIDs distintos`);
  await nav?.capturar('09-ocorrencias', `${WEB}/app/ocorrencias`);
  await nav?.capturar('09-registros', `${WEB}/app/ocorrencias/registros`);
  await pausa();

  // 10
  cabecalho(10, 'Limitações');
  for (const l of [
    'É um sistema de apoio ao monitoramento da segurança do trabalho, com sinalização demonstrativa em maquete de baixa tensão.',
    'Não reconhece identidade: guarda posição, zona e estados dos EPIs, nunca quem estava lá.',
    'Não substitui a avaliação do profissional de segurança do trabalho nem dispositivos certificados de segurança de máquinas.',
    'Os números desta demonstração são do simulador ("dados simulados"); precisão do detector e erro da homografia aguardam os ensaios E1 a E5.',
  ]) dizer(`  — ${l}`);
  await controlar('/roteiro/pessoa', 'DELETE');
  await nav?.fechar();

  const ok = conferencias.every((x) => x.ok);
  const falhas = conferencias.filter((x) => !x.ok).length;
  dizer(`\n${c.b('Resumo')}: ${conferencias.length - falhas} de ${conferencias.length} conferências OK${falhas ? c.er(`; ${falhas} com falha`) : ''}.`);
  if (AUTO) gravarRelatorio({ inicio, eventos: noServidor, naPlaca: naPlaca.length, envio: { antes: envioAntes, depois: envioDepois } });
  if (!AUTO) await pausa('Os serviços continuam no ar para você navegar. Enter para encerrar');
  return ok;
}

function gravarRelatorio(r: { inicio: string; eventos: EventoResumo[]; naPlaca: number; envio: { antes: EstadoPlaca['envio']; depois: EstadoPlaca['envio'] } }) {
  const tipos = Object.entries(r.eventos.reduce<Record<string, number>>((a, e) => ((a[e.eventType] = (a[e.eventType] ?? 0) + 1), a), {}))
    .map(([t, n]) => `${ROTULO_TIPO[t as EventoResumo['eventType']].toLowerCase()}: ${n}`).join(' · ');
  const linhas = conferencias.map((x) => `| ${x.passo} | ${x.o} | ${x.ok ? 'OK' : '**FALHOU**'} | ${x.detalhe.replaceAll('|', '/')} |`).join('\n');
  const md = `# Roteiro de demonstração (TCC 4.1.7)

Gerado por \`npm run demo -- --auto\` em ${new Date().toISOString()} (UTC), início do roteiro em ${r.inicio}.

> **Dados simulados.** A placa é o \`edge-sim\` em modo roteiro, com uma única pessoa movida pelo script. Valida o fluxo de ponta a ponta com a API e o PostgreSQL reais; não substitui os ensaios na Arduino UNO Q.

| Passo | Conferência | Resultado | Detalhe |
|---|---|---|---|
${linhas}

Registros do roteiro no servidor: ${r.eventos.length} (${tipos}); na placa: ${r.naPlaca}.
Envio depois da volta da rede: ${r.envio.depois.aceitos - r.envio.antes.aceitos} aceitos, ${r.envio.depois.duplicados - r.envio.antes.duplicados} reconhecidos como duplicata, ${r.envio.depois.falhas - r.envio.antes.falhas} resposta(s) perdida(s) de propósito.
`;
  const destino = path.join(RAIZ, 'docs/ensaios/demo-roteiro.md');
  writeFileSync(destino, md);
  dizer(c.d(`Relatório: docs/ensaios/demo-roteiro.md`));
}

let ok = false;
try {
  ok = await principal();
} catch (e) {
  dizer(c.er(`\n${e instanceof Error ? e.message : String(e)}`));
} finally {
  encerrar();
}
process.exit(ok ? 0 : 1);
