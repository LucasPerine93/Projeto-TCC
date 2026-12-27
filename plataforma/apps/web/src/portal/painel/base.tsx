import type { Painel } from '@sst/contracts';
import { cn } from 'cn';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { diaMes, numero, semana, tempo } from '@/lib/formato.ts';

/** Bloco do portal novo: linha de 1 px, sem sombra e sem canto. O título é um nome, nunca uma frase. */
export function Bloco({ id, titulo, acoes, children, style }: { id: string; titulo: string; acoes?: ReactNode; children: ReactNode; style?: React.CSSProperties }) {
  return (
    <section aria-labelledby={id} style={style} className="min-w-0 border border-linha bg-superficie">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-linha px-3.5 py-2.5">
        <h2 id={id} className="text-[15px] font-semibold min-[900px]:text-sm">{titulo}</h2>
        {acoes && <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px]">{acoes}</div>}
      </div>
      {children}
    </section>
  );
}

export const LINK = 'cursor-pointer underline hover:text-risco-texto max-[899px]:-my-2.5 max-[899px]:flex max-[899px]:min-h-11 max-[899px]:items-center';

/** Escolha entre poucas opções, todas à vista. */
export const SEGMENTOS = 'flex w-fit border border-borda-controle bg-campo [&>*]:border-r [&>*]:border-borda-controle [&>*:last-child]:border-r-0';
export const segmento = (ativo: boolean) => cn('flex min-h-11 cursor-pointer items-center justify-center px-3.5 -outline-offset-2 min-[900px]:min-h-8', ativo ? 'bg-texto text-campo' : 'hover:bg-elevada');

export function BotaoTabela({ aberta, aoMudar, de }: { aberta: boolean; aoMudar: (v: boolean) => void; de: string }) {
  return (
    <button type="button" className={LINK} aria-pressed={aberta} onClick={() => aoMudar(!aberta)}>
      {aberta ? 'Ver em desenho' : 'Ver em tabela'}<span className="sr-only"> ({de})</span>
    </button>
  );
}

/** Quanto subiu ou desceu. A seta e o sinal dizem o sentido; a cor só repete. */
export function Variacao({ valor, antes, escrever, subiu = 'text-risco-texto' }: { valor: number | null; antes: number | null; escrever: (diferenca: number) => string; subiu?: string }) {
  if (valor === null) return null;
  if (antes === null) return <span className="text-texto-secundario">sem comparação</span>;
  const d = valor - antes;
  const texto = escrever(Math.abs(d));
  if (/^0\b/.test(texto)) return <span className="text-texto-secundario">sem mudança</span>;
  return (
    <span className={cn('whitespace-nowrap', d > 0 ? subiu : 'text-conforme')}>
      <span aria-hidden>{d > 0 ? '▲' : '▼'} </span>{texto}<span className="sr-only">{d > 0 ? ' a mais' : ' a menos'}</span>
    </span>
  );
}

/** Diferença de tempo: menos de 1 minuto não é mudança que valha uma seta. */
export const escreverTempo = (d: number) => (d < 60 ? '0' : tempo(d));
export const escreverPontos = (d: number) => `${numero(Math.round(d * 100))} ${Math.round(d * 100) === 1 ? 'ponto' : 'pontos'}`;
export const ouSemDado = (v: number | null, f: (n: number) => string) => (v === null ? 'sem dado' : f(v));
export const tempoOuNada = (s: number | null) => ouSemDado(s, tempo);

export const nomePeriodo = (p: Painel) => ({ hoje: 'hoje', ontem: 'ontem', '7d': '7 dias', '30d': '30 dias' })[p.periodo.tipo];
/** Com que dia ou período os números estão sendo comparados. */
export function nomeComparacao({ comparacao: c, periodo }: Painel) {
  if (c.tipo === 'media30') return 'média de 30 dias';
  if (c.tipo === 'periodo-anterior') return 'período anterior';
  if (c.tipo === 'ontem') return periodo.tipo === 'hoje' ? 'ontem' : 'dia anterior';
  return nomeSemanaAntes(periodo.de, periodo.tipo === 'hoje');
}
export function nomeSemanaAntes(deIso: string, hoje: boolean) {
  const s = semana(deIso);
  const masculino = s === 'sábado' || s === 'domingo';
  if (hoje) return `${s} ${masculino ? 'passado' : 'passada'}`;
  return `${s}, ${diaMes(new Date(Date.parse(deIso) - 7 * 86_400_000).toISOString())}`;
}

/** Largura do elemento em pixels: os gráficos são desenhados no tamanho real, para a letra não encolher no celular. */
export function useLargura<T extends HTMLElement>(inicial: number) {
  const ref = useRef<T>(null);
  const [largura, setLargura] = useState(inicial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Escondido, o elemento mede zero: fica a última largura boa.
    const obs = new ResizeObserver(([e]) => e!.contentRect.width > 0 && setLargura(Math.floor(e!.contentRect.width)));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return [ref, largura] as const;
}
