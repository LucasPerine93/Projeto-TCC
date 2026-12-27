import type { DispositivoSaude } from '@sst/contracts';
import { Router } from 'express';
import type { Banco } from '../banco.ts';
import type { Device, DeviceMetric } from '../gerado/prisma/client.ts';
import { iso } from './projecao.ts';
import { lerPlanta } from './planta.ts';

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

export function rotasDispositivos(banco: Banco) {
  const r = Router();
  r.get('/dispositivos', async (_req, res) => void res.json(await listarDispositivos(banco)));
  // Planta do piso: dimensões e zonas vigentes, para desenhar onde um evento aconteceu.
  r.get('/planta', async (_req, res) => {
    res.json(await lerPlanta(banco));
  });
  return r;
}
