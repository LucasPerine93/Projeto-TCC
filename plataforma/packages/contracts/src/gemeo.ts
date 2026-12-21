import { z } from 'zod';
import { InstanteUtc, type EpiAssessment, type EstadosEpi } from './comum.ts';
import type { EventoResumo } from './portal.ts';
import { CodigoEpi, PoligonoXZ, Severidade } from './zona.ts';

// Gêmeo digital, editor de zonas, mapa de calor e replay (Fase 5).

/** Arredonda ao centímetro: a homografia não resolve menos que isso, e evita ruído de ponto flutuante na versão. */
const cm = (v: number) => Math.round(v * 100) / 100;

export const PedidoSalvarZona = z.object({
  name: z.string().trim().min(1, 'Dê um nome à zona.').max(80),
  severity: Severidade,
  restricted: z.boolean(),
  polygonXZ: z
    .array(z.object({ x: z.number().finite(), z: z.number().finite() }))
    .transform((v) => v.map((p) => ({ x: cm(p.x), z: cm(p.z) })))
    .pipe(PoligonoXZ),
  requiredEpi: z.array(CodigoEpi).max(8).transform((l) => [...new Set(l)].sort()),
});
export type PedidoSalvarZona = z.input<typeof PedidoSalvarZona>;

/** Edição otimista: a versão que o editor abriu. Se outra pessoa salvou antes, 409 ZONE_VERSION_CONFLICT. */
export const PedidoAtualizarZona = PedidoSalvarZona.extend({ versaoBase: z.int().positive() });
export type PedidoAtualizarZona = z.input<typeof PedidoAtualizarZona>;
export const PedidoAtivarZona = z.object({ active: z.boolean(), versaoBase: z.int().positive() });

export type ZonaPlanta = {
  id: string;
  name: string;
  severity: z.infer<typeof Severidade>;
  restricted: boolean;
  version: number;
  active: boolean;
  polygonXZ: { x: number; z: number }[];
  requiredEpi: CodigoEpi[];
};

/** Pose da câmera física, só para desenhar o frustum. Metros e graus. */
export type PoseCamera = { position: { x: number; y: number; z: number }; target: { x: number; z: number }; fovDeg: number; aspect: number };
export type Planta = { piso: { widthM: number; lengthM: number }; zonas: ZonaPlanta[]; camera: PoseCamera | null };

export type VersaoZona = {
  version: number;
  name: string;
  severity: z.infer<typeof Severidade>;
  restricted: boolean;
  polygonXZ: { x: number; z: number }[];
  requiredEpi: CodigoEpi[];
  createdAt: string;
  createdBy: { id: string; name: string } | null;
};

/** Posição sem identidade. `trackRef` é temporário e trocado a cada sessão do rastreador. */
export type AmostraRastroPortal = { trackRef: string; capturedAt: string; x: number; z: number; helmet: EpiAssessment; vest: EpiAssessment; zoneId: string | null };
export type LoteRastroPortal = { deviceId: string; simulado: boolean; amostras: AmostraRastroPortal[] };

export type Gemeo = {
  planta: Planta;
  /** Ocorrências confirmadas ainda sem EVENT_RESOLVED, das últimas 2 h. */
  abertos: EventoResumo[];
  /** Posições dos últimos 10 s, por dispositivo, para a cena não abrir vazia. */
  rastros: LoteRastroPortal[];
  simulado: boolean;
};

export const BaseCalor = z.enum(['eventos', 'permanencia']);
export type BaseCalor = z.infer<typeof BaseCalor>;
export const FiltroCalor = z.object({ de: InstanteUtc.optional(), ate: InstanteUtc.optional(), base: BaseCalor.default('eventos') });
export const TAMANHO_CELULA_M = 0.5;
export type CelulaCalor = { i: number; k: number; valor: number };
export type MapaCalor = {
  base: BaseCalor;
  celulaM: number;
  de: string;
  ate: string;
  piso: { widthM: number; lengthM: number };
  celulas: CelulaCalor[];
  total: number;
  maximo: number;
  simulado: boolean;
  /** Permanência só existe dentro da retenção das posições (24 h); antes disso o mapa fica incompleto. */
  alemDaRetencao: boolean;
};

export const FiltroReplay = z.object({ de: InstanteUtc, ate: InstanteUtc });
/** [ms desde `de`, x, z, capacete, colete] com estados P, N ou U. */
export type PontoReplay = [number, number, number, 'P' | 'N' | 'U', 'P' | 'N' | 'U'];
export type TrilhaReplay = { trackRef: string; pontos: PontoReplay[] };
export type Replay = { de: string; ate: string; trilhas: TrilhaReplay[]; eventos: EventoResumo[]; simulado: boolean };
export const DURACAO_MAX_REPLAY_MIN = 30;

export const CODIGO_ESTADO: Record<EpiAssessment, 'P' | 'N' | 'U'> = { PRESENT: 'P', NOT_DETECTED: 'N', UNKNOWN: 'U' };
export const ESTADO_DO_CODIGO: Record<'P' | 'N' | 'U', EpiAssessment> = { P: 'PRESENT', N: 'NOT_DETECTED', U: 'UNKNOWN' };

/**
 * Cor da cápsula no gêmeo (B.7, item 3). Só vale dentro de zona com regra: fora dela nada é exigido,
 * e a cápsula fica neutra em vez de "conforme". UNKNOWN nunca vira ausência.
 */
export type EstadoPresenca = 'RISCO' | 'PARCIAL' | 'DESCONHECIDO' | 'CONFORME' | 'SEM_EXIGENCIA';
const ORDEM: EstadoPresenca[] = ['SEM_EXIGENCIA', 'CONFORME', 'DESCONHECIDO', 'PARCIAL', 'RISCO'];

export function estadoPresenca(ppe: EstadosEpi, zonas: readonly { restricted: boolean; requiredEpi: readonly CodigoEpi[] }[]): EstadoPresenca {
  let pior: EstadoPresenca = 'SEM_EXIGENCIA';
  for (const z of zonas) {
    const exigidos = z.requiredEpi.map((c) => (c === 'HELMET' ? ppe.helmet : ppe.vest));
    let e: EstadoPresenca;
    if (exigidos.includes('NOT_DETECTED')) e = z.restricted ? 'RISCO' : 'PARCIAL';
    else if (z.restricted && exigidos.length === 0) e = 'RISCO';
    else if (exigidos.includes('UNKNOWN')) e = 'DESCONHECIDO';
    else if (exigidos.length > 0 || z.restricted) e = 'CONFORME';
    else e = 'SEM_EXIGENCIA';
    if (ORDEM.indexOf(e) > ORDEM.indexOf(pior)) pior = e;
  }
  return pior;
}

export const ROTULO_PRESENCA: Record<EstadoPresenca, string> = {
  RISCO: 'Zona de risco sem o EPI exigido',
  PARCIAL: 'EPI exigido não detectado',
  DESCONHECIDO: 'Não foi possível verificar',
  CONFORME: 'EPIs exigidos presentes',
  SEM_EXIGENCIA: 'Fora de zona com exigência',
};

/** Vértices dentro do piso, com 1 cm de folga para arredondamento. */
export function foraDoPiso(poligono: readonly { x: number; z: number }[], piso: { widthM: number; lengthM: number }): boolean {
  return poligono.some((p) => p.x < -0.01 || p.z < -0.01 || p.x > piso.widthM + 0.01 || p.z > piso.lengthM + 0.01);
}
