import { cn } from 'cn';
import { useEffect, useState } from 'react';
import { LARGURA } from './Estrutura.tsx';
import { useFilme } from './narrativa.ts';

const FONTE_MTE = 'https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/seguranca-e-saude-no-trabalho/canpat-2/canpat-2025/acidentes-de-trabalho-2016-a-2025.pdf';
/** 806.011 acidentes com CAT em 2025 (TCC, Tabela 1), divididos pelos segundos do ano: um a cada 39,1 s. */
const ACIDENTES = 806_011;
const INTERVALO = (365 * 86_400) / ACIDENTES;
const TRACOS = Math.round(INTERVALO);

function tempoPorExtenso(s: number) {
  const m = Math.floor(s / 60);
  return m ? `${m} min${s % 60 ? ` e ${s % 60} s` : ''}` : `${s} segundos`;
}

/** A média, vista no ritmo dela: cada traço é um segundo desde que a página abriu. */
export function Tempo() {
  const [s, setS] = useState(() => Math.floor(performance.now() / 1000));
  const visto = useFilme((f) => f.visto);
  useEffect(() => {
    const id = setInterval(() => setS(Math.floor(performance.now() / 1000)), 250);
    return () => clearInterval(id);
  }, []);
  const n = Math.floor(s / INTERVALO);
  const cheio = Math.floor(s - n * INTERVALO);
  return (
    <section data-corredor="0.5" data-tema="escuro" aria-labelledby="tempo-t" className="relative z-[1] bg-grafite py-[calc(var(--m)*1.1)]">
      <div className={cn(LARGURA, 'lg:pl-[calc(var(--m)*1.5+24px)]')}>
        <div className="grid items-end gap-x-14 gap-y-6 lg:grid-cols-[auto_minmax(0,1fr)]">
          <h2 id="tempo-t" className="titulo text-[clamp(1.875rem,3.4vw,3rem)] leading-[1.08]"><span className="block text-[clamp(5.5rem,14vw,11rem)] leading-[0.82] tracking-[-0.05em]">39</span><span className="mt-3 block">segundos</span></h2>
          <div className="max-w-[46ch] text-lg leading-relaxed text-[#c5cacc]">
            <p>Em 2025, essa foi a média entre um acidente de trabalho registrado e outro no Brasil. A animação {visto ? 'que você viu' : 'lá de cima'} dura 50 segundos.</p>
            <p className="mt-3">A empresa precisa registrar a entrega do capacete. O uso, no dia a dia, só é conferido quando alguém está por perto. Foi daí que veio o Confere.</p>
          </div>
        </div>
        <div aria-hidden className="mt-10 flex h-14 items-end gap-[2px] sm:gap-1">
          {Array.from({ length: TRACOS }, (_, i) => <span key={i} className={cn('flex-1 transition-[background-color] duration-200', i % 10 === 0 ? 'h-full' : i % 5 === 0 ? 'h-3/4' : 'h-1/2', i < cheio ? 'bg-sinal' : 'bg-fraca')} />)}
        </div>
        <p className="num mt-4 text-lg">Você está aqui há {tempoPorExtenso(s)}. Pela média, {n === 0 ? 'o primeiro ainda não teria acontecido' : n === 1 ? 'já seria 1 acidente' : `já seriam ${n} acidentes`}.</p>
        <p className="mt-3 max-w-[78ch] text-[0.9375rem] text-texto-secundario">Conta nossa, com os 806.011 acidentes com CAT de 2025 do <a href={FONTE_MTE} target="_blank" rel="noreferrer" className="text-texto underline">Ministério do Trabalho e Emprego</a>. Os dados não dizem se havia EPI nem se ele teria evitado o acidente.</p>
      </div>
    </section>
  );
}
