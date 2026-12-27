import { horaLocal, TURNOS } from '@sst/contracts';
import type { Aleatorio } from '../aleatorio.ts';

/** Lugar aonde as pessoas vão, em fração do piso (0 a 1), com folga em volta, peso na escolha e tempo parado. */
export type Posto = { x: number; z: number; folgaX: number; folgaZ: number; peso: number; pausaMs: readonly [number, number] };

/** Como o piso simulado é ocupado. São parâmetros inventados do simulador, não medidas de uma fábrica. */
export type Ritmo = {
  /** Pessoas no piso naquele instante. Sem isso, vale a quantidade fixa do Mundo. */
  pessoas?: (instante: number) => number;
  permanenciaMs: readonly [number, number];
  /** Chance de o EPI estar presente e de não ser detectado a cada sorteio; o resto é "sem verificação". */
  epi: { presente: number; ausente: number };
  /** Intervalo médio entre sorteios do estado de cada EPI. */
  trocaMs: { helmet: number; vest: number };
  /** Sem postos, o destino é qualquer ponto do piso. */
  postos?: readonly Posto[];
  pausaMs: readonly [number, number];
};

/** Movimento sem parar, com muita ocorrência: bom para demonstração ao vivo e testes. É o padrão do `npm run dev`. */
export const RITMO_CONTINUO: Ritmo = {
  permanenciaMs: [60_000, 180_000], epi: { presente: 0.7, ausente: 0.2 }, trocaMs: { helmet: 15_000, vest: 20_000 }, pausaMs: [1000, 6000],
};

/** Feriados nacionais de data fixa. Os móveis (Carnaval, Sexta-feira Santa, Corpus Christi) ficam de fora. */
const FERIADOS = new Set(['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25']);
/** Dia (AAAA-MM-DD) com gente no piso: segunda a sexta, fora de feriado. */
export function diaDeOperacao(dia: string): boolean {
  const semana = new Date(`${dia}T12:00:00Z`).getUTCDay();
  return semana !== 0 && semana !== 6 && !FERIADOS.has(dia.slice(5));
}

const EQUIPE = 4;
const [ABRE, FECHA] = [Math.min(...TURNOS.map((t) => t.inicioH)), Math.max(...TURNOS.map((t) => t.fimH))];
/** Equipe por hora local: chegada e saída aos poucos, almoço às 12h, ninguém fora do turno. */
export function pessoasNaHora(hora: number): number {
  if (hora < ABRE || hora >= FECHA) return 0;
  if (hora === 12) return 1;
  return hora === ABRE || hora === FECHA - 1 ? EQUIPE / 2 : EQUIPE;
}

/** Um dia de trabalho comum. O sorteio do dia muda só o quanto a equipe esquece o EPI, para os dias não saírem iguais. */
export function ritmoDeTurno(rnd: Aleatorio): Ritmo {
  const ausente = 0.02 * rnd.entre(0.5, 2);
  let horaEmCache = -1;
  let pessoas = 0;
  return {
    pessoas: (instante) => {
      const h = Math.floor(instante / 3_600_000);
      if (h !== horaEmCache) {
        const { dia, hora } = horaLocal(instante);
        horaEmCache = h;
        pessoas = diaDeOperacao(dia) ? pessoasNaHora(hora) : 0;
      }
      return pessoas;
    },
    permanenciaMs: [30 * 60_000, 120 * 60_000],
    epi: { presente: 0.96 - ausente, ausente },
    trocaMs: { helmet: 5 * 60_000, vest: 5 * 60_000 },
    postos: [
      { x: 0.25, z: 0.66, folgaX: 0.17, folgaZ: 0.25, peso: 60, pausaMs: [60_000, 300_000] }, // bancada
      { x: 0.5, z: 0.15, folgaX: 0.42, folgaZ: 0.1, peso: 25, pausaMs: [5_000, 30_000] }, // circulação
      { x: 0.5, z: 0.33, folgaX: 0.4, folgaZ: 0.03, peso: 10, pausaMs: [5_000, 60_000] }, // entre a circulação e as zonas
      { x: 0.78, z: 0.65, folgaX: 0.12, folgaZ: 0.18, peso: 5, pausaMs: [10_000, 60_000] }, // entorno da máquina
    ],
    pausaMs: [0, 0],
  };
}
