import { ArrowDown, Pause, Play, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Marca } from '@/ui/Marca.tsx';
import { NARRACAO_IA, useNarracao } from './narracao.ts';
import { CLAREOU, DURACAO, LEGENDAS, legendaEm, narrativa, quadroDoFilme, sairDoFilme } from './narrativa.ts';

const BOTAO = 'inline-flex size-11 items-center justify-center rounded-sm text-texto hover:bg-elevada';

/** O filme: a cena roda sozinha, com legenda e voz. Espaço pausa, Esc sai. */
export function Assistir({ aoSair }: { aoSair: (etapa: string) => void }) {
  const [rodando, setRodando] = useState(true);
  const [t, setT] = useState(0);
  const [salto, setSalto] = useState(0);
  const tempo = useRef(0);
  const caixa = useRef<HTMLDivElement>(null);
  const continuar = useRef<HTMLButtonElement>(null);
  const fim = t >= DURACAO;
  const n = legendaEm(t);
  const claro = t >= CLAREOU;
  const [mudo, alternarMudo] = useNarracao({ n, tempo, rodando, salto });
  const sair = () => aoSair(LEGENDAS[legendaEm(tempo.current)]!.etapa);
  const sairRef = useRef(sair);
  sairRef.current = sair;

  useEffect(() => {
    narrativa.filme = true;
    quadroDoFilme(0);
    caixa.current?.focus();
    // Esconde o cabeçalho e a página (estilo.css) e trava a rolagem: só o filme fica na tela e no teclado.
    document.documentElement.dataset.filme = '';
    return () => {
      delete document.documentElement.dataset.filme;
      sairDoFilme();
    };
  }, []);

  useEffect(() => {
    if (!rodando) return;
    let id = 0;
    let antes = Infinity;
    const passo = (agora: number) => {
      tempo.current = Math.min(DURACAO, tempo.current + Math.min(0.1, Math.max(0, agora - antes) / 1000));
      antes = agora;
      quadroDoFilme(tempo.current);
      setT(tempo.current);
      if (tempo.current < DURACAO) id = requestAnimationFrame(passo);
      else setRodando(false);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [rodando]);

  // Na janela, e não na caixa: no fim do filme o botão que tinha o foco deixa de existir.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && sairRef.current();
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);
  useEffect(() => {
    if (fim) continuar.current?.focus();
  }, [fim]);

  const irPara = (s: number) => {
    tempo.current = s;
    quadroDoFilme(s);
    setT(s);
    setSalto((x) => x + 1);
    setRodando(true);
  };

  return (
    <div
      ref={caixa} data-tema={claro ? 'claro' : 'escuro'} role="dialog" aria-modal="true" aria-label="Animação do Confere" tabIndex={-1} className="absolute inset-0 z-10 flex flex-col outline-none"
      onKeyDown={(e) => {
        if (e.key === ' ' && e.target === caixa.current) {
          e.preventDefault();
          if (!fim) setRodando((r) => !r);
        }
      }}
    >
      <div className="flex items-center justify-between px-5 pt-3 lg:px-8">
        <Marca fundo={claro ? 'claro' : 'escuro'} />
        <button type="button" onClick={sair} className="inline-flex min-h-11 items-center gap-2 rounded-sm px-3 text-base hover:bg-elevada">Sair <X aria-hidden className="size-5" strokeWidth={1.75} /></button>
      </div>
      <div className="mt-auto bg-gradient-to-t from-grafite from-55% to-transparent px-6 pt-20 pb-6 lg:pb-9">
        <p key={n} aria-live="polite" className="surgir mx-auto min-h-[2.5em] max-w-[36ch] text-center text-[clamp(1.375rem,2.5vw,2.125rem)] leading-tight font-medium text-balance">{LEGENDAS[n]!.texto}</p>
        {fim ? (
          <div className="surgir mt-5 flex min-h-12 flex-wrap justify-center gap-3">
            <button ref={continuar} type="button" onClick={sair} className="inline-flex min-h-12 items-center gap-2 rounded-sm bg-texto px-6 font-semibold text-grafite hover:opacity-90">Continuar <ArrowDown aria-hidden className="size-4" /></button>
            <button type="button" onClick={() => irPara(0)} className="inline-flex min-h-12 items-center gap-2 rounded-sm border border-borda-controle bg-superficie px-5 font-semibold hover:border-texto"><RotateCcw aria-hidden className="size-4" /> Ver de novo</button>
          </div>
        ) : (
          <div className="mx-auto mt-6 flex max-w-[640px] items-center gap-2">
            <button type="button" className={BOTAO} onClick={() => setRodando((r) => !r)} aria-label={rodando ? 'Pausar' : 'Retomar'}>{rodando ? <Pause aria-hidden className="size-5" /> : <Play aria-hidden className="size-5" />}</button>
            <div role="group" aria-label="Partes" className="flex flex-1 gap-1.5">
              {LEGENDAS.map((l, i) => {
                const ate = LEGENDAS[i + 1]?.de ?? DURACAO;
                return (
                  <button key={l.de} type="button" aria-label={`Parte ${i + 1}`} onClick={() => irPara(l.de)} className="flex h-11 items-center" style={{ flex: ate - l.de }}>
                    <span className="block h-1 w-full bg-fraca"><span className="block h-full bg-texto" style={{ width: `${Math.min(1, Math.max(0, (t - l.de) / (ate - l.de))) * 100}%` }} /></span>
                  </button>
                );
              })}
            </div>
            <button type="button" className={BOTAO} onClick={alternarMudo} aria-label={mudo ? 'Ligar a voz' : 'Desligar a voz'}>{mudo ? <VolumeX aria-hidden className="size-5" /> : <Volume2 aria-hidden className="size-5" />}</button>
          </div>
        )}
        {fim && NARRACAO_IA && <p className="surgir mt-4 text-center text-[0.9375rem] text-texto-secundario">Narração feita com IA, elevenlabs.io</p>}
      </div>
    </div>
  );
}
