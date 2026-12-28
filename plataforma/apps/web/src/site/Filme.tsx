import { cn } from 'cn';
import { ArrowDown, Play } from 'lucide-react';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { movimentoReduzido, temWebGL } from '@/cena3d/cores.ts';
import { Assistir } from './Assistir.tsx';
import { LARGURA } from './Estrutura.tsx';
import { IlustracaoHomografia, IlustracaoPiso, IlustracaoQuadro, IlustracaoRede } from './Ilustracoes.tsx';
import { CABECALHO, malha } from './malha.ts';
import { alvoDaRolagem, etapaDaRolagem, narrativa, roteiro, saltar, useFilme } from './narrativa.ts';

const CenaSite = lazy(() => import('./CenaSite.tsx'));

/** Uma ideia por tela. O detalhe técnico mora em "Como funciona". */
const TEXTOS: { id: string; titulo: string; texto: string; ilustracao: ReactNode }[] = [
  { id: 'camera', titulo: 'A câmera procura capacete e colete', texto: 'É uma câmera comum, ligada a uma placa Arduino UNO Q. O vídeo é analisado ali mesmo e não vai para a nuvem.', ilustracao: <IlustracaoQuadro className="w-full" /> },
  { id: 'posicao', titulo: 'Quatro pontos dizem onde a pessoa está', texto: 'Eles ligam a imagem ao piso. A partir daí, a posição de cada pessoa sai em metros.', ilustracao: <IlustracaoHomografia className="w-full" /> },
  { id: 'risco', titulo: 'Entrou na área de risco, fica registrado', texto: 'No simulador, a área fica vermelha e a torre acende. Quando a pessoa sai, o registro é fechado.', ilustracao: <IlustracaoPiso zonas className="mx-auto w-full max-w-[420px]" /> },
  { id: 'rede', titulo: 'Sem internet, a placa continua', texto: 'Ela guarda tudo nela mesma. No simulador, os registros seguem para um servidor quando a rede volta.', ilustracao: <IlustracaoRede className="w-full" /> },
];

const TITULO = 'titulo text-balance';
const APOIO = 'max-w-[42ch] text-[1.125rem] leading-relaxed lg:text-[1.1875rem]';
const SECUNDARIO = 'inline-flex min-h-12 items-center rounded-sm border border-borda-controle bg-grafite/70 px-5 font-semibold hover:border-texto';

const suave = () => (movimentoReduzido() ? 'auto' : 'smooth') as ScrollBehavior;
export const irParaCaso = () => {
  const caso = document.getElementById('caso');
  if (caso) window.scrollTo({ top: caso.getBoundingClientRect().top + window.scrollY - CABECALHO - 24, behavior: 'auto' });
};

function Abertura({ aoAssistir, visto }: { aoAssistir?: () => void; visto?: boolean }) {
  return (
    <>
      <h1 className={cn(TITULO, 'text-[clamp(2.25rem,4.3vw,3.75rem)] leading-[1.06]')}>Uma câmera que confere capacete e colete</h1>
      <p className={cn(APOIO, 'mt-5 text-[#c5cacc]')}>O Confere é o nosso TCC no UNASP. Ele roda em uma placa pequena, funciona sem internet e não usa reconhecimento facial.</p>
      <div className="mt-7 flex flex-wrap gap-3">
        {aoAssistir && (
          <button type="button" onClick={aoAssistir} className={visto ? cn(SECUNDARIO, 'gap-2.5') : 'inline-flex min-h-12 items-center gap-2.5 rounded-sm bg-texto px-5 font-semibold text-grafite hover:bg-white'}>
            <Play aria-hidden className="size-4 fill-current" /> {visto ? 'Assistir de novo' : <>Assistir <span className="font-normal">50 s</span></>}
          </button>
        )}
        {visto
          ? <button type="button" onClick={() => { useFilme.setState({ visto: false }); window.scrollTo(0, 0); }} className="inline-flex min-h-12 items-center px-2 text-[#c5cacc] underline hover:text-texto">Rever por etapas</button>
          : <button type="button" onClick={irParaCaso} className={SECUNDARIO}>{aoAssistir ? 'Pular a animação' : 'Tentar atravessar'}</button>}
      </div>
    </>
  );
}

