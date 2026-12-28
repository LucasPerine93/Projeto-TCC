import { cn } from 'cn';
import { memo } from 'react';
import { ZONAS, projetar } from './cenario.ts';

/** A sala do simulador vista pela câmera virtual do site, em desenho plano. Usada na travessia e nas folhas de "Como funciona". */
export const VISTA = '0 62 640 368';
export type Epi = { capacete: boolean; colete: boolean };
type Ponto3 = readonly [number, number, number];

export const pt = (x: number, z: number, y = 0) => projetar([x, y, z]);
const pts = (ps: readonly Ponto3[]) => ps.map((p) => { const q = projetar([...p]); return `${q.x.toFixed(1)},${q.y.toFixed(1)}`; }).join(' ');
const noPiso = (ps: readonly { x: number; z: number }[]) => pts(ps.map((p) => [p.x, 0, p.z] as const));
const linha = (a: Ponto3, b: Ponto3) => `M${pts([a])}L${pts([b])}`;

export const GRADE_1M = [...Array.from({ length: 7 }, (_, i) => linha([i, 0, 0], [i, 0, 8])), ...Array.from({ length: 9 }, (_, i) => linha([0, 0, i], [6, 0, i]))].join('');
export const CONTORNO = ZONAS.map((z) => noPiso(z.poligono));

/** Bloco reto: só as faces que a câmera vê (ela fica em x = 3, no alto). */
function Bloco({ x, z, h, cores, y = 0 }: { x: [number, number]; z: [number, number]; h: number; y?: number; cores: [topo: string, frente: string, lado: string] }) {
  const lado = x[0] > 3 ? x[0] : x[1];
  return (
    <g stroke="#0e1011" strokeWidth="0.8" strokeLinejoin="round">
      <polygon points={pts([[lado, y, z[0]], [lado, h, z[0]], [lado, h, z[1]], [lado, y, z[1]]])} fill={cores[2]} />
      <polygon points={pts([[x[0], h, z[0]], [x[1], h, z[0]], [x[1], h, z[1]], [x[0], h, z[1]]])} fill={cores[0]} />
      <polygon points={pts([[x[0], y, z[1]], [x[1], y, z[1]], [x[1], h, z[1]], [x[0], h, z[1]]])} fill={cores[1]} />
    </g>
  );
}
const ACO: [string, string, string] = ['#66737a', '#48545a', '#38434a'];

export const Maquina = memo(() => (
  <g>
    <Bloco x={[4.35, 5.3]} z={[4.7, 5.7]} h={0.95} cores={ACO} />
    <Bloco x={[4.35, 5.3]} z={[4.7, 5.05]} h={1.85} y={0.95} cores={ACO} />
    <polygon points={pts([[4.5, 1.15, 5.05], [5.15, 1.15, 5.05], [5.15, 1.65, 5.05], [4.5, 1.65, 5.05]])} fill="#1b2023" />
    <polygon points={pts([[4.45, 0.62, 5.7], [5.2, 0.62, 5.7], [5.2, 0.76, 5.7], [4.45, 0.76, 5.7]])} fill="#f2a900" />
  </g>
));
export const Bancada = memo(() => (
  <g>
    <Bloco x={[0.35, 1.1]} z={[3.4, 7.1]} h={0.85} cores={['#5b666b', '#414b50', '#333c41']} />
    <Bloco x={[0.5, 0.85]} z={[4, 4.5]} y={0.85} h={1.1} cores={ACO} /><Bloco x={[0.5, 0.85]} z={[5.4, 5.8]} y={0.85} h={1.05} cores={ACO} />
  </g>
));

