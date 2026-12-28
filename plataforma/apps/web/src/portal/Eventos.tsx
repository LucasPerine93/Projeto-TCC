import { ROTULO_EPI, ROTULO_TIPO, type EpiAssessment, type EventoResumo, type EventType } from '@sst/contracts';
import { RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { mensagemErro } from '@/api/cliente.ts';
import { useDispositivos, useEventos, usePlanta, useSessao, type FiltrosEventos } from '@/api/consultas.ts';
import { useTempoReal } from '@/api/tempo-real.ts';
import { deCampoLocal, numero, paraCampoLocal } from '@/lib/formato.ts';
import { Button } from '@/ui/button.tsx';
import { CabecalhoPagina, Falha, LinhasCarregando, Vazio } from '@/ui/marcas.tsx';
import { AbrirIncidente } from './AbrirIncidente.tsx';
import { TabelaEventos } from './componentes.tsx';
import { Bloco, LINK } from './painel/base.tsx';
import { quantosRegistros } from './painel/Casos.tsx';
import { BarraFiltros, CONTROLE, Seletor } from './painel/Filtros.tsx';
import { podeTratar } from './permissoes.ts';

const PERIODOS = { '1h': ['Última hora', 1], '24h': ['Últimas 24 horas', 24], '7d': ['7 dias', 168], '30d': ['30 dias', 720] } as const;
type ChavePeriodo = keyof typeof PERIODOS | 'personalizado';
const ehPeriodo = (v: string | null): v is ChavePeriodo => v === 'personalizado' || (!!v && v in PERIODOS);
const TIPOS: EventType[] = ['ZONE_INTRUSION', 'PPE_MISSING', 'INDETERMINATE', 'EVENT_RESOLVED'];
const ESTADOS: EpiAssessment[] = ['NOT_DETECTED', 'UNKNOWN', 'PRESENT'];
const FILTROS = ['zona', 'tipo', 'estado', 'dispositivo', 'incidente'];

/** Confere no navegador se um registro chegado pelo canal casa com os filtros visíveis. */
function casa(e: EventoResumo, f: FiltrosEventos) {
  if (f.zona && e.zone?.id !== f.zona) return false;
  if (f.tipo && e.eventType !== f.tipo) return false;
  if (f.dispositivo && e.deviceId !== f.dispositivo) return false;
  if (f.estado && e.ppe.helmet !== f.estado && e.ppe.vest !== f.estado) return false;
  return f.incidente !== 'com' && !f.ate;
}

/** Tudo o que a placa registrou, um por linha. Nem todo registro é ocorrência: "sem verificação" e "fim registrado" também entram. */
export function Eventos() {
  const [busca, setBusca] = useSearchParams();
  const { data: usuario } = useSessao();
  const { data: planta } = usePlanta();
  const { data: dispositivos } = useDispositivos();
  const chegados = useTempoReal((s) => s.chegados);
  const [selecionados, setSelecionados] = useState<Map<string, EventoResumo>>(new Map());
  const [abrindo, setAbrindo] = useState(false);

  const pedido = busca.get('periodo');
  const periodo: ChavePeriodo = ehPeriodo(pedido) ? pedido : '24h';
  const ler = (k: string) => busca.get(k) ?? undefined;
  // "de" relativo é calculado quando o filtro muda; sem "ate", os registros novos entram na próxima busca.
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
    if (v) p.set(k, v);
    else p.delete(k);
    setBusca(p, { replace: true });
  };
  const mudarPeriodo = (v: string) => {
    const p = new URLSearchParams(busca);
    p.set('periodo', v);
    p.delete('de');
    p.delete('ate');
    if (v === 'personalizado') {
      p.set('de', new Date(Date.now() - 86_400_000).toISOString());
      p.set('ate', new Date().toISOString());
    }
    setBusca(p, { replace: true });
  };
  const ativos = FILTROS.filter((k) => busca.get(k)).length;
  const haFiltro = ativos > 0 || periodo !== '24h';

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
    <div className="flex flex-col gap-3">
      <CabecalhoPagina titulo="Registros da placa"><Link to="/app/ocorrencias" className={LINK}>Ver por caso</Link></CabecalhoPagina>
      <BarraFiltros periodo={periodo} aoMudarPeriodo={mudarPeriodo} ativos={ativos}
        periodos={[...Object.entries(PERIODOS).map(([k, [r]]) => [k, r] as [string, string]), ['personalizado', 'Escolher datas']]}>
        <Seletor id="fzon" rotulo="Zona" valor={filtros.zona ?? ''} aoMudar={(v) => definir('zona', v)} opcoes={[['', 'Todas'], ...(planta?.zonas.map((z) => [z.id, z.name] as [string, string]) ?? [])]} />
        <Seletor id="ftip" rotulo="Tipo" valor={filtros.tipo ?? ''} aoMudar={(v) => definir('tipo', v)} opcoes={[['', 'Todos'], ...TIPOS.map((t) => [t, ROTULO_TIPO[t]] as [string, string])]} />
        <Seletor id="fepi" rotulo="Capacete ou colete" valor={filtros.estado ?? ''} aoMudar={(v) => definir('estado', v)} opcoes={[['', 'Todos'], ...ESTADOS.map((s) => [s, ROTULO_EPI[s]] as [string, string])]} />
        {(dispositivos?.length ?? 0) > 1 && <Seletor id="fpla" rotulo="Placa" valor={filtros.dispositivo ?? ''} aoMudar={(v) => definir('dispositivo', v)} opcoes={[['', 'Todas'], ...dispositivos!.map((d) => [d.id, d.name] as [string, string])]} />}
        <Seletor id="ftra" rotulo="Tratativa" valor={filtros.incidente ?? ''} aoMudar={(v) => definir('incidente', v)} opcoes={[['', 'Todas'], ['sem', 'Sem tratativa'], ['com', 'Com tratativa']]} />
      </BarraFiltros>
      {periodo === 'personalizado' && (
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {([['de', 'De'], ['ate', 'Até']] as const).map(([k, rotulo]) => (
            <label key={k} className="flex items-center gap-[7px] text-texto-secundario max-[899px]:w-full max-[899px]:justify-between">{rotulo}
              <input type="datetime-local" className={`${CONTROLE} cursor-auto px-2`} value={filtros[k] ? paraCampoLocal(filtros[k]) : ''} onChange={(e) => definir(k, deCampoLocal(e.target.value))} />
            </label>
          ))}
        </div>
      )}

      <Bloco id="registros" titulo={consulta.data ? `${quantosRegistros(eventos.length)}${consulta.hasNextPage ? ' mais recentes' : ''}` : 'Registros'}
        acoes={<>
          {novos > 0 && <button type="button" className={`${LINK} inline-flex items-center gap-1.5`} onClick={() => void consulta.refetch()}><RefreshCw aria-hidden className="size-3.5" strokeWidth={1.5} /> Mostrar {novos === 1 ? '1 novo' : `${numero(novos)} novos`}</button>}
          {haFiltro && <button type="button" className={LINK} onClick={() => setBusca(new URLSearchParams(), { replace: true })}>Limpar filtros</button>}
        </>}>
        {consulta.isError ? <Falha mensagem={mensagemErro(consulta.error)} tentar={() => void consulta.refetch()} />
          : consulta.isPending ? <LinhasCarregando linhas={10} />
            : eventos.length === 0 ? <Vazio titulo={haFiltro ? 'Nenhum registro com estes filtros.' : 'Nenhum registro nas últimas 24 horas.'} />
              : (
                <>
                  <TabelaEventos eventos={eventos} rotulo="Registros da placa" {...(tratar && { selecionados: new Set(selecionados.keys()), aoSelecionar: alternar })} />
                  {consulta.hasNextPage && (
                    <div className="border-t border-linha px-3.5 py-2.5">
                      <Button variant="outline" size="sm" onClick={() => void consulta.fetchNextPage()} disabled={consulta.isFetchingNextPage} aria-busy={consulta.isFetchingNextPage}>
                        {consulta.isFetchingNextPage ? 'Carregando' : 'Carregar mais 50'}
                      </Button>
                    </div>
                  )}
                </>
              )}
      </Bloco>

      {selecionados.size > 0 && (
        <div role="region" aria-label="Registros selecionados" className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border border-borda-controle bg-superficie px-3.5 py-2.5 max-[899px]:bottom-[72px]">
          <p>{quantosRegistros(selecionados.size)} {selecionados.size === 1 ? 'selecionado' : 'selecionados'}</p>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setSelecionados(new Map())}>Limpar seleção</Button>
            <Button size="sm" onClick={() => setAbrindo(true)}>Abrir tratativa</Button>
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
    </div>
  );
}
