import { useEffect, type RefObject } from 'react';
import { create } from 'zustand';
import { etapaRede, etapaZona } from './cenario.ts';

/** Ordem das seções do roteiro B.8. O índice é a coordenada de narrativa `g`. */
export const SECOES = ['inicio', 'problema', 'camera', 'pixel-ao-piso', 'zonas', 'offline', 'gestao', 'privacidade', 'escopo', 'creditos'] as const;
export const INDICE = Object.fromEntries(SECOES.map((s, i) => [s, i])) as Record<(typeof SECOES)[number], number>;

/**
 * Valor contínuo lido pela cena a cada quadro, sem passar pelo React (nada de setState no useFrame).
 * g = soma do progresso de cada seção: 4,5 é a metade da seção "zonas".
 */
export const narrativa = { g: 0 };

export const ETAPAS_PIXEL = ['Pontos', 'Grade de pixels', 'Projeção', 'Piso em metros'] as const;
export function etapaPixel(p: number) {
  if (p < 0.22) return 0;
  if (p < 0.42) return 1;
  if (p < 0.85) return 2;
  return 3;
}

type Etapas = { pixel: number; zona: number; rede: number; pRede: number };
/** Etapas discretas que o texto mostra. Mudam poucas vezes por seção, então podem passar pelo React. */
export const useEtapas = create<Etapas>(() => ({ pixel: 0, zona: 0, rede: 0, pRede: 0 }));

function publicarEtapas(g: number) {
  const atual = useEtapas.getState();
  const pRede = Math.min(1, Math.max(0, g - INDICE.offline));
  const novo = {
    pixel: etapaPixel(Math.min(1, Math.max(0, g - INDICE['pixel-ao-piso']))),
    zona: etapaZona(Math.min(1, Math.max(0, g - INDICE.zonas))),
    rede: etapaRede(pRede),
    // Contagens da Outbox mudam por evento; arredondar evita renderizar a cada pixel de rolagem.
    pRede: Math.round(pRede * 50) / 50,
  };
  if (novo.pixel !== atual.pixel || novo.zona !== atual.zona || novo.rede !== atual.rede || novo.pRede !== atual.pRede) useEtapas.setState(novo);
}

/**
 * Liga a rolagem à narrativa: Lenis suaviza, e um ScrollTrigger por seção mede o progresso.
 * No celular, quando a seção tem um palco (área livre para a cena), o progresso é medido no palco.
 * GSAP e Lenis vêm sob demanda: a versão estática e a primeira pintura não pagam por eles.
 */
export function useNarrativa(raiz: RefObject<HTMLElement | null>, ativo: boolean) {
  useEffect(() => {
    if (!ativo) return;
    let desfazer: (() => void) | null = null;
    let cancelado = false;
    Promise.all([import('gsap'), import('gsap/ScrollTrigger'), import('lenis')]).then(([{ default: gsap }, { ScrollTrigger }, { default: Lenis }]) => {
      if (cancelado || !raiz.current) return;
      gsap.registerPlugin(ScrollTrigger);
      const lenis = new Lenis({ lerp: 0.12, anchors: true });
      lenis.on('scroll', ScrollTrigger.update);
      const passo = (t: number) => lenis.raf(t * 1000);
      gsap.ticker.add(passo);
      gsap.ticker.lagSmoothing(0);

      const progresso = SECOES.map(() => 0);
      const atualizar = () => {
        narrativa.g = progresso.reduce((a, b) => a + b, 0);
        publicarEtapas(narrativa.g);
      };
      // matchMedia é também o contexto: revert() desfaz todos os ScrollTriggers criados aqui.
      const mm = gsap.matchMedia();
      mm.add({ largo: '(min-width: 1024px)', estreito: '(max-width: 1023.98px)' }, (ctx) => {
        const celular = !!ctx.conditions?.estreito;
        SECOES.forEach((id, i) => {
          const secao = raiz.current?.querySelector<HTMLElement>(`#${id}`);
          if (!secao) return;
          const palco = celular ? secao.querySelector<HTMLElement>('[data-palco]') : null;
          const medir = (st: { progress: number }) => {
            progresso[i] = st.progress;
            atualizar();
          };
          ScrollTrigger.create({
            trigger: palco ?? secao,
            start: i === 0 ? 'top top' : palco ? 'top 85%' : 'top 50%',
            end: palco ? 'bottom 85%' : 'bottom 50%',
            onUpdate: medir,
            onRefresh: medir,
          });
        });
      });
      document.fonts?.ready.then(() => !cancelado && ScrollTrigger.refresh());
      desfazer = () => {
        mm.revert();
        gsap.ticker.remove(passo);
        lenis.destroy();
        narrativa.g = 0;
      };
    });
    return () => {
      cancelado = true;
      desfazer?.();
    };
  }, [raiz, ativo]);
}
