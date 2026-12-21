/** Gerador determinístico (mulberry32): a mesma semente reproduz a mesma simulação. */
export function criarAleatorio(semente: number) {
  let a = semente >>> 0;
  const proximo = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(proximo, {
    entre: (min: number, max: number) => min + proximo() * (max - min),
    escolher: <T>(itens: readonly T[]): T => itens[Math.floor(proximo() * itens.length)]!,
  });
}
export type Aleatorio = ReturnType<typeof criarAleatorio>;
