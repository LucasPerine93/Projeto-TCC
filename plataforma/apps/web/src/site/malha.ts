import { useLayoutEffect } from 'react';

/**
 * A malha de 1 metro da parte clara. O piso visto de cima no fim da cena e as linhas da página usam a mesma medida,
 * então as linhas do piso continuam para baixo. O conteúdo cabe em um número inteiro de colunas.
 */
export const CABECALHO = 64;
export const malha = { m: 77, n: 16, ox: 104, W: 1440, H: 836, largo: true };

function medirMalha() {
  const W = document.documentElement.clientWidth;
  const H = window.innerHeight - CABECALHO;
  const container = Math.min(W - 48, 1232);
  const largo = W >= 1024;
  // O piso tem 8 m e deixa 1 m embaixo; no celular, o texto fica em cima dele.
  const maior = largo ? H / 9.4 : (H - 216) / 9;
  const n = Math.max(largo ? 16 : 6, Math.ceil(container / Math.max(24, maior)));
  Object.assign(malha, { m: container / n, n, ox: (W - container) / 2, W, H, largo });
  const s = document.documentElement.style;
  s.setProperty('--m', `${malha.m}px`);
  s.setProperty('--ox', `${malha.ox}px`);
}

export function useMalha() {
  useLayoutEffect(() => {
    medirMalha();
    window.addEventListener('resize', medirMalha);
    return () => window.removeEventListener('resize', medirMalha);
  }, []);
}

/** Onde o piso de 6 × 8 m fica na página: à direita do texto no desktop, embaixo dele no celular. */
export const colunaDoPiso = () => (malha.largo ? malha.n - 7 : Math.floor((malha.n - 6) / 2));
export type Lugar = { cx: number; cy: number; s: number };
export const lugarNaPagina = (): Lugar => ({ cx: malha.ox + (colunaDoPiso() + 3) * malha.m, cy: malha.H - 5 * malha.m, s: malha.m });
export function lugarNoFilme(W: number, H: number): Lugar {
  const s = Math.min(malha.m, (H - 340) / 8, (W - 60) / 7);
  return { cx: W / 2, cy: 92 + 4 * s, s };
}
/** Lugar atual, com amortecimento: ao sair do filme, o piso desliza do centro para o lugar dele na página. */
export const planta: Lugar = { cx: 0, cy: 0, s: 77 };
