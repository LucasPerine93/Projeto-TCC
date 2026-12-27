import { z } from 'zod';
import { DeviceId, EstadosEpi, InstanteUtc, PosicaoMetros, TrackRef, Versao, ZoneId } from './comum.ts';
import { ZonaVigente } from './zona.ts';

export const Telemetria = z.object({
  deviceId: DeviceId,
  capturedAt: InstanteUtc,
  cpuPct: z.number().min(0).max(100),
  /** Nulo quando o sensor não está disponível. */
  tempC: z.number().min(-40).max(150).nullable(),
  ramUsedGiB: z.number().nonnegative(),
  diskFreeGiB: z.number().nonnegative(),
  fps: z.number().nonnegative().nullable(),
  outboxPending: z.int().nonnegative(),
});
export type Telemetria = z.infer<typeof Telemetria>;

export const Heartbeat = z.object({
  deviceId: DeviceId,
  sentAt: InstanteUtc,
  firmwareVersion: z.string().max(100).optional(),
  modelVersion: z.string().max(100).optional(),
});
export type Heartbeat = z.infer<typeof Heartbeat>;

const Contagem = z.int().nonnegative();
/**
 * Pessoa-segundo contado uma vez só, na zona de pior estado (D-32, D-72). É daqui que sai o tempo em risco:
 * as cinco parcelas somam exatamente `riskSamples`. `unverifiedSamples` é o tempo sem verificação, dentro e fora do risco.
 */
export const ContagemPresenca = z
  .object({
    samples: Contagem,
    unverifiedSamples: Contagem,
    riskSamples: Contagem,
    withoutHelmet: Contagem,
    withoutVest: Contagem,
    withoutBoth: Contagem,
    fullPpeInRiskZone: Contagem,
    unverifiedInRiskZone: Contagem,
  })
  .refine((c) => c.withoutHelmet + c.withoutVest + c.withoutBoth + c.fullPpeInRiskZone + c.unverifiedInRiskZone === c.riskSamples, {
    message: 'as cinco parcelas precisam somar as amostras em risco',
  })
  .refine((c) => c.unverifiedInRiskZone <= c.unverifiedSamples && c.riskSamples + c.unverifiedSamples - c.unverifiedInRiskZone <= c.samples, {
    message: 'risco e sem verificação não podem passar do total de amostras',
  });
export type ContagemPresenca = z.infer<typeof ContagemPresenca>;

/**
 * Agregado por janela e zona. Os três contadores soltos são o denominador da taxa de conformidade (D-06);
 * `presence` é a base do tempo em risco (D-72). Janela com tudo em zero quer dizer "a placa olhou e não havia ninguém".
 */
export const Observacao = z
  .object({
    zoneId: ZoneId,
    zoneVersion: Versao,
    periodStart: InstanteUtc,
    periodSeconds: z.int().min(1).max(3600),
    totalSamples: z.int().nonnegative(),
    compliantSamples: z.int().nonnegative(),
    unknownSamples: z.int().nonnegative(),
    /** Ausente só em placa anterior à D-72: a API guarda como "sem dado", nunca como zero. */
    presence: ContagemPresenca.optional(),
  })
  .refine((o) => o.compliantSamples + o.unknownSamples <= o.totalSamples, {
    message: 'conformes + indeterminadas não pode passar do total',
  })
  .refine((o) => !o.presence || o.presence.samples <= o.totalSamples, {
    message: 'as pessoas-segundo da zona não podem passar do total de amostras dela',
  });
export type Observacao = z.infer<typeof Observacao>;
export const LoteObservacoes = z.object({
  deviceId: DeviceId,
  observations: z.array(Observacao).min(1).max(200),
});
export type LoteObservacoes = z.infer<typeof LoteObservacoes>;

/** Posições temporárias para o gêmeo ao vivo e o replay. Sem identidade; retenção curta. */
export const AmostraRastro = z.object({
  trackRef: TrackRef,
  capturedAt: InstanteUtc,
  position: PosicaoMetros,
  ppe: EstadosEpi,
  zoneId: ZoneId.nullable(),
  /** A placa está contando esta pessoa como tempo em risco agora. Vem dela porque só ela sabe a versão da zona em uso. */
  risk: z.boolean().optional(),
});
export type AmostraRastro = z.infer<typeof AmostraRastro>;
export const LoteRastros = z.object({ deviceId: DeviceId, samples: z.array(AmostraRastro).min(1).max(500) });
export type LoteRastros = z.infer<typeof LoteRastros>;

export const ConfigBorda = z.object({
  deviceId: DeviceId,
  /** Muda sempre que alguma zona ou regra muda; a borda compara para saber se deve recarregar. */
  configVersion: z.string(),
  floor: z.object({ widthM: z.number().positive(), lengthM: z.number().positive() }),
  homographyVersion: Versao.nullable(),
  zones: z.array(ZonaVigente),
});
export type ConfigBorda = z.infer<typeof ConfigBorda>;
