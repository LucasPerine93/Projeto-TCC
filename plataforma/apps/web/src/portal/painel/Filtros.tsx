import { IDS_TURNO, ROTULO_TURNO, type Turno } from '@sst/contracts';
import { cn } from 'cn';
import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { usePlanta } from '@/api/consultas.ts';

export const CONTROLE = 'min-h-11 cursor-pointer rounded-sm border border-borda-controle bg-campo text-texto hover:border-texto disabled:cursor-default disabled:opacity-60 min-[900px]:min-h-[34px]';

/** Campo de formulário: o mesmo controle, na largura toda, embaixo do rótulo. */
export const CAMPO = cn(CONTROLE, 'mt-1 block w-full cursor-auto px-2.5 aria-invalid:border-risco-texto min-[900px]:min-h-[38px]');

export function Seletor({ id, rotulo, valor, opcoes, aoMudar, desligado }: { id: string; rotulo: string; valor: string; opcoes: [string, string][]; aoMudar: (v: string) => void; desligado?: boolean }) {
  return (
    <span className="flex items-center gap-[7px] max-[899px]:justify-between">
      <label htmlFor={id} className="text-texto-secundario">{rotulo}</label>
      <select id={id} value={valor} disabled={desligado} onChange={(e) => aoMudar(e.target.value)} className={cn(CONTROLE, 'px-2 max-[899px]:w-[60%]')}>
        {opcoes.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
      </select>
    </span>
  );
}

/** Os filtros moram no endereço: recarregar, voltar e mandar o link mantêm a mesma tela. */
export function useFiltro() {
  const [busca, setBusca] = useSearchParams();
  const definir = (k: string, v: string) => {
    const n = new URLSearchParams(busca);
    if (v) n.set(k, v);
    else n.delete(k);
    setBusca(n, { replace: true });
  };
  return [busca, definir] as const;
}

type PropsBarra = {
  periodo: string; periodos: [string, string][]; aoMudarPeriodo: (v: string) => void;
  /** Quantos filtros fora do padrão, para o botão do celular. */
  ativos: number;
  children: ReactNode; acoes?: ReactNode;
};
/** No celular, o período fica à vista e o resto abre no botão. */
export function BarraFiltros({ periodo, periodos, aoMudarPeriodo, ativos, children, acoes }: PropsBarra) {
  const [aberto, setAberto] = useState(false);
  return (
    <div role="group" aria-label="Filtros" className="flex flex-wrap items-center gap-2 min-[900px]:gap-x-4 min-[900px]:gap-y-2.5">
      <span className="flex min-w-0 flex-1 items-center gap-[7px] min-[900px]:flex-none">
        <label htmlFor="fper" className="text-texto-secundario max-[899px]:sr-only">Período</label>
        <select id="fper" value={periodo} onChange={(e) => aoMudarPeriodo(e.target.value)} className={cn(CONTROLE, 'w-full px-3 min-[900px]:w-auto min-[900px]:px-2')}>
          {periodos.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </select>
      </span>
      <button type="button" aria-expanded={aberto} aria-controls="mais-filtros" onClick={() => setAberto(!aberto)} className={cn(CONTROLE, 'px-4 min-[900px]:hidden')}>
        Filtros{ativos > 0 && ` (${ativos})`}
      </button>
      <div id="mais-filtros" className={cn('basis-full flex-col gap-2 min-[900px]:contents', aberto ? 'flex' : 'hidden')}>{children}</div>
      {acoes && <span className="flex gap-2.5 max-[899px]:hidden min-[900px]:ml-auto">{acoes}</span>}
    </div>
  );
}

type Props = {
  periodo: string; periodos: [string, string][]; turno: Turno | undefined; zona: string | undefined; definir: (k: string, v: string) => void;
  /** Seletores que só esta tela tem, antes e depois dos comuns. */
  antes?: ReactNode; depois?: ReactNode;
  ativos: number;
  acoes?: ReactNode;
};
/** Período, turno e zona, iguais no Painel, nos casos e na Análise. */
export function Filtros({ periodo, periodos, turno, zona, definir, antes, depois, ativos, acoes }: Props) {
  const { data: planta } = usePlanta();
  const zonas = planta?.zonas.filter((z) => z.active || z.id === zona) ?? [];
  return (
    <BarraFiltros periodo={periodo} periodos={periodos} aoMudarPeriodo={(v) => definir('periodo', v)} ativos={ativos} acoes={acoes}>
      {antes}
      <Seletor id="ftur" rotulo="Turno" valor={turno ?? ''} aoMudar={(v) => definir('turno', v)} opcoes={[['', 'Todos'], ...IDS_TURNO.map((t) => [t, ROTULO_TURNO[t]] as [string, string])]} />
      <Seletor id="fzon" rotulo="Zona" valor={zona ?? ''} aoMudar={(v) => definir('zona', v)} opcoes={[['', 'Todas'], ...zonas.map((z) => [z.id, z.name] as [string, string])]} />
      {depois}
    </BarraFiltros>
  );
}
