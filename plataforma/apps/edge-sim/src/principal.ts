import { mkdirSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import path from 'node:path';
import { BordaSimulada } from './borda.ts';
import { lerConfig } from './config.ts';
import { Outbox } from './outbox/outbox.ts';
import { RedeSimulada } from './sync/rede.ts';

const cfg = lerConfig();
if (!cfg.token) throw new Error('SEED_DEVICE_TOKEN ausente. Rode "npm run preparar" em plataforma/.');
mkdirSync(cfg.pastaDados, { recursive: true });
const outbox = new Outbox(path.join(cfg.pastaDados, 'outbox.db'));
const rede = new RedeSimulada();
const borda = new BordaSimulada({ ...cfg, outbox, rede });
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

// Controle local da demonstração: só nesta máquina.
createServer((req, res) => {
  const json = (s: number, corpo: unknown) => {
    res.writeHead(s, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify(corpo));
  };
  if (req.method === 'GET' && req.url === '/estado') {
    return json(200, { rede: rede.online ? 'ONLINE' : 'OFFLINE', outbox: outbox.contagem(), ...borda.maquina.sinal(), configVersion: borda.config?.configVersion ?? null, simulado: true });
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
