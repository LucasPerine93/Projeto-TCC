import { estadoPresenca, pontoEmPoligono, type AmostraRastroPortal, type EstadosEpi, type ZonaPlanta } from '@sst/contracts';
import { COR_PRESENCA, movimentoReduzido } from './cores.ts';
import type { Fonte, Quadro, Trilha } from './Figuras.tsx';

/** Sem posição há mais de 1,5 s, a cápsula sai de cena (DESIGN.md, Motion). */
export const SEM_DADO_MS = 1500;
const TRILHA_MS = 10_000;
/** Constante da suavização exponencial, independente da taxa de quadros. */
const K = 8;

type Vivo = { x: number; z: number; ax: number; az: number; ppe: EstadosEpi; ultimo: number; trilha: { x: number; z: number; t: number }[] };

export const zonasEm = (p: { x: number; z: number }, zonas: readonly ZonaPlanta[]) => zonas.filter((z) => z.active && pontoEmPoligono(p, z.polygonXZ));

/**
 * Posições ao vivo, fora do React: o canal SSE escreve aqui e a cena lê a cada quadro.
 * Nenhuma identidade: a chave é o rastro temporário da placa.
 */
class RastrosAoVivo {
  private readonly mapa = new Map<string, Vivo>();
  private readonly ouvintes = new Set<() => void>();
  ultimaChegada: number | null = null;

  receber(deviceId: string, amostras: readonly AmostraRastroPortal[], agoraMs = performance.now()) {
    const relogio = Date.now();
    for (const a of amostras) {
      // A idade vem do instante de captura: posição velha (cache inicial, rede lenta) não revive cápsula.
      const chegada = agoraMs - Math.max(0, relogio - Date.parse(a.capturedAt));
      const chave = `${deviceId}|${a.trackRef}`;
      const v = this.mapa.get(chave);
      if (v && chegada < v.ultimo) continue;
      if (!v) this.mapa.set(chave, { x: a.x, z: a.z, ax: a.x, az: a.z, ppe: { helmet: a.helmet, vest: a.vest }, ultimo: chegada, trilha: [{ x: a.x, z: a.z, t: chegada }] });
      else {
        Object.assign(v, { ax: a.x, az: a.z, ppe: { helmet: a.helmet, vest: a.vest }, ultimo: chegada });
        v.trilha.push({ x: a.x, z: a.z, t: chegada });
      }
    }
    this.ultimaChegada = relogio;
    this.ouvintes.forEach((f) => f());
  }

  ouvir(f: () => void) {
    this.ouvintes.add(f);
    return () => void this.ouvintes.delete(f);
  }

  /** Lista para o painel: posição atual e estado, sem o rastro. */
  presentes(agoraMs = performance.now()) {
    return [...this.mapa.values()].filter((v) => agoraMs - v.ultimo <= SEM_DADO_MS).map((v) => ({ x: v.ax, z: v.az, ppe: v.ppe }));
  }

  fonte(zonas: () => readonly ZonaPlanta[]): Fonte {
    return (agora, dt) => {
      const a = movimentoReduzido() ? 1 : 1 - Math.exp(-K * dt);
      const q: Quadro = { figuras: [], trilhas: [], animando: false };
      for (const [chave, v] of this.mapa) {
        if (agora - v.ultimo > SEM_DADO_MS) {
          this.mapa.delete(chave);
          continue;
        }
        v.x += (v.ax - v.x) * a;
        v.z += (v.az - v.z) * a;
        v.trilha = v.trilha.filter((p) => agora - p.t < TRILHA_MS);
        const trilha: Trilha = v.trilha.map((p) => ({ x: p.x, z: p.z, idade: (agora - p.t) / TRILHA_MS }));
        trilha.push({ x: v.x, z: v.z, idade: 0 });
        q.trilhas.push(trilha);
        q.figuras.push({ x: v.x, z: v.z, cor: COR_PRESENCA[estadoPresenca(v.ppe, zonasEm(v, zonas()))] });
      }
      // Enquanto houver cápsulas, o rastro envelhece a cada quadro: a cena continua animando.
      q.animando = this.mapa.size > 0;
      return q;
    };
  }
}

export const rastrosAoVivo = new RastrosAoVivo();