/** Sem WebGL, com movimento reduzido ou em /?estatico=1: as mesmas frases, com ilustrações paradas. */
function FilmeParado() {
  return (
    <section data-tema="escuro" aria-label="Como o Confere trabalha" className="bg-grafite">
      <div className={cn(LARGURA, 'grid items-center gap-12 py-14 lg:grid-cols-2')}><div><Abertura /></div><IlustracaoPiso className="mx-auto w-full max-w-[380px]" /></div>
      <div className={cn(LARGURA, 'grid gap-x-16 gap-y-14 pb-16 md:grid-cols-2')}>
        {TEXTOS.map((t) => (
          <div key={t.id} className="flex flex-col gap-3">{t.ilustracao}<h2 className="titulo mt-2 text-2xl">{t.titulo}</h2><p className="text-[#c5cacc]">{t.texto}</p></div>
        ))}
      </div>
    </section>
  );
}

export function Filme() {
  const [capaz] = useState(() => temWebGL() && !movimentoReduzido());
  const [params] = useSearchParams();
  return capaz && params.get('estatico') !== '1' ? <FilmeVivo /> : <FilmeParado />;
}

function FilmeVivo() {
  const secao = useRef<HTMLElement>(null);
  const [pronta, setPronta] = useState(false);
  const [visivel, setVisivel] = useState(true);
  const [assistindo, setAssistindo] = useState(false);
  const { etapa, visto } = useFilme();
  const r = roteiro(visto);
  /** Etapa em que a página deve parar depois de sair do filme. */
  const destino = useRef<string | null>(null);

  const topoDe = useCallback((parada: number) => secao.current!.getBoundingClientRect().top + window.scrollY - CABECALHO + parada * malha.H, []);

  useLayoutEffect(() => {
    const medir = () => {
      if (!secao.current) return;
      const c = secao.current.getBoundingClientRect();
      const u = Math.min(r.telas, Math.max(0, -(c.top - CABECALHO) / malha.H));
      alvoDaRolagem(r, u);
      const e = etapaDaRolagem(r, u);
      if (e !== useFilme.getState().etapa) useFilme.setState({ etapa: e });
      setVisivel(c.bottom > 0);
    };
    if (destino.current && !assistindo) {
      const e = r.etapas.find((x) => x.id === destino.current) ?? r.etapas[0]!;
      destino.current = null;
      window.scrollTo(0, topoDe(e.parada));
    }
    medir();
    if (!assistindo) saltar();
    window.addEventListener('scroll', medir, { passive: true });
    window.addEventListener('resize', medir);
    return () => {
      window.removeEventListener('scroll', medir);
      window.removeEventListener('resize', medir);
    };
  }, [r, assistindo, topoDe]);

  /** Quem viu até o fim cai no mapa e não encontra a mesma história para rolar. Quem saiu no meio continua de onde parou. */
  const sair = useCallback((em: string) => {
    destino.current = em;
    if (em === 'mapa') useFilme.setState({ visto: true });
    setAssistindo(false);
  }, []);

  const claro = etapa === 'mapa';
  return (
    <section
      ref={secao} data-tema="escuro" aria-label="Como o Confere trabalha"
      className={cn('relative', assistindo ? 'z-30' : 'z-10')} style={{ height: `calc((100svh - ${CABECALHO}px) * ${r.telas + 1})` }}
    >
      {/* A cena mora aqui dentro, e não fixa atrás da página: no filme, este mesmo bloco ocupa a tela inteira. */}
      <div className={cn('overflow-hidden bg-grafite', assistindo ? 'fixed inset-0' : 'sticky top-16 h-[calc(100svh-64px)]')}>
        <div className={cn('absolute inset-0 transition-opacity duration-700', !pronta && 'opacity-0')}>
          <Suspense fallback={null}><CenaSite aoPronto={() => setPronta(true)} ativa={visivel || assistindo} /></Suspense>
        </div>
        {assistindo && <Assistir aoSair={sair} />}
        <div className={cn('absolute inset-0', assistindo && 'invisible')}>
          {/* No celular, o texto fica sobre um degradê para a cena não atrapalhar a leitura. */}
          {!claro && <div aria-hidden className={cn('absolute inset-x-0 h-3/5 lg:hidden', etapa === 'inicio' ? 'top-0 bg-gradient-to-b from-grafite from-60% to-transparent' : 'bottom-0 bg-gradient-to-t from-grafite from-50% to-transparent')} />}
          <div className={cn(LARGURA, 'relative h-full')}>
            <div inert={etapa !== 'inicio'} className={cn('troca absolute inset-x-6 top-8 max-w-[34rem] lg:top-1/2 lg:-translate-y-1/2', etapa !== 'inicio' && 'fora')}><Abertura visto={visto} aoAssistir={() => setAssistindo(true)} /></div>
            {!visto && TEXTOS.map((t) => (
              <div key={t.id} className={cn('troca absolute inset-x-6 bottom-20 max-w-[31rem] lg:top-1/2 lg:bottom-auto lg:-translate-y-1/2', etapa !== t.id && 'fora')}>
                <h2 className={cn(TITULO, 'text-[clamp(1.875rem,3.6vw,3.125rem)] leading-[1.1]')}>{t.titulo}</h2>
                <p className={cn(APOIO, 'mt-4 text-[#c5cacc]')}>{t.texto}</p>
              </div>
            ))}
            <div data-tema="claro" className={cn('troca absolute inset-x-6 top-5 max-w-[31rem] lg:top-1/2 lg:-translate-y-1/2', !claro && 'fora')}>
              <h2 className={cn(TITULO, 'text-[clamp(1.75rem,3.6vw,3.125rem)] leading-[1.1]')}>Visto de cima, vira um mapa</h2>
              <p className={cn(APOIO, 'mt-2 text-texto-secundario max-lg:text-base max-lg:leading-normal lg:mt-4')}>O ponto vermelho é a pessoa que entrou na área de risco sem capacete. Logo abaixo, tente você atravessar este piso.</p>
            </div>
            {etapa === 'inicio' && !visto && <p aria-hidden className="absolute bottom-6 left-6 flex items-center gap-2 text-[0.9375rem] text-[#c5cacc] max-lg:hidden"><ArrowDown className="size-4" /> Role para ver como funciona</p>}
          </div>
          {!visto && (
            <nav aria-label="Etapas" data-tema={claro ? 'claro' : 'escuro'} className="absolute inset-x-6 bottom-3 flex gap-1.5 lg:inset-x-auto lg:top-1/2 lg:right-5 lg:bottom-auto lg:-translate-y-1/2 lg:flex-col lg:gap-0">
              {r.etapas.map((e) => (
                <button key={e.id} type="button" onClick={() => window.scrollTo({ top: topoDe(e.parada), behavior: suave() })} aria-current={etapa === e.id ? 'step' : undefined} className="group flex h-11 flex-1 items-center justify-end gap-3 lg:h-10 lg:flex-none">
                  <span className={cn('rounded-sm bg-grafite/85 px-2 py-0.5 text-[0.9375rem] max-lg:sr-only', etapa === e.id ? 'text-texto' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100')}>{e.nome}</span>
                  <span aria-hidden className={cn('block h-1 w-full lg:h-0.5', etapa === e.id ? 'bg-texto lg:w-7' : 'bg-borda-controle lg:w-4')} />
                </button>
              ))}
            </nav>
          )}
        </div>
      </div>
    </section>
  );
}
