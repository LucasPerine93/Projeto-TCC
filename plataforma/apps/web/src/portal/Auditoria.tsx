import { ROTULO_PAPEL } from '@sst/contracts';
import { Link } from 'react-router';
import { useState } from 'react';
import { mensagemErro } from '@/api/cliente.ts';
import { useAuditoria, useSessao } from '@/api/consultas.ts';
import { resumoMetadados, ROTULO_ACAO_AUDITORIA } from '@/lib/auditoria.ts';
import { dataHora, idCurto } from '@/lib/formato.ts';
import { Button } from '@/ui/button.tsx';
import { Label } from '@/ui/label.tsx';
import { Aviso, CabecalhoPagina, LinhasCarregando, Painel, Vazio } from '@/ui/marcas.tsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/ui/select.tsx';
import { ehAdmin } from './permissoes.ts';

const TODAS = 'todas';

function Objeto({ entidade, id }: { entidade: string; id: string | null }) {
  if (!id) return <span className="text-texto-secundario">—</span>;
  if (entidade === 'DetectionEvent') return <Link to={`/app/ocorrencias/${id}`} className="hover:underline">evento <span className="dado">{idCurto(id)}</span></Link>;
  if (entidade === 'Incident') return <Link to={`/app/tratativas/${id}`} className="hover:underline">incidente <span className="dado">{idCurto(id)}</span></Link>;
  if (entidade === 'CorrectiveAction') return <span>ação <span className="dado">{idCurto(id)}</span></span>;
  if (entidade === 'Report') return <span className="dado">{id}</span>;
  if (entidade === 'User') return <span>usuário</span>;
  if (entidade === 'Interessado') return <span>contato <span className="dado">{idCurto(id)}</span></span>;
  return <span className="dado">{entidade}</span>;
}

export function Auditoria() {
  const { data: usuario } = useSessao();
  const [acao, setAcao] = useState(TODAS);
  const consulta = useAuditoria(acao === TODAS ? undefined : acao);
  const itens = consulta.data?.pages.flatMap((p) => p.itens) ?? [];

  if (!ehAdmin(usuario)) return <Vazio titulo="Acesso restrito">A auditoria é visível só para a administração.</Vazio>;

  return (
    <>
      <CabecalhoPagina titulo="Auditoria" descricao="Quem fez o quê, e quando: entradas, consultas de evidência, tratativas e exportações. Registros imutáveis." />
      <div className="mb-4 space-y-1.5">
        <Label htmlFor="aud-acao" className="text-xs text-texto-secundario">Ação</Label>
        <Select value={acao} onValueChange={setAcao}>
          <SelectTrigger id="aud-acao" size="sm" className="w-72"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={TODAS}>Todas as ações</SelectItem>
            {Object.entries(ROTULO_ACAO_AUDITORIA).map(([k, r]) => <SelectItem key={k} value={k}>{r}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <Painel>
        {consulta.isError ? <div className="p-4"><Aviso tom="erro">{mensagemErro(consulta.error)}</Aviso></div> : consulta.isPending ? <LinhasCarregando /> : itens.length === 0 ? (
          <Vazio titulo="Nenhum registro para esta ação" />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="tabela">
                <caption className="sr-only">Registros de auditoria</caption>
                <thead><tr><th>Instante</th><th>Usuário</th><th>Ação</th><th>Objeto</th><th>Detalhe</th></tr></thead>
                <tbody>
                  {itens.map((r) => (
                    <tr key={r.id}>
                      <td className="principal dado" data-rotulo="Instante">{dataHora(r.createdAt)}</td>
                      <td className="empilhada" data-rotulo="Usuário">{r.usuario ? <span>{r.usuario.name} <span className="text-texto-secundario">· {ROTULO_PAPEL[r.usuario.role]}</span></span> : <span className="text-texto-secundario">não identificado</span>}</td>
                      <td data-rotulo="Ação">{ROTULO_ACAO_AUDITORIA[r.action] ?? r.action}</td>
                      <td data-rotulo="Objeto"><Objeto entidade={r.entity} id={r.entityId} /></td>
                      <td className="text-[0.8125rem] text-texto-secundario" data-rotulo="Detalhe">{resumoMetadados(r.action, r.metadata) || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {consulta.hasNextPage && (
              <div className="border-t border-linha p-3 text-center">
                <Button variant="ghost" size="sm" onClick={() => void consulta.fetchNextPage()} disabled={consulta.isFetchingNextPage}>Carregar mais 50</Button>
              </div>
            )}
          </>
        )}
      </Painel>
    </>
  );
}
