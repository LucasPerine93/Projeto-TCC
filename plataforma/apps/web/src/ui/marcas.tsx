import {
  ROTULO_EPI, ROTULO_SEVERIDADE, ROTULO_STATUS_INCIDENTE, ROTULO_TIPO, type EpiAssessment, type EventType, type Severidade, type StatusIncidente,
} from '@sst/contracts';
import { cn } from 'cn';
import { Circle, CircleCheck, CircleDashed, CircleDot, Clock, OctagonAlert, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { dataHora, hora, metros, utc } from '@/lib/formato.ts';
import type { EstadoCanal } from '@/api/tempo-real.ts';

// Regra dos três sinais (DESIGN.md): todo estado aparece com cor, forma e palavra.
type Visual = { Icone: LucideIcon; cor: string };
const VISUAL_EPI: Record<EpiAssessment, Visual> = {
  PRESENT: { Icone: CircleCheck, cor: 'text-conforme' },
  NOT_DETECTED: { Icone: TriangleAlert, cor: 'text-parcial' },
  UNKNOWN: { Icone: CircleDashed, cor: 'text-desconhecido' },
};
const CURTO_EPI: Record<EpiAssessment, string> = { PRESENT: 'Presente', NOT_DETECTED: 'Não detectado', UNKNOWN: 'Não verificado' };

/** `comNome` mostra o EPI na tela ("Capacete: não detectado"), para listas sem cabeçalho de coluna. */
export function EstadoEpi({ estado, epi, curto = false, comNome = false, className }: { estado: EpiAssessment; epi?: string; curto?: boolean; comNome?: boolean; className?: string }) {
  const { Icone, cor } = VISUAL_EPI[estado];
  const palavra = curto ? CURTO_EPI[estado] : ROTULO_EPI[estado];
  const visivel = comNome && !!epi;
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', className)} title={curto ? ROTULO_EPI[estado] : undefined}>
      <Icone aria-hidden className={cn('size-4', cor)} strokeWidth={1.5} />
      <span>
        {epi && <span className={visivel ? 'text-texto-secundario' : 'sr-only'}>{epi}: </span>}
        {visivel ? palavra.charAt(0).toLowerCase() + palavra.slice(1) : palavra}
      </span>
    </span>
  );
}

const VISUAL_TIPO: Record<EventType, Visual> = {
  ZONE_INTRUSION: { Icone: OctagonAlert, cor: 'text-risco' },
  PPE_MISSING: { Icone: TriangleAlert, cor: 'text-parcial' },
  INDETERMINATE: { Icone: CircleDashed, cor: 'text-desconhecido' },
  EVENT_RESOLVED: { Icone: CircleCheck, cor: 'text-conforme' },
};

export function TipoEvento({ tipo, className }: { tipo: EventType; className?: string }) {
  const { Icone, cor } = VISUAL_TIPO[tipo];
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      <Icone aria-hidden className={cn('size-4 shrink-0', cor)} strokeWidth={1.5} />
      <span className="whitespace-nowrap">{ROTULO_TIPO[tipo]}</span>
    </span>
  );
}

/** Severidade: palavra e três traços, sem cor de estado (cor viva é reservada ao EPI). */
export function SeveridadeMarca({ severidade }: { severidade: Severidade }) {
  const n = { LOW: 1, MEDIUM: 2, HIGH: 3 }[severidade];
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span aria-hidden className="flex items-end gap-0.5">
        {[1, 2, 3].map((i) => (
          <span key={i} className={cn('w-1 rounded-[1px]', i <= n ? 'bg-texto' : 'bg-linha')} style={{ height: 4 + i * 3 }} />
        ))}
      </span>
      {ROTULO_SEVERIDADE[severidade]}
    </span>
  );
}

const ICONE_STATUS: Record<StatusIncidente, LucideIcon> = { OPEN: Circle, IN_PROGRESS: CircleDot, CLOSED: CircleCheck };
export function StatusIncidenteMarca({ status }: { status: StatusIncidente }) {
  const Icone = ICONE_STATUS[status];
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', status === 'CLOSED' && 'text-texto-secundario')}>
      <Icone aria-hidden className="size-4" strokeWidth={1.5} />
      {ROTULO_STATUS_INCIDENTE[status]}
    </span>
  );
}

