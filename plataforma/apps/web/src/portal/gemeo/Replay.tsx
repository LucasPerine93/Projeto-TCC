import { DURACAO_MAX_REPLAY_MIN, ESTADO_DO_CODIGO, estadoPresenca, type EventoResumo, type Replay as TReplay, type ZonaPlanta } from '@sst/contracts';
import { useFrame, useThree } from '@react-three/fiber';
import { cn } from 'cn';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import type { Mesh } from 'three';
import { mensagemErro } from '@/api/cliente.ts';
import { useGemeo, useReplay, useSessao } from '@/api/consultas.ts';
import { Cena, type Vista } from '@/cena3d/Cena.tsx';
import { COR, COR_PRESENCA } from '@/cena3d/cores.ts';
import { Figuras, type Fonte, type Quadro } from '@/cena3d/Figuras.tsx';
import { Planta2D } from '@/cena3d/Planta2D.tsx';
import { zonasEm } from '@/cena3d/rastros.ts';
import { rotulosZonas, Zonas3D } from '@/cena3d/Zonas3D.tsx';
import { dataHora, deCampoLocal, hora, numero, paraCampoLocal } from '@/lib/formato.ts';
import { Button } from '@/ui/button.tsx';
import { Input } from '@/ui/input.tsx';
import { Label } from '@/ui/label.tsx';
import { Aviso, CabecalhoPagina, SeloOrigem, TipoEvento } from '@/ui/marcas.tsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/ui/select.tsx';
import { podeTratar } from '../permissoes.ts';
import { AbasGemeo, FerramentasVista, LegendaPresenca, QuadroGemeo, SecaoPainel } from './Estrutura.tsx';

const MIN = 60_000;
const DURACOES = [5, 10, 15, 30].filter((d) => d <= DURACAO_MAX_REPLAY_MIN);
const VELOCIDADES = [1, 2, 4, 8];
/** Sem ponto há mais que isso, o rastro já tinha saído de cena. */
const LACUNA_MS = 1500;
const TRILHA_MS = 10_000;
const MARCA_MS = 10_000;

type Relogio = { t: number; tocando: boolean; velocidade: number; duracao: number };

/** Posição interpolada de cada trilha no instante t (busca binária no ponto anterior). */
function fonteReplay(r: TReplay, relogio: Relogio, zonas: () => readonly ZonaPlanta[]): Fonte {
  return () => {
    const t = relogio.t;
    const q: Quadro = { figuras: [], trilhas: [], animando: false };
    for (const tr of r.trilhas) {
      const p = tr.pontos;
      if (!p.length || t < p[0]![0] || t > p[p.length - 1]![0] + LACUNA_MS) continue;
      let lo = 0;
      let hi = p.length - 1;
      while (lo < hi) {
        const m = (lo + hi + 1) >> 1;
        if (p[m]![0] <= t) lo = m;
        else hi = m - 1;
      }
      const a = p[lo]!;
      const b = p[lo + 1];
      if (b && b[0] - a[0] > LACUNA_MS && t - a[0] > LACUNA_MS) continue;
      const f = b && b[0] - a[0] <= LACUNA_MS ? (t - a[0]) / (b[0] - a[0]) : 0;
      const x = b ? a[1] + (b[1] - a[1]) * f : a[1];
      const z = b ? a[2] + (b[2] - a[2]) * f : a[2];
      const ppe = { helmet: ESTADO_DO_CODIGO[a[3]], vest: ESTADO_DO_CODIGO[a[4]] };
      q.figuras.push({ x, z, cor: COR_PRESENCA[estadoPresenca(ppe, zonasEm({ x, z }, zonas()))] });
      const trilha = [];
      for (let i = lo; i >= 0 && t - p[i]![0] < TRILHA_MS; i--) trilha.unshift({ x: p[i]![1], z: p[i]![2], idade: (t - p[i]![0]) / TRILHA_MS });
      trilha.push({ x, z, idade: 0 });
      q.trilhas.push(trilha);
    }
    return q;
  };
}

