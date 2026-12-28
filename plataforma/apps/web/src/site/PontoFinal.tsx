import { useState } from 'react';
import { Trabalhador } from './Trabalhador.tsx';

/**
 * Surpresa do rodapé: o ponto final da frase é a bolinha âmbar do logo. Quem passa o mouse, toca ou chega pelo teclado
 * vê o ponto subir e virar a cabeça do trabalhador, com as caixas do Confere em volta. Não é divulgada em lugar nenhum do site.
 */
export function PontoFinal() {
  const [presa, setPresa] = useState(false);
  return (
    <button type="button" aria-label="Trabalhador do Confere" aria-pressed={presa} onClick={() => setPresa((p) => !p)} onPointerLeave={() => setPresa(false)} className="ponto-final relative -ml-1.5 inline-block size-6 cursor-default align-middle">
      <span aria-hidden className="ponto-quadro pointer-events-none absolute bottom-[calc(100%+6px)] left-1/2 block h-[146px] w-[204px] -translate-x-1/2 border border-borda-controle bg-grafite">
        <span className="absolute inset-x-0 top-2.5 text-center text-[0.875rem] whitespace-nowrap text-texto">capacete e colete, confere</span>
        {/* A cabeça do desenho fica exatamente na vertical do ponto. */}
        <span className="absolute bottom-2 left-1/2 block w-[66px] -translate-x-[31.6px]">
          <Trabalhador className="ponto-corpo block h-auto w-full" />
          <svg viewBox="-26 -8 152 232" className="absolute inset-0 size-full overflow-visible" fill="none" stroke="#6fd39b" strokeWidth="3.5">
            <path className="caixa" pathLength={1} d="M20 14H73V57H20Z" /><path className="caixa" pathLength={1} d="M3 61H91V127H3Z" />
          </svg>
        </span>
      </span>
      <span aria-hidden className="ponto-bola pointer-events-none absolute top-1/2 left-1/2 block size-[13.4px] rounded-full bg-sinal" />
    </button>
  );
}
