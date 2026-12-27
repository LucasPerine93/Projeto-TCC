import type { PontoXZ } from './geometria.ts';

export type Pixel = { x: number; y: number };
/** Matriz 3x3 em ordem de linha, normalizada com h33 = 1. */
export type Matriz3 = readonly [number, number, number, number, number, number, number, number, number];

/**
 * Homografia por quatro correspondências pixel -> piso (TCC, seções 2.3 e 3.4).
 * A borda resolve A·h = 0 por SVD; com exatamente quatro pontos a solução é única, e aqui
 * o mesmo sistema é resolvido com h33 = 1 por eliminação de Gauss com pivotamento parcial.
 * Retorna null em configuração degenerada (por exemplo, três pontos colineares).
 */
export function calcularHomografia(pixels: readonly Pixel[], piso: readonly PontoXZ[]): Matriz3 | null {
  if (pixels.length !== 4 || piso.length !== 4) return null;
  // Escala dos pixels para condicionar o sistema; desfeita no fim.
  const s = Math.max(1, ...pixels.flatMap((p) => [Math.abs(p.x), Math.abs(p.y)]));
  const m: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const x = pixels[i]!.x / s;
    const y = pixels[i]!.y / s;
    const { x: X, z: Z } = piso[i]!;
    m.push([x, y, 1, 0, 0, 0, -X * x, -X * y, X], [0, 0, 0, x, y, 1, -Z * x, -Z * y, Z]);
  }
  for (let c = 0; c < 8; c++) {
    let pivo = c;
    for (let l = c + 1; l < 8; l++) if (Math.abs(m[l]![c]!) > Math.abs(m[pivo]![c]!)) pivo = l;
    if (Math.abs(m[pivo]![c]!) < 1e-9) return null;
    [m[c], m[pivo]] = [m[pivo]!, m[c]!];
    for (let l = 0; l < 8; l++) {
      if (l === c) continue;
      const f = m[l]![c]! / m[c]![c]!;
      for (let k = c; k < 9; k++) m[l]![k]! -= f * m[c]![k]!;
    }
  }
  const h = m.map((linha, i) => linha[8]! / linha[i]!) as [number, number, number, number, number, number, number, number];
  return [h[0] / s, h[1] / s, h[2], h[3] / s, h[4] / s, h[5], h[6] / s, h[7] / s, 1];
}

/** O caminho de volta: de um ponto do piso, em metros, para o pixel da imagem. Nulo quando a calibração não serve. */
export function calcularHomografiaInversa(pixels: readonly Pixel[], piso: readonly PontoXZ[]): Matriz3 | null {
  return calcularHomografia(piso.map((p) => ({ x: p.x, y: p.z })), pixels.map((p) => ({ x: p.x, z: p.y })));
}
export function metroParaPixel(h: Matriz3, p: PontoXZ): Pixel | null {
  const r = pixelParaMetro(h, { x: p.x, y: p.z });
  return r && { x: r.x, y: r.z };
}

export function pixelParaMetro(h: Matriz3, p: Pixel): PontoXZ | null {
  const w = h[6] * p.x + h[7] * p.y + h[8];
  if (Math.abs(w) < 1e-9) return null;
  return { x: (h[0] * p.x + h[1] * p.y + h[2]) / w, z: (h[3] * p.x + h[4] * p.y + h[5]) / w };
}
