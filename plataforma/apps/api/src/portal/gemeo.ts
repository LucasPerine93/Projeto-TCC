import {
  CODIGO_ESTADO, DURACAO_MAX_REPLAY_MIN, FiltroCalor, FiltroReplay, FUSO_SITE, PAPEIS_TRATATIVA, TAMANHO_CELULA_M, TIPOS_OCORRENCIA, turnoDaHora,
  type AmostraRastroPortal, type BaseCalor, type Gemeo, type LoteRastroPortal, type MapaCalor, type Replay, type TrilhaReplay, type Turno,
} from '@sst/contracts';
import { Router } from 'express';
import type { Banco } from '../banco.ts';
import { ErroHttp } from '../erros.ts';
import { Prisma } from '../gerado/prisma/client.ts';
import { validar } from '../validar.ts';
import { auditar } from './auditoria.ts';
import { lerPeriodo } from './indicadores.ts';
import { areaPrincipal, lerPlanta } from './planta.ts';
import { INCLUIR_RESUMO, resumoEvento } from './projecao.ts';
import { exigirPapel } from './sessao.ts';

const MIN = 60_000;
/** Retenção provisória das posições (P22). */
export const RETENCAO_RASTROS_MS = 24 * 60 * MIN;
const JANELA_ABERTOS_MS = 120 * MIN;

const amostra = (t: { trackRef: string; capturedAt: Date; xMeters: number; zMeters: number; helmet: AmostraRastroPortal['helmet']; vest: AmostraRastroPortal['vest']; zoneId: string | null }): AmostraRastroPortal => ({
  trackRef: t.trackRef, capturedAt: t.capturedAt.toISOString(), x: t.xMeters, z: t.zMeters, helmet: t.helmet, vest: t.vest, zoneId: t.zoneId,
});

/** A hora local de `coluna` cai no turno pedido. */
function noTurno(coluna: Prisma.Sql, turno?: Turno) {
  if (!turno) return Prisma.empty;
  const hora = Prisma.sql`extract(hour FROM ${coluna} AT TIME ZONE ${FUSO_SITE})::int`;
  const horas = Array.from({ length: 24 }, (_, h) => h).filter((h) => turnoDaHora(h) === turno);
  return Prisma.sql`AND ${hora} = ANY(${horas})`;
}

export async function calcularCalor(banco: Banco, { base, de, ate, zona, turno }: { base: BaseCalor; de: Date; ate: Date; zona?: string | undefined; turno?: Turno | undefined }): Promise<MapaCalor> {
  const area = await areaPrincipal(banco);
  const c = TAMANHO_CELULA_M;
  type Linha = { i: number; k: number; valor: number; simulado: boolean };
  // Eventos: ocorrências com posição. Permanência: segundos distintos com algum rastro na célula. Risco: só os segundos em que
  // a placa contava a pessoa como tempo em risco; posição de placa que não manda essa marca fica de fora.
  const linhas = base === 'eventos'
    ? await banco.$queryRaw<Linha[]>`
        SELECT floor(e."xMeters" / ${c})::int AS i, floor(e."zMeters" / ${c})::int AS k, count(*)::int AS valor, bool_or(d.simulated) AS simulado
        FROM "DetectionEvent" e JOIN "Device" d ON d.id = e."deviceId"
        WHERE e."capturedAt" >= ${de} AND e."capturedAt" < ${ate} AND e."xMeters" IS NOT NULL AND e."zMeters" IS NOT NULL
          AND e."eventType"::text = ANY(${[...TIPOS_OCORRENCIA]}) ${zona ? Prisma.sql`AND e."zoneId" = ${zona}` : Prisma.empty} ${noTurno(Prisma.sql`e."capturedAt"`, turno)}
        GROUP BY 1, 2`
    : await banco.$queryRaw<Linha[]>`
        SELECT floor(t."xMeters" / ${c})::int AS i, floor(t."zMeters" / ${c})::int AS k,
               count(DISTINCT (t."deviceId", t."trackRef", date_trunc('second', t."capturedAt")))::int AS valor, bool_or(d.simulated) AS simulado
        FROM "TrackSample" t JOIN "Device" d ON d.id = t."deviceId"
        WHERE t."capturedAt" >= ${de} AND t."capturedAt" < ${ate} ${base === 'risco' ? Prisma.sql`AND t.risk` : Prisma.empty}
          ${zona ? Prisma.sql`AND t."zoneId" = ${zona}` : Prisma.empty} ${noTurno(Prisma.sql`t."capturedAt"`, turno)}
        GROUP BY 1, 2`;
  const colunas = Math.ceil(area.widthM / c);
  const fileiras = Math.ceil(area.lengthM / c);
  // Ponto exatamente na borda externa (x = largura) cai na última célula, não fora do piso.
  const celulas = new Map<string, { i: number; k: number; valor: number }>();
  for (const l of linhas) {
    const i = Math.min(Math.max(l.i, 0), colunas - 1);
    const k = Math.min(Math.max(l.k, 0), fileiras - 1);
    const atual = celulas.get(`${i},${k}`);
    if (atual) atual.valor += l.valor;
    else celulas.set(`${i},${k}`, { i, k, valor: l.valor });
  }
  const lista = [...celulas.values()].sort((a, b) => a.k - b.k || a.i - b.i);
  return {
    base, celulaM: c, de: de.toISOString(), ate: ate.toISOString(), piso: { widthM: area.widthM, lengthM: area.lengthM },
    celulas: lista, total: lista.reduce((s, l) => s + l.valor, 0), maximo: Math.max(0, ...lista.map((l) => l.valor)),
    simulado: linhas.some((l) => l.simulado),
    alemDaRetencao: base !== 'eventos' && de.getTime() < Date.now() - RETENCAO_RASTROS_MS,
  };
}

