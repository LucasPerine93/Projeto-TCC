import {
  diaDeOperacao, DIAS_ANTES_DEPOIS, DIAS_HISTORICO_ZONA, FiltroAnalise, FiltroHistoricoZona, horaLocal, inicioDoDia, intervaloDaAnalise, MINIMO_ANTES_DEPOIS, MINIMO_DIA_COMPLETO,
  PAPEIS_TRATATIVA, PARCELAS_RISCO, segundosNormais, somarDias, turnoDaHora, ultimosDiasUteis,
  type AcaoEncerrada, type Analise, type DiaAnalise, type DiaMedido, type HistoricoZona, type LadoDaAcao, type MudancaDepoisDaAcao, type ParcelaRisco, type TempoEmRisco, type Turno,
} from '@sst/contracts';
import { Router } from 'express';
import type { Banco } from '../banco.ts';
import { ErroHttp } from '../erros.ts';
import { validar } from '../validar.ts';
import { valorAjuste, valorFixo, valorPorDia } from './ajustes.ts';
import { lerRegistros, type Registro } from './casos.ts';
import { razao } from './painel.ts';
import { calcularTempoEmRisco } from './risco.ts';

/**
 * Tempo em risco de cada dia e se o dia foi visto o bastante. O tempo observado conta só as horas dos turnos (ou do turno
 * filtrado): a placa fica ligada 24 h, e uma parada de 6 h no meio do trabalho sumiria no meio da madrugada vazia.
 */
export function medirDias(t: TempoEmRisco, turno?: Turno): Map<string, DiaMedido> {
  const observado = new Map<string, number>();
  for (const h of t.porHora) if (turno || turnoDaHora(h.hora) !== 'fora') observado.set(h.dia, (observado.get(h.dia) ?? 0) + h.observadoS);
  return new Map(t.porDia.map((d) => [d.dia, { dia: d.dia, valor: d.riscoS, completo: (observado.get(d.dia) ?? 0) / segundosNormais(turno) >= MINIMO_DIA_COMPLETO }]));
}

export async function acoesEncerradas(banco: Banco, de: Date, ate: Date, zona?: string): Promise<AcaoEncerrada[]> {
  const acoes = await banco.correctiveAction.findMany({
    where: { status: 'DONE', completedAt: { gte: de, lt: ate }, ...(zona && { incident: { firstEvent: { zoneId: zona } } }) },
    select: { id: true, incidentId: true, description: true, createdAt: true, completedAt: true, incident: { select: { firstEvent: { select: { zone: { select: { id: true, name: true } } } } } } },
    orderBy: { completedAt: 'asc' },
  });
  return acoes.map((a) => ({
    id: a.id, incidentId: a.incidentId, descricao: a.description, zona: a.incident.firstEvent.zone,
    criadaEm: a.createdAt.toISOString(), em: a.completedAt!.toISOString(), dia: horaLocal(a.completedAt!).dia,
  }));
}

export async function historicoDaZona(banco: Banco, zona: string, trata: boolean, agora = new Date()): Promise<HistoricoZona> {
  const z = await banco.zone.findUnique({ where: { id: zona }, select: { id: true, name: true } });
  if (!z) throw new ErroHttp(404, 'NOT_FOUND');
  const uteis = ultimosDiasUteis(horaLocal(agora).dia, DIAS_HISTORICO_ZONA);
  const de = new Date(inicioDoDia(uteis[0]!));
  const [t, acoes, montado] = await Promise.all([calcularTempoEmRisco(banco, de, agora, { zona }), trata ? acoesEncerradas(banco, de, agora, zona) : null, cenarioMontado(banco)]);
  const dias = medirDias(t);
  return { zona: z, dias: uteis.map((d) => dias.get(d)!), acoes, montado };
}

const cenarioMontado = async (banco: Banco) => (await banco.site.count({ where: { staged: true } })) > 0;
const chave = (dia: string, hora: number) => `${dia} ${hora}`;

/** O que faltava em uma ocorrência, com a mesma divisão do tempo em risco e a regra da versão da zona na hora. */
function parcelaDaOcorrencia(o: Registro, exigidos: readonly string[]): ParcelaRisco {
  const estados = { HELMET: o.helmet, VEST: o.vest };
  const falta = (e: keyof typeof estados) => exigidos.includes(e) && estados[e] === 'NOT_DETECTED';
  if (falta('HELMET') && falta('VEST')) return 'withoutBoth';
  if (falta('HELMET')) return 'withoutHelmet';
  if (falta('VEST')) return 'withoutVest';
  return exigidos.some((e) => estados[e as keyof typeof estados] === 'UNKNOWN') ? 'unverifiedInRiskZone' : 'fullPpeInRiskZone';
}