/** Avança o relógio do replay a cada quadro, sem passar pelo React. */
function MotorReplay({ relogio, aoInvalidar }: { relogio: Relogio; aoInvalidar: (f: () => void) => void }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => aoInvalidar(invalidate), [aoInvalidar, invalidate]);
  useFrame((_, dt) => {
    if (!relogio.tocando) return;
    relogio.t = Math.min(relogio.duracao, relogio.t + Math.min(dt, 0.1) * 1000 * relogio.velocidade);
    if (relogio.t >= relogio.duracao) relogio.tocando = false;
  });
  return null;
}

const COR_EVENTO: Record<EventoResumo['eventType'], string> = { ZONE_INTRUSION: COR.risco, PPE_MISSING: COR.parcial, INDETERMINATE: COR.desconhecido, EVENT_RESOLVED: COR.conforme };

/** Marca no piso onde cada evento foi observado, visível por 10 s de replay depois do instante. */
function MarcasEvento({ eventos, de, relogio }: { eventos: EventoResumo[]; de: number; relogio: Relogio }) {
  const refs = useRef<(Mesh | null)[]>([]);
  const comPosicao = eventos.filter((e) => e.position);
  useFrame(() => {
    comPosicao.forEach((e, i) => {
      const m = refs.current[i];
      if (!m) return;
      const dt = relogio.t - (Date.parse(e.capturedAt) - de);
      m.visible = dt >= 0 && dt <= MARCA_MS;
    });
  });
  return (
    <>
      {comPosicao.map((e, i) => (
        <mesh key={e.eventId} ref={(m) => void (refs.current[i] = m)} position={[e.position!.x, 0.02, e.position!.z]} rotation={[-Math.PI / 2, 0, Math.PI / 4]} visible={false}>
          <ringGeometry args={[0.36, 0.44, 4]} />
          <meshBasicMaterial color={COR_EVENTO[e.eventType]} />
        </mesh>
      ))}
    </>
  );
}

const mmss = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

