import type { StatusIncidente } from '@sst/contracts';
import { cn } from 'cn';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { mensagemErro } from '@/api/cliente.ts';
import { useIncidentes } from '@/api/consultas.ts';
import { curto, data, numero } from '@/lib/formato.ts';
import { Atrasado, Aviso, CabecalhoPagina, LinhasCarregando, Painel, SeveridadeMarca, StatusIncidenteMarca, Vazio } from '@/ui/marcas.tsx';

const ABAS = [
  ['ativos', 'Em aberto'],
  ['CLOSED', 'Encerrados'],
  ['todos', 'Todos'],
] as const;

export function Incidentes() {
  const [busca, setBusca] = useSearchParams();
  const navegar = useNavigate();
  const aba = (busca.get('aba') ?? 'ativos') as (typeof ABAS)[number][0];
  const { data: lista, isPending, error } = useIncidentes(aba === 'CLOSED' ? 'CLOSED' : undefined);
  const visiveis = aba === 'ativos' ? lista?.filter((i) => i.status !== 'CLOSED') : lista;
  const ordem: Record<StatusIncidente, number> = { OPEN: 0, IN_PROGRESS: 1, CLOSED: 2 };
  const ordenados = visiveis && [...visiveis].sort((a, b) => Number(b.atrasado) - Number(a.atrasado) || ordem[a.status] - ordem[b.status] || b.openedAt.localeCompare(a.openedAt));

  return (
    <>
      <CabecalhoPagina titulo="Tratativas" descricao="Cada incidente reúne eventos observados, um responsável, um prazo e as ações corretivas até o encerramento." />
      <div role="tablist" aria-label="Situação" className="mb-4 inline-flex rounded-sm border border-linha p-0.5">
        {ABAS.map(([valor, rotulo]) => (
          <button
            key={valor}
            role="tab"
            aria-selected={aba === valor}
            onClick={() => setBusca(valor === 'ativos' ? {} : { aba: valor }, { replace: true })}
            className={cn('h-8 rounded-[1px] px-3 text-sm transition-colors', aba === valor ? 'bg-elevada font-medium text-texto' : 'text-texto-secundario hover:text-texto')}
          >
            {rotulo}
          </button>
        ))}
      </div>
      <Painel>
        {error ? <div className="p-4"><Aviso tom="erro">{mensagemErro(error)}</Aviso></div> : isPending ? <LinhasCarregando /> : !ordenados?.length ? (
          <Vazio titulo={aba === 'CLOSED' ? 'Nenhum incidente encerrado' : 'Nenhum incidente em aberto'}>
            Incidentes nascem na <Link to="/app/ocorrencias" className="underline">lista de ocorrências</Link>: selecione um ou mais eventos e escolha Abrir incidente.
          </Vazio>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabela">
              <caption className="sr-only">Incidentes</caption>
              <thead>
                <tr>
                  <th>Título</th><th>Situação</th><th>Severidade</th><th>Zona</th><th>Responsável</th><th>Prazo</th>
                  <th className="direita">Eventos</th><th className="direita">Ações concluídas</th><th>Aberto em</th>
                </tr>
              </thead>
              <tbody>
                {ordenados.map((i) => (
                  <tr key={i.id} data-clicavel="" onClick={(e) => !(e.target as HTMLElement).closest('a') && navegar(`/app/tratativas/${i.id}`)}>
                    <td className="principal max-w-[320px]" data-rotulo="Título">
                      <Link to={`/app/tratativas/${i.id}`} className="font-medium hover:underline">{i.title}</Link>
                    </td>
                    <td data-rotulo="Situação"><StatusIncidenteMarca status={i.status} /></td>
                    <td data-rotulo="Severidade"><SeveridadeMarca severidade={i.severity} /></td>
                    <td data-rotulo="Zona">{i.zona ? <span className="whitespace-nowrap"><span className="dado text-texto-secundario">{i.zona.id}</span> {i.zona.name}</span> : '—'}</td>
                    <td data-rotulo="Responsável">{i.assignedTo?.name ?? <span className="text-texto-secundario">sem responsável</span>}</td>
                    <td data-rotulo="Prazo">{i.dueAt ? <span className="flex items-center gap-2 whitespace-nowrap"><span className="dado">{data(i.dueAt)}</span>{i.atrasado && <Atrasado />}</span> : <span className="text-texto-secundario">sem prazo</span>}</td>
                    <td className="direita num" data-rotulo="Eventos">{numero(i.eventos)}</td>
                    <td className="direita num" data-rotulo="Ações concluídas">{i.acoes.total ? `${numero(i.acoes.total - i.acoes.pendentes)} de ${numero(i.acoes.total)}` : '—'}</td>
                    <td className="dado" data-rotulo="Aberto em">{curto(i.openedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Painel>
    </>
  );
}
