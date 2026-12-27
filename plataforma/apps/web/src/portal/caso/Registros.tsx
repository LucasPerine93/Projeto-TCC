import type { CasoDetalhe, CodigoEpi, EpiNoCaso, Planta, RegistroCaso } from '@sst/contracts';
import { cn } from 'cn';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { diaMes, hora, horaMin, numero, tempo } from '@/lib/formato.ts';
import { QuadroReconstituido } from '@/ui/QuadroReconstituido.tsx';
import { LINK } from '../painel/base.tsx';
import { quantosRegistros } from '../painel/Casos.tsx';

const NOME_EPI: Record<CodigoEpi, string> = { HELMET: 'capacete', VEST: 'colete' };
const ESTADO = { PRESENT: 'com', NOT_DETECTED: 'sem', UNKNOWN: 'sem verificação do' } as const;

/** O EPI de um registro, em palavras: "sem capacete, com colete". Só o que a zona exigia. */
export const epiDoRegistro = (r: Pick<RegistroCaso, 'requiredEpi' | 'ppe'>) =>
  r.requiredEpi.map((e) => `${ESTADO[r.ppe[e === 'HELMET' ? 'helmet' : 'vest']]} ${NOME_EPI[e]}`).join(', ') || 'a zona não exigia EPI';

function epiNoCasoInteiro({ exigido, faltou, semVerificacao }: EpiNoCaso): ReactNode {
  if (!exigido) return 'não exigido';
  const com = exigido - faltou - semVerificacao;
  const partes = ([['sem', faltou], ['sem verificação', semVerificacao], ['com', com]] as const).filter(([, n]) => n > 0);
  const texto = partes.length === 1 ? `${partes[0]![0]}${exigido > 1 ? `, nos ${numero(exigido)} registros` : ''}` : partes.map(([p, n]) => `${p} em ${numero(n)}`).join(', ');
  return faltou ? <strong className="font-semibold">{texto}</strong> : texto;
}

function tempoSomado(c: CasoDetalhe) {
  if (c.semFim === c.registros) return 'não dá para somar: fim não registrado';
  const onde = c.eventType === 'ZONE_INTRUSION' ? 'dentro da zona' : 'com EPI faltando';
  return `${tempo(c.tempoSomadoS)} ${onde}${c.semFim ? `, sem contar ${quantosRegistros(c.semFim)} sem fim` : ''}`;
}

/** A partir daqui os números se cobririam: ficam pontos, e só o registro aberto leva número. */
const MAX_NUMERADOS = 12;

/**
 * Trecho do piso em volta da zona, com a posição de cada registro. Mesma vista do Painel: o comprimento na horizontal.
 * Clicar abre o registro mais perto. No teclado, a fita de horários faz o mesmo.
 */
