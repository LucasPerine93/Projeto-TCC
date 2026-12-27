import {
  diaDeOperacao, FiltroPainel, horaLocal, inicioDoDia, MINIMO_DIAS_MEDIA, MINIMO_OBSERVADO, PAPEIS_TRATATIVA, somarDias,
  turnoDaHora, type MedidaRisco, type Painel, type TempoEmRisco, type TratativaPainel,
} from '@sst/contracts';
import { Router } from 'express';
import type { Banco } from '../banco.ts';
import { validar } from '../validar.ts';
import { valorAjuste, valorFixo } from './ajustes.ts';
import { lerCasos, lerRegistros, type FiltroLeitura } from './casos.ts';
import { calcularCalor } from './gemeo.ts';
import { iso } from './projecao.ts';
import { calcularTempoEmRisco } from './risco.ts';

const CASOS_NA_TELA = 8;
const TRATATIVAS_NA_TELA = 5;
const DIAS_DA_MEDIA = 30;

const razao = (a: number | null, b: number | null) => (a !== null && b ? a / b : null);
/** Os dois lados precisam ter visto quase o mesmo tempo. Zero de um lado também não compara. */
export const comparaveis = (a: number, b: number) => a > 0 && b > 0 && Math.min(a, b) / Math.max(a, b) >= MINIMO_OBSERVADO;

type Lado = { tipo: Painel['comparacao']['tipo']; de: Date | null; ate: Date | null; dias: number; valida: boolean; riscoS: number | null; semVerificacao: number | null; ocorrencias: number | null; porHora: Map<number, number>; porZona: Map<string, number> };

/** Soma por hora do dia, juntando os dias pedidos. Hora sem dado em todos eles fica fora: nunca vira zero. */
function somarHoras(porHora: TempoEmRisco['porHora'], entra: (dia: string) => boolean = () => true) {
  const m = new Map<number, number>();
  for (const h of porHora) if (h.riscoS !== null && entra(h.dia)) m.set(h.hora, (m.get(h.hora) ?? 0) + h.riscoS);
  return m;
}

/** Mesmo trecho do dia, `dias` dias antes: o corte é no mesmo horário. */
async function ladoDeslocado(banco: Banco, tipo: Lado['tipo'], de: Date, ate: Date, dias: number, atual: MedidaRisco, filtro: FiltroLeitura, nDias: number): Promise<Lado> {
  const mover = (t: Date) => {
    const inicio = inicioDoDia(horaLocal(t).dia);
    return new Date(inicioDoDia(somarDias(horaLocal(t).dia, -dias)) + (t.getTime() - inicio));
  };
  const [a, b] = [mover(de), mover(ate)];
  const [t, registros] = await Promise.all([calcularTempoEmRisco(banco, a, b, filtro), lerRegistros(banco, a, b, filtro.zona)]);
  const valida = comparaveis(atual.observadoS, t.total.observadoS);
  return {
    tipo, de: a, ate: b, dias: nDias, valida, riscoS: t.total.riscoS, semVerificacao: razao(t.total.semVerificacaoS, t.total.pessoasS),
    ocorrencias: registros.filter((r) => r.capturedAt >= a && r.capturedAt < b && (!filtro.turno || turnoDaHora(horaLocal(r.capturedAt).hora) === filtro.turno)).length,
    porHora: somarHoras(t.porHora), porZona: new Map(t.porZona.flatMap((z) => (z.riscoS === null ? [] : [[z.zoneId, z.riscoS]]))),
  };
}

