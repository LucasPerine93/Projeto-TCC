import { ROTULO_PRESENCA, type EstadoPresenca } from '@sst/contracts';
import { Crosshair } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink } from 'react-router';
import { mensagemErro } from '@/api/cliente.ts';
import { useSessao } from '@/api/consultas.ts';
import type { Vista } from '@/cena3d/Cena.tsx';
import { COR_PRESENCA } from '@/cena3d/cores.ts';
import { Button } from '@/ui/button.tsx';
import { Falha } from '@/ui/marcas.tsx';
import { SEGMENTOS, segmento } from '../painel/base.tsx';
import { podeTratar } from '../permissoes.ts';

export function AbasGemeo() {
  const { data: usuario } = useSessao();
  const abas: [string, string][] = [
    ['/app/piso', 'Ao vivo'],
    ['/app/piso/calor', 'Mapa de calor'],
    ...(podeTratar(usuario) ? [['/app/piso/replay', 'Replay'] as [string, string]] : []),
  ];
  return (
    <nav aria-label="Modos do piso" className={SEGMENTOS}>
      {abas.map(([para, rotulo]) => (
        <NavLink
          key={para}
          to={para}
          end
          className={({ isActive }) => segmento(isActive)}
        >
          {rotulo}
        </NavLink>
      ))}
    </nav>
  );
}

/**
 * Cena ocupando a área toda, painel de 320 px à direita e barra de estado embaixo (DESIGN.md, Layout).
 * Abaixo de 900 px, o painel desce para baixo da cena.
 */
export function QuadroGemeo({ cena, ferramentas, painel, barra, rotuloPainel }: { cena: ReactNode; ferramentas?: ReactNode; painel: ReactNode; barra?: ReactNode; rotuloPainel: string }) {
  return (
    <div className="overflow-hidden border border-linha bg-superficie">
      <div className="min-[900px]:grid min-[900px]:h-[calc(100dvh-9rem)] min-[900px]:min-h-[480px] min-[900px]:grid-cols-[minmax(0,1fr)_320px]">
        {/* A cena é escura nos dois temas. */}
        <div data-tema="escuro" className="relative h-[56dvh] min-h-[320px] bg-grafite min-[900px]:h-auto">
          {cena}
          {ferramentas && <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2">{ferramentas}</div>}
        </div>
        <aside aria-label={rotuloPainel} className="min-h-0 overflow-y-auto border-t border-linha min-[900px]:border-t-0 min-[900px]:border-l">
          {painel}
        </aside>
      </div>
      {barra && <div className="flex flex-wrap items-center gap-x-6 gap-y-1 num border-t border-linha px-3.5 py-2 text-[13px] text-texto-secundario">{barra}</div>}
    </div>
  );
}

/** No lugar da cena, enquanto ela não pode ser desenhada: carregando, erro com saída ou, com a falha já dita no painel, vazio. */
export function SemCena({ erro, tentar, parada = false }: { erro?: unknown; tentar?: () => void; parada?: boolean }) {
  if (erro) return <div className="pt-20"><Falha mensagem={mensagemErro(erro)} {...(tentar && { tentar })} /></div>;
  return <div aria-busy={!parada || undefined} className="size-full bg-grafite">{!parada && <span className="sr-only">Carregando a cena</span>}</div>;
}

export function SecaoPainel({ titulo, children, acoes, id }: { titulo: string; children: ReactNode; acoes?: ReactNode; id: string }) {
  return (
    <section aria-labelledby={id} className="border-b border-linha px-3.5 py-3 last:border-b-0">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 id={id} className="text-[15px] font-semibold min-[900px]:text-sm">{titulo}</h2>
        {acoes}
      </div>
      {children}
    </section>
  );
}

export function FerramentasVista({ vista, aoMudar, aoRecentrar }: { vista: Vista; aoMudar: (v: Vista) => void; aoRecentrar: () => void }) {
  return (
    <>
      <div role="group" aria-label="Vista da câmera" className={SEGMENTOS}>
        {([['perspectiva', 'Perspectiva'], ['topo', 'De cima']] as const).map(([v, r]) => (
          <button
            key={v}
            type="button"
            aria-pressed={vista === v}
            onClick={() => aoMudar(v)}
            className={segmento(vista === v)}
          >
            {r}
          </button>
        ))}
      </div>
      <Button variant="outline" size="sm" onClick={aoRecentrar}>
        <Crosshair aria-hidden strokeWidth={1.5} /> Recentralizar
      </Button>
    </>
  );
}

const ORDEM_PRESENCA: EstadoPresenca[] = ['RISCO', 'PARCIAL', 'DESCONHECIDO', 'CONFORME', 'SEM_EXIGENCIA'];

/** Legenda das cápsulas, com a contagem atual quando houver. A cor nunca aparece sem a palavra. */
export function LegendaPresenca({ contagem }: { contagem?: Record<EstadoPresenca, number> }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {ORDEM_PRESENCA.map((e) => (
        <li key={e} className="flex items-center gap-2.5">
          <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: COR_PRESENCA[e] }} />
          <span className="flex-1">{ROTULO_PRESENCA[e]}</span>
          {contagem && <span className="num text-texto-secundario">{contagem[e]}</span>}
        </li>
      ))}
    </ul>
  );
}

export const contagemVazia = (): Record<EstadoPresenca, number> => ({ RISCO: 0, PARCIAL: 0, DESCONHECIDO: 0, CONFORME: 0, SEM_EXIGENCIA: 0 });
