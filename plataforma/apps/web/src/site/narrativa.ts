import { create } from 'zustand';

/** Partes da cena. O índice é a coordenada `g` que a cena 3D lê: 4,5 é a metade da parte "zonas". */
export const INDICE = { inicio: 0, camera: 2, 'pixel-ao-piso': 3, zonas: 4, offline: 5 } as const;

/**
 * Valores contínuos lidos pela cena a cada quadro, sem passar pelo React.
 * Na rolagem, `g`, `topo` e `claro` perseguem `alvo` com amortecimento. No "Assistir", o filme escreve direto.
 */
export const narrativa = {
  alvo: { g: 0, topo: 0, claro: 0 },
  g: 0,
  /** 1: a câmera está bem em cima do piso. */
  topo: 0,
  /** 1: o piso virou planta desenhada, no claro. */
  claro: 0,
  filme: false,
  /** 1: o trabalhador desenhado no lugar da cápsula 0. Só existe no filme. */
  figura: 0,
  /** Quanto das caixas de detecção aparece. */
  caixas: 1,
  /** Quanto das outras pessoas aparece. */
  outros: 1,
  /** 1: a pessoa 0 fica parada no centro do quadro. */
  foco: 0,
  /** 1: a câmera da cena fecha no trabalhador. */
  perto: 0,
};

type Chave = readonly [entrada: number, saida: number];
export function interpolar(chaves: readonly Chave[], v: number) {
  if (v <= chaves[0]![0]) return chaves[0]![1];
  for (let i = 1; i < chaves.length; i++) {
    const [b, vb] = chaves[i]!;
    const [a, va] = chaves[i - 1]!;
    if (v <= b) return va + ((vb - va) * (v - a)) / (b - a);
  }
  return chaves.at(-1)![1];
}

// ---------- Rolagem: `u` é medido em telas a partir do topo ----------

type Roteiro = { telas: number; g: Chave[]; topo: Chave[]; claro: Chave[]; etapas: { id: string; nome: string; de: number; parada: number }[] };

/** Primeira visita: a cena inteira, uma ideia por tela. */
const COMPLETO: Roteiro = {
  telas: 4.5,
  g: [[0, 0], [0.25, 0.3], [0.7, 2.47], [1.1, 2.93], [1.85, 3.95], [2, 4.18], [2.9, 4.98], [2.96, 5.02], [3.6, 5.93], [4, 6]],
  topo: [[3.55, 0], [4.02, 1]],
  claro: [[3.92, 0], [4.2, 1]],
  etapas: [
    { id: 'inicio', nome: 'Início', de: 0, parada: 0 },
    { id: 'camera', nome: 'Câmera', de: 0.42, parada: 0.9 },
    { id: 'posicao', nome: 'Posição', de: 1.18, parada: 1.75 },
    { id: 'risco', nome: 'Área de risco', de: 1.95, parada: 2.5 },
    { id: 'rede', nome: 'Sem internet', de: 2.93, parada: 3.3 },
    { id: 'mapa', nome: 'Mapa', de: 4.02, parada: 4.35 },
  ],
};
/** Quem já assistiu: da abertura direto para o piso visto de cima. */
const CURTO: Roteiro = {
  telas: 1.1,
  g: [[0, 0]],
  topo: [[0.12, 0], [0.7, 1]],
  claro: [[0.58, 0], [0.88, 1]],
  etapas: [{ id: 'inicio', nome: 'Início', de: 0, parada: 0 }, { id: 'mapa', nome: 'Mapa', de: 0.74, parada: 1.05 }],
};
export const roteiro = (visto: boolean) => (visto ? CURTO : COMPLETO);
export function alvoDaRolagem(r: Roteiro, u: number) {
  narrativa.alvo = { g: interpolar(r.g, u), topo: interpolar(r.topo, u), claro: interpolar(r.claro, u) };
}
export const etapaDaRolagem = (r: Roteiro, u: number) => r.etapas[r.etapas.findLastIndex((e) => u >= e.de)]!.id;
/** Leva a cena para o alvo sem animar: na chegada à página e na saída do filme. */
export const saltar = () => Object.assign(narrativa, narrativa.alvo);

/** `visto` vale para a visita: quem já assistiu não precisa rolar a mesma história. */
export const useFilme = create<{ etapa: string; visto: boolean }>(() => ({ etapa: 'inicio', visto: false }));

// ---------- "Assistir": o mesmo cenário em 50 segundos ----------

export const DURACAO = 50;
export const LEGENDAS = [
  { de: 0, etapa: 'inicio', texto: 'Este é um trabalhador. Aqui, ele precisa de capacete e colete.' },
  { de: 5.5, etapa: 'camera', texto: 'Uma câmera comum olha a cena, e uma placa procura os dois equipamentos.' },
  { de: 12.5, etapa: 'camera', texto: 'O sistema não reconhece rosto. Para ele, é só alguém em um ponto do piso.' },
  { de: 18.5, etapa: 'posicao', texto: 'Quatro pontos marcados no piso dizem onde cada pessoa está, em metros.' },
  { de: 26.5, etapa: 'risco', texto: 'Quando alguém entra na área de risco, isso vira um registro.' },
  { de: 35.5, etapa: 'rede', texto: 'Sem internet, a placa continua trabalhando e guarda tudo.' },
  { de: 43, etapa: 'mapa', texto: 'Visto de cima, tudo vira um mapa. Agora tente atravessar você.' },
] as const;
export const legendaEm = (t: number) => LEGENDAS.findLastIndex((l) => t >= l.de);
/** A partir daqui o fundo já é claro e os textos do filme trocam de cor. */
export const CLAREOU = 46.1;

const FILME: Chave[] = [[0, 2.5], [18, 2.9], [19, 3], [25.5, 3.95], [26.7, 4.18], [35.5, 4.98], [36.1, 5.02], [42.6, 5.93], [44, 6]];
export function quadroDoFilme(t: number) {
  narrativa.g = interpolar(FILME, t);
  narrativa.figura = interpolar([[13, 1], [14.8, 0]], t);
  narrativa.caixas = interpolar([[9, 0], [9.8, 1]], t);
  narrativa.outros = interpolar([[13.6, 0], [15.2, 1]], t);
  narrativa.foco = interpolar([[14.8, 1], [18.5, 0]], t);
  narrativa.perto = interpolar([[5.2, 1], [9, 0]], t);
  narrativa.topo = interpolar([[42.8, 0], [45.8, 1]], t);
  narrativa.claro = interpolar([[45.4, 0], [46.8, 1]], t);
}
export const sairDoFilme = () => Object.assign(narrativa, { filme: false, figura: 0, caixas: 1, outros: 1, foco: 0, perto: 0 });