/** Paredes, piso, zonas e a porta de saída. `risco`: quanto o vermelho da área acende. */
export const Sala = memo(function Sala({ risco = 0, saida = true, rotulos }: { risco?: number; saida?: boolean; rotulos?: boolean }) {
  return (
    <g>
      <rect y="0" width="640" height="480" fill="#0e1011" />
      <polygon points={pts([[0, 0, 0], [6, 0, 0], [6, 2.7, 0], [0, 2.7, 0]])} fill="#20272a" />
      <polygon points={pts([[0, 0, 0], [0, 2.7, 0], [0, 2.7, 8], [0, 0, 8]])} fill="#191f21" /><polygon points={pts([[6, 0, 0], [6, 2.7, 0], [6, 2.7, 8], [6, 0, 8]])} fill="#191f21" />
      <polygon points={pts([[0, 0, 0], [6, 0, 0], [6, 0, 8], [0, 0, 8]])} fill="#30383c" />
      <path d={GRADE_1M} stroke="#48545a" strokeWidth="1" fill="none" />
      {saida && <polygon points={pts([[4.6, 0, 0], [5.5, 0, 0], [5.5, 2, 0], [4.6, 2, 0]])} fill="#eceae4" />}
      {saida && <polygon points={pts([[4.6, 0, 0], [5.5, 0, 0], [5.8, 0, 1.3], [4.7, 0, 1.3]])} fill="#eceae4" fillOpacity=".14" />}
      {ZONAS.map((z, i) => <polygon key={z.id} points={CONTORNO[i]} fill={z.risco ? '#d9473f' : 'none'} fillOpacity={0.2 + risco * 0.35} stroke={z.risco ? '#ff6a5e' : '#8e9599'} strokeWidth="1.6" strokeDasharray={z.risco ? undefined : '6 5'} />)}
      {rotulos && (
        <g className="cena-texto" fill="#eceae4">
          {saida && <text {...pt(5.05, 0, 2.18)} textAnchor="middle" fontWeight="600">saída</text>}
          <text {...pt(1.35, 1.5)}>Circulação <tspan fill="#aab3b5" className="max-sm:hidden">pede colete</tspan></text>
          <text {...pt(0.45, 7.85)}>Bancada <tspan fill="#aab3b5" className="max-sm:hidden">pede os dois</tspan></text>
          <text {...pt(3.8, 6.7)} fontWeight="600" fill="#ffb3ac">Não entre</text>
        </g>
      )}
    </g>
  );
});

export function medidas(x: number, z: number) {
  const pe = pt(x, z);
  const alto = pt(x, z, 1.62);
  const h = pe.y - alto.y;
  const w = pt(x + 0.24, z).x - pt(x - 0.24, z).x;
  const topo = pe.y - h;
  return { pe, h, w, topo, x0: pe.x - w / 2 };
}

export function Pessoa({ x, z, epi }: { x: number; z: number; epi: Epi }) {
  const { pe, h, w, topo, x0 } = medidas(x, z);
  const c = topo + w * 0.5;
  return (
    <g>
      <ellipse cx={pe.x} cy={pe.y - w * 0.08} rx={w * 0.72} ry={w * 0.24} fill="#0a0c0d" fillOpacity=".7" />
      <rect x={x0} y={topo} width={w} height={h} rx={w / 2} fill="#c9cdce" />
      {epi.colete && <><path d={`M${x0} ${topo + h * 0.33}h${w}v${h * 0.34}h${-w}z`} fill="#e5a019" /><path d={`M${x0 + w * 0.22} ${topo + h * 0.33}v${h * 0.34}M${x0 + w * 0.78} ${topo + h * 0.33}v${h * 0.34}`} stroke="#f4f2ec" strokeWidth={w * 0.13} /></>}
      {epi.capacete && <path d={`M${pe.x - w * 0.54} ${c}a${w * 0.54} ${w * 0.54} 0 0 1 ${w * 1.08} 0zM${pe.x - w * 0.68} ${c}h${w * 1.36}v${w * 0.11}h${-w * 1.36}z`} fill="#f2a900" />}
    </g>
  );
}

/** As caixas que o Confere desenha em volta do que acha. */
export function Caixas({ x, z, epi, nomes }: { x: number; z: number; epi: Epi; nomes?: boolean }) {
  const { h, w, topo, x0 } = medidas(x, z);
  const parte = (ok: boolean, y: number, alt: number, nome: string) => (
    <g>
      <rect x={x0 - w * 0.24} y={y} width={w * 1.48} height={alt} fill="none" stroke={ok ? '#6fd39b' : '#ff6a5e'} strokeWidth="1.8" />
      {nomes && <text x={x > 3.3 ? x0 + w * 1.36 : x0 - w * 0.36} textAnchor={x > 3.3 ? 'start' : 'end'} y={y + alt * 0.62} className="cena-texto" fill={ok ? '#6fd39b' : '#ff8a80'} stroke="#0e1011" strokeWidth="3" paintOrder="stroke">{ok ? nome : `sem ${nome}`}</text>}
    </g>
  );
  return <g>{parte(epi.capacete, topo - w * 0.14, w * 0.82, 'capacete')}{parte(epi.colete, topo + h * 0.3, h * 0.4, 'colete')}</g>;
}

export const Quadro = ({ className, children, ...r }: React.ComponentProps<'svg'>) => <svg viewBox={VISTA} className={cn('block h-auto w-full', className)} {...r}>{children}</svg>;
