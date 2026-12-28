import { cn } from 'cn';

/** Porta desenhada como em planta baixa: abertura na parede e o arco da folha. `lugar` é a coluna da malha. */
export function Porta({ lugar, embaixo }: { lugar: string; embaixo?: boolean }) {
  const c = Number(lugar);
  return (
    <svg aria-hidden viewBox="0 0 10 10" className={cn('pointer-events-none absolute size-(--porta) max-lg:hidden', embaixo ? 'top-full' : 'bottom-full')}
      style={{ ['--porta' as string]: 'calc(var(--m) * 0.8)', [c < 0 ? 'right' : 'left']: `calc(var(--m) * ${Math.abs(c) - 0.4})` }}>
      <path d={embaixo ? 'M0 -.12H10' : 'M0 10.12H10'} stroke="var(--color-superficie)" strokeWidth=".5" />
      <path d={embaixo ? 'M0 0V10A10 10 0 0 0 10 0' : 'M0 10V0A10 10 0 0 1 10 10'} fill="none" stroke="var(--color-borda-controle)" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
