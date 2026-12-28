import { cn } from 'cn';
import { PISO, ZONAS } from './cenario.ts';

/** Onde a pessoa entrou sem capacete: o mesmo ponto da cena 3D e do caso. */
export const PONTO = { x: 4.7, z: 5.3 };
const pct = (v: number, total: number) => `${(v / total) * 100}%`;

/** O piso visto de cima, em traço de planta: as três zonas da cena, as medidas e o ponto do registro. */
export function PisoDesenhado({ className }: { className?: string }) {
  return (
    <div className={cn('text-[13px] leading-tight text-texto lg:text-[15px]', className)}>
      <svg aria-hidden viewBox="0 0 6 8" className="absolute inset-0 size-full overflow-visible">
        <rect width="6" height="8" className="fill-superficie/70 stroke-texto" vectorEffect="non-scaling-stroke" strokeWidth="1.5" />
        <path d="M1 0V8M2 0V8M3 0V8M4 0V8M5 0V8M0 1H6M0 2H6M0 3H6M0 4H6M0 5H6M0 6H6M0 7H6" className="fill-none stroke-linha" vectorEffect="non-scaling-stroke" />
        {ZONAS.map((z) => (
          <polygon key={z.id} points={z.poligono.map((v) => `${v.x},${v.z}`).join(' ')} vectorEffect="non-scaling-stroke" strokeWidth="1.5"
            strokeDasharray={z.risco ? undefined : '6 5'} className={cn('stroke-texto', z.risco ? 'fill-risco/15' : 'fill-none')} />
        ))}
        {/* Cotas, como em desenho técnico. */}
        <path d="M0 -.32H6M0 -.44V-.2M6 -.44V-.2M-.32 0V8M-.44 0H-.2M-.44 8H-.2" className="fill-none stroke-texto-secundario" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="absolute -top-[0.32em] left-1/2 -translate-x-1/2 -translate-y-full bg-grafite px-1.5 text-texto-secundario" style={{ top: pct(-0.12, 8) }}>6 m</span>
      <span className="max-sm:hidden absolute top-1/2 -translate-x-1/2 -translate-y-1/2 bg-grafite py-0.5 text-texto-secundario" style={{ left: pct(-0.32, 6) }}>8 m</span>
      {ZONAS.map((z) => {
        const x = Math.min(...z.poligono.map((v) => v.x));
        const zz = Math.min(...z.poligono.map((v) => v.z));
        return <span key={z.id} className={cn('absolute px-1.5 py-0.5 font-semibold', z.risco ? 'bg-texto text-superficie' : 'bg-superficie')} style={{ left: pct(z.risco ? 3.55 : x, 6), top: pct(z.risco ? 3.35 : zz, 8), maxWidth: pct(2.4, 6) }}>{z.nome}</span>;
      })}
      <span aria-hidden className="absolute" style={{ left: pct(PONTO.x, 6), top: pct(PONTO.z, 8) }}>
        <span className="pulso absolute size-11 -translate-1/2 rounded-full border-2 border-risco" />
        <span className="absolute size-5 -translate-1/2 rounded-full border-2 border-superficie bg-risco" />
      </span>
      <span className="absolute -translate-x-1/2 bg-superficie px-1.5 py-0.5 whitespace-nowrap text-risco-texto" style={{ left: pct(PONTO.x, 6), top: pct(PONTO.z + 0.45, 8) }}>14:02, sem capacete</span>
    </div>
  );
}