/** `intervalo` livre serve ao PDF do período, que usa a mesma conta da tela em qualquer faixa de datas. */
export async function calcularAnalise(
  banco: Banco, f: ReturnType<typeof FiltroAnalise.parse>, trata: boolean, agora = new Date(), intervalo: { de: Date; ate: Date; dias: number } = intervaloDaAnalise(f.periodo, agora),
): Promise<Analise> {
  const { zona, turno, medir } = f;
  const { de, ate, dias: nDias } = intervalo;
  const noTurno = (hora: number) => !turno || turnoDaHora(hora) === turno;

  /** Valor de cada dia, do prédio inteiro ou de uma zona, na medida escolhida. */
  async function porDia(desde: Date, z?: string) {
    const [t, registros] = await Promise.all([calcularTempoEmRisco(banco, desde, ate, { zona: z, turno }), medir === 'ocorrencias' ? lerRegistros(banco, desde, ate, z) : []]);
    const ocorrencias = registros.map((r) => ({ ...r, ...horaLocal(r.capturedAt) })).filter((r) => r.capturedAt >= desde && r.capturedAt < ate && noTurno(r.hora));
    const dias = medirDias(t, turno);
    if (medir === 'ocorrencias') {
      const n = new Map<string, number>();
      for (const o of ocorrencias) n.set(o.dia, (n.get(o.dia) ?? 0) + 1);
      // Sem observação e sem ocorrência continua "sem dado", não zero.
      for (const d of dias.values()) d.valor = n.get(d.dia) ?? (d.valor === null ? null : 0);
    }
    return { t, dias, ocorrencias };
  }

  const [{ t, dias, ocorrencias }, encerradas, aviso, metaAtual, montado, versoes] = await Promise.all([
    porDia(de, zona), trata ? acoesEncerradas(banco, de, ate, zona) : null, valorFixo(banco, 'verificacaoBaixaPct'), valorAjuste(banco, 'metaRiscoMin'), cenarioMontado(banco),
    medir === 'ocorrencias' ? banco.zoneVersion.findMany({ select: { zoneId: true, version: true, rules: { where: { required: true }, select: { epiType: { select: { code: true } } } } } }) : [],
  ]);
  const semOcorrencia = medir === 'ocorrencias' && !ocorrencias.length && !t.total.observadoS;
  const total = medir === 'risco' ? t.total.riscoS : semOcorrencia ? null : ocorrencias.length;
  const porZona = t.porZona.map((z) => {
    const n = ocorrencias.filter((o) => o.zoneId === z.zoneId).length;
    return { id: z.zoneId, nome: z.nome, valor: medir === 'risco' ? z.riscoS : z.observadoS || n ? n : null };
  }).sort((a, b) => (b.valor ?? -1) - (a.valor ?? -1));

  // Por hora: a base da faixa com mais tempo e da tabela de dia da semana.
  const horas = new Map(t.porHora.map((h) => [chave(h.dia, h.hora), { dia: h.dia, hora: h.hora, valor: medir === 'risco' ? h.riscoS : h.observadoS ? 0 : null }]));
  for (const o of ocorrencias) {
    const h = horas.get(chave(o.dia, o.hora))!;
    h.valor = (h.valor ?? 0) + 1;
  }
  const somaHora = Array.from({ length: 24 }, () => 0);
  const semana = new Map<string, { semana: number; hora: number; valor: number | null }>();
  for (const h of horas.values()) {
    somaHora[h.hora]! += h.valor ?? 0;
    const s = new Date(`${h.dia}T12:00:00Z`).getUTCDay();
    const c = semana.get(chave(String(s), h.hora)) ?? { semana: s, hora: h.hora, valor: null };
    if (h.valor !== null) c.valor = (c.valor ?? 0) + h.valor;
    semana.set(chave(String(s), h.hora), c);
  }
  const faixas = somaHora.slice(0, 23).map((v, hora) => ({ hora, valor: v + somaHora[hora + 1]! })).filter((x) => noTurno(x.hora) && noTurno(x.hora + 1));
  // No empate vale a faixa com mais horas dentro do turno: com tudo entre 6h e 7h, é "6h às 8h", não "5h às 7h".
  const emTurno = (x: { hora: number }) => [x.hora, x.hora + 1].filter((h) => turnoDaHora(h) !== 'fora').length;
  const faixa = faixas.reduce((a, b) => (b.valor > a.valor || (b.valor === a.valor && emTurno(b) > emTurno(a)) ? b : a), { hora: 0, valor: 0 });

  // Antes e depois: sete dias úteis de cada lado, sem o dia em que a ação fechou.
  const hoje = horaLocal(agora).dia;
  const janelas = (dia: string) => {
    const depois: string[] = [];
    for (let d = somarDias(dia, 1); d <= hoje && depois.length < DIAS_ANTES_DEPOIS; d = somarDias(d, 1)) if (diaDeOperacao(d)) depois.push(d);
    return { antes: ultimosDiasUteis(somarDias(dia, -1), DIAS_ANTES_DEPOIS), depois };
  };
  const series = new Map<string, Map<string, DiaMedido>>();
  for (const z of new Set(encerradas?.map((a) => a.zona?.id ?? ''))) {
    const primeira = encerradas!.find((a) => (a.zona?.id ?? '') === z)!;
    series.set(z, (await porDia(new Date(inicioDoDia(janelas(primeira.dia).antes[0]!)), z || undefined)).dias);
  }
  const acoes = encerradas?.map((a): MudancaDepoisDaAcao => {
    const serie = series.get(a.zona?.id ?? '')!;
    const lado = (lista: string[]): LadoDaAcao => {
      const bons = lista.flatMap((d) => (serie.get(d)?.completo ? [serie.get(d)!.valor!] : []));
      return { de: lista[0] ?? null, ate: lista.at(-1) ?? null, dias: lista.length, completos: bons.length, media: bons.length ? bons.reduce((s, v) => s + v, 0) / bons.length : null };
    };
    const j = janelas(a.dia);
    const [antes, depois] = [lado(j.antes), lado(j.depois)];
    const semComparacao = depois.dias < MINIMO_ANTES_DEPOIS ? 'POUCOS_DIAS' : Math.min(antes.completos, depois.completos) < MINIMO_ANTES_DEPOIS ? 'PLACA_PARADA' : null;
    return { ...a, antes, depois, semComparacao };
  }).reverse() ?? null;

  const daAcao = acoes?.find((a) => a.zona)?.zona;
  const destaque = zona ? porZona[0]! : daAcao ? { id: daAcao.id, nome: daAcao.name } : porZona[0]?.valor ? porZona[0] : null;
  const doDestaque = destaque && !zona ? (await porDia(de, destaque.id)).dias : dias;
  const comMeta = medir === 'risco' && !zona && !turno;
  const lista = [...dias.values()];
  const metas = comMeta ? await valorPorDia(banco, 'metaRiscoMin', lista.map((d) => d.dia)) : [];
  const doPeriodo = lista.map((d, i): DiaAnalise => ({ ...d, util: diaDeOperacao(d.dia), destaque: destaque && (doDestaque.get(d.dia)?.valor ?? null), meta: metas[i] == null ? null : metas[i]! * 60 }));
  const bons = doPeriodo.filter((d) => d.util && d.completo);
  // Dia incompleto só entra se já passou da meta: aí o resultado não depende do que faltou ver.
  const julgados = doPeriodo.filter((d) => d.meta !== null && d.valor !== null && ((d.util && d.completo) || d.valor > d.meta));

  const exigidos = new Map(versoes.map((v) => [`${v.zoneId}|${v.version}`, v.rules.map((r) => r.epiType.code)]));
  const nParcela = (p: ParcelaRisco) => ocorrencias.filter((o) => parcelaDaOcorrencia(o, exigidos.get(`${o.zoneId}|${o.zoneVersion}`) ?? []) === p).length;
  const parcela = razao(t.total.semVerificacaoS, t.total.pessoasS);
  const pior = t.porZona.reduce<{ nome: string; parcela: number } | null>((p, z) => {
    const v = razao(z.semVerificacaoS, z.pessoasS);
    return v !== null && v > (p?.parcela ?? 0) ? { nome: z.nome, parcela: v } : p;
  }, null);
  return {
    agora: agora.toISOString(), periodo: { tipo: f.periodo, de: de.toISOString(), ate: ate.toISOString(), dias: nDias }, medir, montado,
    simulado: t.simulado || (await banco.device.count({ where: { simulated: true, id: { in: [...new Set(ocorrencias.map((o) => o.deviceId))] } } })) > 0,
    total, media: bons.length ? { valor: bons.reduce((s, d) => s + d.valor!, 0) / bons.length, dias: bons.length } : null,
    meta: julgados.length ? { acima: julgados.filter((d) => d.valor! > d.meta!).length, de: julgados.length, atual: metaAtual === null ? null : metaAtual * 60 } : null,
    porZona, faixa: faixa.valor ? faixa : null,
    semVerificacao: { valor: parcela, avisoAcimaDe: aviso / 100, aviso: parcela !== null && parcela > aviso / 100, piorZona: pior },
    destaque: destaque && { id: destaque.id, nome: destaque.nome }, dias: doPeriodo, semanaHora: [...semana.values()].sort((a, b) => a.semana - b.semana || a.hora - b.hora),
    epi: total === null ? null : PARCELAS_RISCO.map((p) => ({ parcela: p, valor: medir === 'risco' ? t.total.parcelas![p] : nParcela(p) })),
    acoes,
  };
}

export function rotasAnalise(banco: Banco) {
  const r = Router();
  r.get('/analise', async (req, res) => {
    res.json(await calcularAnalise(banco, validar(FiltroAnalise, req.query), PAPEIS_TRATATIVA.includes(req.usuario!.role)));
  });
  r.get('/historico-zona', async (req, res) => {
    const { zona } = validar(FiltroHistoricoZona, req.query);
    res.json(await historicoDaZona(banco, zona, PAPEIS_TRATATIVA.includes(req.usuario!.role)));
  });
  return r;
}
