import { calcularHomografia, pixelParaMetro, type Matriz3, type Pixel, type PontoXZ } from '@sst/contracts';

/**
 * Fatos geométricos da narrativa do site. A cena 3D, o texto e a versão estática leem daqui,
 * então o que se vê, o que se lê e o que se calcula são os mesmos números.
 * Nada aqui é medição: é a câmera virtual da página e trabalhadores abstratos (ilustração).
 */

export const PISO = { widthM: 6, lengthM: 8 } as const;

/** As mesmas três zonas do seed de demonstração da plataforma. */
export const ZONAS = [
  { id: 'Z01', nome: 'Circulação', altura: 0.3, risco: false, exige: 'colete', poligono: ret(0.25, 0.25, 5.75, 2.25) },
  { id: 'Z02', nome: 'Bancada de montagem', altura: 0.6, risco: false, exige: 'capacete e colete', poligono: ret(0.25, 3, 2.75, 7.5) },
  {
    id: 'Z03', nome: 'Entorno da máquina', altura: 0.9, risco: true, exige: 'capacete e colete',
    poligono: [{ x: 3.5, z: 3.5 }, { x: 5.75, z: 3 }, { x: 5.75, z: 7 }, { x: 4.25, z: 7.5 }, { x: 3.25, z: 5.5 }],
  },
] as const;

function ret(x0: number, z0: number, x1: number, z1: number): PontoXZ[] {
  return [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }];
}

// ---------- Câmera virtual CAM-01 (modelo pinhole, imagem de 640 × 480) ----------

type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};

export const CAMERA = {
  posicao: [3, 3.4, 11.2] as V3,
  alvo: [3, 0, 3.8] as V3,
  fovV: 58,
  largura: 640,
  altura: 480,
};

const frente = norm(sub(CAMERA.alvo, CAMERA.posicao));
const direita = norm(cross(frente, [0, 1, 0]));
const cima = cross(direita, frente);
const tanV = Math.tan((CAMERA.fovV * Math.PI) / 360);
const tanH = (tanV * CAMERA.largura) / CAMERA.altura;
export const TAN_IMAGEM = { v: tanV, h: tanH };

/** Ponto do mundo (metros) para pixel da câmera virtual. */
export function projetar(p: V3): Pixel {
  const d = sub(p, CAMERA.posicao);
  const zc = dot(d, frente);
  const nx = dot(d, direita) / zc / tanH;
  const ny = dot(d, cima) / zc / tanV;
  return { x: ((nx + 1) / 2) * CAMERA.largura, y: ((1 - ny) / 2) * CAMERA.altura };
}

/** Pixel (u, v) para o ponto correspondente no plano da imagem, a `dist` metros à frente da câmera. */
export function noPlanoDaImagem(p: Pixel, dist: number): V3 {
  const nx = (p.x / CAMERA.largura) * 2 - 1;
  const ny = 1 - (p.y / CAMERA.altura) * 2;
  const c = CAMERA.posicao;
  return [0, 1, 2].map((i) => c[i]! + dist * (frente[i]! + nx * tanH * direita[i]! + ny * tanV * cima[i]!)) as V3;
}

/** Cantos do piso na ordem da calibração do TCC: (0,0), (L,0), (L,C), (0,C). */
export const CANTOS: PontoXZ[] = [
  { x: 0, z: 0 }, { x: PISO.widthM, z: 0 }, { x: PISO.widthM, z: PISO.lengthM }, { x: 0, z: PISO.lengthM },
];
/** Onde os quatro cantos aparecem na imagem, arredondados ao pixel, como numa calibração clicada. */
export const PIXELS_CALIBRACAO: Pixel[] = CANTOS.map((c) => {
  const p = projetar([c.x, 0, c.z]);
  return { x: Math.round(p.x), y: Math.round(p.y) };
});
/** H calculada pelo mesmo método da plataforma (packages/contracts). */
export const H: Matriz3 = calcularHomografia(PIXELS_CALIBRACAO, CANTOS)!;
export const pixelParaPiso = (p: Pixel) => pixelParaMetro(H, p);

// ---------- Trabalhadores abstratos ----------

