import { ROTULO_MOTIVO, type EventoResumo, type Planta } from '@sst/contracts';
import { cn } from 'cn';
import { Link, useNavigate } from 'react-router';
import { dataHora, idCurto, nomeEmLinhas } from '@/lib/formato.ts';
import { Checkbox } from '@/ui/checkbox.tsx';
import { Coordenada, EstadoEpi, Instante, TipoEvento } from '@/ui/marcas.tsx';

/**
 * Planta 2D do piso com as zonas e o ponto do registro. Mesmo eixo da cena 3D: X = largura, Z = comprimento,
 * origem no primeiro ponto de calibração.
 */
export function PlantaEvento({ planta, ponto, zonaId, rotulo }: { planta: Planta; ponto?: { x: number; z: number } | null; zonaId?: string | null; rotulo: string }) {
  const { widthM: L, lengthM: C } = planta.piso;
  const m = 36;
  return (
    <svg viewBox={`-30 -22 ${L * m + 52} ${C * m + 46}`} className="num h-auto w-full max-w-[320px]" role="img" aria-label={rotulo}>
      <g stroke="var(--color-linha)" strokeWidth="1">
        {Array.from({ length: Math.floor(L) + 1 }, (_, i) => <line key={`x${i}`} x1={i * m} y1={0} x2={i * m} y2={C * m} />)}
        {Array.from({ length: Math.floor(C) + 1 }, (_, i) => <line key={`z${i}`} x1={0} y1={i * m} x2={L * m} y2={i * m} />)}
      </g>
      <g fill="var(--color-texto-secundario)" fontSize="10">
        {Array.from({ length: Math.floor(L) + 1 }, (_, i) => <text key={`tx${i}`} x={i * m} y={-7} textAnchor="middle">{i}</text>)}
        {Array.from({ length: Math.floor(C) + 1 }, (_, i) => <text key={`tz${i}`} x={-8} y={i * m + 3} textAnchor="end">{i}</text>)}
      </g>
      {planta.zonas.filter((z) => z.active).map((z) => {
        const destaque = z.id === zonaId;
        // Nome a partir do vértice de cima e da esquerda, já dentro da zona. O ponto do registro é desenhado depois, por cima.
        const canto = z.polygonXZ.reduce((a, b) => (b.x + b.z < a.x + a.z ? b : a));
        const [cx, cz] = [canto.x * m + 5, canto.z * m + 13];
        return (
          <g key={z.id}>
            <polygon points={z.polygonXZ.map((p) => `${p.x * m},${p.z * m}`).join(' ')} fill="var(--color-texto)" fillOpacity={destaque ? 0.1 : 0.03} stroke={destaque ? 'var(--color-texto)' : 'var(--color-borda-controle)'} strokeWidth="1" />
            <text x={cx} y={cz} fill={destaque ? 'var(--color-texto)' : 'var(--color-texto-secundario)'} fontSize="10">{nomeEmLinhas(z.name).map((l, i) => <tspan key={l} x={cx} dy={i * 12}>{l}</tspan>)}</text>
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
  semTratativa?: boolean;
};

const secundario = (e: EventoResumo) => cn(e.eventType === 'EVENT_RESOLVED' && 'text-texto-secundario');

/** Um registro por linha: quando, o que foi, onde e os dois EPIs. Abaixo de 900 px, vira lista. */
export function TabelaEventos({ eventos, rotulo, selecionados, aoSelecionar, semTratativa }: PropsTabela) {
  const navegar = useNavigate();
  const caixa = (e: EventoResumo, className?: string) => aoSelecionar && (
    <Checkbox className={cn(className)} checked={selecionados?.has(e.eventId) ?? false} disabled={!!e.incidentId} onCheckedChange={(v) => aoSelecionar(e.eventId, v === true)}
      aria-label={e.incidentId ? `Registro de ${dataHora(e.capturedAt)}, já em uma tratativa` : `Selecionar registro de ${dataHora(e.capturedAt)}`} />
  );
  return (
    <>
      <ul aria-label={rotulo} className="divide-y divide-linha min-[900px]:hidden">
        {eventos.map((e) => (
          <li key={e.eventId} className={cn('flex items-start gap-3 px-3.5 py-2.5', selecionados?.has(e.eventId) && 'bg-elevada')}>
            {caixa(e, 'relative mt-0.5 after:absolute after:-inset-3')}
            <Link to={`/app/ocorrencias/${e.eventId}`} aria-label={`Abrir registro ${idCurto(e.eventId)}`} className="min-w-0 flex-1">
              <span className="flex items-start justify-between gap-3">
                <TipoEvento tipo={e.eventType} className={cn('font-semibold', secundario(e))} />
                <Instante iso={e.capturedAt} />
              </span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-0.5">
                <span className="text-texto-secundario">{e.zone?.name ?? 'fora das zonas'}</span>
                <EstadoEpi estado={e.ppe.helmet} epi="capacete" comNome />
                <EstadoEpi estado={e.ppe.vest} epi="colete" comNome />
                {!semTratativa && e.incidentId && <span className="text-texto-secundario">com tratativa</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-x-auto min-[900px]:block">
        <table className="tabela">
          <caption className="sr-only">{rotulo}</caption>
          <thead>
            <tr>
              {aoSelecionar && <th scope="col" className="w-10"><span className="sr-only">Selecionar</span></th>}
              <th scope="col">Quando</th><th scope="col">Tipo</th><th scope="col">Zona</th><th scope="col">Posição</th><th scope="col">Capacete</th><th scope="col">Colete</th>
              {!semTratativa && <th scope="col">Decisão</th>}
            </tr>
          </thead>
          <tbody>
            {eventos.map((e) => (
              <tr key={e.eventId} data-clicavel="" data-selecionada={selecionados?.has(e.eventId) ? '' : undefined}
                onClick={(ev) => !(ev.target as HTMLElement).closest('a,button,[role=checkbox]') && navegar(`/app/ocorrencias/${e.eventId}`)}>
                {aoSelecionar && <td className="w-10">{caixa(e)}</td>}
                <td><Link to={`/app/ocorrencias/${e.eventId}`} className="hover:underline" aria-label={`Abrir registro ${idCurto(e.eventId)}`}><Instante iso={e.capturedAt} /></Link></td>
                <td><TipoEvento tipo={e.eventType} className={secundario(e)} /></td>
                <td>{e.zone?.name ?? <span className="text-texto-secundario">fora das zonas</span>}</td>
                <td>{e.position ? <Coordenada x={e.position.x} z={e.position.z} /> : <span className="text-texto-secundario">sem posição</span>}</td>
                <td><EstadoEpi estado={e.ppe.helmet} epi="Capacete" /></td>
                <td><EstadoEpi estado={e.ppe.vest} epi="Colete" /></td>
                {!semTratativa && (
                  <td className="text-texto-secundario">
                    {e.incidentId ? <Link to={`/app/tratativas/${e.incidentId}`} className="whitespace-nowrap text-texto underline">Ver tratativa</Link>
                      : e.review && <span>Detecção errada, {ROTULO_MOTIVO[e.review.reason].toLowerCase()}</span>}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
