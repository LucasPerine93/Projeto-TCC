import { randomUUID } from 'node:crypto';
import type { Banco } from '@sst/api/banco';
import { agruparRegistros, lerRegistros } from '@sst/api/casos';
import { AJUSTES, horaLocal, inicioDoDia, somarDias, type TipoAcao } from '@sst/contracts';
import { gravarHistorico } from './gravar.ts';

/**
 * CENÁRIO MONTADO, para demonstração e para o teste com pessoas (D-83). Não é resultado de nada e nunca pode ser citado como
 * resultado: o efeito da "fita no piso" está escrito aqui embaixo, à mão, antes de a simulação rodar.
 *
 * As regras de risco, de ocorrência e de sorteio são as mesmas do outro histórico. Muda só o que está nesta constante.
 */
export const CENARIO = {
  /** "Agora" do cenário: quarta-feira, 23/12/2026, 17h40. O portal aberto neste banco para o relógio nesta hora. */
  agora: '2026-12-23T17:40:00-03:00',
  dias: 60,
  /** Das 14h às 16h a máquina é escolhida como destino com este peso a mais. Fora desse horário, 1 (o histórico comum). */
  picoNaMaquina: { inicioH: 14, fimH: 16, vezes: 4 },
  /** Depois da fita, a ida à máquina é multiplicada por isto, em cada dia. O que não está na lista vale 1. */
  fita: {
    fechadaEm: '2026-12-10T11:30:00-03:00',
    ida: {
      '2026-12-10': 0.3, '2026-12-11': 0.3, '2026-12-14': 0.3, '2026-12-15': 0.3, '2026-12-16': 0.3, '2026-12-17': 0.3, '2026-12-18': 0.4,
      '2026-12-21': 0.7, '2026-12-22': 0.9,
    } as Record<string, number>,
  },
  /** Casos que começaram antes disso já foram olhados e ficaram como "só registrar". Os outros esperam revisão. */
  revisadosAte: '2026-12-23T14:00:00-03:00',
  metaRiscoMin: 120,
  metaDesde: '2026-10-26T09:00:00-03:00',
  /** Nomes fictícios e curtos para as contas do cenário. São os mesmos usuários e senhas de demonstração. */
  nomes: { tecnico: 'Ana (demo)', admin: 'Bruno (demo)' },
  tratativas: [
    { zona: 'Z03', dia: '2026-12-08', acao: 'Fita no piso', tipo: 'OTHER', prazo: '2026-12-11', fechada: '2026-12-10T11:30:00-03:00', dono: 'tecnico' },
    { zona: 'Z03', dia: '2026-12-17', acao: 'Aviso na entrada da máquina', tipo: 'OTHER', prazo: '2026-12-22', fechada: null, dono: 'admin' },
    { zona: 'Z01', dia: '2026-12-21', acao: 'Trocar coletes rasgados', tipo: 'MAINTENANCE', prazo: '2026-12-28', fechada: null, dono: 'tecnico' },
    { zona: 'Z02', dia: '2026-12-22', acao: 'Mudar a câmera de altura', tipo: 'MAINTENANCE', prazo: '2026-12-30', fechada: null, dono: 'admin' },
  ] satisfies { zona: string; dia: string; acao: string; tipo: TipoAcao; prazo: string; fechada: string | null; dono: 'tecnico' | 'admin' }[],
} as const;

export const AGORA_CENARIO = new Date(CENARIO.agora);
const HORA = 3_600_000;

/** Multiplicador da ida à máquina em um instante: o pico da tarde vezes o efeito da fita no dia. */
export function idaAMaquina(instante: number): number {
  const { dia, hora } = horaLocal(instante);
  const { inicioH, fimH, vezes } = CENARIO.picoNaMaquina;
  // No dia em que a fita foi colocada, o efeito começa na hora em que a ação fechou.
  const fita = instante >= Date.parse(CENARIO.fita.fechadaEm) ? (CENARIO.fita.ida[dia] ?? 1) : 1;
  return (hora >= inicioH && hora < fimH ? vezes : 1) * fita;
}

/** A função do ritmo é chamada a cada escolha de destino; a hora local só muda a cada hora cheia. */
function porHora(f: (instante: number) => number) {
  let chave = -1;
  let valor = 1;
  return (instante: number) => {
    const meiaHora = Math.floor(instante / (HORA / 2));
    if (meiaHora !== chave) [chave, valor] = [meiaHora, f(instante)];
    return valor;
  };
}

