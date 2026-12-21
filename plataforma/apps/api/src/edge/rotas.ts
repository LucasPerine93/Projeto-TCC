import { createHash } from 'node:crypto';
import {
  ConfigBorda, Heartbeat, LIMITE_BYTES_POR_LOTE, LIMITE_EVENTOS_POR_LOTE, LoteEventos, LoteObservacoes, LoteRastros, Telemetria,
  type CodigoEpi,
} from '@sst/contracts';
import express, { Router } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import type { Banco } from '../banco.ts';
import { ErroHttp } from '../erros.ts';
import type { Barramento } from '../tempo-real/barramento.ts';
import { validar } from '../validar.ts';
import { INCLUIR_RESUMO, resumoEvento } from '../portal/projecao.ts';
import { saudeDispositivo } from '../portal/visao-geral.ts';
import { autenticarDispositivo, conferirDeviceId } from './autenticacao.ts';
import { ingerirLote } from './ingestao.ts';

export type OpcoesBorda = { limitePorMinuto?: number };

export function rotasBorda(banco: Banco, barramento: Barramento, { limitePorMinuto = 600 }: OpcoesBorda = {}) {
  const r = Router();
  // Limite por token (ou IP, sem token). Conta inclusive as tentativas com token inválido.
  r.use(rateLimit({
    windowMs: 60_000,
    limit: limitePorMinuto,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => createHash('sha256').update(req.get('authorization') ?? `ip:${ipKeyGenerator(req.ip ?? '')}`).digest('hex'),
    handler: (_req, res) => void res.status(429).json({ error: 'RATE_LIMITED' }),
  }));
  r.use(express.json({ limit: LIMITE_BYTES_POR_LOTE }));
  r.use(autenticarDispositivo(banco));
  r.use(async (req, _res, next) => {
    await banco.device.update({ where: { id: req.dispositivo!.id }, data: { lastSeenAt: new Date() } });
    next();
  });

  r.post('/events/batch', async (req, res) => {
    const lote = validar(LoteEventos, req.body);
    const dispositivo = conferirDeviceId(req, lote.deviceId);
    if (lote.events.length > LIMITE_EVENTOS_POR_LOTE) throw new ErroHttp(413, 'BATCH_TOO_LARGE', { max: LIMITE_EVENTOS_POR_LOTE });
    const resposta = await ingerirLote(banco, dispositivo, lote.events);
    req.log.info({ batchId: lote.batchId, requestId: resposta.requestId, aceitos: resposta.acceptedEventIds.length,
      duplicados: resposta.duplicateEventIds.length, rejeitados: resposta.rejectedEvents.length }, 'lote recebido');
    res.json(resposta);
    // Depois do commit e da resposta: o portal só vê o que já está gravado.
    if (resposta.acceptedEventIds.length) {
      const novos = await banco.detectionEvent.findMany({ where: { eventId: { in: resposta.acceptedEventIds } }, include: INCLUIR_RESUMO, orderBy: { capturedAt: 'asc' } });
      for (const e of novos) barramento.publicar({ tipo: 'evento', dados: resumoEvento(e) });
    }
  });

  r.post('/telemetry', async (req, res) => {
    const t = validar(Telemetria, req.body);
    conferirDeviceId(req, t.deviceId);
    const { deviceId, capturedAt, ...medidas } = t;
    // Chave (dispositivo, instante): reenviar a mesma leitura não duplica.
    const { count } = await banco.deviceMetric.createMany({ data: [{ deviceId, capturedAt: new Date(capturedAt), ...medidas }], skipDuplicates: true });
    res.json({ stored: count === 1, duplicate: count === 0 });
    if (count === 1) {
      const d = await banco.device.findUniqueOrThrow({ where: { id: deviceId } });
      barramento.publicar({ tipo: 'dispositivo', dados: saudeDispositivo(d, { deviceId, capturedAt: new Date(capturedAt), ...medidas }) });
    }
  });

  r.post('/heartbeat', async (req, res) => {
    const h = validar(Heartbeat, req.body);
    conferirDeviceId(req, h.deviceId);
    await banco.device.update({
      where: { id: h.deviceId },
      data: { ...(h.firmwareVersion && { firmwareVersion: h.firmwareVersion }), ...(h.modelVersion && { modelVersion: h.modelVersion }) },
    });
    res.json({ serverTime: new Date().toISOString() });
  });

  r.get('/config', async (req, res) => {
    const d = req.dispositivo!;
    const [area, calibracao, zonas] = await Promise.all([
      banco.area.findUniqueOrThrow({ where: { id: d.areaId } }),
      banco.calibration.findFirst({ where: { deviceId: d.id }, orderBy: { version: 'desc' }, select: { version: true } }),
      banco.zone.findMany({ where: { areaId: d.areaId, active: true }, orderBy: { id: 'asc' } }),
    ]);
    const regras = await banco.zoneEpiRule.findMany({
      where: { required: true, OR: zonas.map((z) => ({ zoneId: z.id, version: z.version })) },
      include: { epiType: { select: { code: true } } },
    });
    const zones = zonas.map((z) => ({
      zoneId: z.id, version: z.version, name: z.name, severity: z.severity, restricted: z.restricted, polygonXZ: z.polygonXZ,
      requiredEpi: regras.filter((g) => g.zoneId === z.id).map((g) => g.epiType.code as CodigoEpi).sort(),
    }));
    const configVersion = createHash('sha256').update(JSON.stringify([area.widthM, area.lengthM, calibracao?.version, zones])).digest('hex').slice(0, 16);
    // Valida a própria saída: a borda nunca recebe uma configuração fora do contrato.
    res.json(ConfigBorda.parse({
      deviceId: d.id, configVersion, floor: { widthM: area.widthM, lengthM: area.lengthM },
      homographyVersion: calibracao?.version ?? null, zones,
    }));
  });

  r.post('/observations', async (req, res) => {
    const lote = validar(LoteObservacoes, req.body);
    const d = conferirDeviceId(req, lote.deviceId);
    const conhecidas = await banco.zoneVersion.findMany({
      where: { OR: lote.observations.map((o) => ({ zoneId: o.zoneId, version: o.zoneVersion })), zone: { areaId: d.areaId } },
      select: { zoneId: true, version: true },
    });
    const ok = new Set(conhecidas.map((z) => `${z.zoneId}@${z.version}`));
    const desconhecidas = [...new Set(lote.observations.map((o) => `${o.zoneId}@${o.zoneVersion}`).filter((k) => !ok.has(k)))];
    // Agregado é tudo ou nada: aceitar só parte de uma janela distorceria o denominador.
    if (desconhecidas.length) throw new ErroHttp(422, 'ZONE_UNKNOWN', desconhecidas);
    await banco.$transaction(lote.observations.map((o) => {
      const chave = { deviceId: d.id, zoneId: o.zoneId, zoneVersion: o.zoneVersion, periodStart: new Date(o.periodStart) };
      const valores = { periodSeconds: o.periodSeconds, totalSamples: o.totalSamples, compliantSamples: o.compliantSamples, unknownSamples: o.unknownSamples };
      // Reenvio da mesma janela substitui, não soma: idempotente.
      return banco.observationAggregate.upsert({ where: { deviceId_zoneId_zoneVersion_periodStart: chave }, create: { ...chave, ...valores }, update: valores });
    }));
    res.json({ stored: lote.observations.length });
  });

  r.post('/tracks', async (req, res) => {
    const lote = validar(LoteRastros, req.body);
    const d = conferirDeviceId(req, lote.deviceId);
    const { count } = await banco.trackSample.createMany({
      data: lote.samples.map((s) => ({
        deviceId: d.id, trackRef: s.trackRef, capturedAt: new Date(s.capturedAt), xMeters: s.position.x, zMeters: s.position.z,
        helmet: s.ppe.helmet, vest: s.ppe.vest, zoneId: s.zoneId,
      })),
      skipDuplicates: true,
    });
    res.json({ stored: count, duplicate: lote.samples.length - count });
    // Ao vivo: posição sem identidade, só depois de gravada. O gêmeo descarta o que tiver mais de 1,5 s.
    barramento.publicar({
      tipo: 'rastro',
      dados: {
        deviceId: d.id, simulado: d.simulated,
        amostras: lote.samples.map((s) => ({ trackRef: s.trackRef, capturedAt: s.capturedAt, x: s.position.x, z: s.position.z, helmet: s.ppe.helmet, vest: s.ppe.vest, zoneId: s.zoneId ?? null })),
      },
    });
  });

  return r;
}
