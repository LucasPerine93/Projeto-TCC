import type { IncidenteResumo } from '@sst/contracts';
import { cn } from 'cn';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { mensagemErro } from '@/api/cliente.ts';
import { useIncidentes, useSessao } from '@/api/consultas.ts';
import { data, numero } from '@/lib/formato.ts';
import { Atrasado, CabecalhoPagina, Falha, LinhasCarregando, SemPermissao, SeveridadeMarca, StatusIncidenteMarca, Vazio } from '@/ui/marcas.tsx';
import { Bloco, LINK, SEGMENTOS, segmento } from './painel/base.tsx';
import { podeTratar } from './permissoes.ts';

const ABAS = [['ativos', 'Abertas'], ['CLOSED', 'Encerradas'], ['todos', 'Todas']] as const;
type Aba = (typeof ABAS)[number][0];
const NENHUMA: Record<Aba, string> = { ativos: 'Nenhuma tratativa aberta.', CLOSED: 'Nenhuma tratativa encerrada.', todos: 'Nenhuma tratativa.' };
const encerrada = (i: IncidenteResumo) => i.status === 'CLOSED';
/** Abertas pelo prazo, da mais atrasada para a mais folgada, e as sem prazo no fim. Encerradas depois, da mais recente para trás. */
const porPrazo = (a: IncidenteResumo, b: IncidenteResumo) =>
  Number(encerrada(a)) - Number(encerrada(b))
  || (encerrada(a) ? (b.closedAt ?? '').localeCompare(a.closedAt ?? '') : Number(!a.dueAt) - Number(!b.dueAt) || (a.dueAt ?? '').localeCompare(b.dueAt ?? ''))
  || b.openedAt.localeCompare(a.openedAt);

export function Incidentes() {
  const { data: usuario } = useSessao();
  if (!podeTratar(usuario)) return <SemPermissao titulo="Tratativas">Só o técnico de segurança do trabalho e a administração veem as tratativas.</SemPermissao>;
  return <Lista />;
}

function Lista() {
  const [busca, setBusca] = useSearchParams();
  const navegar = useNavigate();
  const pedida = busca.get('aba');
  const aba: Aba = ABAS.find(([v]) => v === pedida)?.[0] ?? 'ativos';
  const { data: lista, isPending, error, refetch } = useIncidentes(aba === 'CLOSED' ? 'CLOSED' : undefined);
  const visiveis = aba === 'ativos' ? lista?.filter((i) => i.status !== 'CLOSED') : lista;
  const ordenados = visiveis && [...visiveis].sort(porPrazo);

  return (
    <div className="flex flex-col gap-3">
      <CabecalhoPagina titulo="Tratativas" />
      <div role="group" aria-label="Situação" className={SEGMENTOS}>
        {ABAS.map(([valor, rotulo]) => (
          <button key={valor} type="button" aria-pressed={aba === valor} onClick={() => setBusca(valor === 'ativos' ? {} : { aba: valor }, { replace: true })} className={segmento(aba === valor)}>
            {rotulo}
          </button>
        ))}
      </div>
      <Bloco id="tratativas" titulo={ordenados ? `${numero(ordenados.length)} ${ordenados.length === 1 ? 'tratativa' : 'tratativas'}` : 'Tratativas'}>
        {error ? <Falha mensagem={mensagemErro(error)} tentar={() => void refetch()} /> : isPending ? <LinhasCarregando /> : !ordenados?.length ? (
          <Vazio titulo={NENHUMA[aba]}>{aba !== 'CLOSED' && <>Abra uma pelos <Link to="/app/ocorrencias" className={cn(LINK, 'max-[899px]:inline')}>casos</Link>.</>}</Vazio>
        ) : (
          <div className="min-[900px]:overflow-x-auto">
            <table className="tabela">
              <caption className="sr-only">Tratativas</caption>
              <thead>
                <tr>
                  <th scope="col">Tratativa</th><th scope="col">Situação</th><th scope="col">Severidade</th><th scope="col">Zona</th><th scope="col">Responsável</th>
                  <th scope="col">{aba === 'CLOSED' ? 'Encerrada em' : 'Prazo'}</th><th scope="col" className="direita">Ações concluídas</th><th scope="col" className="direita">Registros</th><th scope="col">Aberta em</th>
                </tr>
              </thead>
              <tbody>
                {ordenados.map((i) => (
                  <tr key={i.id} data-clicavel="" onClick={(e) => !(e.target as HTMLElement).closest('a') && navegar(`/app/tratativas/${i.id}`)}>
                    <td className="principal max-w-[340px]"><Link to={`/app/tratativas/${i.id}`} className="font-semibold hover:underline max-[899px]:py-1.5">{i.title}</Link></td>
                    <td data-rotulo="Situação"><StatusIncidenteMarca status={i.status} /></td>
                    <td data-rotulo="Severidade"><SeveridadeMarca severidade={i.severity} /></td>
                    <td data-rotulo="Zona">{i.zona?.name ?? <span className="text-texto-secundario">fora das zonas</span>}</td>
                    <td data-rotulo="Responsável">{i.assignedTo?.name ?? <span className="text-texto-secundario">sem responsável</span>}</td>
                    <td data-rotulo={aba === 'CLOSED' ? 'Encerrada em' : 'Prazo'} className="whitespace-nowrap">
                      {aba === 'CLOSED' ? i.closedAt && data(i.closedAt)
                        : i.dueAt ? <span className="flex items-center gap-2">{data(i.dueAt)}{i.atrasado && <Atrasado />}</span> : <span className="text-texto-secundario">sem prazo</span>}
                    </td>
                    <td className="direita" data-rotulo="Ações concluídas">{i.acoes.total ? `${numero(i.acoes.total - i.acoes.pendentes)} de ${numero(i.acoes.total)}` : <span className="text-texto-secundario">nenhuma ação</span>}</td>
                    <td className="direita" data-rotulo="Registros">{numero(i.eventos)}</td>
                    <td data-rotulo="Aberta em" className="whitespace-nowrap">{data(i.openedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Bloco>
    </div>
  );
}
