import { z } from 'zod';

/** Estado ternário do EPI. UNKNOWN = "não foi possível verificar"; nunca equivale a ausência. */
export const EpiAssessment = z.enum(['PRESENT', 'NOT_DETECTED', 'UNKNOWN']);
export type EpiAssessment = z.infer<typeof EpiAssessment>;

export const ROTULO_EPI: Record<EpiAssessment, string> = {
  PRESENT: 'Presente',
  NOT_DETECTED: 'Não detectado',
  UNKNOWN: 'Não foi possível verificar',
};

/** Instante em UTC (sufixo Z obrigatório). */
export const InstanteUtc = z.iso.datetime();
export const DeviceId = z.string().regex(/^[a-z0-9][a-z0-9-]{1,62}$/);
export const ZoneId = z.string().regex(/^[A-Z][A-Z0-9-]{0,15}$/);
/** Identificador temporário de rastro, gerado por sessão. Nunca se liga a uma pessoa. */
export const TrackRef = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
export const Versao = z.int().positive();
export const Confianca = z.number().min(0).max(1);

/** Posição da base dos pés no plano do piso, em metros. */
export const PosicaoMetros = z.object({
  x: z.number().min(-1000).max(1000),
  z: z.number().min(-1000).max(1000),
});
export type PosicaoMetros = z.infer<typeof PosicaoMetros>;

export const EstadosEpi = z.object({ helmet: EpiAssessment, vest: EpiAssessment });
export type EstadosEpi = z.infer<typeof EstadosEpi>;
