import { FUSO_SITE, Periodo, TIPOS_OCORRENCIA, type Indicadores } from '@sst/contracts';
import { Router } from 'express';
import type { Banco } from '../banco.ts';
import { ErroHttp } from '../erros.ts';
import { Prisma } from '../gerado/prisma/client.ts';
import { validar } from '../validar.ts';

const HORA = 3_600_000;
const FUSO = FUSO_SITE;
const PERIODO_MAXIMO = 92 * 24 * HORA;

export function lerPeriodo(query: unknown, padraoHoras = 24) {
  const p = validar(Periodo, query);
  const ate = p.ate ? new Date(p.ate) : new Date();
  const de = p.de ? new Date(p.de) : new Date(ate.getTime() - padraoHoras * HORA);
  if (de >= ate) throw new ErroHttp(400, 'PERIOD_INVALID', 'O início precisa ser anterior ao fim.');
  if (ate.getTime() - de.getTime() > PERIODO_MAXIMO) throw new ErroHttp(400, 'PERIOD_INVALID', 'Período máximo de 92 dias.');
  return { de, ate };
}

/** A versão da zona que valia na janela (`o`) exigia algum EPI. */
const EXIGIA_EPI = Prisma.sql`EXISTS (
  SELECT 1 FROM "ZoneEpiRule" r WHERE r."zoneId" = o."zoneId" AND r.version = o."zoneVersion" AND r.required)`;

const razao = (a: number, b: number) => (b > 0 ? a / b : null);
function mediana(v: number[]) {
  if (!v.length) return null;
  const o = [...v].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m]! : (o[m - 1]! + o[m]!) / 2;
}

/**
 * Indicadores do TCC (3.6.7). Nenhum deles mede acidente evitado: são contagens de eventos observados
 * e proporções de amostras, sempre com o tamanho da amostra junto.
 */
