/**
 * Espera exponencial com variação aleatória (TCC 3.6.2):
 *   t(k) = min(tMax, t0 · 2^k) · (1 + δ),  δ ~ U(-0,2; 0,2)
 * k = tentativas já feitas. t0 e tMax são de demonstração, não otimizados por ensaio.
 */
export function espera(k: number, { t0 = 1000, tMax = 60_000, aleatorio = Math.random } = {}): number {
  const delta = (aleatorio() * 2 - 1) * 0.2;
  return Math.min(tMax, t0 * 2 ** k) * (1 + delta);
}