/** Média dos dias úteis dos 30 dias anteriores, até o mesmo horário. Dia com menos de 80% do tempo observado fica de fora. */
async function ladoMedia(banco: Banco, dia: string, corteMs: number | null, atual: MedidaRisco, filtro: FiltroLeitura): Promise<Lado> {
  const dias = Array.from({ length: DIAS_DA_MEDIA }, (_, i) => somarDias(dia, i - DIAS_DA_MEDIA)).filter(diaDeOperacao);
  const [de, ate] = [new Date(inicioDoDia(somarDias(dia, -DIAS_DA_MEDIA))), new Date(inicioDoDia(dia))];
  const [t, registros] = await Promise.all([calcularTempoEmRisco(banco, de, ate, { ...filtro, corteMs }), lerRegistros(banco, de, ate, filtro.zona)]);
  const usados = new Set(t.porDia.filter((d) => dias.includes(d.dia) && comparaveis(atual.observadoS, d.observadoS)).map((d) => d.dia));
  const doDia = t.porDia.filter((d) => usados.has(d.dia));
  const soma = (campo: 'riscoS' | 'semVerificacaoS' | 'pessoasS') => doDia.reduce((s, d) => s + (d[campo] ?? 0), 0);
  const n = usados.size;
  const valida = n >= MINIMO_DIAS_MEDIA;
  const ocorrencias = registros.filter((r) => {
    const l = horaLocal(r.capturedAt);
    return usados.has(l.dia) && (corteMs === null || r.capturedAt.getTime() - inicioDoDia(l.dia) < corteMs) && (!filtro.turno || turnoDaHora(l.hora) === filtro.turno);
  }).length;
  // Por zona, os mesmos dias: uma conta por zona, já que o total por zona não vem separado por dia.
  const mediaZona = async (zona: string) => {
    const z = await calcularTempoEmRisco(banco, de, ate, { ...filtro, zona, corteMs });
    return z.porDia.reduce((s, d) => s + (usados.has(d.dia) ? (d.riscoS ?? 0) : 0), 0) / n;
  };
  const porZona = valida ? new Map(await Promise.all(t.porZona.map(async (z) => [z.zoneId, await mediaZona(z.zoneId)] as const))) : new Map<string, number>();
  return {
    tipo: 'media30', de: null, ate: null, dias: n, valida, riscoS: valida ? soma('riscoS') / n : null, semVerificacao: valida ? razao(soma('semVerificacaoS'), soma('pessoasS')) : null,
    ocorrencias: valida ? ocorrencias / n : null, porHora: new Map([...somarHoras(t.porHora, (d) => usados.has(d))].map(([h, s]) => [h, s / n])), porZona,
  };
}

