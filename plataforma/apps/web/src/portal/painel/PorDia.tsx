import { useId } from 'react';
import { numero } from '@/lib/formato.ts';
import { useLargura } from './base.tsx';

/** "2026-12-23" vira "23/12". A data já é local: passar por Date mudaria o dia. */
export const diaCurto = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;

/** Passo do eixo: até três linhas acima do zero. */
export function passoDoEixo(maximo: number) {
  for (let b = 1; ; b *= 10) for (const m of [1, 2, 5]) if (b * m * 3 >= maximo) return b * m;
}

export type Coluna = { dia: string; valor: number | null; completo: boolean; destaque?: number };
export type MarcaDia = { n: number; dia: string; texto: string };
type Props = {
  dias: Coluna[]; rotulo: string; escrever: (v: number) => string;
  /** Quanto vale 1 no eixo: 60 para mostrar segundos em minutos. */
  divisor?: number;
  /** Datas em que uma ação fechou. Só marcam o dia. */
  marcas?: MarcaDia[];
  altura: number; eixo?: boolean;
  /** Dia em destaque (hoje, na tela do caso). */
  atual?: string;
  /** Meta que valia em cada dia, na mesma ordem. */
  metas?: (number | null)[];
  /** Média antes e depois de uma ação. */
  medias?: { de: string; ate: string; valor: number; nome: string }[];
};

/** Uma barra por dia. Listrado = dia incompleto ou sem dado. */
export function GraficoDias({ dias, rotulo, escrever, divisor = 1, marcas = [], altura: H, eixo = false, atual, metas, medias = [] }: Props) {
  const [ref, largura] = useLargura<HTMLDivElement>(376);
  const id = useId();
  const [x0, topo, base] = [eixo ? 34 : 0, marcas.length ? 26 : 10, H - 20];
  const maximo = Math.max(1, ...dias.map((d) => d.valor ?? 0), ...(metas ?? []).map((m) => m ?? 0)) / divisor;
  const passo = passoDoEixo(maximo);
  const teto = eixo ? Math.max(passo, Math.ceil(maximo / passo) * passo) : maximo;
  const y = (v: number) => base - (v / divisor / teto) * (base - topo);
  const col = (largura - x0) / Math.max(1, dias.length);
  const barra = Math.min(40, Math.max(2, col * 0.74));
  const x = (i: number) => x0 + col * i;
  const indice = new Map(dias.map((d, i) => [d.dia, i]));
  // Uma data a cada tantos dias, com espaço para não encostar; a primeira e a última sempre aparecem.
  const pulo = Math.max(1, Math.ceil(46 / col));
  // Com coluna larga, a data fica no meio da barra; com coluna fina, a primeira e a última encostam na borda para não cortar.
  const larga = col >= 40;
  const comData = (i: number) => i === dias.length - 1 || (i % pulo === 0 && (dias.length - 1 - i) * col >= 46);
  return (
    <div ref={ref} className="min-w-0">
      <svg role="img" aria-label={rotulo} width={largura} height={H} className="num block overflow-visible">
        <defs>
          <pattern id={`${id}s`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="6" fill="var(--color-fraca)" /></pattern>
          <pattern id={`${id}i`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3" height="6" fill="var(--color-barra)" /></pattern>
        </defs>
        {(eixo ? Array.from({ length: Math.round(teto / passo) + 1 }, (_, i) => i * passo) : [0]).map((v) => (
          <g key={v}>
            <line x1={x0} x2={largura} y1={y(v * divisor)} y2={y(v * divisor)} stroke={v ? 'var(--color-linha)' : 'var(--color-borda-controle)'} />
            {eixo && <text x={x0 - 8} y={y(v * divisor) + 4} textAnchor="end" fontSize="12" fill="var(--color-texto-secundario)">{numero(v)}</text>}
          </g>
        ))}
        {dias.map((d, i) => {
          const bx = x(i) + (col - barra) / 2;
          const titulo = `${diaCurto(d.dia)}: ${d.valor === null ? 'sem dado' : `${escrever(d.valor)}${d.completo ? '' : ', dia incompleto'}`}`;
          const cor = !d.completo ? `url(#${id}i)` : d.dia === atual ? 'var(--color-texto)' : d.destaque === undefined && eixo ? 'var(--color-barra)' : 'var(--color-fraca)';
          return (
            <g key={d.dia}>
              <title>{titulo}</title>
              {d.valor === null ? <rect x={bx} y={topo} width={barra} height={base - topo} fill={`url(#${id}s)`} />
                : <rect x={bx} y={y(d.valor)} width={barra} height={base - y(d.valor)} fill={cor} stroke={d.completo ? undefined : 'var(--color-barra)'} />}
              {d.valor !== null && d.completo && !!d.destaque && <rect x={bx} y={y(d.destaque)} width={barra} height={base - y(d.destaque)} fill="var(--color-barra)" />}
              {comData(i) && <text x={larga ? x(i) + col / 2 : i === 0 && !eixo ? 0 : i === dias.length - 1 ? largura : x(i) + col / 2} y={H - 5} textAnchor={larga ? 'middle' : i === 0 && !eixo ? 'start' : i === dias.length - 1 ? 'end' : 'middle'} fontSize="12" fill="var(--color-texto-secundario)">{diaCurto(d.dia)}</text>}
            </g>
          );
        })}
        {metas?.map((m, i) => m !== null && (
          <g key={dias[i]!.dia}>
            <line x1={x(i)} x2={x(i) + col} y1={y(m)} y2={y(m)} stroke="var(--color-risco)" strokeWidth="1.5" strokeDasharray="5 3" />
            {i > 0 && metas[i - 1] !== null && metas[i - 1] !== m && <line x1={x(i)} x2={x(i)} y1={y(metas[i - 1]!)} y2={y(m)} stroke="var(--color-risco)" strokeWidth="1.5" strokeDasharray="5 3" />}
          </g>
        ))}
        {medias.map((m) => {
          const [i, f] = [indice.get(m.de), indice.get(m.ate)];
          return i === undefined || f === undefined ? null : (
            <g key={m.de}>
              <title>{`${m.nome}: ${escrever(m.valor)}`}</title>
              <line x1={x(i)} x2={x(f) + col} y1={y(m.valor)} y2={y(m.valor)} stroke="var(--color-superficie)" strokeWidth="4.5" />
              <line x1={x(i)} x2={x(f) + col} y1={y(m.valor)} y2={y(m.valor)} stroke="var(--color-texto)" strokeWidth="2" />
            </g>
          );
        })}
        {marcas.map((m) => {
          const i = indice.get(m.dia);
          if (i === undefined) return null;
          const direita = x(i) > largura * 0.6;
          return (
            <g key={m.n}>
              <line x1={x(i)} x2={x(i)} y1={4} y2={base} stroke="var(--color-texto)" strokeWidth="1.2" />
              <text x={x(i) + (direita ? -5 : 5)} y={15} textAnchor={direita ? 'end' : 'start'} fontSize="12" fill="var(--color-texto)">{marcas.length === 1 ? m.texto : m.n}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
