import type { ZonaPlanta } from '@sst/contracts';
import type { ReactNode } from 'react';
import { nomeEmLinhas } from '@/lib/formato.ts';
import type { Piso } from './Cena.tsx';

const M = 48;

/**
 * Alternativa sem WebGL: a mesma planta em SVG, em metros, com as zonas e o que a tela sobrepõe
 * (pontos, células ou o polígono em edição).
 */
export function Planta2D({ piso, zonas, rotulo, children }: { piso: Piso; zonas: ZonaPlanta[]; rotulo: string; children?: (m: number) => ReactNode }) {
  const { widthM: L, lengthM: C } = piso;
  return (
    <div className="flex size-full flex-col items-center justify-center gap-3 p-4">
      <svg viewBox={`-32 -24 ${L * M + 56} ${C * M + 48}`} className="h-full max-h-[640px] w-auto max-w-full" role="img" aria-label={rotulo}>
        <rect x={0} y={0} width={L * M} height={C * M} fill="var(--color-superficie)" />
        <g stroke="var(--color-linha)" strokeWidth="1">
          {Array.from({ length: Math.floor(L) + 1 }, (_, i) => <line key={`x${i}`} x1={i * M} y1={0} x2={i * M} y2={C * M} />)}
          {Array.from({ length: Math.floor(C) + 1 }, (_, k) => <line key={`z${k}`} x1={0} y1={k * M} x2={L * M} y2={k * M} />)}
        </g>
        <g fill="var(--color-texto-secundario)" fontSize="10">
          {Array.from({ length: Math.floor(L) + 1 }, (_, i) => <text key={`tx${i}`} x={i * M} y={-8} textAnchor="middle">{i}</text>)}
          {Array.from({ length: Math.floor(C) + 1 }, (_, k) => <text key={`tz${k}`} x={-9} y={k * M + 3} textAnchor="end">{k}</text>)}
        </g>
        {zonas.filter((z) => z.active).map((z) => {
          const canto = z.polygonXZ.reduce((a, b) => (b.x + b.z < a.x + a.z ? b : a));
          const x = canto.x * M + 6;
          return (
          <g key={z.id}>
            <polygon points={z.polygonXZ.map((p) => `${p.x * M},${p.z * M}`).join(' ')} fill="var(--color-texto)" fillOpacity="0.05" stroke="var(--color-borda-controle)" strokeWidth="1" />
            <text x={x} y={canto.z * M + 14} fill="var(--color-texto-secundario)" fontSize="11">
              {nomeEmLinhas(z.name).map((l, i) => <tspan key={l} x={x} dy={i * 13}>{l}</tspan>)}
            </text>
          </g>
          );
        })}
        {children?.(M)}
      </svg>
      <p className="text-[13px] text-texto-secundario">Este navegador não abre a cena 3D. A planta mostra as mesmas informações.</p>
    </div>
  );
}
