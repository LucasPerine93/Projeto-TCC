export type PontoXZ = { x: number; z: number };
/** Tolerância geométrica: 1 micrômetro, muito abaixo de qualquer erro da homografia. */
const EPS = 1e-6;

function distanciaAoSegmento(p: PontoXZ, a: PontoXZ, b: PontoXZ): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const comprimento2 = dx * dx + dz * dz;
  const t = comprimento2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / comprimento2));
  return Math.hypot(p.x - (a.x + t * dx), p.z - (a.z + t * dz));
}

/** Ray casting (TCC, seção 3.6.7). Política de borda: ponto sobre aresta ou vértice está DENTRO. */
export function pontoEmPoligono(p: PontoXZ, poligono: readonly PontoXZ[]): boolean {
  let dentro = false;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const a = poligono[i]!;
    const b = poligono[j]!;
    if (distanciaAoSegmento(p, a, b) <= EPS) return true;
    if (a.z > p.z !== b.z > p.z && p.x < a.x + ((p.z - a.z) * (b.x - a.x)) / (b.z - a.z)) dentro = !dentro;
  }
  return dentro;
}

export function areaPoligono(poligono: readonly PontoXZ[]): number {
  let soma = 0;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    soma += poligono[j]!.x * poligono[i]!.z - poligono[i]!.x * poligono[j]!.z;
  }
  return Math.abs(soma) / 2;
}

const orientacao = (a: PontoXZ, b: PontoXZ, c: PontoXZ) => {
  const v = (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);
  return Math.abs(v) <= EPS ? 0 : Math.sign(v);
};

function segmentosSeTocam(a: PontoXZ, b: PontoXZ, c: PontoXZ, d: PontoXZ): boolean {
  if (orientacao(a, b, c) * orientacao(a, b, d) < 0 && orientacao(c, d, a) * orientacao(c, d, b) < 0) return true;
  return (
    distanciaAoSegmento(a, c, d) <= EPS ||
    distanciaAoSegmento(b, c, d) <= EPS ||
    distanciaAoSegmento(c, a, b) <= EPS ||
    distanciaAoSegmento(d, a, b) <= EPS
  );
}

/** Devolve a mensagem de erro, ou null se o polígono for simples e tiver área. */
export function validarPoligono(v: readonly PontoXZ[]): string | null {
  const n = v.length;
  if (n < 3) return 'A zona precisa de pelo menos 3 vértices.';
  for (let i = 0; i < n; i++) {
    const a = v[i]!;
    const b = v[(i + 1) % n]!;
    const c = v[(i + 2) % n]!;
    if (Math.hypot(a.x - b.x, a.z - b.z) <= EPS) return 'Há vértices repetidos em sequência.';
    // Arestas vizinhas só podem compartilhar o vértice comum: rejeita a aresta que volta sobre si.
    if (n > 3 && orientacao(a, b, c) === 0 && (a.x - b.x) * (c.x - b.x) + (a.z - b.z) * (c.z - b.z) > 0) {
      return 'As arestas da zona se cruzam.';
    }
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentosSeTocam(a, b, v[j]!, v[(j + 1) % n]!)) return 'As arestas da zona se cruzam.';
    }
  }
  if (areaPoligono(v) < 0.01) return 'A zona é pequena demais (menos de 0,01 m²).';
  return null;
}
