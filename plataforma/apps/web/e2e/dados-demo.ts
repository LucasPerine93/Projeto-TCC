import { randomUUID } from 'node:crypto';
import { pontoEmPoligono, type EpiAssessment } from '@sst/contracts';
import type { Banco } from '@sst/api/banco';

/**
 * Histórico SIMULADO de 24 horas para os testes de ponta a ponta e as capturas de tela.
 * Tudo sai de um gerador determinístico e fica ligado ao dispositivo simulado (simulated = true),
 * então o portal mostra o selo "dados simulados". Nenhum número aqui é medição real.
 */
function aleatorio(semente: number) {
  let a = semente >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { r, entre: (a: number, b: number) => a + r() * (b - a), escolher: <T,>(l: readonly T[]) => l[Math.floor(r() * l.length)]! };
}

const MIN = 60_000;
const HORA = 60 * MIN;

export async function popularDemo(banco: Banco, agora = Date.now()) {
  const g = aleatorio(20261221);
  const dispositivo = await banco.device.findFirstOrThrow({ where: { simulated: true } });
  const zonas = await banco.zone.findMany({ orderBy: { id: 'asc' } });
  const tecnico = await banco.user.findFirstOrThrow({ where: { role: 'TECNICO_SST' } });
  const admin = await banco.user.findFirstOrThrow({ where: { role: 'ADMIN' } });
  const inicio = agora - 24 * HORA;
  // Janela de rede fora, há cerca de 2 h: os eventos dela chegam atrasados ao servidor (Outbox).
  const quedaIni = agora - 2 * HORA - 20 * MIN;
  const quedaFim = quedaIni + 7 * MIN;

  const pontoNa = (zonaId: string) => {
    const z = zonas.find((x) => x.id === zonaId)!;
    const poli = z.polygonXZ as { x: number; z: number }[];
    const xs = poli.map((p) => p.x), zs = poli.map((p) => p.z);
    for (;;) {
      const p = { x: g.entre(Math.min(...xs), Math.max(...xs)), z: g.entre(Math.min(...zs), Math.max(...zs)) };
      if (pontoEmPoligono(p, poli)) return { x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100 };
    }
  };

  // Atividade maior no "turno" (8h às 18h locais) e quase nula de madrugada.
  const atividade = (t: number) => {
    const h = new Date(t).getUTCHours() - 3;
    const hl = (h + 24) % 24;
    return hl >= 8 && hl < 18 ? 1 : hl >= 6 && hl < 20 ? 0.45 : 0.08;
  };

  type Evento = {
    eventId: string; deviceId: string; eventType: 'PPE_MISSING' | 'ZONE_INTRUSION' | 'INDETERMINATE' | 'EVENT_RESOLVED';
    capturedAt: Date; receivedAt: Date; zoneId: string; zoneVersion: number; homographyVersion: number; modelVersion: string;
    xMeters: number; zMeters: number; helmet: EpiAssessment; vest: EpiAssessment; trackRef: string;
    personConfidence: number; helmetConfidence: number | null; vestConfidence: number | null;
    relatedEventId?: string; evidenceSha256?: string; incidentId?: string;
  };
  const eventos: Evento[] = [];
  let rastro = 0;
  for (let t = inicio + 3 * MIN; t < agora - 2 * MIN; t += g.entre(2, 9) * MIN) {
    if (g.r() > atividade(t)) continue;
    const zonaId = g.escolher(['Z02', 'Z02', 'Z02', 'Z01', 'Z03']);
    const restrita = zonaId === 'Z03';
    const tipo = restrita ? (g.r() < 0.8 ? 'ZONE_INTRUSION' : 'INDETERMINATE') : g.r() < 0.78 ? 'PPE_MISSING' : 'INDETERMINATE';
    const pos = pontoNa(zonaId);
    const trackRef = `t-demo-${++rastro}`;
    const capacete: EpiAssessment = tipo === 'INDETERMINATE' ? 'UNKNOWN' : zonaId === 'Z01' ? 'PRESENT' : g.r() < 0.7 ? 'NOT_DETECTED' : 'PRESENT';
    const colete: EpiAssessment = tipo === 'INDETERMINATE' ? (g.r() < 0.5 ? 'UNKNOWN' : 'PRESENT') : capacete === 'PRESENT' ? 'NOT_DETECTED' : g.r() < 0.2 ? 'NOT_DETECTED' : 'PRESENT';
    const atraso = t > quedaIni && t < quedaFim ? quedaFim - t + g.entre(2, 20) * 1000 : g.entre(0.3, 1.6) * 1000;
    const id = randomUUID();
    const base = {
      deviceId: dispositivo.id, zoneId: zonaId, zoneVersion: 1, homographyVersion: 1, modelVersion: 'ei-model-1127250-2',
      xMeters: pos.x, zMeters: pos.z, trackRef, personConfidence: Math.round(g.entre(0.72, 0.97) * 100) / 100,
    };
    eventos.push({
      ...base, eventId: id, eventType: tipo, capturedAt: new Date(t), receivedAt: new Date(t + atraso), helmet: capacete, vest: colete,
      helmetConfidence: capacete === 'UNKNOWN' ? null : Math.round(g.entre(0.55, 0.93) * 100) / 100,
      vestConfidence: colete === 'UNKNOWN' ? null : Math.round(g.entre(0.55, 0.93) * 100) / 100,
      evidenceSha256: Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(g.r() * 16)]).join(''),
    });
    // Encerramento pela placa: o EPI volta a ser visto ou a pessoa sai da zona.
    const fim = t + g.entre(4, 75) * 1000;
    if (fim < agora - 30_000 && g.r() < 0.92) {
      eventos.push({
        ...base, eventId: randomUUID(), eventType: 'EVENT_RESOLVED', capturedAt: new Date(fim), receivedAt: new Date(fim + atraso),
        helmet: 'PRESENT', vest: 'PRESENT', helmetConfidence: 0.88, vestConfidence: 0.86, relatedEventId: id,
      });
    }
  }
  await banco.detectionEvent.createMany({ data: eventos });

  // Amostras de conformidade: uma janela de 60 s por zona com EPI exigido.
  const agregados = [];
  for (let t = Math.ceil(inicio / MIN) * MIN; t < agora - MIN; t += MIN) {
    const a = atividade(t);
    if (g.r() > a + 0.05) continue;
    for (const z of zonas) {
      const total = Math.round(g.entre(10, 90) * a);
      if (total === 0) continue;
      const indeterminadas = Math.round(total * g.entre(0.02, 0.12));
      const conformes = Math.round((total - indeterminadas) * g.entre(z.id === 'Z02' ? 0.8 : 0.88, 0.98));
      const faltando = total - indeterminadas - conformes;
      agregados.push({
        // Tempo em risco (D-72): em zona de risco, toda presença conta.
        presenceSamples: total, unverifiedSamples: indeterminadas, riskSamples: z.restricted ? total : faltando, withoutHelmet: faltando, withoutVest: 0, withoutBoth: 0,
        fullPpeInRiskZone: z.restricted ? conformes : 0, unverifiedInRiskZone: z.restricted ? indeterminadas : 0,
        deviceId: dispositivo.id, zoneId: z.id, zoneVersion: 1, periodStart: new Date(t), periodSeconds: 60, totalSamples: total, compliantSamples: conformes, unknownSamples: indeterminadas });
    }
  }
  await banco.observationAggregate.createMany({ data: agregados });

  const metricas = [];
  for (let t = inicio; t < agora; t += 5 * MIN) {
    const naQueda = t > quedaIni && t < quedaFim;
    metricas.push({
      deviceId: dispositivo.id, capturedAt: new Date(t), cpuPct: Math.round(g.entre(28, 64)), tempC: Math.round(g.entre(47, 58) * 10) / 10,
      ramUsedGiB: Math.round(g.entre(1.1, 1.6) * 100) / 100, diskFreeGiB: 9.4, fps: Math.round(g.entre(8.5, 11) * 10) / 10,
      outboxPending: naQueda ? Math.round(g.entre(4, 14)) : 0,
    });
  }
  await banco.deviceMetric.createMany({ data: metricas });
  await banco.device.update({ where: { id: dispositivo.id }, data: { lastSeenAt: new Date(agora), firmwareVersion: 'sim-0.3.0', modelVersion: 'ei-model-1127250-2' } });

  // Incidentes em estados diferentes, com histórico de auditoria coerente.
  const ocorrencias = eventos.filter((e) => e.eventType !== 'EVENT_RESOLVED').sort((a, b) => +a.capturedAt! - +b.capturedAt!);
  // A atividade simulada depende da hora do dia: à noite pode não haver ocorrência depois do instante pedido.
  // Nesse caso, vale a última ocorrência livre da zona, para o e2e passar a qualquer hora.
  const livreNa = (e: Evento, zona: string) => e.zoneId === zona && !e.incidentId;
  const pegar = (zona: string, depoisDe: number) =>
    ocorrencias.find((e) => livreNa(e, zona) && +e.capturedAt! > depoisDe) ?? [...ocorrencias].reverse().find((e) => livreNa(e, zona))!;
  const auditar = (userId: string, action: string, entity: string, entityId: string, createdAt: Date, metadata?: object) =>
    banco.auditLog.create({ data: { userId, action, entity, entityId, createdAt, ...(metadata && { metadata }) } });

  async function incidente(o: { titulo: string; eventos: Evento[]; severidade: 'LOW' | 'MEDIUM' | 'HIGH'; abertoMinDepois: number; prazo: number | null; status: 'OPEN' | 'IN_PROGRESS' | 'CLOSED'; responsavel: boolean; acoes: { tipo: 'GUIDANCE' | 'INSPECTION' | 'MAINTENANCE' | 'TRAINING'; desc: string; status: 'PENDING' | 'DONE'; dono: string }[] }) {
    const primeiro = o.eventos[0]!;
    const aberto = new Date(+primeiro.capturedAt! + o.abertoMinDepois * MIN);
    const i = await banco.incident.create({
      data: {
        title: o.titulo, severity: o.severidade, firstEventId: primeiro.eventId!, openedAt: aberto, status: o.status,
        dueAt: o.prazo === null ? null : new Date(o.prazo), assignedToId: o.responsavel ? tecnico.id : null,
        closedAt: o.status === 'CLOSED' ? new Date(+aberto + 5 * HORA) : null,
      },
    });
    for (const e of o.eventos) e.incidentId = i.id;
    await banco.detectionEvent.updateMany({ where: { eventId: { in: o.eventos.map((e) => e.eventId!) } }, data: { incidentId: i.id } });
    await auditar(tecnico.id, 'INCIDENT_CREATE', 'Incident', i.id, aberto, { eventos: o.eventos.length, severity: o.severidade });
    let t = +aberto + 10 * MIN;
    for (const a of o.acoes) {
      const acao = await banco.correctiveAction.create({
        data: { incidentId: i.id, kind: a.tipo, description: a.desc, ownerId: a.dono, status: a.status, createdAt: new Date(t), completedAt: a.status === 'DONE' ? new Date(t + 2 * HORA) : null, dueAt: new Date(t + 24 * HORA) },
      });
      await auditar(tecnico.id, 'ACTION_CREATE', 'CorrectiveAction', acao.id, new Date(t), { incidentId: i.id, kind: a.tipo });
      if (a.status === 'DONE') await auditar(tecnico.id, 'ACTION_UPDATE', 'CorrectiveAction', acao.id, new Date(t + 2 * HORA), { incidentId: i.id, status: 'DONE' });
      t += 20 * MIN;
    }
    if (o.status === 'CLOSED') await auditar(tecnico.id, 'INCIDENT_UPDATE', 'Incident', i.id, new Date(+aberto + 5 * HORA), { status: 'CLOSED' });
    return i;
  }

  const z02a = pegar('Z02', inicio + 2 * HORA);
  const z02b = ocorrencias.find((e) => e.zoneId === 'Z02' && +e.capturedAt! > +z02a.capturedAt! + MIN)!;
  await incidente({
    titulo: 'Capacete não detectado na bancada de montagem, turno da manhã', eventos: [z02a, z02b], severidade: 'MEDIUM', abertoMinDepois: 18,
    prazo: +z02a.capturedAt! + 26 * HORA, status: 'CLOSED', responsavel: true,
    acoes: [
      { tipo: 'GUIDANCE', desc: 'Orientar a equipe da bancada sobre o uso do capacete durante a montagem.', status: 'DONE', dono: tecnico.id },
      { tipo: 'INSPECTION', desc: 'Conferir se há capacetes disponíveis no armário ao lado da bancada.', status: 'DONE', dono: tecnico.id },
    ],
  });
  const z03 = pegar('Z03', agora - 9 * HORA);
  await incidente({
    titulo: 'Entradas repetidas no entorno da máquina', eventos: [z03], severidade: 'HIGH', abertoMinDepois: 7,
    prazo: agora - 3 * HORA, status: 'IN_PROGRESS', responsavel: true,
    acoes: [{ tipo: 'MAINTENANCE', desc: 'Reposicionar a demarcação de piso no acesso ao entorno da máquina.', status: 'PENDING', dono: tecnico.id }],
  });
  const z01 = pegar('Z01', agora - 5 * HORA);
  await incidente({
    titulo: 'Colete não detectado na circulação', eventos: [z01], severidade: 'LOW', abertoMinDepois: 25,
    prazo: agora + 30 * HORA, status: 'IN_PROGRESS', responsavel: true,
    acoes: [{ tipo: 'TRAINING', desc: 'Incluir a circulação no próximo diálogo semanal de segurança.', status: 'PENDING', dono: admin.id }],
  });
  const recente = pegar('Z02', agora - 80 * MIN);
  await incidente({ titulo: 'Capacete não detectado na bancada', eventos: [recente], severidade: 'MEDIUM', abertoMinDepois: 4, prazo: null, status: 'OPEN', responsavel: false, acoes: [] });

  // Duas marcações de detecção incorreta.
  const livres = ocorrencias.filter((e) => !e.incidentId && e.eventType === 'PPE_MISSING');
  for (const [e, reason, note] of [[livres[3], 'SIMILAR_CLOTHING', 'Camiseta laranja de outra equipe confundida com colete.'], [livres[9], 'OCCLUSION', 'Capacete encoberto pela estante.']] as const) {
    if (!e) continue;
    await banco.eventReview.create({ data: { eventId: e.eventId!, reason, note, reviewedBy: tecnico.id, createdAt: new Date(+e.capturedAt! + 40 * MIN) } });
    await auditar(tecnico.id, 'EVENT_REVIEW', 'DetectionEvent', e.eventId!, new Date(+e.capturedAt! + 40 * MIN), { reason });
  }
  return { eventos: eventos.length, agregados: agregados.length };
}