function PlantaDosRegistros({ c, sel, planta, aoMudar }: { c: CasoDetalhe; sel: number; planta: Planta | undefined; aoMudar: (i: number) => void }) {
  if (!planta) return null;
  const { widthM: X, lengthM: Z } = planta.piso;
  const zona = c.registrosLista[sel]!.zona;
  const pontos = c.registrosLista.flatMap((r, i) => (r.position ? [{ ...r.position, i }] : []));
  const semPosicao = c.registros - pontos.length;
  const todos = [...(zona?.polygonXZ ?? []), ...pontos];
  if (!pontos.length) return <p className="text-texto-secundario">Nenhum registro deste caso tem posição.</p>;
  const [zMin, zMax] = [Math.max(0, Math.min(...todos.map((v) => v.z)) - 0.5), Math.min(Z, Math.max(...todos.map((v) => v.z)) + 0.5)];
  const [xMin, xMax] = [Math.max(0, Math.min(...todos.map((v) => v.x)) - 0.5), Math.min(X, Math.max(...todos.map((v) => v.x)) + 0.5)];
  const L = 262;
  const m = L / (zMax - zMin);
  const A = (xMax - xMin) * m;
  const px = (z: number) => (z - zMin) * m;
  const py = (x: number) => (xMax - x) * m;
  const numerados = c.registros <= MAX_NUMERADOS;
  const abrir = (e: MouseEvent<SVGSVGElement>) => {
    const matriz = e.currentTarget.getScreenCTM();
    if (!matriz) return;
    const toque = new DOMPoint(e.clientX, e.clientY).matrixTransform(matriz.inverse());
    const perto = pontos.map((p) => ({ i: p.i, d: Math.hypot(px(p.z) - toque.x, py(p.x) - toque.y) })).sort((a, b) => a.d - b.d);
    if (perto[0]!.d > 22) return;
    // Pontos no mesmo lugar: cada clique passa para o seguinte.
    const juntos = perto.filter((p) => p.d <= perto[0]!.d + 2).map((p) => p.i).sort((a, b) => a - b);
    aoMudar(juntos.find((i) => i > sel) ?? juntos[0]!);
  };
  return (
    <>
      {/* A folga do viewBox deixa inteiro o círculo de quem estava na beira do piso. */}
      <svg viewBox={`-14 -14 ${L + 28} ${A + 28}`} role="img" onClick={abrir} className="num block h-auto w-full cursor-pointer" aria-label={`Posição de ${pontos.length === 1 ? 'um registro' : `${numero(pontos.length)} registros`} no piso. Em destaque, o registro ${sel + 1}.`}>
        <rect x={0} y={0} width={L} height={A} fill="var(--color-grafite)" stroke="var(--color-linha)" />
        {zona && <polygon points={zona.polygonXZ.map((v) => `${px(v.z)},${py(v.x)}`).join(' ')} fill="none" stroke="var(--color-texto)" strokeWidth="1.3" strokeDasharray={zona.restricted ? undefined : '5 4'} />}
        {[...pontos].sort((a, b) => Number(a.i === sel) - Number(b.i === sel)).map((p) => {
          const atual = p.i === sel;
          return (
            <g key={p.i} data-registro={p.i + 1}>
              <title>{`Registro ${p.i + 1}, ${horaMin(c.registrosLista[p.i]!.capturedAt)}`}</title>
              <circle cx={px(p.z)} cy={py(p.x)} r={atual ? 12 : numerados ? 10 : 4} fill={atual || !numerados ? 'var(--color-risco)' : 'var(--color-superficie)'} stroke={numerados ? 'var(--color-risco)' : 'var(--color-grafite)'} strokeWidth="1.5" />
              {(atual || numerados) && <text x={px(p.z)} y={py(p.x) + 3.8} textAnchor="middle" fontSize="11" fontWeight="600" fill={atual ? '#ffffff' : 'var(--color-texto)'}>{p.i + 1}</text>}
            </g>
          );
        })}
      </svg>
      {semPosicao > 0 && <p className="mt-1.5 text-[13px] text-texto-secundario">{quantosRegistros(semPosicao)} sem posição.</p>}
    </>
  );
}

function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <tr className="border-b border-linha align-top">
      <th scope="row" className="px-3.5 py-[7px] text-left font-normal whitespace-nowrap text-texto-secundario">{rotulo}</th>
      <td className="py-[7px] pr-3.5">{children}</td>
    </tr>
  );
}

const PASSO = 'flex w-11 shrink-0 cursor-pointer items-center justify-center border-linha -outline-offset-2 hover:bg-elevada aria-disabled:cursor-default aria-disabled:text-borda-controle aria-disabled:hover:bg-transparent';

