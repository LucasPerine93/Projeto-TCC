import {
  DIAS_HISTORICO_ZONA, FiltroHistoricoZona, horaLocal, inicioDoDia, MINIMO_DIA_COMPLETO, PAPEIS_TRATATIVA, segundosNormais, turnoDaHora, ultimosDiasUteis,
  type AcaoEncerrada, type DiaMedido, type HistoricoZona, type TempoEmRisco, type Turno,
} from '@sst/contracts';
import { Router } from 'express';
import type { Banco } from '../banco.ts';
import { ErroHttp } from '../erros.ts';
import { validar } from '../validar.ts';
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
  const [t, acoes] = await Promise.all([calcularTempoEmRisco(banco, de, agora, { zona }), trata ? acoesEncerradas(banco, de, agora, zona) : null]);
  const dias = medirDias(t);
  return { zona: z, dias: uteis.map((d) => dias.get(d)!), acoes };
}

export function rotasAnalise(banco: Banco) {
  const r = Router();
  r.get('/historico-zona', async (req, res) => {
    const { zona } = validar(FiltroHistoricoZona, req.query);
    res.json(await historicoDaZona(banco, zona, PAPEIS_TRATATIVA.includes(req.usuario!.role)));
  });
  return r;
}
