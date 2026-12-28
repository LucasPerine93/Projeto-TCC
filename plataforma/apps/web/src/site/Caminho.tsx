import { useEffect, useRef, type RefObject } from 'react';
import { movimentoReduzido } from '@/cena3d/cores.ts';
import { CABECALHO, colunaDoPiso, malha } from './malha.ts';
import { PONTO } from './PisoDesenhado.tsx';

type P = { x: number; y: number };

/**
 * A pessoa vista de cima, de capacete âmbar, que atravessa a planta acompanhando a rolagem.
 * Sai do ponto do mapa, passa pelo corredor de cada bloco (`data-corredor`, em colunas da malha) e termina na cabeça do logo.
 * É enfeite: some do leitor de tela, do celular e de quem pede menos movimento.
 */
export function Caminho({ raiz }: { raiz: RefObject<HTMLDivElement | null> }) {
  const tracejado = useRef<SVGPathElement>(null);
  const andado = useRef<SVGPathElement>(null);
  const pessoa = useRef<HTMLDivElement>(null);
  const cota = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (movimentoReduzido()) return;
    let pontos: (P & { quando: number })[] = [];
    let id = 0;
    let y = 0;
    let ativo = false;

    const montar = () => {
      const base = raiz.current;
      if (!base) return;
      const t0 = base.getBoundingClientRect().top;
      const esq = base.getBoundingClientRect().left;
      ativo = malha.largo;
      if (!ativo) return;
      const col = (c: number) => malha.ox + c * malha.m;
      let x = col(colunaDoPiso() + PONTO.x);
      pontos = [{ x, y: 0, quando: 0 }];
      let fimAnterior = 0;
      for (const bloco of base.querySelectorAll<HTMLElement>('[data-corredor]')) {
        const r = bloco.getBoundingClientRect();
        const topo = r.top - t0;
        const novo = col(Number(bloco.dataset.corredor) < 0 ? malha.n + Number(bloco.dataset.corredor) : Number(bloco.dataset.corredor));
        const vao = topo - fimAnterior;
        const meio = fimAnterior + vao / 2;
        // Dentro do vão, a pessoa desce, atravessa e desce de novo.
        pontos.push({ x, y: meio, quando: fimAnterior + vao * 0.25 }, { x: novo, y: meio, quando: fimAnterior + vao * 0.8 }, { x: novo, y: topo, quando: topo });
        x = novo;
        fimAnterior = r.bottom - t0;
        pontos.push({ x, y: fimAnterior, quando: fimAnterior });
      }
      const chegada = base.querySelector<HTMLElement>('[data-chegada]');
      if (chegada) {
        pontos.pop();
        const r = chegada.getBoundingClientRect();
        const c = { x: r.left - esq + r.width / 2, y: r.top - t0 + r.height / 2 };
        const antes = pontos.at(-1)!;
        const alto = c.y - r.height * 1.3;
        pontos.push({ x: antes.x, y: alto, quando: alto - 60 }, { x: c.x, y: alto, quando: alto + 60 }, { ...c, quando: c.y + 40 });
      }
      const d = pontos.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');
      tracejado.current!.setAttribute('d', d);
    };

    const passo = () => {
      id = requestAnimationFrame(passo);
      if (!ativo || !pontos.length || !raiz.current) return;
      const r = raiz.current.getBoundingClientRect();
      if (r.top > window.innerHeight || r.bottom < 0) return;
      const naTela = CABECALHO + malha.H * 0.52 - r.top;
      // No fim da página não há mais rolagem: adianta para a pessoa sempre chegar.
      const resta = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
      const fim = pontos.at(-1)!.quando;
      const alvo = Math.min(fim, resta < 260 ? Math.max(naTela, fim - Math.max(0, resta - 40) * 2) : naTela);
      y += (alvo - y) * 0.14;
      if (Math.abs(alvo - y) < 0.2) y = alvo;
      let i = pontos.findIndex((p) => p.quando > y);
      if (i < 0) i = pontos.length - 1;
      if (i === 0) i = 1;
      const a = pontos[i - 1]!;
      const b = pontos[i]!;
      const t = Math.min(1, Math.max(0, (y - a.quando) / Math.max(1, b.quando - a.quando)));
      const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
      const chegou = y >= fim - 1;
      pessoa.current!.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
      pessoa.current!.style.opacity = naTela < 4 ? '0' : '1';
      pessoa.current!.toggleAttribute('data-chegou', chegou);
      raiz.current!.toggleAttribute('data-chegou', chegou);
      andado.current!.setAttribute('d', pontos.slice(0, i).map((q, k) => `${k ? 'L' : 'M'}${q.x} ${q.y}`).join('') + `L${p.x} ${p.y}`);
      const n = (v: number) => (v / malha.m).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      // As coordenadas só aparecem na travessia entre blocos, onde não há texto embaixo.
      cota.current!.style.opacity = a.y === b.y && a.x !== b.x && !chegou ? '1' : '0';
      cota.current!.textContent = `x ${n(p.x - malha.ox)} m · z ${n(p.y)} m`;
    };

    montar();
    const ro = new ResizeObserver(montar);
    ro.observe(raiz.current!);
    document.fonts?.ready.then(montar);
    id = requestAnimationFrame(passo);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(id);
    };
  }, [raiz]);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-[2] overflow-hidden max-lg:hidden">
      {/* O tracejado tem a altura da página e não muda: fica em camada própria, para não ser repintado a cada quadro com a linha andada. */}
      <svg className="absolute inset-0 size-full will-change-transform">
        <path ref={tracejado} fill="none" stroke="#aab3b5" strokeWidth="2" strokeDasharray="3 7" strokeLinecap="round" />
      </svg>
      <svg className="absolute inset-0 size-full">
        <path ref={andado} fill="none" stroke="#f2a900" strokeWidth="2.5" />
      </svg>
      <div ref={pessoa} className="pessoa absolute top-0 left-0" style={{ opacity: 0 }}>
        <span className="absolute size-8 -translate-1/2 rounded-full border-2 border-[#16191b]/70 bg-[#f2a900]" />
        <span ref={cota} className="num absolute bottom-6 left-0 -translate-x-1/2 rounded-sm transition-opacity duration-200 bg-[#16191b] px-1.5 py-0.5 text-[13px] whitespace-nowrap text-[#eceae4]" />
      </div>
    </div>
  );
}
