import type { EstadoPresenca, Severidade } from '@sst/contracts';

/** Tokens do DESIGN.md em hexadecimal, para materiais do three (que não leem variáveis CSS). */
export const COR = {
  grafite: '#0E1011',
  superficie: '#16191B',
  elevada: '#1E2225',
  linha: '#2A2F32',
  borda: '#6B7377',
  texto: '#ECEAE4',
  secundario: '#9BA1A3',
  conforme: '#3FA66B',
  parcial: '#E5A019',
  risco: '#D9473F',
  desconhecido: '#8E9599',
} as const;

/** Fora de zona com exigência a cápsula fica neutra: verde só quando há regra cumprida. */
export const COR_PRESENCA: Record<EstadoPresenca, string> = {
  RISCO: COR.risco,
  PARCIAL: COR.parcial,
  DESCONHECIDO: COR.desconhecido,
  CONFORME: COR.conforme,
  SEM_EXIGENCIA: COR.texto,
};

/** A severidade aparece na altura do volume, não na cor (DESIGN.md, Cena 3D). */
export const ALTURA_ZONA: Record<Severidade, number> = { LOW: 0.3, MEDIUM: 0.6, HIGH: 0.9 };

export function temWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

export const movimentoReduzido = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
