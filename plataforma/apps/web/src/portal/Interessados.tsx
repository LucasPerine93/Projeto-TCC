import type { StatusInteresse } from '@sst/contracts';
import { cn } from 'cn';
import { ArrowLeft, Check, CircleDot, RotateCcw, Trash2 } from 'lucide-react';
import { AlertDialog } from 'radix-ui';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { ErroApi, mensagemErro } from '@/api/cliente.ts';
import { useApagarInteressado, useInteressado, useInteressados, useSessao, useStatusInteressado } from '@/api/consultas.ts';
import { dataHora } from '@/lib/formato.ts';
import { Button } from '@/ui/button.tsx';
import { Aviso, CabecalhoPagina, LinhasCarregando, Painel, Vazio } from '@/ui/marcas.tsx';
import { ehAdmin } from './permissoes.ts';

const SEM_PERMISSAO = <Vazio titulo="Sem permissão">Os contatos enviados pelo site são visíveis só para o papel admin.</Vazio>;

function Situacao({ status }: { status: StatusInteresse }) {
  return status === 'NOVO' ? (
    <span className="inline-flex items-center gap-1.5 font-medium text-texto">
      <CircleDot aria-hidden className="size-3.5" strokeWidth={2} /> Novo
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-texto-secundario">
      <Check aria-hidden className="size-3.5" strokeWidth={2} /> Respondido
    </span>
  );
}

