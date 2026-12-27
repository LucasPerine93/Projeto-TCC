import { mkdirSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { EpiAssessment } from '@sst/contracts';
import path from 'node:path';
import { BordaSimulada } from './borda.ts';
import { lerConfig } from './config.ts';
import { criarAleatorio } from './aleatorio.ts';
import { ritmoDeTurno } from './mundo/ritmo.ts';
import { Outbox } from './outbox/outbox.ts';
import { RedeSimulada } from './sync/rede.ts';

const cfg = lerConfig();
if (!cfg.token) throw new Error('SEED_DEVICE_TOKEN ausente. Rode "npm run preparar" em plataforma/.');
mkdirSync(cfg.pastaDados, { recursive: true });
const outbox = new Outbox(path.join(cfg.pastaDados, 'outbox.db'));
const rede = new RedeSimulada();
// Modo roteiro (npm run demo): sem trabalhadores aleatórios; só a pessoa que o roteiro move pelo controle local.
const modoRoteiro = process.env.SIM_ROTEIRO === '1';
// SIM_RITMO=turno segue o mesmo ritmo do histórico: ninguém fora do turno. O padrão é movimento sem parar.
const ritmo = !modoRoteiro && process.env.SIM_RITMO === 'turno' ? ritmoDeTurno(criarAleatorio(Date.now())) : undefined;
const borda = new BordaSimulada({ ...cfg, outbox, rede, ritmo, trabalhadores: modoRoteiro ? 0 : 4 });
const log = (msg: string) => console.log(`[edge-sim ${new Date().toISOString().slice(11, 19)}] ${msg}`);

const QUADRO_MS = 200; // 5 Hz: cadência do simulador, não medida da placa
let quadros = 0;
let ultimoFps = Date.now();
let fps = 0;

setInterval(() => {
  const n = borda.quadro(Date.now(), QUADRO_MS).length;
  quadros++;
  if (n) log(`${n} evento(s) gravado(s) na Outbox`);
}, QUADRO_MS);

let enviando = false;
setInterval(async () => {
  if (enviando || !rede.online) return;
  enviando = true;
  try {
    const r = await borda.enviador.ciclo();
    if (r.tipo === 'CONFIRMADO') log(`ACK: ${r.aceitos} aceitos, ${r.duplicados} duplicados, ${r.rejeitados} rejeitados`);
    if (r.tipo === 'FALHA') log(`envio falhou (${r.motivo}); ${r.adiados} pendente(s) mantido(s)`);
    await borda.enviador.cicloObservacoes();
  } finally {
    enviando = false;
  }
}, 500);

// 2 Hz: o gêmeo tira a cápsula de cena depois de 1,5 s sem posição (DESIGN.md, Motion).
setInterval(() => void borda.enviarRastros(), 500);
setInterval(() => {
  fps = (quadros * 1000) / (Date.now() - ultimoFps);
  quadros = 0;
  ultimoFps = Date.now();
  void borda.enviarSaude(fps);
}, 5000);
setInterval(async () => {
  if (await borda.atualizarConfig()) log(`configuração ${borda.config!.configVersion} aplicada (${borda.config!.zones.length} zonas)`);
}, 5000);
if (await borda.atualizarConfig()) log(`configuração ${borda.config!.configVersion} carregada`);
else if (!borda.config) log('sem configuração ainda: a API está no ar? Tentando de novo a cada 5 s.');

/** Estado da sinalização demonstrativa, com o nome das zonas, para a torre simulada (apps/signal-sim). */
const estadoSinal = () => {
  const { sinal, zonas } = borda.maquina.sinal();
  return {
    sinal, rede: rede.online ? 'ONLINE' : 'OFFLINE', configVersion: borda.config?.configVersion ?? null, outboxPendentes: outbox.contagem().PENDING,
    zonas: (borda.config?.zones ?? []).map((z) => ({ id: z.zoneId, nome: z.name, restrita: z.restricted, sinal: zonas[z.zoneId] ?? 'VERDE' })),
    simulado: true,
  };
};

// Canal local da sinalização (P24): a torre recebe direto da placa, sem passar pela API, como a regra de sinalização local exige.
const torres = new Set<ServerResponse>();
let ultimoSinal = '';
setInterval(() => {
  const atual = JSON.stringify(estadoSinal());
  if (atual === ultimoSinal) return;
  ultimoSinal = atual;
  for (const t of torres) t.write(`event: sinal\ndata: ${atual}\n\n`);
}, 200);
// Repete o estado a cada 2 s: a torre usa a ausência de mensagens para mostrar "indisponível".
setInterval(() => torres.forEach((t) => t.write(`event: sinal\ndata: ${ultimoSinal || JSON.stringify(estadoSinal())}\n\n`)), 2000);

/** A pessoa do roteiro, com a zona onde está e o estado do ciclo de vida em cada uma (Figura 6). */
const pessoa = () => {
  const p = borda.mundo.pessoaRoteiro;
  if (!p) return null;
  const zonas = borda.zonasEm(p.posicao).map((z) => ({ zoneId: z.zoneId, estado: borda.maquina.estadoDe(p.trackRef, z.zoneId) }));
  return { ...p, zonas };
};

const lerCorpo = async (req: IncomingMessage): Promise<unknown> => {
  let texto = '';
  for await (const parte of req) texto += parte;
  return texto ? JSON.parse(texto) : {};
};

// Controle local da demonstração: só nesta máquina.
createServer(async (req, res) => {
  const json = (s: number, corpo: unknown) => {
    res.writeHead(s, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify(corpo));
  };
  if (req.method === 'GET' && req.url === '/estado') {
    return json(200, {
      rede: rede.online ? 'ONLINE' : 'OFFLINE', outbox: outbox.contagem(), ...borda.maquina.sinal(), configVersion: borda.config?.configVersion ?? null,
      modo: modoRoteiro ? 'ROTEIRO' : 'ALEATORIO', pessoa: pessoa(), envio: borda.enviador.totais, simulado: true,
    });
  }
  if (req.method === 'POST' && req.url === '/roteiro/pessoa') {
    const c = (await lerCorpo(req).catch(() => null)) as { x?: unknown; z?: unknown; helmet?: unknown; vest?: unknown; velocidade?: unknown; teleporte?: unknown } | null;
    const estados = ['PRESENT', 'NOT_DETECTED', 'UNKNOWN'];
    if (!c || typeof c.x !== 'number' || typeof c.z !== 'number' || !estados.includes(c.helmet as string) || !estados.includes(c.vest as string)) {
      return json(400, { error: 'INVALID_BODY', esperado: '{ x, z, helmet, vest, velocidade?, teleporte? }' });
    }
    borda.mundo.definirRoteiro({
      destino: { x: c.x, z: c.z }, ppe: { helmet: c.helmet as EpiAssessment, vest: c.vest as EpiAssessment },
      velocidade: typeof c.velocidade === 'number' ? c.velocidade : undefined, teleporte: c.teleporte === true,
    });
    return json(200, { pessoa: pessoa() });
  }
  if (req.method === 'DELETE' && req.url === '/roteiro/pessoa') {
    borda.mundo.retirarRoteiro();
    return json(200, { pessoa: null });
  }
  if (req.method === 'POST' && req.url === '/rede/perder-respostas') {
    const c = (await lerCorpo(req).catch(() => ({}))) as { n?: unknown };
    rede.respostasPerdidas = typeof c.n === 'number' && c.n > 0 ? Math.floor(c.n) : 1;
    rede.perdaSo = /\/events\/batch$/;
    log(`as próximas ${rede.respostasPerdidas} resposta(s) ao envio de eventos serão perdidas (simulado)`);
    return json(200, { respostasPerdidas: rede.respostasPerdidas });
  }
  if (req.method === 'GET' && req.url === '/outbox/ids') {
    return json(200, { eventos: [...outbox.instantaneo()].map(([eventId, v]) => ({ eventId, status: v.split('|')[0] })) });
  }
  if (req.method === 'GET' && req.url === '/sinal') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'Access-Control-Allow-Origin': '*' });
    res.write(`retry: 1000\nevent: sinal\ndata: ${JSON.stringify(estadoSinal())}\n\n`);
    torres.add(res);
    req.on('close', () => torres.delete(res));
    return;
  }
  if (req.method === 'POST' && (req.url === '/rede/cair' || req.url === '/rede/voltar')) {
    rede.online = req.url === '/rede/voltar';
    log(rede.online ? 'rede restabelecida' : 'rede interrompida (simulado)');
    return json(200, { rede: rede.online ? 'ONLINE' : 'OFFLINE' });
  }
  json(404, { error: 'NOT_FOUND' });
}).listen(cfg.portaControle, '127.0.0.1', () => log(`controle em http://127.0.0.1:${cfg.portaControle}/estado · dados em ${cfg.pastaDados}`));

process.on('SIGINT', () => {
  outbox.fechar();
  process.exit(0);
});
