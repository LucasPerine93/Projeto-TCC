import { cn } from 'cn';
import { RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { Link } from 'react-router';
import { Bancada, Caixas, Maquina, Pessoa, pt, Quadro, Sala, type Epi } from './cenaPlana.tsx';
import { ZONAS, pixelParaPiso } from './cenario.ts';
import { Porta } from './Porta.tsx';

type P = { x: number; z: number };
type Registro = { id: number; hora: string; texto: string; pos: P; epi: Epi };

const INICIO: P = { x: 3, z: 7.55 };
const VELOCIDADE = 1.7;
/** O mesmo tempo que o simulador espera para confirmar, contra alarme por engano. */
const CONFIRMA = 1.5;
const FALTA = (e: Epi) => (e.capacete ? (e.colete ? '' : 'sem colete') : e.colete ? 'sem capacete' : 'sem capacete e sem colete');

function dentro(p: P, poli: readonly P[]) {
  let sim = false;
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    const a = poli[i]!, b = poli[j]!;
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) sim = !sim;
  }
  return sim;
}
/** As regras de cada área são as do simulador: a de risco sempre registra; as outras, só quando falta o EPI que elas pedem. */
function problema(p: P, e: Epi): { zona: string; texto: string } | null {
  const i = ZONAS.findIndex((z) => dentro(p, z.poligono));
  if (i === 2) return { zona: 'Z03', texto: `Entrou no entorno da máquina, ${FALTA(e) || 'com capacete e colete'}` };
  if (i === 1 && FALTA(e)) return { zona: 'Z02', texto: `Na bancada, ${FALTA(e)}` };
  if (i === 0 && !e.colete) return { zona: 'Z01', texto: 'Na circulação, sem colete' };
  return null;
}
/** Paredes, bancada e máquina: a pessoa desliza em volta. */
function empurrar(p: P): P {
  let x = Math.min(5.68, Math.max(0.32, p.x));
  let z = Math.min(7.68, Math.max(0.3, p.z));
  if (x < 1.42 && z > 3.15 && z < 7.35) { if (z < 3.35) z = 3.15; else x = 1.42; }
  const dx = x - 4.82, dz = z - 5.2, d = Math.hypot(dx, dz);
  if (d < 0.92) { x = 4.82 + (dx / (d || 1)) * 0.92; z = 5.2 + (dz / (d || 1)) * 0.92; }
  return { x, z };
}