export function Interessados() {
  const { data: usuario } = useSessao();
  const admin = ehAdmin(usuario);
  const navegar = useNavigate();
  const { data: lista, isPending, error } = useInteressados(admin);
  if (!admin) return SEM_PERMISSAO;

  const novos = lista?.filter((i) => i.status === 'NOVO').length ?? 0;
  return (
    <>
      <CabecalhoPagina titulo="Interessados" descricao="Contatos enviados pelo site. Só o papel admin vê esta tela.">
        {lista && lista.length > 0 && (
          <p className="text-sm text-texto-secundario">
            <span className="dado text-texto">{lista.length}</span> {lista.length === 1 ? 'contato' : 'contatos'} ·{' '}
            <span className="dado text-texto">{novos}</span> {novos === 1 ? 'novo' : 'novos'}
          </p>
        )}
      </CabecalhoPagina>
      <Painel>
        {error ? <div className="p-4"><Aviso tom="erro">{mensagemErro(error)}</Aviso></div> : isPending ? <LinhasCarregando /> : !lista.length ? (
          <Vazio titulo="Nenhum contato recebido ainda.">Quando alguém enviar o formulário do site, o contato aparece aqui.</Vazio>
        ) : (
          <div className="overflow-x-auto">
            <table className="tabela">
              <caption className="sr-only">Contatos recebidos pelo site</caption>
              <thead><tr><th>Recebido em</th><th>Nome</th><th>Empresa ou instituição</th><th>Mensagem</th><th>Situação</th></tr></thead>
              <tbody>
                {lista.map((i) => (
                  <tr key={i.id} data-clicavel="" onClick={(e) => !(e.target as HTMLElement).closest('a') && navegar(`/app/ajustes/interessados/${i.id}`)}>
                    <td className="dado whitespace-nowrap" data-rotulo="Recebido em">{dataHora(i.createdAt)}</td>
                    <td className="principal" data-rotulo="Nome">
                      <Link to={`/app/ajustes/interessados/${i.id}`} className={cn('hover:underline', i.status === 'NOVO' && 'font-semibold')}>{i.nome}</Link>
                    </td>
                    <td data-rotulo="Empresa ou instituição">{i.empresa ?? <span className="text-texto-secundario">—</span>}</td>
                    <td className="empilhada max-w-[44ch] text-texto-secundario max-[899px]:max-w-none" data-rotulo="Mensagem">{i.inicio}</td>
                    <td className="whitespace-nowrap" data-rotulo="Situação"><Situacao status={i.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Painel>
      <p className="mt-3 text-[0.8125rem] text-texto-secundario">Cada contato é apagado sozinho 12 meses depois de recebido. Abrir, alterar e apagar ficam na auditoria, sem o conteúdo.</p>
    </>
  );
}

export function Interessado() {
  const { id = '' } = useParams();
  const { data: usuario } = useSessao();
  const admin = ehAdmin(usuario);
  const navegar = useNavigate();
  const { data: c, isPending, error } = useInteressado(id, admin);
  const status = useStatusInteressado(id);
  const apagar = useApagarInteressado(id);
  const [confirmar, setConfirmar] = useState(false);

  const voltar = (
    <Link to="/app/ajustes/interessados" className="mb-4 inline-flex min-h-8 items-center gap-1.5 text-[0.8125rem] text-texto-secundario hover:text-texto">
      <ArrowLeft aria-hidden className="size-3.5" /> Interessados
    </Link>
  );
  if (!admin) return SEM_PERMISSAO;
  if (error) return <>{voltar}<Vazio titulo={error instanceof ErroApi && error.status === 404 ? 'Contato não encontrado' : 'Não foi possível carregar o contato'}>{error instanceof ErroApi && error.status === 404 ? 'Ele pode ter sido apagado.' : mensagemErro(error)}</Vazio></>;
  if (isPending) return <>{voltar}<LinhasCarregando linhas={6} /></>;

  const respondido = c.status === 'RESPONDIDO';
  const alternar = () =>
    status.mutate(respondido ? 'NOVO' : 'RESPONDIDO', {
      onSuccess: () => toast.success(respondido ? 'Contato voltou para novo.' : 'Contato marcado como respondido.'),
      onError: (e) => toast.error(mensagemErro(e)),
    });
  const apagarDeVez = () =>
    apagar.mutate(undefined, {
      onSuccess: () => {
        setConfirmar(false);
        toast.success('Contato apagado.');
        navegar('/app/ajustes/interessados', { replace: true });
      },
      onError: (e) => toast.error(mensagemErro(e)),
    });

  return (
    <>
      {voltar}
      <CabecalhoPagina titulo={c.nome} descricao={<>Recebido em <span className="dado">{dataHora(c.createdAt)}</span></>}>
        <Button variant="outline" onClick={alternar} disabled={status.isPending} aria-busy={status.isPending}>
          {respondido ? <><RotateCcw aria-hidden /> Voltar para novo</> : <><Check aria-hidden /> Marcar como respondido</>}
        </Button>
        <Button variant="destructive" onClick={() => setConfirmar(true)}>
          <Trash2 aria-hidden /> Apagar
        </Button>
      </CabecalhoPagina>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Painel titulo="Mensagem" id="msg">
          <p className="max-w-[70ch] p-4 leading-relaxed break-words whitespace-pre-wrap">{c.mensagem}</p>
        </Painel>
        <Painel titulo="Contato" id="contato">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 p-4 text-sm">
            <dt className="text-texto-secundario">E-mail</dt>
            <dd className="min-w-0 break-all">
              <a href={`mailto:${c.email}`} className="underline decoration-borda-controle underline-offset-4 hover:decoration-texto">{c.email}</a>
            </dd>
            <dt className="text-texto-secundario">Empresa</dt>
            <dd>{c.empresa ?? <span className="text-texto-secundario">não informada</span>}</dd>
            <dt className="text-texto-secundario">Situação</dt>
            <dd><Situacao status={c.status} /></dd>
            {c.respondidoEm && (
              <>
                <dt className="text-texto-secundario">Respondido em</dt>
                <dd className="dado">{dataHora(c.respondidoEm)}</dd>
              </>
            )}
            <dt className="text-texto-secundario">Aviso aceito</dt>
            <dd className="dado">versão {c.versaoAviso}</dd>
          </dl>
        </Painel>
      </div>

      <AlertDialog.Root open={confirmar} onOpenChange={(aberto) => !apagar.isPending && setConfirmar(aberto)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/60" />
          <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 border border-linha bg-superficie p-6 shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
            <AlertDialog.Title className="titulo text-lg leading-snug text-balance">Apagar o contato de {c.nome} de vez?</AlertDialog.Title>
            <AlertDialog.Description className="mt-2 text-sm text-texto-secundario">Esta ação não pode ser desfeita.</AlertDialog.Description>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <AlertDialog.Cancel asChild>
                <Button variant="ghost" disabled={apagar.isPending}>Cancelar</Button>
              </AlertDialog.Cancel>
              <Button variant="destructive" onClick={apagarDeVez} disabled={apagar.isPending} aria-busy={apagar.isPending}>
                <Trash2 aria-hidden /> {apagar.isPending ? 'Apagando…' : 'Apagar de vez'}
              </Button>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </>
  );
}