export function rotasGemeo(banco: Banco) {
  const r = Router();

  r.get('/gemeo', async (_req, res) => {
    const agora = Date.now();
    const [planta, candidatos, rastros, simulados] = await Promise.all([
      lerPlanta(banco),
      banco.detectionEvent.findMany({
        where: { eventType: { in: ['PPE_MISSING', 'ZONE_INTRUSION'] }, capturedAt: { gte: new Date(agora - JANELA_ABERTOS_MS) } },
        include: INCLUIR_RESUMO, orderBy: { capturedAt: 'desc' }, take: 200,
      }),
      banco.trackSample.findMany({ where: { capturedAt: { gte: new Date(agora - 10_000) } }, orderBy: { capturedAt: 'asc' }, include: { device: { select: { simulated: true } } } }),
      banco.device.count({ where: { simulated: true, active: true } }),
    ]);
    const resolvidos = new Set((await banco.detectionEvent.findMany({
      where: { eventType: 'EVENT_RESOLVED', relatedEventId: { in: candidatos.map((e) => e.eventId) } }, select: { relatedEventId: true },
    })).map((e) => e.relatedEventId));
    const gemeo: Gemeo = {
      planta,
      abertos: candidatos.filter((e) => !resolvidos.has(e.eventId)).map(resumoEvento),
      rastros: Object.values(rastros.reduce<Record<string, LoteRastroPortal>>((porDispositivo, t) => {
        (porDispositivo[t.deviceId] ??= { deviceId: t.deviceId, simulado: t.device.simulated, amostras: [] }).amostras.push(amostra(t));
        return porDispositivo;
      }, {})),
      simulado: simulados > 0,
    };
    res.json(gemeo);
  });

  r.get('/calor', async (req, res) => {
    const f = validar(FiltroCalor, req.query);
    res.json(await calcularCalor(banco, { ...f, ...lerPeriodo(req.query, 24) }));
  });

  // Replay reconstrói trajetórias: mesmo sem identidade, fica com quem trata ocorrências, e cada abertura é auditada.
  r.get('/replay', exigirPapel(...PAPEIS_TRATATIVA), async (req, res) => {
    const f = validar(FiltroReplay, req.query);
    const de = new Date(f.de);
    const ate = new Date(f.ate);
    if (de >= ate) throw new ErroHttp(400, 'PERIOD_INVALID', 'O início precisa ser anterior ao fim.');
    if (ate.getTime() - de.getTime() > DURACAO_MAX_REPLAY_MIN * MIN) throw new ErroHttp(400, 'PERIOD_INVALID', `Intervalo máximo de ${DURACAO_MAX_REPLAY_MIN} minutos.`);
    const [amostras, eventos, simulados] = await Promise.all([
      banco.trackSample.findMany({ where: { capturedAt: { gte: de, lt: ate } }, orderBy: [{ trackRef: 'asc' }, { capturedAt: 'asc' }], take: 50_000 }),
      banco.detectionEvent.findMany({ where: { capturedAt: { gte: de, lt: ate } }, include: INCLUIR_RESUMO, orderBy: { capturedAt: 'asc' }, take: 500 }),
      banco.device.count({ where: { simulated: true, tracks: { some: { capturedAt: { gte: de, lt: ate } } } } }),
    ]);
    const trilhas = new Map<string, TrilhaReplay>();
    for (const a of amostras) {
      const chave = `${a.deviceId}|${a.trackRef}`;
      let t = trilhas.get(chave);
      if (!t) trilhas.set(chave, (t = { trackRef: a.trackRef, pontos: [] }));
      t.pontos.push([a.capturedAt.getTime() - de.getTime(), a.xMeters, a.zMeters, CODIGO_ESTADO[a.helmet], CODIGO_ESTADO[a.vest]]);
    }
    await auditar(banco, req.usuario!.id, 'REPLAY_VIEW', 'TrackSample', null, { de: f.de, ate: f.ate, trilhas: trilhas.size });
    const replay: Replay = { de: de.toISOString(), ate: ate.toISOString(), trilhas: [...trilhas.values()], eventos: eventos.map(resumoEvento), simulado: simulados > 0 };
    res.json(replay);
  });

  return r;
}

/** Apaga posições fora da retenção. Eventos e agregados não são tocados. */
export async function aplicarRetencao(banco: Banco, agora = Date.now()) {
  const { count } = await banco.trackSample.deleteMany({ where: { capturedAt: { lt: new Date(agora - RETENCAO_RASTROS_MS) } } });
  return count;
}
