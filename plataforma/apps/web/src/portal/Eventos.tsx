import { ROTULO_EPI, ROTULO_TIPO, type EpiAssessment, type EventoResumo, type EventType } from '@sst/contracts';
import { RefreshCw, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { mensagemErro } from '@/api/cliente.ts';
import { useDispositivos, useEventos, usePlanta, useSessao, type FiltrosEventos } from '@/api/consultas.ts';
import { useTempoReal } from '@/api/tempo-real.ts';
import { deCampoLocal, numero, paraCampoLocal } from '@/lib/formato.ts';
import { Button } from '@/ui/button.tsx';
import { Input } from '@/ui/input.tsx';
import { Label } from '@/ui/label.tsx';
import { Aviso, CabecalhoPagina, LinhasCarregando, Painel, Vazio } from '@/ui/marcas.tsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/ui/select.tsx';
import { AbrirIncidente } from './AbrirIncidente.tsx';
import { TabelaEventos } from './componentes.tsx';
import { podeTratar } from './permissoes.ts';

const TODOS = 'todos';
const PERIODOS = { '1h': ['Última hora', 1], '24h': ['Últimas 24 horas', 24], '7d': ['Últimos 7 dias', 168], '30d': ['Últimos 30 dias', 720] } as const;
type ChavePeriodo = keyof typeof PERIODOS | 'personalizado';
const TIPOS: EventType[] = ['PPE_MISSING', 'ZONE_INTRUSION', 'INDETERMINATE', 'EVENT_RESOLVED'];
const ESTADOS: EpiAssessment[] = ['NOT_DETECTED', 'UNKNOWN', 'PRESENT'];

function Filtro({ id, rotulo, valor, aoMudar, opcoes }: { id: string; rotulo: string; valor: string; aoMudar: (v: string) => void; opcoes: [string, string][] }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id} className="text-xs text-texto-secundario">{rotulo}</Label>
      <Select value={valor} onValueChange={aoMudar}>
        <SelectTrigger id={id} size="sm" className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>{opcoes.map(([v, r]) => <SelectItem key={v} value={v}>{r}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );
}

/** Confere no navegador se um evento chegado pelo canal casa com os filtros visíveis. */
function casa(e: EventoResumo, f: FiltrosEventos) {
  if (f.zona && e.zone?.id !== f.zona) return false;
  if (f.tipo && e.eventType !== f.tipo) return false;
  if (f.dispositivo && e.deviceId !== f.dispositivo) return false;
  if (f.estado && e.ppe.helmet !== f.estado && e.ppe.vest !== f.estado) return false;
  if (f.incidente === 'com') return false;
  if (f.ate) return false;
  return true;
}

export function Eventos() {
  const [busca, setBusca] = useSearchParams();
  const { data: usuario } = useSessao();
  const { data: planta } = usePlanta();
  const { data: dispositivos } = useDispositivos();
  const chegados = useTempoReal((s) => s.chegados);
  const [selecionados, setSelecionados] = useState<Map<string, EventoResumo>>(new Map());
  const [abrindo, setAbrindo] = useState(false);

  const periodo = (busca.get('periodo') ?? '24h') as ChavePeriodo;
  const ler = (k: string) => busca.get(k) ?? undefined;
  // "de" relativo é calculado quando o filtro muda; sem "ate", os eventos novos entram na próxima busca.
  const filtros = useMemo<FiltrosEventos>(() => {
    const base = { zona: ler('zona'), tipo: ler('tipo'), estado: ler('estado'), dispositivo: ler('dispositivo'), incidente: ler('incidente') };
    if (periodo === 'personalizado') return { ...base, de: ler('de'), ate: ler('ate') };
    return { ...base, de: new Date(Date.now() - PERIODOS[periodo][1] * 3_600_000).toISOString() };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca.toString()]);

  const consulta = useEventos(filtros);
  const eventos = useMemo(() => consulta.data?.pages.flatMap((p) => p.itens) ?? [], [consulta.data]);
  const carregados = useMemo(() => new Set(eventos.map((e) => e.eventId)), [eventos]);
  const novos = chegados.filter((e) => !carregados.has(e.eventId) && casa(e, filtros) && (!filtros.de || e.capturedAt >= filtros.de)).length;

  const definir = (k: string, v: string | undefined) => {
    const p = new URLSearchParams(busca);
    if (!v || v === TODOS) p.delete(k);
    else p.set(k, v);
    setBusca(p, { replace: true });
  };
  const mudarPeriodo = (v: string) => {
    const p = new URLSearchParams(busca);
    p.set('periodo', v);
    if (v === 'personalizado' && !p.get('de')) {
      p.set('de', new Date(Date.now() - 86_400_000).toISOString());
      p.set('ate', new Date().toISOString());
    }
    if (v !== 'personalizado') {
      p.delete('de');
      p.delete('ate');
    }
    setBusca(p, { replace: true });
  };
  const haFiltro = ['zona', 'tipo', 'estado', 'dispositivo', 'incidente'].some((k) => busca.get(k)) || periodo !== '24h';

  const tratar = podeTratar(usuario);
  const alternar = (id: string, marcado: boolean) =>
    setSelecionados((s) => {
      const n = new Map(s);
      const e = eventos.find((x) => x.eventId === id);
      if (marcado && e) n.set(id, e);
      else n.delete(id);
      return n;
    });

  return (
    <>
      <CabecalhoPagina titulo="Ocorrências" descricao="Eventos confirmados pela placa, do mais recente para o mais antigo. Clique em um evento para ver onde e como ele foi observado.">
        <Link to="/app/ocorrencias/casos" className="text-[13px] underline hover:text-risco-texto">Ver por caso</Link>
      </CabecalhoPagina>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Filtro id="f-periodo" rotulo="Período" valor={periodo} aoMudar={mudarPeriodo}
          opcoes={[...Object.entries(PERIODOS).map(([k, [r]]) => [k, r] as [string, string]), ['personalizado', 'Intervalo definido']]} />
        <Filtro id="f-zona" rotulo="Zona" valor={filtros.zona ?? TODOS} aoMudar={(v) => definir('zona', v)}
          opcoes={[[TODOS, 'Todas'], ...(planta?.zonas.map((z) => [z.id, `${z.id} · ${z.name}`] as [string, string]) ?? [])]} />
        <Filtro id="f-tipo" rotulo="Tipo" valor={filtros.tipo ?? TODOS} aoMudar={(v) => definir('tipo', v)}
          opcoes={[[TODOS, 'Todos'], ...TIPOS.map((t) => [t, ROTULO_TIPO[t]] as [string, string])]} />
        <Filtro id="f-estado" rotulo="Algum EPI" valor={filtros.estado ?? TODOS} aoMudar={(v) => definir('estado', v)}
          opcoes={[[TODOS, 'Qualquer estado'], ...ESTADOS.map((s) => [s, ROTULO_EPI[s]] as [string, string])]} />
        <Filtro id="f-disp" rotulo="Dispositivo" valor={filtros.dispositivo ?? TODOS} aoMudar={(v) => definir('dispositivo', v)}
          opcoes={[[TODOS, 'Todos'], ...(dispositivos?.map((d) => [d.id, d.name] as [string, string]) ?? [])]} />
        <Filtro id="f-inc" rotulo="Tratativa" valor={filtros.incidente ?? TODOS} aoMudar={(v) => definir('incidente', v)}
          opcoes={[[TODOS, 'Todos'], ['sem', 'Sem incidente'], ['com', 'Com incidente']]} />
      </div>
      {periodo === 'personalizado' && (
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="f-de" className="text-xs text-texto-secundario">De</Label>
            <Input id="f-de" type="datetime-local" className="h-8 w-auto" value={filtros.de ? paraCampoLocal(filtros.de) : ''} onChange={(e) => definir('de', deCampoLocal(e.target.value))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="f-ate" className="text-xs text-texto-secundario">Até</Label>
            <Input id="f-ate" type="datetime-local" className="h-8 w-auto" value={filtros.ate ? paraCampoLocal(filtros.ate) : ''} onChange={(e) => definir('ate', deCampoLocal(e.target.value))} />
          </div>
        </div>
      )}

      <Painel
        titulo={consulta.isPending ? 'Eventos' : `${numero(eventos.length)}${consulta.hasNextPage ? '+' : ''} ${eventos.length === 1 ? 'evento' : 'eventos'}`}
        id="eventos"
        acoes={
          <div className="flex items-center gap-2">
            {novos > 0 && (
              <Button size="sm" variant="outline" onClick={() => void consulta.refetch()} aria-live="polite">
                <RefreshCw aria-hidden strokeWidth={1.5} /> {novos === 1 ? '1 evento novo' : `${numero(novos)} eventos novos`}
              </Button>
            )}
            {haFiltro && (
              <Button size="sm" variant="ghost" onClick={() => setBusca(new URLSearchParams(), { replace: true })}>
                <X aria-hidden strokeWidth={1.5} /> Limpar filtros
              </Button>
            )}
          </div>
        }
      >
        {consulta.isError ? (
          <div className="p-4"><Aviso tom="erro">{mensagemErro(consulta.error)}</Aviso></div>
        ) : consulta.isPending ? <LinhasCarregando linhas={10} /> : eventos.length === 0 ? (
          <Vazio titulo="Nenhum evento neste recorte">
            {haFiltro ? 'Amplie o período ou limpe os filtros.' : 'Quando a placa confirmar eventos com o servidor, eles aparecem aqui.'}
          </Vazio>
        ) : (
          <>
            <TabelaEventos
              eventos={eventos}
              rotulo="Eventos observados"
              {...(tratar && { selecionados: new Set(selecionados.keys()), aoSelecionar: alternar })}
            />
            {consulta.hasNextPage && (
              <div className="border-t border-linha p-3 text-center">
                <Button variant="ghost" size="sm" onClick={() => void consulta.fetchNextPage()} disabled={consulta.isFetchingNextPage} aria-busy={consulta.isFetchingNextPage}>
                  {consulta.isFetchingNextPage ? 'Carregando…' : 'Carregar mais 50'}
                </Button>
              </div>
            )}
          </>
        )}
      </Painel>

      {selecionados.size > 0 && (
        <div role="region" aria-label="Eventos selecionados" className="sticky bottom-4 z-10 mt-4 flex flex-wrap items-center justify-between gap-3 border border-borda-controle bg-elevada px-4 py-3">
          <p className="text-sm">
            <span className="font-semibold">{selecionados.size}</span> {selecionados.size === 1 ? 'evento selecionado' : 'eventos selecionados'}
          </p>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => setSelecionados(new Map())}>Limpar seleção</Button>
            <Button size="sm" onClick={() => setAbrindo(true)}>Abrir incidente</Button>
          </div>
        </div>
      )}
      <AbrirIncidente
        eventos={[...selecionados.values()]}
        aberto={abrindo}
        aoFechar={(criado) => {
          setAbrindo(false);
          if (criado) setSelecionados(new Map());
        }}
      />
    </>
  );
}