export function Atrasado() {
  return (
    <span className="inline-flex items-center gap-1 font-semibold whitespace-nowrap">
      <Clock aria-hidden className="size-3.5" strokeWidth={2} /> Atrasado
    </span>
  );
}

/** Selo de origem: fixo e visível sempre que algum dado vem do simulador. */
export function SeloOrigem({ className }: { className?: string }) {
  return (
    <span
      className={cn('inline-flex h-6 items-center rounded-sm border border-borda-controle px-2 font-mono text-xs text-texto', className)}
      title="Dados gerados pelo simulador edge-sim, não por uma placa em campo."
    >
      dados simulados
    </span>
  );
}

const ROTULO_CANAL: Record<EstadoCanal, string> = { 'ao-vivo': 'Ao vivo', conectando: 'Conectando', reconectando: 'Reconectando' };
export function IndicadorCanal({ canal }: { canal: EstadoCanal }) {
  return (
    <span role="status" className="inline-flex h-6 items-center gap-2 rounded-full border border-linha px-2.5 text-xs text-texto-secundario">
      <span
        aria-hidden
        className={cn('size-1.5 rounded-full', canal === 'ao-vivo' ? 'bg-texto motion-safe:animate-pulse' : 'border border-texto-secundario')}
      />
      {ROTULO_CANAL[canal]}
    </span>
  );
}

/** Instante: hora local em monoespaçada; o UTC exato fica no title e no atributo datetime. */
export function Instante({ iso, comData = false, className }: { iso: string; comData?: boolean; className?: string }) {
  const hoje = new Date(iso).toDateString() === new Date().toDateString();
  return (
    <time dateTime={iso} title={utc(iso)} className={cn('dado text-texto whitespace-nowrap', className)}>
      {comData || !hoje ? dataHora(iso) : hora(iso)}
    </time>
  );
}

export function Coordenada({ x, z, className }: { x: number; z: number; className?: string }) {
  return (
    <span className={cn('dado whitespace-nowrap text-texto', className)}>
      <span className="text-texto-secundario">x</span> {metros(x)} <span className="text-texto-secundario">z</span> {metros(z)}
    </span>
  );
}

export function CabecalhoPagina({ titulo, children, descricao }: { titulo: string; children?: ReactNode; descricao?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="titulo text-[1.75rem] leading-tight text-balance">{titulo}</h1>
        {descricao && <p className="mt-1 max-w-[70ch] text-sm text-texto-secundario">{descricao}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Painel({ titulo, acoes, children, className, id }: { titulo?: ReactNode; acoes?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section aria-labelledby={titulo && id ? `${id}-t` : undefined} className={cn('rounded-md border border-linha bg-superficie', className)}>
      {titulo && (
        <div className="flex min-h-11 items-center justify-between gap-4 border-b border-linha px-4">
          <h2 id={id && `${id}-t`} className="text-[0.9375rem] font-semibold">
            {titulo}
          </h2>
          {acoes}
        </div>
      )}
      {children}
    </section>
  );
}

export function Vazio({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="px-4 py-10 text-center">
      <p className="font-semibold">{titulo}</p>
      {children && <div className="mx-auto mt-1 max-w-[52ch] text-sm text-texto-secundario">{children}</div>}
    </div>
  );
}

export function LinhasCarregando({ linhas = 6 }: { linhas?: number }) {
  return (
    <div aria-busy="true" className="divide-y divide-linha">
      <span className="sr-only">Carregando</span>
      {Array.from({ length: linhas }, (_, i) => (
        <div key={i} className="flex h-9 items-center gap-6 px-4">
          <span className="h-2.5 w-20 rounded-sm bg-elevada" />
          <span className="h-2.5 w-40 rounded-sm bg-elevada" />
          <span className="h-2.5 w-24 rounded-sm bg-elevada" />
        </div>
      ))}
    </div>
  );
}

export function Aviso({ children, tom = 'neutro' }: { children: ReactNode; tom?: 'neutro' | 'erro' }) {
  return (
    <p role={tom === 'erro' ? 'alert' : undefined} className={cn('flex items-start gap-2 text-sm', tom === 'erro' ? 'text-risco-texto' : 'text-texto-secundario')}>
      {tom === 'erro' && <OctagonAlert aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} />}
      <span>{children}</span>
    </p>
  );
}
