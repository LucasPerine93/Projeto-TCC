import { cn } from 'cn';
import { useEffect, useState } from 'react';
import tela from './telas/portal-caso.webp';

const [LARG, ALT] = [1440, 860];
/** Trechos da tela de verdade: para onde a lupa vai (x, y, largura; no celular, mais de perto) e o que fica marcado. */
const PARADAS = [
  { nome: 'Três registros viraram um caso', texto: 'Das 10:48 às 10:57, a mesma área teve três registros. O portal junta os três para o técnico olhar uma vez só.', vista: [330, 392, 740], cel: [360, 440, 640], marca: [382, 497, 598, 46] },
  { nome: 'A cena é redesenhada', texto: 'Com a posição e o EPI, o portal desenha o que houve. Aqui não tem foto nem rosto.', vista: [300, 50, 780], cel: [330, 88, 704], marca: [339, 112, 685, 385] },
  { nome: 'Alguém decide', texto: 'O sistema só mostra. Quem abre uma ação, deixa só registrado ou marca erro da câmera é uma pessoa, e fica o nome de quem decidiu.', vista: [800, 40, 640], cel: [1000, 22, 440], marca: [1037, 62, 383, 144] },
  { nome: 'Depois, dá para comparar', texto: 'O gráfico mostra os dias antes e depois de uma mudança, como a fita colocada no piso em 10/12. Aqui os dados foram montados para a demonstração. Ele compara, mas não prova que foi por causa dela.', vista: [800, 170, 640], cel: [962, 196, 478], marca: [1037, 218, 383, 246] },
] as const;

/** Do registro à decisão, com uma lupa que passeia pela tela real do portal. */
export function DoRegistroAoCaso() {
  const [n, setN] = useState<number | null>(0);
  const [cel, setCel] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767.98px)');
    const medir = () => setCel(mq.matches);
    medir();
    mq.addEventListener('change', medir);
    return () => mq.removeEventListener('change', medir);
  }, []);
  const p = n === null ? null : PARADAS[n]!;
  const [x, y, w] = p ? (cel ? p.cel : p.vista) : [0, 0, LARG];
  const pc = (v: number, t: number) => `${(v / t) * 100}%`;
  return (
    <section id="tecnico" aria-labelledby="caso-t" className="scroll-mt-24">
      <h2 id="caso-t" className="titulo text-[clamp(1.75rem,3vw,2.625rem)] leading-[1.1]">O que o técnico vê</h2>
      <div className="mt-7 grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="border border-texto bg-superficie lg:order-2 lg:self-start">
          <div className="relative overflow-hidden" style={{ aspectRatio: `${LARG} / ${ALT}` }}>
            <div className="lupa absolute inset-0 origin-top-left" style={{ transform: `scale(${LARG / w}) translate(${-(x / LARG) * 100}%, ${-(y / ALT) * 100}%)` }}>
              <img src={tela} alt="Tela de um caso no portal, com dados simulados" className="size-full" />
              {p && <span aria-hidden className="lupa-marca absolute outline-[2.5px] outline-offset-2 outline-sinal" style={{ left: pc(p.marca[0], LARG), top: pc(p.marca[1], ALT), width: pc(p.marca[2], LARG), height: pc(p.marca[3], ALT) }} />}
            </div>
          </div>
        </div>
        <div className="flex flex-col">
          {PARADAS.map((q, i) => (
            <div key={q.nome} className={cn('border-t', n === i ? 'border-texto' : 'border-linha')}>
              <button type="button" onClick={() => setN(i)} aria-expanded={n === i} className={cn('min-h-12 w-full py-2.5 text-left text-lg font-semibold', n !== i && 'text-texto-secundario hover:text-texto')}>{q.nome}</button>
              {n === i && <p className="surgir pb-4 text-texto-secundario">{q.texto}</p>}
            </div>
          ))}
          <button type="button" onClick={() => setN(null)} className="min-h-11 w-fit underline">Ver a tela inteira</button>
          <p className="mt-auto pt-3 text-[0.9375rem] text-texto-secundario">É uma tela de verdade do portal, com dados simulados. Na placa, hoje, dá para ver o painel e a galeria de fotos e exportar PDF e CSV.</p>
        </div>
      </div>
    </section>
  );
}
