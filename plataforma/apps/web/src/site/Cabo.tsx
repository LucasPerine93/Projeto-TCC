import { cn } from 'cn';
import { useEffect, useRef, useState } from 'react';

const RITMO = 1100;
const CABEM = 12;

/** Puxar o cabo da rede: a placa continua registrando, guarda a fila e entrega tudo quando a rede volta. */
export function Cabo() {
  const [ligado, setLigado] = useState(true);
  const [e, setE] = useState({ fila: 0, chegou: 0, viagem: 0 });
  const raiz = useRef<HTMLElement>(null);
  const rede = useRef(ligado);
  rede.current = ligado;

  useEffect(() => {
    let id = 0;
    const passo = () => setE((a) => {
      const fila = a.fila + 1;
      // Com rede, sai o que acabou de nascer e mais dois da fila, na ordem.
      const vai = rede.current ? Math.min(3, fila) : 0;
      return { fila: Math.min(CABEM * 4, fila - vai), chegou: a.chegou + vai, viagem: vai ? a.viagem + 1 : a.viagem };
    });
    const olho = new IntersectionObserver(([x]) => { clearInterval(id); if (x!.isIntersecting) id = window.setInterval(passo, RITMO); }, { threshold: 0.3 });
    olho.observe(raiz.current!);
    return () => { olho.disconnect(); clearInterval(id); };
  }, []);

  const frase = !ligado
    ? 'Sem rede, a placa não para. Os registros vão entrando na fila.'
    : e.fila > 0 ? 'A rede voltou. A fila está indo para o servidor, na ordem.' : 'Com rede, cada registro segue para o servidor assim que nasce.';
  return (
    <section ref={raiz} aria-labelledby="cabo-t">
      <h2 id="cabo-t" className="titulo text-[clamp(1.75rem,3vw,2.625rem)] leading-[1.1]">Puxe o cabo da internet</h2>
      <div className="mt-8 grid items-center gap-y-3 md:grid-cols-[minmax(0,1fr)_minmax(200px,1.3fr)_minmax(0,1fr)]">
        <Caixa nome="Placa" conta={e.fila} legenda="na fila" vazio="fila vazia" cor="bg-sinal" />
        <div className="relative flex h-28 items-center justify-center md:h-40">
          <svg aria-hidden viewBox="0 0 400 100" preserveAspectRatio="none" className="absolute inset-0 size-full max-md:hidden">
            <path d={ligado ? 'M0 50H400' : 'M0 50H110Q135 50 142 78'} className="cabo" /><path d={ligado ? 'M400 50H200' : 'M400 50H290Q265 50 258 78'} className="cabo" />
          </svg>
          <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-y-0 left-1/2 h-full w-16 -translate-x-1/2 md:hidden"><path d={ligado ? 'M50 0V100' : 'M50 0V14M50 86V100'} className="cabo" /></svg>
          {ligado && e.viagem > 0 && <span key={e.viagem} aria-hidden className="viaja absolute size-4 rounded-[3px] border border-texto bg-sinal" />}
          <button type="button" onClick={() => setLigado((l) => !l)} aria-pressed={!ligado} className={cn('relative inline-flex min-h-14 items-center rounded-sm px-6 text-lg font-semibold', ligado ? 'bg-texto text-grafite hover:bg-[#343b3e]' : 'bg-sinal text-[#16191b] hover:bg-[#ffbb1f]')}>{ligado ? 'Puxar o cabo' : 'Ligar de novo'}</button>
        </div>
        <Caixa nome="Servidor" conta={e.chegou} legenda={e.chegou === 1 ? 'recebido' : 'recebidos'} vazio="esperando" cor="bg-texto" />
      </div>
      <p aria-live="polite" className="mt-6 min-h-14 text-xl font-semibold text-balance">{frase}</p>
      <p className="mt-1 max-w-[80ch] text-texto-secundario">Essa fila é do simulador, e cada registro entra uma vez só, mesmo se for reenviado. Na placa de hoje é mais simples: ela grava tudo no pendrive e mostra na rede local, sem mandar nada para fora.</p>
    </section>
  );
}

function Caixa({ nome, conta, legenda, vazio, cor }: { nome: string; conta: number; legenda: string; vazio: string; cor: string }) {
  const cheios = conta === 0 ? 0 : ((conta - 1) % CABEM) + 1;
  return (
    <div className="border-[1.5px] border-texto bg-superficie p-5">
      <p className="flex items-baseline justify-between gap-3"><strong className="text-xl font-semibold">{nome}</strong><span className="num text-texto-secundario">{conta ? `${conta} ${legenda}` : vazio}</span></p>
      <div aria-hidden className="mt-4 grid grid-cols-12 gap-1 md:grid-cols-6 md:gap-1.5">
        {Array.from({ length: CABEM }, (_, i) => <span key={i} className={cn('aspect-square rounded-[3px] border', i < cheios ? cn(cor, 'border-texto') : 'border-linha')} />)}
      </div>
    </div>
  );
}
