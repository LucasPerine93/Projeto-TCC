import {
  ROTULO_EPI, ROTULO_SEVERIDADE, ROTULO_STATUS_INCIDENTE, rotuloDoTipo, type EpiAssessment, type EventType, type Severidade, type StatusIncidente,
} from '@sst/contracts';
import { cn } from 'cn';
import { Circle, CircleCheck, CircleDashed, CircleDot, Clock, OctagonAlert, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { dataHora, hora, metros, utc } from '@/lib/formato.ts';

// Regra dos três sinais (DESIGN.md): todo estado aparece com cor, forma e palavra.
type Visual = { Icone: LucideIcon; cor: string };
const VISUAL_EPI: Record<EpiAssessment, Visual> = {
  PRESENT: { Icone: CircleCheck, cor: 'text-conforme' },
  NOT_DETECTED: { Icone: TriangleAlert, cor: 'text-parcial' },
  UNKNOWN: { Icone: CircleDashed, cor: 'text-desconhecido' },
};
/** `comNome` mostra o EPI na tela ("capacete: sem"), para listas sem cabeçalho de coluna. */
export function EstadoEpi({ estado, epi, comNome = false, className }: { estado: EpiAssessment; epi?: string; comNome?: boolean; className?: string }) {
  const { Icone, cor } = VISUAL_EPI[estado];
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', className)}>
      <Icone aria-hidden className={cn('size-4', cor)} strokeWidth={1.5} />
      <span>
        {epi && <span className={comNome ? 'text-texto-secundario' : 'sr-only'}>{epi}: </span>}
        {ROTULO_EPI[estado].toLowerCase()}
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

/** Com `ppe`, "EPI faltando" diz qual: use onde não há coluna de capacete e colete ao lado. */
export function TipoEvento({ tipo, ppe, className }: { tipo: EventType; ppe?: { helmet: EpiAssessment; vest: EpiAssessment }; className?: string }) {
  const { Icone, cor } = VISUAL_TIPO[tipo];
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      <Icone aria-hidden className={cn('size-4 shrink-0', cor)} strokeWidth={1.5} />
      <span>{rotuloDoTipo(tipo, ppe)}</span>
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
    <span className="inline-flex items-center gap-1 font-semibold whitespace-nowrap text-risco-texto">
      <Clock aria-hidden className="size-3.5" strokeWidth={2} /> venceu
    </span>
  );
}

/** Selo de origem: fixo e visível sempre que algum dado vem do simulador. */
export function SeloOrigem({ className }: { className?: string }) {
  return (
    <span
      className={cn('inline-flex h-6 items-center border border-borda-controle px-2 text-[13px] text-texto', className)}
      title="Dados gerados pelo simulador edge-sim, não por uma placa em campo."
    >
      dados simulados
    </span>
  );
}

/** Instante: hora local; o UTC exato fica no title e no atributo datetime. */
export function Instante({ iso, comData = false, className }: { iso: string; comData?: boolean; className?: string }) {
  const hoje = new Date(iso).toDateString() === new Date().toDateString();
  return (
    <time dateTime={iso} title={utc(iso)} className={cn('num whitespace-nowrap', className)}>
      {comData || !hoje ? dataHora(iso) : hora(iso)}
    </time>
  );
}

export function Coordenada({ x, z, className }: { x: number; z: number; className?: string }) {
  return (
    <span className={cn('num whitespace-nowrap', className)}>
      <span className="text-texto-secundario">x</span> {metros(x)}, <span className="text-texto-secundario">z</span> {metros(z)}
    </span>
  );
}

export function CabecalhoPagina({ titulo, children, descricao }: { titulo: string; children?: ReactNode; descricao?: ReactNode }) {
  return (
    <header className="flex min-h-[34px] flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <div className="min-w-0">
        <h1 className="text-xl leading-tight font-semibold text-balance">{titulo}</h1>
        {descricao && <p className="mt-1 max-w-[70ch] text-sm text-texto-secundario">{descricao}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Painel({ titulo, acoes, children, className, id }: { titulo?: ReactNode; acoes?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section aria-labelledby={titulo && id ? `${id}-t` : undefined} className={cn('min-w-0 border border-linha bg-superficie', className)}>
      {titulo && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b border-linha px-3.5 py-2.5">
          <h2 id={id && `${id}-t`} className="text-[15px] font-semibold min-[900px]:text-sm">{titulo}</h2>
          {acoes}
        </div>
      )}
      {children}
    </section>
  );
}

/** Nada a mostrar, dito em uma linha. Nunca use no lugar de um erro. */
export function Vazio({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="px-3.5 py-3 text-texto-secundario">
      <p>{titulo}</p>
      {children && <div className="mt-1 max-w-[70ch]">{children}</div>}
    </div>
  );
}

/** Erro com saída: diz o que houve e deixa tentar de novo sem recarregar a página. */
export function Falha({ mensagem, tentar, solto = false }: { mensagem: string; tentar?: () => void; /** Fora de um bloco, traz a própria moldura. */ solto?: boolean }) {
  return (
    <p role="alert" className={cn('flex flex-wrap items-center gap-x-3 px-3.5 py-3 text-risco-texto', solto && 'border border-linha bg-superficie')}>
      {mensagem}
      {tentar && <button type="button" onClick={tentar} className="cursor-pointer underline max-[899px]:min-h-11">Tentar de novo</button>}
    </p>
  );
}

/** Tela que o perfil não abre. A API recusa do mesmo jeito; aqui só se explica. */
export function SemPermissao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <CabecalhoPagina titulo={titulo} />
      <Painel>
        <div className="px-3.5 py-3">
          <p className="font-semibold">Sem permissão</p>
          <p className="mt-1 text-texto-secundario">{children}</p>
        </div>
      </Painel>
    </div>
  );
}

export function LinhasCarregando({ linhas = 6 }: { linhas?: number }) {
  return (
    <div aria-busy="true" className="divide-y divide-linha">
      <span className="sr-only">Carregando</span>
      {Array.from({ length: linhas }, (_, i) => (
        <div key={i} className="flex h-9 items-center gap-6 px-3.5">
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
