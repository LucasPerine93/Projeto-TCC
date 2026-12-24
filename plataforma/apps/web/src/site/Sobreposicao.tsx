import { cn } from 'cn';
import { CircleCheck, CircleDashed, TriangleAlert } from 'lucide-react';
import { useImperativeHandle, useRef, type ReactNode, type Ref } from 'react';
import {
  CANTOS, CAMERA, EPI_LIVRES, N_LIVRES, PIXELS_CALIBRACAO, PLACA, SERVIDOR, TORRE, ZONAS, contagemRede, faixa, limitar, noPlanoDaImagem,
} from './cenario.ts';
import type { Quadro, V3 } from './CenaSite.tsx';

type Ponto = { x: number; y: number };
export type Camada = { atualizar: (q: Quadro, projetar: (p: V3) => Ponto | null) => void };

const dec = (v: number) => (Object.is(Math.round(v * 100), -0) ? 0 : v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

type Alinhar = 'direita' | 'centro' | 'acima';
type Marcador = {
  id: string;
  ancora: (q: Quadro) => V3 | null;
  opacidade: (q: Quadro) => number;
  conteudo?: ReactNode;
  texto?: (q: Quadro) => string;
  classe?: (q: Quadro) => string;
  alinhar?: Alinhar;
  /** Só em tela larga: no celular a leitura fixa do palco já mostra a informação. */
  soLargo?: boolean;
};

const visivelEntre = (g: number, a: number, b: number, rampa = 0.08) => faixa(g, a, a + rampa) * (1 - faixa(g, b - rampa, b));
const canto = (p: readonly { x: number; z: number }[]) => ({ x: Math.min(...p.map((v) => v.x)), z: Math.min(...p.map((v) => v.z)) });
const ROTULO_ZONA = ['', 'Normal · fora da zona', 'Suspeito · capacete não detectado', 'Confirmado · zona de risco sem capacete', 'Resolvido · saiu da zona'];

const MARCADORES: Marcador[] = [
  ...[0, 1].map<Marcador>((i) => ({
    id: `coord-${i}`,
    ancora: (q) => [q.livres[i]!.x + 0.4, 0, q.livres[i]!.z],
    opacidade: (q) => 1 - faixa(q.g, 0.5, 0.9),
    texto: (q) => `x ${dec(q.livres[i]!.x)} m · z ${dec(q.livres[i]!.z)} m`,
    alinhar: 'direita',
  })),
  { id: 'eixo-x', ancora: () => [6, 0, -0.45], opacidade: (q) => 1 - faixa(q.g, 0.5, 0.9), conteudo: 'x = 6 m', alinhar: 'centro' },
  { id: 'eixo-z', ancora: () => [-0.55, 0, 8], opacidade: (q) => 1 - faixa(q.g, 0.5, 0.9), conteudo: 'z = 8 m', alinhar: 'centro' },
  {
    id: 'cam',
    ancora: () => [CAMERA.posicao[0], CAMERA.posicao[1] + 0.35, CAMERA.posicao[2]],
    opacidade: (q) => Math.max(visivelEntre(q.g, 1.75, 2.32), visivelEntre(q.g, 3.45, 4.1)),
    conteudo: 'CAM-01',
    alinhar: 'acima',
  },
  ...PIXELS_CALIBRACAO.map<Marcador>((p, i) => ({
    id: `px-${i}`,
    ancora: (q) => (q.g > 2.9 ? noPlanoDaImagem(p, 2) : null),
    opacidade: (q) => faixa(q.pPixel, 0.06, 0.14) * (1 - faixa(q.pPixel, 0.3, 0.38)),
    conteudo: (
      <>
        <span className="text-sinal">P{i + 1}</span> ({p.x}, {p.y}) px
      </>
    ),
    alinhar: i < 2 ? 'acima' : 'direita',
  })),
  ...CANTOS.map<Marcador>((c, i) => ({
    id: `m-${i}`,
    ancora: () => [c.x, 0, c.z],
    opacidade: (q) => (q.g < 4.3 ? faixa(q.pPixel, 0.86, 0.95) * (1 - faixa(q.g, 4.05, 4.2)) : 0),
    conteudo: (
      <>
        <span className="text-sinal">P{i + 1}</span> ({dec(c.x)}; {dec(c.z)}) m
      </>
    ),
    alinhar: 'acima',
  })),
  ...ZONAS.map<Marcador>((z) => {
    const c = canto(z.poligono);
    return {
      id: `zona-${z.id}`,
      ancora: () => [c.x + 0.1, z.altura, c.z + 0.1],
      opacidade: (q) => visivelEntre(q.g, 4.15, 6.1),
      conteudo: (
        <>
          <span className="text-texto-secundario">{z.id}</span>
          <span className="max-lg:hidden">
            {' '}
            {z.nome}
            {z.risco && ' · zona de risco'}
          </span>
        </>
      ),
      alinhar: 'direita',
    };
  }),
  {
    id: 'roteiro',
    ancora: (q) => [q.roteiro.x, 2.0, q.roteiro.z],
    opacidade: (q) => visivelEntre(q.g, 4.22, 5.0, 0.05),
    texto: (q) => ROTULO_ZONA[q.eZona] ?? '',
    classe: (q) => (q.eZona === 3 ? 'text-risco-texto' : 'text-texto'),
    alinhar: 'acima',
  },
  {
    id: 'torre',
    ancora: () => [TORRE[0], 1.65, TORRE[2]],
    opacidade: (q) => visivelEntre(q.g, 4.2, 5.05),
    texto: (q) => (q.eZona === 3 ? 'Torre simulada: vermelho' : 'Torre simulada: verde'),
    alinhar: 'acima',
  },
  {
    id: 'placa',
    ancora: () => [PLACA[0], 0.75, PLACA[2]],
    opacidade: (q) => visivelEntre(q.g, 5.02, 6.0),
    texto: (q) => {
      const n = contagemRede(q.pRede).pendentes;
      return `UNO Q simulada · Outbox: ${n} ${n === 1 ? 'pendente' : 'pendentes'}`;
    },
    alinhar: 'acima',
    soLargo: true,
  },
  {
    id: 'servidor',
    ancora: () => [SERVIDOR[0], 1.3, SERVIDOR[2]],
    opacidade: (q) => visivelEntre(q.g, 5.02, 6.0),
    texto: (q) => `Servidor · ${contagemRede(q.pRede).noServidor} recebidos · 0 duplicados`,
    alinhar: 'acima',
    soLargo: true,
  },
  {
    id: 'sem-rede',
    ancora: () => [6.4, 0.06, 10.4],
    opacidade: (q) => (q.g > 5 && q.g < 6 && (q.eRede === 1 || q.eRede === 2) ? 1 : 0),
    conteudo: 'sem conexão com o servidor',
    alinhar: 'acima',
  },
];

const ALINHAR: Record<Alinhar, string> = {
  direita: 'translate-x-2 -translate-y-1/2',
  centro: '-translate-x-1/2 -translate-y-1/2',
  acima: '-translate-x-1/2 -translate-y-[calc(100%+6px)]',
};

/** Quadro de câmera (assinatura do DESIGN.md): cantos marcados, CAM-01, instante UTC e caixas estilizadas. */
const LIMITES_PESSOA: [number, number][] = [[-0.3, 0], [0.3, 0], [-0.3, 1.78], [0.3, 1.78]];
const LIMITES_CAPACETE: [number, number][] = [[-0.2, 1.42], [0.2, 1.42], [-0.2, 1.8], [0.2, 1.8]];
const LIMITES_COLETE: [number, number][] = [[-0.28, 0.82], [0.28, 0.82], [-0.28, 1.38], [0.28, 1.38]];

const LUGAR_ROTULO = { acima: 'bottom-full left-[-1px] mb-0.5', abaixo: 'top-full left-[-1px] mt-0.5', lado: 'left-full top-[-1px] ml-1' } as const;

function Caixa({ estado, rotulo, curto = rotulo, refEl, tracejada, cor, lugar = 'acima' }: { estado?: 'ok' | 'nao' | 'incerto'; rotulo: string; /** Rótulo em tela estreita; vazio esconde. */ curto?: string; refEl: (e: HTMLDivElement | null) => void; tracejada?: boolean; cor: string; lugar?: keyof typeof LUGAR_ROTULO }) {
  const Icone = estado === 'ok' ? CircleCheck : estado === 'nao' ? TriangleAlert : estado === 'incerto' ? CircleDashed : null;
  return (
    <div ref={refEl} className={cn('absolute top-0 left-0 border', tracejada && 'border-dashed', cor)} style={{ opacity: 0 }}>
      {rotulo && <span className={cn(!curto && 'max-lg:hidden', 'absolute inline-flex items-center gap-1 bg-grafite/85 px-1 font-mono text-xs whitespace-nowrap text-texto', LUGAR_ROTULO[lugar])}>
        {Icone && <Icone aria-hidden className="size-3" strokeWidth={1.5} />}
        <span className="max-lg:hidden">{rotulo}</span>
        <span className="lg:hidden">{curto}</span>
      </span>}
    </div>
  );
}

export function Sobreposicao({ ref }: { ref: Ref<Camada> }) {
  const marcadores = useRef<(HTMLDivElement | null)[]>([]);
  const textos = useRef<(HTMLSpanElement | null)[]>([]);
  const ultimoTexto = useRef<string[]>([]);
  const quadro = useRef<HTMLDivElement>(null);
  const relogio = useRef<HTMLSpanElement>(null);
  const caixas = useRef<(HTMLDivElement | null)[]>([]);
  const ultimoSegundo = useRef(-1);
  const larguras = useRef<number[]>([]);

  useImperativeHandle(ref, () => ({
    atualizar(q, projetar) {
      const W = document.documentElement.clientWidth;
      MARCADORES.forEach((m, i) => {
        const el = marcadores.current[i];
        if (!el) return;
        const o = m.opacidade(q);
        const a = o > 0.01 ? m.ancora(q) : null;
        const p = a && projetar(a);
        if (!p) {
          el.style.opacity = '0';
          return;
        }
        if (m.texto) {
          const t = m.texto(q);
          if (t !== ultimoTexto.current[i] && textos.current[i]) {
            textos.current[i]!.textContent = t;
            ultimoTexto.current[i] = t;
            larguras.current[i] = 0;
          }
        }
        // Mantém o rótulo inteiro na tela: a largura só é medida quando o texto muda.
        const w = (larguras.current[i] ||= (el.firstElementChild as HTMLElement).offsetWidth);
        const esquerda = (m.alinhar ?? 'direita') === 'direita' ? 8 : -w / 2;
        const x = limitar(p.x, 8 - esquerda, W - 8 - esquerda - w);
        el.style.opacity = String(o);
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
        if (m.classe && textos.current[i]) textos.current[i]!.dataset.tom = m.classe(q);
      });

      // Quadro da câmera: os cantos são os do plano da imagem projetados na tela.
      const oQuadro = visivelEntre(q.g, 2.42, 3.22);
      const el = quadro.current;
      if (!el) return;
      if (oQuadro < 0.01) {
        el.style.opacity = '0';
        return;
      }
      const cantos = [{ x: 0, y: 0 }, { x: CAMERA.largura, y: CAMERA.altura }].map((c) => projetar(noPlanoDaImagem(c, 2)));
      if (!cantos[0] || !cantos[1]) return;
      const [a, b] = cantos as [Ponto, Ponto];
      el.style.opacity = String(oQuadro);
      el.style.transform = `translate3d(${a.x}px, ${a.y}px, 0)`;
      el.style.width = `${b.x - a.x}px`;
      el.style.height = `${b.y - a.y}px`;
      const s = Math.floor(Date.now() / 1000);
      if (s !== ultimoSegundo.current && relogio.current) {
        ultimoSegundo.current = s;
        relogio.current.textContent = `${new Date(s * 1000).toISOString().slice(0, 19).replace('T', ' ')} UTC`;
      }
      const oCaixas = oQuadro * (1 - faixa(q.g, 2.95, 3.05));
      for (let i = 0; i < N_LIVRES; i++) {
        const w = q.livres[i]!;
        [LIMITES_PESSOA, LIMITES_CAPACETE, LIMITES_COLETE].forEach((lim, k) => {
          const caixa = caixas.current[i * 3 + k];
          if (!caixa) return;
          const pts = lim.map(([dx, y]) => projetar([w.x + dx, y, w.z]));
          if (pts.some((p) => !p)) return void (caixa.style.opacity = '0');
          const xs = pts.map((p) => p!.x - a.x);
          const ys = pts.map((p) => p!.y - a.y);
          const x0 = Math.min(...xs);
          const y0 = Math.min(...ys);
          caixa.style.opacity = String(oCaixas);
          caixa.style.transform = `translate3d(${x0}px, ${y0}px, 0)`;
          caixa.style.width = `${Math.max(...xs) - x0}px`;
          caixa.style.height = `${Math.max(...ys) - y0}px`;
        });
      }
    },
  }));

  return (
    <div className="absolute inset-0 overflow-hidden">
      {MARCADORES.map((m, i) => (
        <div key={m.id} ref={(e) => void (marcadores.current[i] = e)} className={cn('absolute top-0 left-0', m.soLargo && 'max-lg:hidden')} style={{ opacity: 0 }}>
          <div className={cn('rounded-sm bg-grafite/85 px-1.5 py-0.5 font-mono text-xs whitespace-nowrap text-texto', ALINHAR[m.alinhar ?? 'direita'])}>
            {m.conteudo}
            {m.texto && <span ref={(e) => void (textos.current[i] = e)} className="data-[tom=text-risco-texto]:text-risco-texto" />}
          </div>
        </div>
      ))}

      <div ref={quadro} className="absolute top-0 left-0" style={{ opacity: 0 }}>
        {(['top-0 left-0 border-t border-l', 'top-0 right-0 border-t border-r', 'bottom-0 left-0 border-b border-l', 'bottom-0 right-0 border-b border-r'] as const).map((c) => (
          <span key={c} className={cn('absolute size-6 border-texto', c)} />
        ))}
        <span className="absolute -top-8 left-0 inline-flex items-center gap-2 rounded-full border border-borda-controle bg-grafite px-2.5 py-0.5 font-mono text-xs text-texto">
          <span className="size-1.5 rounded-full bg-risco" /> CAM-01 · LIVE
        </span>
        <span ref={relogio} className="absolute -top-7 right-0 font-mono text-xs text-texto-secundario" />
        <span className="absolute -bottom-7 left-0 font-mono text-xs text-texto-secundario">ilustração · cápsulas no lugar de pessoas</span>
        <span className="absolute right-0 -bottom-7 font-mono text-xs text-texto-secundario max-lg:hidden">640 × 480 px</span>
        {EPI_LIVRES.flatMap((epi, i) => [
          <Caixa key={`p${i}`} rotulo={i === 0 ? 'pessoa' : ''} lugar="abaixo" cor="border-texto/60" refEl={(e) => void (caixas.current[i * 3] = e)} />,
          epi.capacete === 'PRESENT' ? (
            <Caixa key={`c${i}`} estado="ok" rotulo="capacete" curto={i === 0 ? 'capacete' : ''} cor="border-conforme" refEl={(e) => void (caixas.current[i * 3 + 1] = e)} />
          ) : epi.capacete === 'UNKNOWN' ? (
            <Caixa key={`c${i}`} estado="incerto" rotulo="capacete: não foi possível verificar" curto="não verificado" tracejada cor="border-desconhecido" refEl={(e) => void (caixas.current[i * 3 + 1] = e)} />
          ) : (
            <Caixa key={`c${i}`} estado="nao" rotulo="capacete: não detectado" curto="não detectado" cor="border-transparent" refEl={(e) => void (caixas.current[i * 3 + 1] = e)} />
          ),
          <Caixa key={`v${i}`} estado={i === 0 ? 'ok' : undefined} rotulo={i === 0 ? 'colete' : ''} lugar="lado" cor="border-conforme" refEl={(e) => void (caixas.current[i * 3 + 2] = e)} />,
        ])}
      </div>
    </div>
  );
}

