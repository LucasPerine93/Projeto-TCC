import { cn } from 'cn';
import { useEffect, useRef } from 'react';
import { Caminho } from './Caminho.tsx';
import { Porta } from './Porta.tsx';
import { Travessia } from './Travessia.tsx';
import { Cabecalho, LARGURA, Rodape } from './Estrutura.tsx';
import { Filme } from './Filme.tsx';
import { FormularioContato } from './FormularioContato.tsx';
import { useMalha } from './malha.ts';
import { Montagem } from './Montagem.tsx';
import { Quem } from './Quem.tsx';
import { Tempo } from './Tempo.tsx';

export function Site() {
  const papel = useRef<HTMLDivElement>(null);
  useMalha();
  useEffect(() => {
    document.title = 'Confere: câmera que confere capacete e colete';
    window.scrollTo(0, 0);
  }, []);
  const vao = 'py-[calc(var(--m)*1.3)]';
  return (
    <div className="bg-grafite text-[1.0625rem]">
      <Cabecalho />
      <main>
        <Filme />
        {/* O piso da cena continua aqui embaixo, na mesma malha de 1 metro. */}
        <div ref={papel} data-tema="claro" className="fora-do-filme papel papel-pagina relative">
          <Caminho raiz={papel} />
          <div className={cn(LARGURA, vao, 'pt-(--m)')}><Travessia /></div>
          <Tempo />
          <div className={cn(LARGURA, vao)}><Montagem /></div>
          <div className={LARGURA}><Quem /></div>
          <div className={cn(LARGURA, vao)}><Contato /></div>
        </div>
      </main>
      <Rodape />
    </div>
  );
}

function Contato() {
  return (
    <section data-corredor="0.5" aria-labelledby="contato-t" className="sala relative">
      <Porta lugar="0.5" />
      <div className="grid gap-x-(--m) gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <div>
          <h2 id="contato-t" className="titulo text-[clamp(1.875rem,3.4vw,3rem)] leading-[1.08]">Fale com a gente</h2>
          <p className="mt-4 max-w-[36ch] text-lg text-texto-secundario">Quem lê e responde somos nós, Lucas e Victor.</p>
          {/* A pessoa que atravessou a página vira a cabeça do símbolo. Desenho oficial da marca: não alterar. */}
          <div className="relative mt-24 ml-[8%] w-[min(58%,250px)] max-lg:hidden">
            <svg role="img" aria-label="Confere" viewBox="0 8 123 112" className="block h-auto w-full overflow-visible">
              <path d="M8 60H28.3L46.7 83.6L95.2 18H115.1L47 110Z" fill="#0e1011" />
              <circle cx="46.7" cy="40" r="15.5" fill="#f2a900" className="cabeca" />
            </svg>
            <span data-chegada aria-hidden className="absolute size-8 -translate-1/2" style={{ left: `${(46.7 / 123) * 100}%`, top: `${((40 - 8) / 112) * 100}%` }} />
          </div>
        </div>
        <FormularioContato />
      </div>
    </section>
  );
}
