import type { DispositivoSaude, EventoResumo, Planta } from '@sst/contracts';
import { ROTULO_MOTIVO } from '@sst/contracts';
import { cn } from 'cn';
import { Link2, Wifi, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { idCurto, numero, relativo } from '@/lib/formato.ts';
import { Checkbox } from '@/ui/checkbox.tsx';
import { Coordenada, EstadoEpi, Instante, SeloOrigem, TipoEvento } from '@/ui/marcas.tsx';

/** Linha de saúde da placa: está viva? Quanto falta enviar? */
export function DispositivoLinha({ d }: { d: DispositivoSaude }) {
  const m = d.ultimaMetrica;
  const medida = (rotulo: string, valor: ReactNode) => (
    <div className="min-w-0">
      <dt className="text-xs text-texto-secundario">{rotulo}</dt>
      <dd className="num mt-0.5 text-sm">{valor}</dd>
    </div>
  );
  return (
    <div className="flex flex-col gap-4 px-4 py-4 min-[1100px]:flex-row min-[1100px]:items-center min-[1100px]:gap-8">
      <div className="flex min-w-[240px] items-center gap-3">
        {d.online ? <Wifi aria-hidden className="size-5" strokeWidth={1.5} /> : <WifiOff aria-hidden className="size-5 text-texto-secundario" strokeWidth={1.5} />}
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 font-medium">
            {d.name} {d.simulado && <SeloOrigem />}
          </p>
          <p className="text-[0.8125rem] text-texto-secundario">
            <span className={cn('font-medium', d.online ? 'text-texto' : 'text-texto-secundario')}>{d.online ? 'Em linha' : 'Sem sinal'}</span>
            {d.lastSeenAt ? ` · último contato ${relativo(d.lastSeenAt)}` : ' · nunca se conectou'}
          </p>
        </div>
      </div>
      <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 min-[1100px]:grid-cols-6">
        {medida('Fila da Outbox', m ? `${numero(m.outboxPending)} ${m.outboxPending === 1 ? 'evento' : 'eventos'}` : '—')}
        {medida('Temperatura', m?.tempC != null ? `${numero(m.tempC, 1)} °C` : '—')}
        {medida('Quadros por segundo', m?.fps != null ? numero(m.fps, 1) : '—')}
        {medida('CPU', m ? `${numero(m.cpuPct, 0)}%` : '—')}
        {medida('Modelo', <span className="dado">{d.modelVersion ?? '—'}</span>)}
        {medida('Identificador', <span className="dado">{d.id}</span>)}
      </dl>
    </div>
  );
}

/**
 * Planta 2D do piso com as zonas e o ponto do evento. Mesmo eixo da cena 3D: X = largura, Z = comprimento,
 * origem no primeiro ponto de calibração.
 */
export function PlantaEvento({ planta, ponto, zonaId, rotulo }: { planta: Planta; ponto?: { x: number; z: number } | null; zonaId?: string | null; rotulo: string }) {
  const { widthM: L, lengthM: C } = planta.piso;
  const m = 36;
  return (
    <svg viewBox={`-30 -22 ${L * m + 52} ${C * m + 46}`} className="h-auto w-full max-w-[320px]" role="img" aria-label={rotulo}>
      <g stroke="var(--color-linha)" strokeWidth="1">
        {Array.from({ length: Math.floor(L) + 1 }, (_, i) => <line key={`x${i}`} x1={i * m} y1={0} x2={i * m} y2={C * m} />)}
        {Array.from({ length: Math.floor(C) + 1 }, (_, i) => <line key={`z${i}`} x1={0} y1={i * m} x2={L * m} y2={i * m} />)}
      </g>
      <g fill="var(--color-texto-secundario)" fontFamily="var(--font-mono)" fontSize="9">
        {Array.from({ length: Math.floor(L) + 1 }, (_, i) => <text key={`tx${i}`} x={i * m} y={-7} textAnchor="middle">{i}</text>)}
        {Array.from({ length: Math.floor(C) + 1 }, (_, i) => <text key={`tz${i}`} x={-8} y={i * m + 3} textAnchor="end">{i}</text>)}
      </g>
      {planta.zonas.filter((z) => z.active).map((z) => {
        const destaque = z.id === zonaId;
        const pts = z.polygonXZ.map((p) => `${p.x * m},${p.z * m}`).join(' ');
        // Rótulo no canto do primeiro vértice: nunca cobre o ponto do evento, que fica dentro da zona.
        const cx = Math.min(...z.polygonXZ.map((p) => p.x)) * m + 5;
        const cz = Math.min(...z.polygonXZ.map((p) => p.z)) * m + 13;
        return (
          <g key={z.id}>
            <polygon points={pts} fill="var(--color-texto)" fillOpacity={destaque ? 0.1 : 0.03} stroke={destaque ? 'var(--color-texto)' : 'var(--color-borda-controle)'} strokeWidth="1" />
            <text x={cx} y={cz} fill={destaque ? 'var(--color-texto)' : 'var(--color-texto-secundario)'} fontFamily="var(--font-mono)" fontSize="10">{z.id}</text>
          </g>
        );
      })}
      {ponto && (
        <g>
          <circle cx={ponto.x * m} cy={ponto.z * m} r="9" fill="none" stroke="var(--color-texto)" strokeWidth="1" />
          <circle cx={ponto.x * m} cy={ponto.z * m} r="3.5" fill="var(--color-texto)" />
        </g>
      )}
    </svg>
  );
}

type PropsTabela = {
  eventos: EventoResumo[];
  rotulo: string;
  selecionados?: Set<string>;
  aoSelecionar?: (id: string, marcado: boolean) => void;
  semIncidente?: boolean;
};

/** Tabela de eventos: instante, tipo, lugar em metros e os dois EPIs em três sinais. */
export function TabelaEventos({ eventos, rotulo, selecionados, aoSelecionar, semIncidente }: PropsTabela) {
  const navegar = useNavigate();
  const selecionavel = !!aoSelecionar;
  return (
    <>
    {/* Abaixo de 900 px: uma lista de duas linhas por evento, em vez da tabela. */}
    <ul aria-label={rotulo} className="divide-y divide-linha min-[900px]:hidden">
      {eventos.map((e) => {
        const marcado = selecionados?.has(e.eventId) ?? false;
        return (
          <li key={e.eventId} className={cn('flex items-start gap-3 px-4 py-3', marcado && 'bg-elevada')}>
            {selecionavel && (
              <Checkbox className="mt-1" checked={marcado} disabled={!!e.incidentId} onCheckedChange={(v) => aoSelecionar!(e.eventId, v === true)}
                aria-label={e.incidentId ? 'Evento já vinculado a um incidente' : `Selecionar evento de ${relativo(e.capturedAt)}`} />
            )}
            <Link to={`/app/eventos/${e.eventId}`} aria-label={`Abrir evento ${idCurto(e.eventId)}`} className="min-w-0 flex-1 text-sm">
              <span className="flex items-center justify-between gap-3">
                <TipoEvento tipo={e.eventType} className={cn(e.eventType === 'EVENT_RESOLVED' && 'text-texto-secundario')} />
                <Instante iso={e.capturedAt} />
              </span>
              <span className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8125rem]">
                {e.zone && <span className="text-texto-secundario"><span className="dado">{e.zone.id}</span> {e.zone.name}</span>}
                <EstadoEpi estado={e.ppe.helmet} epi="Capacete" curto comNome />
                <EstadoEpi estado={e.ppe.vest} epi="Colete" curto comNome />
                {!semIncidente && e.incidentId && <span className="inline-flex items-center gap-1"><Link2 aria-hidden className="size-3.5" strokeWidth={1.5} /> Incidente</span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
    <div className="hidden overflow-x-auto min-[900px]:block">
      <table className="tabela">
        <caption className="sr-only">{rotulo}</caption>
        <thead>
          <tr>
            {selecionavel && <th className="w-10"><span className="sr-only">Selecionar</span></th>}
            <th>Instante</th>
            <th>Tipo</th>
            <th>Zona</th>
            <th>Posição</th>
            <th>Capacete</th>
            <th>Colete</th>
            {!semIncidente && <th>Tratativa</th>}
          </tr>
        </thead>
        <tbody>
          {eventos.map((e) => {
            const marcado = selecionados?.has(e.eventId) ?? false;
            const livre = !e.incidentId;
            return (
              <tr
                key={e.eventId}
                data-clicavel=""
                data-selecionada={marcado ? '' : undefined}
                onClick={(ev) => {
                  if ((ev.target as HTMLElement).closest('a,button,[role=checkbox]')) return;
                  navegar(`/app/eventos/${e.eventId}`);
                }}
              >
                {selecionavel && (
                  <td className="w-10">
                    <Checkbox
                      checked={marcado}
                      disabled={!livre}
                      onCheckedChange={(v) => aoSelecionar!(e.eventId, v === true)}
                      aria-label={livre ? `Selecionar evento de ${relativo(e.capturedAt)}` : 'Evento já vinculado a um incidente'}
                    />
                  </td>
                )}
                <td className="principal" data-rotulo="Instante">
                  <Link to={`/app/eventos/${e.eventId}`} className="hover:underline" aria-label={`Abrir evento ${idCurto(e.eventId)}`}>
                    <Instante iso={e.capturedAt} />
                  </Link>
                </td>
                <td data-rotulo="Tipo"><TipoEvento tipo={e.eventType} className={cn(e.eventType === 'EVENT_RESOLVED' && 'text-texto-secundario')} /></td>
                <td data-rotulo="Zona">
                  {e.zone ? (
                    <span className="whitespace-nowrap"><span className="dado text-texto-secundario">{e.zone.id}</span> {e.zone.name}</span>
                  ) : <span className="text-texto-secundario">fora das zonas</span>}
                </td>
                <td data-rotulo="Posição">{e.position ? <Coordenada x={e.position.x} z={e.position.z} /> : '—'}</td>
                <td data-rotulo="Capacete"><EstadoEpi estado={e.ppe.helmet} epi="Capacete" curto /></td>
                <td data-rotulo="Colete"><EstadoEpi estado={e.ppe.vest} epi="Colete" curto /></td>
                {!semIncidente && (
                  <td data-rotulo="Tratativa" className="text-[0.8125rem]">
                    {e.incidentId ? (
                      <Link to={`/app/incidentes/${e.incidentId}`} className="inline-flex items-center gap-1 whitespace-nowrap hover:underline">
                        <Link2 aria-hidden className="size-3.5" strokeWidth={1.5} /> Incidente
                      </Link>
                    ) : e.review ? (
                      <span className="whitespace-nowrap text-texto-secundario">Detecção incorreta · {ROTULO_MOTIVO[e.review.reason].toLowerCase()}</span>
                    ) : (
                      <span className="text-texto-secundario">—</span>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    </>
  );
}

/** Medida com a base ao lado: "todo número mostra de onde veio". */
export function Medida({ rotulo, valor, base, destaque, para }: { rotulo: ReactNode; valor: ReactNode; base?: ReactNode; destaque?: boolean; para?: string }) {
  return (
    <div className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-0.5 px-4 py-3', para && 'relative transition-colors hover:bg-elevada')}>
      <dt className="text-sm">{para ? <Link to={para} className="after:absolute after:inset-0">{rotulo}</Link> : rotulo}</dt>
      <dd className={cn('num text-right text-texto', destaque ? 'text-[1.5rem] leading-none font-medium' : 'text-[0.9375rem]')}>{valor}</dd>
      {base && <dd className="col-span-2 text-xs text-texto-secundario">{base}</dd>}
    </div>
  );
}