/** Horários dos registros. O que ficou fora da vista aparece contado em cada ponta, e os botões andam um registro por vez. */
function Fita({ c, sel, aoMudar }: { c: CasoDetalhe; sel: number; aoMudar: (i: number) => void }) {
  const abas = useRef<HTMLDivElement>(null);
  const [fora, setFora] = useState({ antes: 0, depois: 0 });
  const n = c.registros;
  const medir = () => {
    const caixa = abas.current;
    if (!caixa) return;
    const itens = [...caixa.children] as HTMLElement[];
    const [ini, fim] = [caixa.scrollLeft, caixa.scrollLeft + caixa.clientWidth];
    const antes = itens.filter((e) => e.offsetLeft + e.offsetWidth / 2 < ini).length;
    const depois = itens.filter((e) => e.offsetLeft + e.offsetWidth / 2 > fim).length;
    setFora((v) => (v.antes === antes && v.depois === depois ? v : { antes, depois }));
  };
  useEffect(() => {
    // Só a fita rola; a página fica onde está.
    const [caixa, aba] = [abas.current, abas.current?.children[sel] as HTMLElement | undefined];
    if (caixa && aba) caixa.scrollLeft = aba.offsetLeft - (caixa.clientWidth - aba.offsetWidth) / 2;
    medir();
  }, [sel, n]);
  useEffect(() => {
    const obs = new ResizeObserver(medir);
    obs.observe(abas.current!);
    return () => obs.disconnect();
  }, []);
  const teclar = (e: KeyboardEvent) => {
    const novo = { ArrowRight: (sel + 1) % n, ArrowLeft: (sel - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
    if (novo === undefined) return;
    e.preventDefault();
    aoMudar(novo);
    (abas.current?.children[novo] as HTMLElement | undefined)?.focus({ preventScroll: true });
  };
  const passo = (p: 1 | -1) => {
    const fim = p > 0 ? sel === n - 1 : sel === 0;
    const Icone = p > 0 ? ChevronRight : ChevronLeft;
    return (
      <button type="button" aria-label={p > 0 ? 'Próximo registro' : 'Registro anterior'} aria-disabled={fim || undefined} onClick={() => !fim && aoMudar(sel + p)} className={cn(PASSO, p > 0 ? 'border-l' : 'border-r')}>
        <Icone aria-hidden className="size-5" strokeWidth={1.5} />
      </button>
    );
  };
  const resto = (q: number, lado: 'antes' | 'depois') => q > 0 && (
    <span aria-hidden data-fora={lado} className={cn('num pointer-events-none absolute inset-y-0 flex items-center text-[13px] font-semibold', lado === 'depois' ? 'right-0 bg-linear-to-l pr-2 pl-9' : 'left-0 bg-linear-to-r pr-9 pl-2', 'from-superficie from-55% to-transparent')}>+{q}</span>
  );
  return (
    <div className="flex border-b border-linha">
      {n > 1 && passo(-1)}
      <div className="relative min-w-0 flex-1">
        <div ref={abas} role="tablist" aria-label="Registros do caso" onKeyDown={teclar} onScroll={medir} className="relative flex overflow-x-auto [scrollbar-width:none]">
          {c.registrosLista.map((x, i) => (
            <button key={x.eventId} type="button" role="tab" aria-selected={i === sel} aria-controls="quadro" tabIndex={i === sel ? 0 : -1} aria-label={`Registro ${i + 1}, ${horaMin(x.capturedAt)}`} onClick={() => aoMudar(i)}
              className={cn('num min-h-[46px] min-w-[52px] flex-1 cursor-pointer border-t-[3px] border-r border-r-linha text-[13px] -outline-offset-2 last:border-r-0 hover:bg-elevada', i === sel ? 'border-t-risco bg-elevada' : 'border-t-transparent')}>
              {horaMin(x.capturedAt)}
            </button>
          ))}
        </div>
        {resto(fora.antes, 'antes')}
        {resto(fora.depois, 'depois')}
      </div>
      {n > 1 && passo(1)}
    </div>
  );
}

export function Registros({ c, planta, sel, aoMudar, filtros }: { c: CasoDetalhe; planta: Planta | undefined; sel: number; aoMudar: (i: number) => void; filtros: string }) {
  const r = c.registrosLista[sel]!;
  const n = c.registros;
  const duracaoS = r.fim ? (Date.parse(r.fim) - Date.parse(r.capturedAt)) / 1000 : null;
  const deQual = n > 1 ? `registro ${sel + 1} de ${n}` : 'registro único';
  return (
    <>
      <div id="quadro" role="tabpanel" aria-label={`Registro ${sel + 1}, ${horaMin(r.capturedAt)}`} className="relative">
        <QuadroReconstituido planta={planta} quadro={r} className="w-full"
          rotulo={`Reconstituição do ${deQual}, às ${horaMin(r.capturedAt)}: ${epiDoRegistro(r)}. Não é foto.`} />
        <span aria-hidden className="num pointer-events-none absolute inset-0 flex flex-col justify-between p-2 text-[13px] text-white min-[900px]:p-3 min-[900px]:text-[15px]">
          <span className="flex justify-between"><span>{c.deviceId}</span><span>{diaMes(r.capturedAt)} {hora(r.capturedAt)}</span></span>
          <span>reconstituição, {deQual}</span>
        </span>
      </div>
      <Fita c={c} sel={sel} aoMudar={aoMudar} />
      <div className="flex flex-wrap">
        <table className="w-auto flex-[1_1_300px] self-start border-collapse">
          <tbody>
            <Linha rotulo="Neste registro">{epiDoRegistro(r)}, {duracaoS === null ? 'fim não registrado' : tempo(duracaoS)}</Linha>
            <Linha rotulo="Capacete">{epiNoCasoInteiro(c.epi.helmet)}</Linha>
            <Linha rotulo="Colete">{epiNoCasoInteiro(c.epi.vest)}</Linha>
            <Linha rotulo="Regra da zona">{[r.zona?.restricted && 'zona de risco', r.requiredEpi.map((e) => NOME_EPI[e]).join(' e ') || 'sem EPI exigido'].filter(Boolean).join('; ')}</Linha>
            <Linha rotulo="Tempo somado">{tempoSomado(c)}</Linha>
            <Linha rotulo="Pessoas">não identificadas; pode ser uma ou várias</Linha>
            <Linha rotulo="Foto original">{c.simulado ? 'sem foto (dados simulados)' : 'na placa'}</Linha>
            <tr><td colSpan={2} className="px-3.5 py-2 text-[13px]"><Link to={`/app/ocorrencias/${r.eventId}/registro${filtros}`} className={LINK}>Dados deste registro</Link></td></tr>
          </tbody>
        </table>
        <div className="max-w-[320px] flex-[1_1_220px] px-3.5 py-2.5"><PlantaDosRegistros c={c} sel={sel} planta={planta} aoMudar={aoMudar} /></div>
      </div>
    </>
  );
}