export async function gravarDemonstracao(banco: Banco, deviceId: string) {
  const hoje = horaLocal(AGORA_CENARIO).dia;
  const ida = porHora(idaAMaquina);
  const r = await gravarHistorico(banco, deviceId, {
    dias: CENARIO.dias, agora: AGORA_CENARIO,
    // As posições só existem por 24 h no sistema: o cenário guarda as de hoje.
    variacao: (dia) => ({ idaAMaquina: ida, ...(dia === hoje && { ate: AGORA_CENARIO, comRastros: true }) }),
  });
  // Antes da saída: assim um banco gerado antes desta marca também a recebe.
  await banco.site.updateMany({ data: { staged: true } });
  if (await banco.caseResolution.count()) return r;

  const [tecnico, admin] = await Promise.all([
    banco.user.findFirstOrThrow({ where: { role: 'TECNICO_SST' } }), banco.user.findFirstOrThrow({ where: { role: 'ADMIN' } }),
  ]);
  const dono = { tecnico, admin };
  for (const papel of ['tecnico', 'admin'] as const) await banco.user.update({ where: { id: dono[papel].id }, data: { name: CENARIO.nomes[papel] } });
  await banco.settingChange.create({ data: { key: 'metaRiscoMin', value: CENARIO.metaRiscoMin, createdAt: new Date(CENARIO.metaDesde), changedById: admin.id } });

  const casos = agruparRegistros(await lerRegistros(banco, r.de, r.ate), AJUSTES.agruparMin.padrao);
  const livres = new Set(casos);
  for (const t of CENARIO.tratativas) {
    const de = inicioDoDia(t.dia);
    // O caso com mais registros da zona naquele dia vira a tratativa.
    const caso = casos.filter((c) => c[0]!.zoneId === t.zona && c[0]!.capturedAt.getTime() >= de && c[0]!.capturedAt.getTime() < de + 24 * HORA).sort((a, b) => b.length - a.length)[0];
    if (!caso) throw new Error(`O cenário esperava um caso em ${t.zona} no dia ${t.dia}.`);
    livres.delete(caso);
    const abertaEm = new Date(Math.max(...caso.map((x) => (x.fim ?? x.capturedAt).getTime())) + 5 * 60_000);
    const dueAt = new Date(inicioDoDia(somarDias(t.prazo, 1)) - 1000);
    const fechada = t.fechada && new Date(t.fechada);
    const zona = await banco.zone.findUniqueOrThrow({ where: { id: t.zona }, select: { severity: true } });
    const i = await banco.incident.create({
      data: {
        firstEventId: caso[0]!.eventId, title: t.acao, severity: zona.severity, openedAt: abertaEm, dueAt, assignedToId: dono[t.dono].id, status: fechada ? 'CLOSED' : 'IN_PROGRESS', closedAt: fechada,
        actions: { create: { kind: t.tipo, description: t.acao, ownerId: dono[t.dono].id, dueAt, createdAt: abertaEm, status: fechada ? 'DONE' : 'PENDING', completedAt: fechada } },
      },
    });
    await prender(banco, [{ ids: caso.map((x) => x.eventId), em: abertaEm }], 'TREATED', tecnico.id, i.id);
  }

  const revisados = [...livres].filter((c) => c[0]!.capturedAt < new Date(CENARIO.revisadosAte));
  await prender(banco, revisados.map((c) => ({
    ids: c.map((x) => x.eventId),
    // Olhados no fim do dia; os de hoje, no corte.
    em: new Date(Math.min(inicioDoDia(horaLocal(c[0]!.capturedAt).dia) + 17.8 * HORA, Date.parse(CENARIO.revisadosAte))),
  })), 'LOGGED', tecnico.id, null);

  await banco.device.update({ where: { id: deviceId }, data: { lastSeenAt: AGORA_CENARIO, firmwareVersion: 'edge-sim-0.1' } });
  await banco.deviceMetric.createMany({
    data: [{ deviceId, capturedAt: AGORA_CENARIO, cpuPct: 48.2, tempC: 57.1, ramUsedGiB: 1.3, diskFreeGiB: 11.6, fps: 5, outboxPending: 0 }], skipDuplicates: true,
  });
  return r;
}

/** Grava as decisões em bloco: são milhares de casos. O efeito é o mesmo de resolver um a um pela API. */
async function prender(banco: Banco, casos: { ids: string[]; em: Date }[], outcome: 'TREATED' | 'LOGGED', resolvedById: string, incidentId: string | null) {
  const linhas = casos.map((c) => ({ id: randomUUID(), ...c }));
  await banco.$transaction(async (tx) => {
    await tx.caseResolution.createMany({ data: linhas.map((l) => ({ id: l.id, outcome, incidentId, eventCount: l.ids.length, resolvedById, resolvedAt: l.em })) });
    await tx.$executeRaw`
      UPDATE "DetectionEvent" e SET "resolutionId" = v.r::uuid, "incidentId" = ${incidentId}::uuid
      FROM jsonb_to_recordset(${JSON.stringify(linhas.flatMap((l) => l.ids.map((e) => ({ e, r: l.id }))))}::jsonb) AS v(e text, r text) WHERE e."eventId" = v.e::uuid`;
  }, { timeout: 60_000 });
}