export async function calcularPainel(banco: Banco, f: ReturnType<typeof FiltroPainel.parse>, trata: boolean, agora = new Date()): Promise<Painel> {
  const hoje = horaLocal(agora).dia;
  const filtro: FiltroLeitura = { zona: f.zona, turno: f.turno };
  const dias = { hoje: 1, ontem: 1, '7d': 7, '30d': 30 }[f.periodo];
  const ultimoDia = f.periodo === 'ontem' ? somarDias(hoje, -1) : hoje;
  const de = new Date(inicioDoDia(somarDias(ultimoDia, 1 - dias)));
  const ate = f.periodo === 'ontem' ? new Date(inicioDoDia(hoje)) : agora;

  const [t, { casos, ocorrencias }, mapa, meta, aviso, abertas] = await Promise.all([
    calcularTempoEmRisco(banco, de, ate, filtro),
    lerCasos(banco, de, ate, filtro),
    // As posições só ficam 24 h: fora de "hoje" o mapa usa o lugar das ocorrências, e a tela troca o título.
    calcularCalor(banco, { base: f.periodo === 'hoje' ? 'risco' : 'eventos', de, ate, ...filtro }),
    dias === 1 && !f.zona && !f.turno ? valorAjuste(banco, 'metaRiscoMin', ultimoDia) : null,
    valorFixo(banco, 'verificacaoBaixaPct'),
    trata ? banco.incident.findMany({
      where: { status: { not: 'CLOSED' }, ...(f.zona && { firstEvent: { zoneId: f.zona } }) },
      include: {
        assignedTo: { select: { id: true, name: true, role: true } }, firstEvent: { select: { zone: { select: { id: true, name: true } } } },
        actions: { where: { status: 'PENDING' }, orderBy: { createdAt: 'asc' }, take: 1, select: { description: true } },
      },
      orderBy: [{ dueAt: { sort: 'asc', nulls: 'last' } }, { openedAt: 'asc' }],
    }) : null,
  ]);
  const antes = dias > 1 ? await ladoDeslocado(banco, 'periodo-anterior', de, ate, f.periodo === '7d' ? 7 : 35, t.total, filtro, dias)
    : f.comparar === 'media30' ? await ladoMedia(banco, ultimoDia, f.periodo === 'hoje' ? agora.getTime() - de.getTime() : null, t.total, filtro)
    : await ladoDeslocado(banco, f.comparar, de, ate, f.comparar === 'semana' ? 7 : 1, t.total, filtro, 1);
  const seValida = <T,>(v: T) => (antes.valida ? v : null);

  const horas = somarHoras(t.porHora);
  const metaS = meta === null ? null : meta * 60;
  const parcela = razao(t.total.semVerificacaoS, t.total.pessoasS);
  const zonas = t.porZona.map((z) => ({ ...z, parcela: razao(z.semVerificacaoS, z.pessoasS) }));
  const pior = zonas.reduce<{ nome: string; parcela: number } | null>((p, z) => (z.parcela !== null && z.parcela > (p?.parcela ?? 0) ? { nome: z.nome, parcela: z.parcela } : p), null);
  const paraRevisar = casos.filter((c) => c.situacao === 'REVISAR');
  const tratativas = abertas?.map((i): TratativaPainel => ({
    id: i.id, title: i.title, acao: i.actions[0]?.description ?? null, zona: i.firstEvent.zone, responsavel: i.assignedTo, dueAt: iso(i.dueAt), vencida: i.dueAt !== null && i.dueAt < agora,
  }));

  return {
    agora: agora.toISOString(), periodo: { tipo: f.periodo, de: de.toISOString(), ate: ate.toISOString(), dias },
    comparacao: { tipo: antes.tipo, de: iso(antes.de), ate: iso(antes.ate), dias: antes.dias, valida: antes.valida },
    simulado: t.simulado || casos.some((c) => c.simulado), observadoS: t.total.observadoS,
    risco: { valor: t.total.riscoS, antes: seValida(antes.riscoS), metaS, acimaDaMeta: metaS !== null && (t.total.riscoS ?? 0) > metaS },
    ocorrencias: { valor: ocorrencias.length, antes: seValida(antes.ocorrencias), casos: casos.length },
    semVerificacao: { valor: parcela, antes: seValida(antes.semVerificacao), avisoAcimaDe: aviso / 100, aviso: parcela !== null && parcela > aviso / 100, piorZona: pior },
    casos: {
      paraRevisar: paraRevisar.length, total: casos.length,
      porZona: zonas.map((z) => ({ zoneId: z.zoneId, nome: z.nome, n: paraRevisar.filter((c) => c.zone?.id === z.zoneId).length })).filter((z) => z.n > 0).sort((a, b) => b.n - a.n),
      itens: paraRevisar.slice(0, CASOS_NA_TELA),
    },
    tratativas: tratativas ? { abertas: tratativas.length, vencidas: tratativas.filter((i) => i.vencida).length, itens: tratativas.slice(0, TRATATIVAS_NA_TELA) } : null,
    mapa,
    porHora: Array.from({ length: 24 }, (_, hora) => ({ hora, riscoS: horas.get(hora) ?? null, antesS: antes.valida ? (antes.porHora.get(hora) ?? null) : null }))
      .filter((h) => h.riscoS !== null || h.antesS !== null),
    porTurno: t.porTurno.map(({ turno, riscoS }) => ({ turno, riscoS })),
    porZona: zonas.map((z) => ({
      zoneId: z.zoneId, nome: z.nome, risco: { valor: z.riscoS, antes: seValida(antes.porZona.get(z.zoneId) ?? null) },
      ocorrencias: ocorrencias.filter((o) => o.zoneId === z.zoneId).length, semVerificacao: z.parcela,
    })),
  };
}

export function rotasPainel(banco: Banco) {
  const r = Router();
  r.get('/painel', async (req, res) => {
    res.json(await calcularPainel(banco, validar(FiltroPainel, req.query), PAPEIS_TRATATIVA.includes(req.usuario!.role)));
  });
  return r;
}