export function Travessia() {
  const [epi, setEpi] = useState<Epi>({ capacete: false, colete: false });
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [chegou, setChegou] = useState(false);
  const [q, setQ] = useState({ pos: INICIO, alvo: null as P | null, espera: 0, aberto: false });
  const epiAgora = useRef(epi);
  epiAgora.current = epi;
  const est = useRef({ pos: INICIO, alvo: null as P | null, zona: '', desde: 0, aberto: false, t: 0, fim: false, n: 0 });
  const raiz = useRef<HTMLElement>(null);

  useEffect(() => {
    let id = 0;
    let antes = 0;
    let parado = '';
    const passo = (agora: number) => {
      id = requestAnimationFrame(passo);
      const dt = Math.min(0.05, (agora - (antes || agora)) / 1000);
      antes = agora;
      const e = est.current;
      if (e.fim) return;
      if (e.alvo) {
        const dx = e.alvo.x - e.pos.x, dz = e.alvo.z - e.pos.z, d = Math.hypot(dx, dz);
        const anda = Math.min(d, VELOCIDADE * dt);
        if (d < 0.03) e.alvo = null;
        else {
          const direto = { x: e.pos.x + (dx / d) * anda, z: e.pos.z + (dz / d) * anda };
          let novo = empurrar(direto);
          if (Math.hypot(novo.x - e.pos.x, novo.z - e.pos.z) < anda * 0.35) {
            // De frente para a máquina: contorna pelo lado do meio da sala.
            novo = empurrar({ x: e.pos.x - anda, z: e.pos.z + Math.sign(dz) * anda * 0.6 });
            if (Math.hypot(novo.x - e.pos.x, novo.z - e.pos.z) < anda * 0.2) e.alvo = null;
          }
          e.pos = novo;
        }
      }
      const pr = problema(e.pos, epiAgora.current);
      const zona = pr?.zona ?? '';
      if (zona !== e.zona) Object.assign(e, { zona, desde: 0, aberto: false });
      if (pr && !e.aberto) {
        e.desde += dt;
        if (e.desde >= CONFIRMA) {
          e.aberto = true;
          e.n += 1;
          const s = Math.round(e.t);
          const novo = { id: e.n, hora: `14:02:${String(s % 60).padStart(2, '0')}`, texto: pr.texto, pos: e.pos, epi: epiAgora.current };
          setRegistros((r) => [...r, novo]);
        }
      }
      if (e.alvo || e.desde) e.t += dt;
      if (e.pos.z < 0.6 && e.pos.x > 4.45 && e.pos.x < 5.7) { e.fim = true; e.alvo = null; setChegou(true); }
      const chave = `${e.pos.x.toFixed(3)} ${e.pos.z.toFixed(3)} ${e.alvo?.x} ${e.desde.toFixed(2)} ${e.aberto}`;
      if (chave !== parado) { parado = chave; setQ({ pos: e.pos, alvo: e.alvo, espera: e.desde / CONFIRMA, aberto: e.aberto }); }
    };
    const olho = new IntersectionObserver(([x]) => { cancelAnimationFrame(id); antes = 0; if (x!.isIntersecting) id = requestAnimationFrame(passo); });
    olho.observe(raiz.current!);
    return () => { olho.disconnect(); cancelAnimationFrame(id); };
  }, []);

  const irPara = useCallback((p: P) => { if (!est.current.fim) est.current.alvo = { x: Math.min(5.68, Math.max(0.32, p.x)), z: Math.min(7.68, Math.max(0.3, p.z)) }; }, []);
  const apontar = (ev: PointerEvent<SVGSVGElement>) => {
    const m = ev.currentTarget.getScreenCTM();
    if (!m) return;
    const c = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(m.inverse());
    // A conta é a mesma do sistema: um ponto da imagem vira um ponto do piso. Acima do piso, vale a parede do fundo.
    irPara(pixelParaPiso({ x: c.x, y: Math.max(184, c.y) })!);
  };
  const recomecar = () => {
    est.current = { pos: INICIO, alvo: null, zona: '', desde: 0, aberto: false, t: 0, fim: false, n: 0 };
    setRegistros([]); setChegou(false); setQ({ pos: INICIO, alvo: null, espera: 0, aberto: false });
  };

  const { pos } = q;
  const atrasDaMaquina = !(pos.z > 5.6 || pos.x < 4.3);
  const atrasDaBancada = pos.z < 3.4 && pos.x < 1.6;
  const pessoa = <Pessoa {...pos} epi={epi} />;
  const pe = pt(pos.x, pos.z);
  const passos = { ArrowUp: [0, -0.7], ArrowDown: [0, 0.7], ArrowLeft: [-0.7, 0], ArrowRight: [0.7, 0] } as Record<string, [number, number]>;
  const parada = pos === INICIO && !q.alvo;

  return (
    <section ref={raiz} id="caso" data-corredor="-0.5" aria-labelledby="caso-t" className="sala relative scroll-mt-24">
      <Porta lugar="-0.5" /><Porta lugar="-0.5" embaixo />
      <h2 id="caso-t" className="titulo text-[clamp(1.875rem,3.4vw,3rem)] leading-[1.08] text-balance">Leve a pessoa até a saída sem gerar registro</h2>
      <p id="caso-como" className="mt-3 text-lg text-texto-secundario">Toque ou clique no piso e ela anda até lá. Cada área pede um EPI, e o Confere está olhando.</p>
      <div className="mt-6 grid gap-x-[calc(var(--m)*0.5)] gap-y-6 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <div className="relative self-start overflow-hidden bg-[#0e1011]">
          <Quadro
            tabIndex={0} role="group" aria-label="Sala com a pessoa, a área da máquina e a saída no fundo. Use as setas para andar." aria-describedby="caso-como"
            className="touch-pan-y cursor-crosshair select-none"
            onPointerDown={apontar} onPointerMove={(e) => e.buttons === 1 && apontar(e)}
            onKeyDown={(e) => { const d = passos[e.key]; if (d) { e.preventDefault(); irPara({ x: est.current.pos.x + d[0], z: est.current.pos.z + d[1] }); } }}
          >
            <Sala rotulos risco={q.aberto && est.current.zona === 'Z03' ? 1 : 0} />
            {parada && <path d={`M${pt(3, 7.2).x} ${pt(3, 7.2).y}L${pt(5.05, 0.5).x} ${pt(5.05, 0.5).y}`} stroke="#eceae4" strokeOpacity=".55" strokeWidth="2" strokeDasharray="2 7" strokeLinecap="round" fill="none" />}
            {q.alvo && <ellipse cx={pt(q.alvo.x, q.alvo.z).x} cy={pt(q.alvo.x, q.alvo.z).y} rx="11" ry="4.5" fill="none" stroke="#eceae4" strokeWidth="1.6" />}
            {atrasDaBancada && pessoa}
            <Bancada />
            {!atrasDaBancada && atrasDaMaquina && pessoa}
            <Maquina />
            {!atrasDaBancada && !atrasDaMaquina && pessoa}
            <Caixas {...pos} epi={epi} nomes />
            {/* O círculo enche enquanto o sistema espera para ter certeza. */}
            {q.espera > 0 && <ellipse cx={pe.x} cy={pe.y - 2} rx="26" ry="9" fill="none" stroke="#ff6a5e" strokeWidth="4" pathLength={1} strokeDasharray={`${Math.min(1, q.espera)} 1`} />}
          </Quadro>
          <p aria-hidden className="num pointer-events-none absolute top-2.5 right-3 max-sm:hidden text-[0.875rem] text-[#c5cacc]">x {pos.x.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m · z {pos.z.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m</p>
          {registros.length > 0 && <span key={registros.length} aria-hidden className="flash pointer-events-none absolute inset-0 bg-white" />}
        </div>
        <div className="flex flex-col">
          <div role="group" aria-label="O que a pessoa está usando" className="grid grid-cols-2 gap-3">
            <Vestir nome="Capacete" ativo={epi.capacete} aoClicar={() => setEpi((e) => ({ ...e, capacete: !e.capacete }))} />
            <Vestir nome="Colete" ativo={epi.colete} aoClicar={() => setEpi((e) => ({ ...e, colete: !e.colete }))} />
          </div>
          <h3 className="mt-7 border-b border-texto pb-2 text-lg font-semibold">O Confere anotou</h3>
          <ol aria-live="polite">
            {registros.length === 0 && <li className="py-3 text-texto-secundario">Nada até agora.</li>}
            {registros.slice(chegou ? -2 : -3).map((r) => (
              <li key={r.id} className="surgir grid grid-cols-[72px_1fr] items-center gap-3 border-b border-linha py-2">
                <Miniatura r={r} />
                <span className="leading-snug"><span className="num block text-[0.9375rem] text-texto-secundario">{r.hora}</span>{r.texto}</span>
              </li>
            ))}
          </ol>
          {chegou && (
            <div role="status" className="surgir mt-5">
              <p className="text-xl leading-snug font-semibold">{registros.length ? `Chegou, com ${registros.length === 1 ? '1 registro' : `${registros.length} registros`}.` : 'Chegou sem nenhum registro.'}</p>
              <p className="mt-1 text-texto-secundario">{registros.length ? 'No portal, o técnico vê isso e decide o que fazer.' : 'Com o EPI certo e longe da máquina, não há o que anotar.'}</p>
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
                <button type="button" onClick={recomecar} className="inline-flex min-h-12 items-center gap-2 rounded-sm bg-texto px-5 font-semibold text-grafite hover:opacity-90"><RotateCcw aria-hidden className="size-4" /> De novo</button>
                <Link to="/como-funciona#tecnico" className="inline-flex min-h-11 items-center underline">Ver o que o técnico vê</Link>
              </div>
            </div>
          )}
          <p className={cn('mt-auto pt-6 text-[0.9375rem] text-texto-secundario', chegou && 'lg:hidden')}>É uma simulação. Na câmera de verdade, sombra e ângulo podem enganar.</p>
        </div>
      </div>
    </section>
  );
}

function Miniatura({ r }: { r: Registro }) {
  const c = pt(r.pos.x, r.pos.z, 0.9);
  return <svg aria-hidden viewBox={`${c.x - 80} ${c.y - 50} 160 100`} className="block w-[72px]"><Sala saida={false} /><Bancada /><Maquina /><Pessoa {...r.pos} epi={r.epi} /><Caixas {...r.pos} epi={r.epi} /></svg>;
}

function Vestir({ nome, ativo, aoClicar }: { nome: 'Capacete' | 'Colete'; ativo: boolean; aoClicar: () => void }) {
  return (
    <button type="button" aria-pressed={ativo} onClick={aoClicar} className={cn('flex min-h-14 items-center gap-3 rounded-sm border px-3 py-2 text-left', ativo ? 'border-texto bg-elevada' : 'border-borda-controle hover:border-texto')}>
      <svg aria-hidden viewBox="0 0 40 34" className={cn('w-10 shrink-0', !ativo && 'opacity-45 grayscale')}>
        {nome === 'Capacete' ? <path d="M6 23a14 14 0 0 1 28 0zM2 23h36v4H2zM17 6h6v5h-6z" fill="#f2a900" /> : <><path d="M9 3h7l4 8 4-8h7v28H9z" fill="#f2a900" /><path d="M13 3v28M27 3v28M9 21h22" stroke="#3f474b" strokeWidth="2" /></>}
      </svg>
      <span className="leading-tight"><span className="block font-semibold">{nome}</span><span className="text-[0.9375rem] text-texto-secundario">{ativo ? 'vestido' : 'vestir'}</span></span>
    </button>
  );
}