export function Replay() {
  const { data: usuario } = useSessao();
  const [busca, setBusca] = useSearchParams();
  const de = busca.get('de');
  const ate = busca.get('ate');
  const { data: g } = useGemeo();
  const { data: r, error, isFetching } = useReplay(podeTratar(usuario) ? de : null, ate);
  const [vista, setVista] = useState<Vista>('topo');
  const [recentrar, setRecentrar] = useState(0);
  const [inicio, setInicio] = useState(() => paraCampoLocal(de ?? new Date(Date.now() - 10 * MIN).toISOString()));
  const [duracao, setDuracao] = useState(() => String(de && ate ? Math.round((Date.parse(ate) - Date.parse(de)) / MIN) : 10));
  const relogio = useRef<Relogio>({ t: 0, tocando: false, velocidade: 1, duracao: 0 }).current;
  const invalidar = useRef<() => void>(() => undefined);
  const [visor, setVisor] = useState({ t: 0, tocando: false });
  const [velocidade, setVelocidade] = useState(1);
  const zonas = useMemo(() => g?.planta.zonas.filter((z) => z.active) ?? [], [g]);
  const zonasRef = useRef(zonas);
  zonasRef.current = zonas;
  const rotulos = useMemo(() => rotulosZonas(zonas), [zonas]);

  const inicioMs = r ? Date.parse(r.de) : 0;
  const fonte = useMemo(() => (r ? fonteReplay(r, relogio, () => zonasRef.current) : null), [r, relogio]);

  useEffect(() => {
    relogio.duracao = r ? Date.parse(r.ate) - Date.parse(r.de) : 0;
    // Começa no primeiro registro do intervalo, não num trecho vazio.
    relogio.t = r?.trilhas.length ? Math.max(0, Math.min(...r.trilhas.map((t) => t.pontos[0]?.[0] ?? Infinity)) - 1000) : 0;
    relogio.tocando = false;
    setVisor({ t: relogio.t, tocando: false });
    invalidar.current();
  }, [r, relogio]);

  // O visor (rótulo e barra) acompanha o relógio quatro vezes por segundo, não a cada quadro.
  useEffect(() => {
    const id = setInterval(() => setVisor((v) => (v.t === relogio.t && v.tocando === relogio.tocando ? v : { t: relogio.t, tocando: relogio.tocando })), 250);
    return () => clearInterval(id);
  }, [relogio]);

  if (!podeTratar(usuario)) {
    return (
      <>
        <CabecalhoPagina titulo="Gêmeo digital"><AbasGemeo /></CabecalhoPagina>
        <Aviso>O replay reconstrói trajetórias e fica disponível para o técnico de segurança do trabalho e a administração.</Aviso>
      </>
    );
  }

  const carregar = (e: FormEvent) => {
    e.preventDefault();
    const d = deCampoLocal(inicio);
    if (!d) return;
    setBusca({ de: d, ate: new Date(Date.parse(d) + Number(duracao) * MIN).toISOString() }, { replace: true });
  };
  const tocar = () => {
    if (relogio.t >= relogio.duracao) relogio.t = 0;
    // Reproduzir é pedido explícito de quem usa: o movimento é o próprio conteúdo, mesmo com movimento reduzido.
    relogio.tocando = !relogio.tocando;
    setVisor({ t: relogio.t, tocando: relogio.tocando });
    invalidar.current();
  };
  const irPara = (t: number) => {
    relogio.t = Math.max(0, Math.min(relogio.duracao, t));
    setVisor((v) => ({ ...v, t: relogio.t }));
    invalidar.current();
  };
  const mudarVelocidade = (v: string) => {
    relogio.velocidade = Number(v);
    setVelocidade(Number(v));
  };

  const instante = r ? new Date(inicioMs + visor.t).toISOString() : null;
  const rotuloCena = r
    ? `Replay em 3D de ${dataHora(r.de)} a ${hora(r.ate)}, com ${r.trilhas.length} ${r.trilhas.length === 1 ? 'trilha' : 'trilhas'}. Instante atual ${instante ? hora(instante) : ''}. A lista de eventos do painel acompanha o replay.`
    : 'Replay em 3D, aguardando um intervalo';
  const pontosAgora = r && fonte ? fonte(0, 0).figuras : [];

  return (
    <>
      <CabecalhoPagina titulo="Gêmeo digital" descricao="Reproduz as trajetórias sem identidade de um intervalo de até 30 minutos. Cada abertura do replay fica registrada na auditoria.">
        <AbasGemeo />
      </CabecalhoPagina>
      <QuadroGemeo
        rotuloPainel="Controles do replay"
        cena={
          !g ? (
            <div aria-busy="true" aria-label="Carregando a cena" className="size-full bg-grafite" />
          ) : (
            <Cena
              piso={g.planta.piso}
              rotulo={rotuloCena}
              vista={vista}
              recentrar={recentrar}
              continuo={visor.tocando}
              rotulos={rotulos}
              fallback={
                <Planta2D piso={g.planta.piso} zonas={zonas} rotulo={rotuloCena}>
                  {(m) => pontosAgora.map((p, i) => <circle key={i} cx={p.x * m} cy={p.z * m} r={7} fill={p.cor} />)}
                </Planta2D>
              }
            >
              <Zonas3D zonas={zonas} />
              <MotorReplay relogio={relogio} aoInvalidar={(f) => (invalidar.current = f)} />
              {r && fonte && <Figuras key={r.de + r.ate} fonte={fonte} />}
              {r && <MarcasEvento eventos={r.eventos} de={inicioMs} relogio={relogio} />}
            </Cena>
          )
        }
        ferramentas={g && <FerramentasVista vista={vista} aoMudar={setVista} aoRecentrar={() => setRecentrar((n) => n + 1)} />}
        painel={
          <>
            <SecaoPainel id="r-intervalo" titulo="Intervalo" acoes={r?.simulado && <SeloOrigem />}>
              <form onSubmit={carregar} className="space-y-3">
                <div className="space-y-1.5">
                  <Label htmlFor="r-inicio">Início</Label>
                  <Input id="r-inicio" type="datetime-local" value={inicio} onChange={(e) => setInicio(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="r-duracao">Duração</Label>
                  <Select value={duracao} onValueChange={setDuracao}>
                    <SelectTrigger id="r-duracao" className="w-full"><SelectValue /></SelectTrigger>
                    <SelectContent>{DURACOES.map((d) => <SelectItem key={d} value={String(d)}>{d} minutos</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <Button type="submit" className="w-full" aria-busy={isFetching} disabled={isFetching}>
                  {isFetching ? 'Carregando…' : 'Carregar trajetórias'}
                </Button>
                <p className="text-xs text-texto-secundario">As posições ficam guardadas por 24 horas.</p>
              </form>
              {error && <div className="mt-3"><Aviso tom="erro">{mensagemErro(error)}</Aviso></div>}
            </SecaoPainel>

            {r && (
              <SecaoPainel id="r-controle" titulo="Reprodução">
                {r.trilhas.length === 0 ? (
                  <p className="text-sm text-texto-secundario">Nenhuma posição registrada neste intervalo. Escolha outro início.</p>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      <Button variant="default" size="icon" onClick={tocar} aria-label={visor.tocando ? 'Pausar' : 'Reproduzir'}>
                        {visor.tocando ? <Pause strokeWidth={1.5} /> : <Play strokeWidth={1.5} />}
                      </Button>
                      <Button variant="outline" size="icon" onClick={() => irPara(0)} aria-label="Voltar ao início">
                        <RotateCcw strokeWidth={1.5} />
                      </Button>
                      <div className="ml-auto w-24">
                        <Label htmlFor="r-vel" className="sr-only">Velocidade</Label>
                        <Select value={String(velocidade)} onValueChange={mudarVelocidade}>
                          <SelectTrigger id="r-vel" size="sm" className="w-full"><SelectValue /></SelectTrigger>
                          <SelectContent>{VELOCIDADES.map((v) => <SelectItem key={v} value={String(v)}>{v}×</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="mt-4">
                      <Label htmlFor="r-tempo" className="sr-only">Posição no replay</Label>
                      <input
                        id="r-tempo"
                        type="range"
                        min={0}
                        max={relogio.duracao}
                        step={500}
                        value={Math.round(visor.t)}
                        onChange={(e) => irPara(Number(e.target.value))}
                        aria-valuetext={instante ? hora(instante) : undefined}
                        className="w-full accent-texto"
                      />
                      <div className="mt-1 flex justify-between font-mono text-xs tabular-nums text-texto-secundario">
                        <span>{mmss(visor.t)}</span>
                        <span className="text-texto">{instante && hora(instante)}</span>
                        <span>{mmss(relogio.duracao)}</span>
                      </div>
                    </div>
                    <p className="mt-3 text-xs text-texto-secundario">
                      {numero(r.trilhas.length)} {r.trilhas.length === 1 ? 'trilha' : 'trilhas'}. A cor usa as zonas vigentes hoje; cada evento traz a versão da zona com que foi decidido.
                    </p>
                  </>
                )}
              </SecaoPainel>
            )}

            {r && r.eventos.length > 0 && (
              <SecaoPainel id="r-eventos" titulo={`Eventos no intervalo (${r.eventos.length})`}>
                {/* Lista com rolagem própria: num intervalo movimentado ela não empurra a legenda para longe. */}
                <ul className="-mx-2 max-h-80 space-y-1 overflow-y-auto px-2" tabIndex={0} aria-label="Eventos no intervalo">
                  {r.eventos.map((e) => {
                    const t = Date.parse(e.capturedAt) - inicioMs;
                    const passou = visor.t >= t;
                    return (
                      <li key={e.eventId}>
                        <button
                          type="button"
                          onClick={() => irPara(t - 2000)}
                          className={cn('w-full rounded-sm px-2 py-1.5 text-left text-sm transition-colors duration-150 hover:bg-elevada', !passou && 'text-texto-secundario')}
                        >
                          <TipoEvento tipo={e.eventType} />
                          <span className="mt-0.5 block font-mono text-xs tabular-nums text-texto-secundario">
                            {hora(e.capturedAt)} · {e.zone ? `${e.zone.id} v${e.zone.version}` : 'sem zona'}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <p className="mt-2 text-xs text-texto-secundario">Escolher um evento leva o replay a 2 s antes dele.</p>
              </SecaoPainel>
            )}

            <SecaoPainel id="r-legenda" titulo="Legenda">
              <LegendaPresenca />
            </SecaoPainel>
          </>
        }
      />
    </>
  );
}