type Caminho = { cx: number; ax: number; cz: number; az: number; wx: number; wz: number; fx: number; fz: number };
/** Laços suaves que não entram na Z03: a entrada na zona de risco é só a do roteiro da seção 5. */
const CAMINHOS: Caminho[] = [
  { cx: 1.5, ax: 0.9, cz: 5.2, az: 1.8, wx: 0.23, wz: 0.17, fx: 0, fz: 1.1 },
  { cx: 4.2, ax: 1.2, cz: 1.3, az: 0.7, wx: 0.19, wz: 0.29, fx: 2.1, fz: 0.3 },
  { cx: 2.95, ax: 0.15, cz: 5.0, az: 2.2, wx: 0.31, wz: 0.14, fx: 0.7, fz: 2.4 },
  { cx: 1.4, ax: 0.9, cz: 1.25, az: 0.7, wx: 0.26, wz: 0.21, fx: 1.6, fz: 0.9 },
];
export const N_LIVRES = CAMINHOS.length;

export function posicaoLivre(i: number, t: number): PontoXZ {
  const c = CAMINHOS[i]!;
  return { x: c.cx + c.ax * Math.sin(c.wx * t + c.fx), z: c.cz + c.az * Math.sin(c.wz * t + c.fz) };
}

/** Estados dos EPIs que o quadro da seção 3 mostra para cada trabalhador livre. */
export const EPI_LIVRES = [
  { capacete: 'PRESENT', colete: 'PRESENT' },
  { capacete: 'NOT_DETECTED', colete: 'PRESENT' },
  { capacete: 'UNKNOWN', colete: 'PRESENT' },
  { capacete: 'PRESENT', colete: 'PRESENT' },
] as const;

// ---------- Utilidades de roteiro ----------

export const limitar = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const faixa = (v: number, a: number, b: number) => limitar((v - a) / (b - a));
export const suave = (t: number) => t * t * (3 - 2 * t);
const mistura = (a: PontoXZ, b: PontoXZ, t: number): PontoXZ => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });

// ---------- Seção 5: entrada na zona de risco (Figura 6 do TCC) ----------

export const ETAPAS_ZONA = ['Zonas', 'Normal', 'Suspeito', 'Confirmado', 'Resolvido'] as const;
const ROTA_ZONA = { a: { x: 4.6, z: 7.9 }, b: { x: 4.7, z: 5.3 }, c: { x: 5.0, z: 2.7 } };

/** Etapa da história da zona a partir do progresso local da seção (0 a 1). */
export function etapaZona(p: number) {
  if (p < 0.18) return 0;
  if (p < 0.27) return 1;
  if (p < 0.46) return 2;
  if (p < 0.82) return 3;
  return 4;
}

export function posicaoRoteiro(p: number): PontoXZ {
  if (p < 0.4) return mistura(ROTA_ZONA.a, ROTA_ZONA.b, suave(faixa(p, 0.18, 0.4)));
  return mistura(ROTA_ZONA.b, ROTA_ZONA.c, suave(faixa(p, 0.7, 0.88)));
}

// ---------- Seção 6: queda de rede e Outbox ----------

export const ETAPAS_REDE = ['Em linha', 'Rede caiu', 'Esperando a rede', 'Rede voltou', 'Reenvio', 'Sincronizado'] as const;
export const N_FILA = 5;

export function etapaRede(p: number) {
  if (p < 0.12) return 0;
  if (p < 0.2) return 1;
  if (p < 0.55) return 2;
  if (p < 0.64) return 3;
  if (p < 0.92) return 4;
  return 5;
}

/** Quantos eventos estão na Outbox e quantos já chegaram ao servidor neste ponto da história. */
export function contagemRede(p: number) {
  const gerados = Math.min(N_FILA, Math.floor(faixa(p, 0.2, 0.55) * N_FILA + (p >= 0.2 ? 1 : 0)));
  const enviados = Math.floor(faixa(p, 0.64, 0.9) * N_FILA + 1e-9);
  return { pendentes: Math.max(0, gerados - enviados), noServidor: enviados };
}

/** Pontos do enlace placa → servidor, contornando o canto do piso. */
export const PLACA: V3 = [3, 0.12, 10.4];
export const SERVIDOR: V3 = [9.4, 0.5, 4];
export const ROTA_REDE: V3[] = [[3.35, 0.06, 10.4], [9.4, 0.06, 10.4], [9.4, 0.06, 4.45]];
export const TORRE: V3 = [6.55, 0, 7.75];
