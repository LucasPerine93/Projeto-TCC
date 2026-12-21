import { TIPOS_OCORRENCIA, type DispositivoSaude, type Planta, type VisaoGeral } from '@sst/contracts';
import { Router } from 'express';
import type { Banco } from '../banco.ts';
import type { Device, DeviceMetric } from '../gerado/prisma/client.ts';
import { calcularIndicadores } from './indicadores.ts';
import { INCLUIR_RESUMO, iso, resumoEvento } from './projecao.ts';
import { ORDEM_EVENTOS } from './eventos.ts';

/** Sem nenhuma requisição da placa nesse intervalo, ela aparece offline. A placa manda heartbeat a cada 5 s. */
export const LIMITE_ONLINE_MS = 20_000;

export function saudeDispositivo(d: Device, m: DeviceMetric | null, agora = Date.now()): DispositivoSaude {
  return {
    id: d.id, name: d.name, simulado: d.simulated,
    online: d.active && d.lastSeenAt !== null && agora - d.lastSeenAt.getTime() < LIMITE_ONLINE_MS,
    lastSeenAt: iso(d.lastSeenAt), firmwareVersion: d.firmwareVersion, modelVersion: d.modelVersion,
    ultimaMetrica: m && {
      capturedAt: m.capturedAt.toISOString(), cpuPct: m.cpuPct, tempC: m.tempC, ramUsedGiB: m.ramUsedGiB,
      diskFreeGiB: m.diskFreeGiB, fps: m.fps, outboxPending: m.outboxPending,
    },
  };
}

export async function listarDispositivos(banco: Banco) {
  const dispositivos = await banco.device.findMany({ include: { metrics: { orderBy: { capturedAt: 'desc' }, take: 1 } }, orderBy: { id: 'asc' } });
  return dispositivos.map(({ metrics, ...d }) => saudeDispositivo(d, metrics[0] ?? null));
}

export function rotasVisaoGeral(banco: Banco) {
  const r = Router();
  r.get('/visao-geral', async (_req, res) => {
    const ate = new Date();
    const de = new Date(ate.getTime() - 24 * 3_600_000);
    const [dispositivos, recentes, indicadores, abertos, atrasados] = await Promise.all([
      listarDispositivos(banco),
      // Só ocorrências: o encerramento aparece no detalhe e na linha do tempo, não disputa atenção aqui.
      banco.detectionEvent.findMany({ where: { eventType: { in: [...TIPOS_OCORRENCIA] } }, include: INCLUIR_RESUMO, orderBy: ORDEM_EVENTOS, take: 12 }),
      calcularIndicadores(banco, de, ate),
      banco.incident.count({ where: { status: { not: 'CLOSED' } } }),
      banco.incident.count({ where: { status: { not: 'CLOSED' }, dueAt: { lt: ate } } }),
    ]);
    const visao: VisaoGeral = { dispositivos, recentes: recentes.map(resumoEvento), indicadores, incidentes: { abertos, atrasados } };
    res.json(visao);
  });
  r.get('/dispositivos', async (_req, res) => void res.json(await listarDispositivos(banco)));
  // Planta do piso: dimensões e zonas vigentes, para desenhar onde um evento aconteceu.
  r.get('/planta', async (_req, res) => {
    const area = await banco.area.findFirstOrThrow({ orderBy: { name: 'asc' }, include: { zones: { orderBy: { id: 'asc' } } } });
    const planta: Planta = {
      piso: { widthM: area.widthM, lengthM: area.lengthM },
      zonas: area.zones.map((z) => ({
        id: z.id, name: z.name, severity: z.severity, restricted: z.restricted, version: z.version, active: z.active, polygonXZ: z.polygonXZ as { x: number; z: number }[],
      })),
    };
    res.json(planta);
  });
  return r;
}