export async function calcularIndicadores(banco: Banco, de: Date, ate: Date): Promise<Indicadores> {
  const noPeriodo = { gte: de, lt: ate };
  const granularidade = ate.getTime() - de.getTime() <= 72 * HORA ? 'hora' : 'dia';

  const [porTipo, porZona, zonas, [horas], incidentes, serieEventos, serieAmostras, simulados, ocorrenciasZona] = await Promise.all([
    banco.detectionEvent.groupBy({ by: ['eventType'], where: { capturedAt: noPeriodo, eventType: { in: [...TIPOS_OCORRENCIA] } }, _count: true }),
    // A taxa de conformidade só existe onde a versão da zona exigia EPI. Zona de risco sem EPI exigido também gera amostra,
    // para o tempo em risco (D-72), e fica fora deste denominador.
    banco.$queryRaw<{ zoneId: string; total: number; conformes: number; indeterminadas: number }[]>`
      SELECT "zoneId", sum("totalSamples")::int AS total, sum("compliantSamples")::int AS conformes, sum("unknownSamples")::int AS indeterminadas
      FROM "ObservationAggregate" o WHERE "periodStart" >= ${de} AND "periodStart" < ${ate} AND ${EXIGIA_EPI}
      GROUP BY 1`,
    banco.zone.findMany({ select: { id: true, name: true }, orderBy: { id: 'asc' } }),
    // Horas com observação registrada: janelas distintas por dispositivo, somadas uma vez só.
    banco.$queryRaw<{ segundos: number }[]>`
      SELECT coalesce(sum(s), 0)::float AS segundos FROM (
        SELECT DISTINCT "deviceId", "periodStart", "periodSeconds" AS s FROM "ObservationAggregate"
        WHERE "periodStart" >= ${de} AND "periodStart" < ${ate}) j`,
    banco.incident.findMany({ where: { openedAt: noPeriodo }, select: { openedAt: true, closedAt: true, firstEvent: { select: { capturedAt: true } } } }),
    banco.$queryRaw<{ inicio: Date; n: number }[]>`
      SELECT date_trunc(${granularidade === 'hora' ? 'hour' : 'day'}, "capturedAt", ${FUSO}) AS inicio, count(*)::int AS n
      FROM "DetectionEvent"
      WHERE "capturedAt" >= ${de} AND "capturedAt" < ${ate} AND "eventType"::text = ANY(${[...TIPOS_OCORRENCIA]})
      GROUP BY 1`,
    banco.$queryRaw<{ inicio: Date; total: number; conformes: number; indeterminadas: number }[]>`
      SELECT date_trunc(${granularidade === 'hora' ? 'hour' : 'day'}, "periodStart", ${FUSO}) AS inicio,
        sum("totalSamples")::int AS total, sum("compliantSamples")::int AS conformes, sum("unknownSamples")::int AS indeterminadas
      FROM "ObservationAggregate" o WHERE "periodStart" >= ${de} AND "periodStart" < ${ate} AND ${EXIGIA_EPI}
      GROUP BY 1`,
    banco.device.count({
      where: { simulated: true, OR: [{ events: { some: { capturedAt: noPeriodo } } }, { observations: { some: { periodStart: noPeriodo } } }] },
    }),
    banco.detectionEvent.groupBy({ by: ['zoneId'], where: { capturedAt: noPeriodo, eventType: { in: [...TIPOS_OCORRENCIA] } }, _count: true }),
  ]);

  const ocorrencias = porTipo.reduce((s, t) => s + t._count, 0);
  const amostras = porZona.reduce((s, z) => s + z.total, 0);
  const conformes = porZona.reduce((s, z) => s + z.conformes, 0);
  const indeterminadas = porZona.reduce((s, z) => s + z.indeterminadas, 0);
  const horasObservadas = horas!.segundos / 3600;

  const minutos = (a: Date, b: Date) => (a.getTime() - b.getTime()) / 60_000;
  const encerrados = incidentes.filter((i) => i.closedAt);

  // Série contínua: baldes vazios aparecem com zero ocorrências e TC indefinida.
  const baldes = new Map<number, Indicadores['serie'][number]>();
  for (const e of serieEventos) baldes.set(e.inicio.getTime(), { inicio: e.inicio.toISOString(), ocorrencias: e.n, tc: null });
  for (const a of serieAmostras) {
    const b = baldes.get(a.inicio.getTime()) ?? { inicio: a.inicio.toISOString(), ocorrencias: 0, tc: null };
    b.tc = razao(a.conformes, a.total - a.indeterminadas);
    baldes.set(a.inicio.getTime(), b);
  }

  return {
    periodo: { de: de.toISOString(), ate: ate.toISOString() },
    simulado: simulados > 0,
    distribuicao: TIPOS_OCORRENCIA.map((tipo) => {
      const n = porTipo.find((t) => t.eventType === tipo)?._count ?? 0;
      return { tipo, n, pct: razao(n, ocorrencias) };
    }),
    ocorrencias,
    conformidade: {
      amostras, conformes, indeterminadas,
      tc: razao(conformes, amostras - indeterminadas),
      taxaIndeterminacao: razao(indeterminadas, amostras),
      porZona: zonas.map((z) => {
        const s = porZona.find((p) => p.zoneId === z.id);
        const t = s?.total ?? 0, c = s?.conformes ?? 0, u = s?.indeterminadas ?? 0;
        return { zoneId: z.id, nome: z.name, amostras: t, conformes: c, indeterminadas: u, tc: razao(c, t - u), ocorrencias: ocorrenciasZona.find((o) => o.zoneId === z.id)?._count ?? 0 };
      }),
    },
    horasObservadas,
    ocorrenciasPorHora: razao(ocorrencias, horasObservadas),
    resposta: {
      incidentes: incidentes.length,
      medianaAberturaMin: mediana(incidentes.map((i) => minutos(i.openedAt, i.firstEvent.capturedAt))),
      encerrados: encerrados.length,
      medianaEncerramentoMin: mediana(encerrados.map((i) => minutos(i.closedAt!, i.firstEvent.capturedAt))),
    },
    granularidade,
    serie: [...baldes.values()].sort((a, b) => a.inicio.localeCompare(b.inicio)),
  };
}

export function rotasIndicadores(banco: Banco) {
  const r = Router();
  r.get('/indicadores', async (req, res) => {
    const { de, ate } = lerPeriodo(req.query);
    res.json(await calcularIndicadores(banco, de, ate));
  });
  return r;
}
