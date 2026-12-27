import { ROTULO_PAPEL } from '@sst/contracts';
import { cn } from 'cn';
import { useState } from 'react';
import { Link } from 'react-router';
import { mensagemErro } from '@/api/cliente.ts';
import { useAuditoria, useSessao } from '@/api/consultas.ts';
import { nomeDaAcao, resumoMetadados, ROTULO_ACAO_AUDITORIA } from '@/lib/auditoria.ts';
import { dataHora, idCurto } from '@/lib/formato.ts';
import { Button } from '@/ui/button.tsx';
import { CabecalhoPagina, Falha, LinhasCarregando, SemPermissao, Vazio } from '@/ui/marcas.tsx';
import { Bloco, LINK } from './painel/base.tsx';
import { Seletor } from './painel/Filtros.tsx';
import { ehAdmin } from './permissoes.ts';

const NOME: Record<string, string> = { DetectionEvent: 'registro', Incident: 'tratativa', CorrectiveAction: 'ação', CaseResolution: 'caso', Zone: 'zona', Report: 'relatório', User: 'usuário', Interessado: 'contato', Setting: 'ajuste', TrackSample: 'piso' };
const AJUSTE: Record<string, string> = { metaRiscoMin: 'meta de tempo em risco', verificacaoBaixaPct: 'aviso de verificação baixa', prazoTratativaDias: 'prazo das tratativas', agruparMin: 'juntar registros próximos' };
const TELA: Record<string, string> = { DetectionEvent: '/app/ocorrencias/', Incident: '/app/tratativas/' };

/** Sobre o que foi a ação. Objeto que esta versão não conhece aparece com o nome gravado. */
function Objeto({ entidade, id }: { entidade: string; id: string | null }) {
  if (entidade === 'Setting') return <span>{AJUSTE[id ?? ''] ?? id}</span>;
  const nome = NOME[entidade] ?? entidade;
  const codigo = id && entidade !== 'User' && <span className="dado">{id.length > 30 ? idCurto(id) : id}</span>;
  const texto = <>{nome}{codigo && <> {codigo}</>}</>;
  return id && TELA[entidade] ? <Link to={`${TELA[entidade]}${id}`} className="underline">{texto}</Link> : <span>{texto}</span>;
}

export function Auditoria() {
  const { data: usuario } = useSessao();
  if (!ehAdmin(usuario)) return <SemPermissao titulo="Auditoria">Só a administração vê a auditoria.</SemPermissao>;
  return <Lista />;
}

function Lista() {
  const [acao, setAcao] = useState('');
  const consulta = useAuditoria(acao || undefined);
  const itens = consulta.data?.pages.flatMap((p) => p.itens) ?? [];
  return (
    <div className="flex flex-col gap-3">
      <CabecalhoPagina titulo="Auditoria"><Link to="/app/ajustes" className={LINK}>Voltar aos ajustes</Link></CabecalhoPagina>
      <div className="flex min-[900px]:self-start [&>span]:max-[899px]:flex-1">
        <Seletor id="aud-acao" rotulo="Ação" valor={acao} aoMudar={setAcao} opcoes={[['', 'Todas'], ...Object.entries(ROTULO_ACAO_AUDITORIA).sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))]} />
      </div>
      <Bloco id="auditoria" titulo="Quem fez o quê" acoes={<span className="text-texto-secundario">nenhum registro pode ser alterado</span>}>
        {consulta.isError ? <Falha mensagem={mensagemErro(consulta.error)} tentar={() => void consulta.refetch()} />
          : consulta.isPending ? <LinhasCarregando /> : itens.length === 0 ? <Vazio titulo="Nenhum registro desta ação." /> : (
            <>
              <div className="min-[900px]:overflow-x-auto">
                <table className="tabela">
                  <caption className="sr-only">Registros de auditoria</caption>
                  <thead><tr><th scope="col">Quando</th><th scope="col">Quem</th><th scope="col">O que fez</th><th scope="col">Em quê</th><th scope="col">Detalhe</th></tr></thead>
                  <tbody>
                    {itens.map((r) => {
                      const detalhe = resumoMetadados(r.action, r.metadata);
                      return (
                        <tr key={r.id}>
                          <td className="whitespace-nowrap max-[899px]:order-1" data-rotulo="Quando">{dataHora(r.createdAt)}</td>
                          <td className="max-[899px]:order-1" data-rotulo="Quem">{r.usuario ? r.usuario.name : <span className="text-texto-secundario">não identificado</span>}{r.usuario && !r.usuario.name.startsWith(ROTULO_PAPEL[r.usuario.role]) && <span className="text-texto-secundario max-[899px]:hidden">, {ROTULO_PAPEL[r.usuario.role]}</span>}</td>
                          <td className="principal">{nomeDaAcao(r.action)}</td>
                          <td className="max-[899px]:order-1" data-rotulo="Em quê"><Objeto entidade={r.entity} id={r.entityId} /></td>
                          <td className={cn('text-texto-secundario max-[899px]:order-1', !detalhe && 'max-[899px]:hidden')} data-rotulo="Detalhe">{detalhe}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {consulta.hasNextPage && (
                <div className="border-t border-linha px-3.5 py-2.5">
                  <Button variant="outline" size="sm" onClick={() => void consulta.fetchNextPage()} disabled={consulta.isFetchingNextPage}>{consulta.isFetchingNextPage ? 'Carregando' : 'Carregar mais 50'}</Button>
                </div>
              )}
            </>
          )}
      </Bloco>
    </div>
  );
}
