import { FiltroRisco, FUSO_SITE, horaLocal, IDS_TURNO, PARCELAS_RISCO, turnoDaHora, type MedidaRisco, type ParcelaRisco, type TempoEmRisco, type Turno } from '@sst/contracts';
import { Router } from 'express';
import type { Banco } from '../banco.ts';
import { Prisma } from '../gerado/prisma/client.ts';
import { validar } from '../validar.ts';
import { lerPeriodo } from './indicadores.ts';

const HORA = 3_600_000;
type Linha = { dia: string; hora: number; zoneId: string; risco: number; semVerificacao: number; pessoas: number } & Record<ParcelaRisco, number>;
type Observado = { dia: string; hora: number; segundos: number };

function medir(linhas: Linha[], observado: Observado[]): MedidaRisco {
  const observadoS = observado.reduce((s, o) => s + o.segundos, 0);
  if (observadoS === 0) return { observadoS, riscoS: null, parcelas: null, semVerificacaoS: null, pessoasS: null };
  const soma = (campo: 'risco' | 'semVerificacao' | 'pessoas' | ParcelaRisco) => linhas.reduce((s, l) => s + l[campo], 0);
  return {
    observadoS, riscoS: soma('risco'),
    parcelas: Object.fromEntries(PARCELAS_RISCO.map((p) => [p, soma(p)])) as Record<ParcelaRisco, number>,
    semVerificacaoS: soma('semVerificacao'), pessoasS: soma('pessoas'),
  };
}

/**
 * Tempo em risco (D-72). Cada amostra vale uma pessoa por um segundo, já classificada pela placa com a versão da zona que
 * valia na hora: editar a zona depois não muda o passado. Janelas anteriores à D-72 têm contador nulo e contam como "sem dado".
 */
export async function calcularTempoEmRisco(banco: Banco, de: Date, ate: Date, filtro: { zona?: string | undefined; turno?: Turno | undefined; corteMs?: number | null } = {}): Promise<TempoEmRisco> {
  // `corteMs`: de cada dia, só o que vem antes desse tanto depois da meia-noite. É o que deixa a média comparável com um dia em andamento.
  const corte = filtro.corteMs != null ? Prisma.sql`AND ("periodStart" AT TIME ZONE ${FUSO_SITE})::time < (${filtro.corteMs / 1000} * interval '1 second')::time` : Prisma.empty;
  const onde = Prisma.sql`"periodStart" >= ${de} AND "periodStart" < ${ate} AND "riskSamples" IS NOT NULL ${filtro.zona ? Prisma.sql`AND "zoneId" = ${filtro.zona}` : Prisma.empty} ${corte}`;
  const dia = Prisma.sql`to_char("periodStart" AT TIME ZONE ${FUSO_SITE}, 'YYYY-MM-DD')`;
  const hora = Prisma.sql`extract(hour FROM "periodStart" AT TIME ZONE ${FUSO_SITE})::int`;
  const [linhasTodas, observadoTodo, observadoZonaTodo, zonas, simulados] = await Promise.all([
    banco.$queryRaw<Linha[]>`
      SELECT ${dia} AS dia, ${hora} AS hora, "zoneId", sum("riskSamples")::int AS risco, sum("unverifiedSamples")::int AS "semVerificacao",
        sum("presenceSamples")::int AS pessoas, ${Prisma.join(PARCELAS_RISCO.map((p) => Prisma.raw(`sum("${p}")::int AS "${p}"`)))}
      FROM "ObservationAggregate" WHERE ${onde} GROUP BY 1, 2, 3`,
    // Tempo observado: cada minuto da placa uma vez só, não uma vez por zona.
    banco.$queryRaw<Observado[]>`
      SELECT ${dia} AS dia, ${hora} AS hora, sum("periodSeconds")::int AS segundos
      FROM (SELECT DISTINCT "deviceId", "periodStart", "periodSeconds" FROM "ObservationAggregate" WHERE ${onde}) j GROUP BY 1, 2`,
    // E por zona: uma zona criada no meio do período só foi observada dali em diante.
    banco.$queryRaw<(Observado & { zoneId: string })[]>`
      SELECT "zoneId", ${dia} AS dia, ${hora} AS hora, sum("periodSeconds")::int AS segundos
      FROM (SELECT DISTINCT "deviceId", "zoneId", "periodStart", "periodSeconds" FROM "ObservationAggregate" WHERE ${onde}) j GROUP BY 1, 2, 3`,
    banco.zone.findMany({ where: filtro.zona ? { id: filtro.zona } : {}, select: { id: true, name: true }, orderBy: { id: 'asc' } }),
    banco.device.count({ where: { simulated: true, observations: { some: { periodStart: { gte: de, lt: ate } } } } }),
  ]);
  const noTurno = (l: { hora: number }) => !filtro.turno || turnoDaHora(l.hora) === filtro.turno;
  const linhas = linhasTodas.filter(noTurno);
  const observado = observadoTodo.filter(noTurno);

  // Todas as horas locais do período, mesmo as que não têm nenhuma linha.
  const horas = new Map<string, { dia: string; hora: number }>();
  for (let t = Math.floor(de.getTime() / HORA) * HORA; t < ate.getTime(); t += HORA) {
    const h = horaLocal(t);
    if (noTurno(h)) horas.set(`${h.dia} ${h.hora}`, { dia: h.dia, hora: h.hora });
  }
  const agrupar = <T,>(itens: T[], chave: (i: T) => string) => {
    const m = new Map<string, T[]>();
    for (const i of itens) (m.get(chave(i)) ?? m.set(chave(i), []).get(chave(i))!).push(i);
    return (k: string) => m.get(k) ?? [];
  };
  const chaveHora = (l: { dia: string; hora: number }) => `${l.dia} ${l.hora}`;
  const [linhasHora, obsHora] = [agrupar(linhas, chaveHora), agrupar(observado, chaveHora)];
  const [linhasDia, obsDia] = [agrupar(linhas, (l) => l.dia), agrupar(observado, (l) => l.dia)];

  return {
    periodo: { de: de.toISOString(), ate: ate.toISOString() }, fuso: FUSO_SITE, simulado: simulados > 0,
    total: medir(linhas, observado),
    porZona: zonas.map((z) => ({
      zoneId: z.id, nome: z.name, ...medir(linhas.filter((l) => l.zoneId === z.id), observadoZonaTodo.filter((o) => noTurno(o) && o.zoneId === z.id)),
    })),
    porTurno: IDS_TURNO.filter((t) => !filtro.turno || t === filtro.turno).map((turno) => ({
      turno, ...medir(linhas.filter((l) => turnoDaHora(l.hora) === turno), observado.filter((o) => turnoDaHora(o.hora) === turno)),
    })),
    porDia: [...new Set([...horas.values()].map((h) => h.dia))].map((d) => ({ dia: d, ...medir(linhasDia(d), obsDia(d)) })),
    porHora: [...horas.values()].map((h) => ({ ...h, ...medir(linhasHora(chaveHora(h)), obsHora(chaveHora(h))) })),
  };
}

export function rotasRisco(banco: Banco) {
  const r = Router();
  r.get('/tempo-em-risco', async (req, res) => {
    const { zona, turno } = validar(FiltroRisco, req.query);
    const { de, ate } = lerPeriodo(req.query);
    res.json(await calcularTempoEmRisco(banco, de, ate, { zona, turno }));
  });
  return r;
}
