import {
  ROTULO_PAPEL, ROTULO_STATUS_ACAO, ROTULO_STATUS_INCIDENTE, ROTULO_TIPO_ACAO, type Acao, type StatusIncidente, type TipoAcao, type UsuarioResumo,
} from '@sst/contracts';
import { cn } from 'cn';
import { Check, RotateCcw, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { ErroApi, mensagemErro } from '@/api/cliente.ts';
import { useAtualizarAcao, useAtualizarIncidente, useCriarAcao, useIncidente, useSessao, useUsuarios } from '@/api/consultas.ts';
import { nomeDaAcao, resumoMetadados } from '@/lib/auditoria.ts';
import { curto, data, dataHora, numero, paraCampoData, prazoDoDia } from '@/lib/formato.ts';
import { Button } from '@/ui/button.tsx';
import { Atrasado, Aviso, CabecalhoPagina, Falha, LinhasCarregando, Painel, SemPermissao, SeveridadeMarca, StatusIncidenteMarca, Vazio } from '@/ui/marcas.tsx';
import { TabelaEventos } from './componentes.tsx';
import { Bloco, LINK } from './painel/base.tsx';
import { quantosRegistros } from './painel/Casos.tsx';
import { CAMPO } from './painel/Filtros.tsx';
import { podeTratar } from './permissoes.ts';

const TIPOS: TipoAcao[] = ['GUIDANCE', 'INSPECTION', 'MAINTENANCE', 'TRAINING', 'OTHER'];
const STATUS: StatusIncidente[] = ['OPEN', 'IN_PROGRESS', 'CLOSED'];

const responsaveis = (u?: UsuarioResumo[]) => u?.filter((x) => x.role !== 'OPERADOR') ?? [];

function LinhaAcao({ a, fechado }: { a: Acao; fechado: boolean }) {
  const atualizar = useAtualizarAcao();
  const vencida = a.status === 'PENDING' && a.dueAt && new Date(a.dueAt) < new Date();
  const mudar = (status: string, msg: string) =>
    atualizar.mutate({ id: a.id, status }, { onSuccess: () => toast.success(msg), onError: (e) => toast.error(mensagemErro(e)) });
  return (
    <li className="flex flex-col gap-2 px-3.5 py-2.5 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <p className={cn('font-semibold', a.status === 'CANCELLED' && 'text-texto-secundario line-through')}>{a.description}</p>
        <p className="num flex flex-wrap gap-x-3 text-texto-secundario">
          <span>{ROTULO_TIPO_ACAO[a.kind]}</span>
          <span>{a.owner.name}</span>
          {a.dueAt && <span className="flex items-center gap-1.5">prazo {data(a.dueAt)}{vencida && <Atrasado />}</span>}
          <span className={cn(a.status === 'DONE' && 'text-texto')}>{ROTULO_STATUS_ACAO[a.status]}{a.completedAt && ` em ${curto(a.completedAt)}`}</span>
        </p>
      </div>
      {!fechado && (
        <div className="flex shrink-0 gap-2">
          {a.status === 'PENDING' ? (
            <>
              <Button size="sm" variant="outline" onClick={() => mudar('DONE', 'Ação concluída.')} disabled={atualizar.isPending}>
                <Check aria-hidden strokeWidth={1.5} /> Concluir
              </Button>
              <Button size="sm" variant="outline" onClick={() => mudar('CANCELLED', 'Ação cancelada.')} disabled={atualizar.isPending} aria-label={`Cancelar a ação: ${a.description}`}>
                <X aria-hidden strokeWidth={1.5} /> Cancelar
              </Button>
            </>
          ) : (
            <Button size="sm" variant="outline" onClick={() => mudar('PENDING', 'Ação reaberta.')} disabled={atualizar.isPending}>
              <RotateCcw aria-hidden strokeWidth={1.5} /> Reabrir
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

function NovaAcao({ incidenteId, usuarios }: { incidenteId: string; usuarios: UsuarioResumo[] }) {
  const criar = useCriarAcao(incidenteId);
  const [tipo, setTipo] = useState<TipoAcao>('GUIDANCE');
  const [descricao, setDescricao] = useState('');
  const [dono, setDono] = useState('');
  const [prazo, setPrazo] = useState('');
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    criar.mutate({ kind: tipo, description: descricao.trim(), ownerId: dono, dueAt: prazoDoDia(prazo) }, {
      onSuccess: () => {
        setDescricao('');
        setPrazo('');
        toast.success('Ação registrada.');
      },
    });
  };
  return (
    <form onSubmit={enviar} aria-label="Registrar ação" className="flex flex-col gap-3 border-t border-linha p-3.5">
      <label className="text-texto-secundario">Nova ação
        <textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={500} rows={2} className={cn(CAMPO, 'py-2')} />
      </label>
      <div className="grid grid-cols-1 gap-3 min-[600px]:grid-cols-3">
        <label className="text-texto-secundario">Tipo
          <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoAcao)} className={CAMPO}>{TIPOS.map((t) => <option key={t} value={t}>{ROTULO_TIPO_ACAO[t]}</option>)}</select>
        </label>
        <label className="text-texto-secundario">Quem faz
          <select value={dono} onChange={(e) => setDono(e.target.value)} className={CAMPO}>
            <option value="">Escolher</option>
            {usuarios.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        </label>
        <label className="text-texto-secundario">Prazo da ação
          <input type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} className={CAMPO} />
        </label>
      </div>
      {criar.isError && <Aviso tom="erro">{mensagemErro(criar.error)}</Aviso>}
      <Button type="submit" variant="outline" size="sm" className="self-start" disabled={descricao.trim().length < 3 || !dono || criar.isPending} aria-busy={criar.isPending}>Registrar ação</Button>
    </form>
  );
}

export function Incidente() {
  const { data: usuario } = useSessao();
  if (!podeTratar(usuario)) return <SemPermissao titulo="Tratativa">Só o técnico de segurança do trabalho e a administração veem as tratativas.</SemPermissao>;
  return <Tratativa />;
}

function Tratativa() {
  const { id = '' } = useParams();
  const { data: i, isPending, error, refetch } = useIncidente(id);
  const { data: usuarios } = useUsuarios();
  const atualizar = useAtualizarIncidente(id);

  const voltar = <Link to="/app/tratativas" className={LINK}>Voltar às tratativas</Link>;
  if (error || isPending) {
    return (
      <div className="flex flex-col gap-3">
        <CabecalhoPagina titulo="Tratativa">{voltar}</CabecalhoPagina>
        <Painel>
          {!error ? <LinhasCarregando linhas={8} />
            : error instanceof ErroApi && error.status === 404 ? <Vazio titulo="Tratativa não encontrada. Ela pode ter sido desfeita." />
              : <Falha mensagem={mensagemErro(error)} tentar={() => void refetch()} />}
        </Painel>
      </div>
    );
  }

  const fechada = i.status === 'CLOSED';
  const pendentes = i.acoes.pendentes;
  const salvar = (p: Parameters<typeof atualizar.mutate>[0], msg: string) =>
    atualizar.mutate(p, { onSuccess: () => toast.success(msg), onError: (e) => toast.error(mensagemErro(e)) });
  const lista = responsaveis(usuarios);

  return (
    <div className="flex flex-col gap-3">
      <CabecalhoPagina titulo={i.title} descricao={
        <span className="num flex flex-wrap items-center gap-x-4 gap-y-0.5">
          <span className="text-texto"><StatusIncidenteMarca status={i.status} /></span>
          <span className="text-texto"><SeveridadeMarca severidade={i.severity} /></span>
          <span>{i.zona?.name ?? 'fora das zonas'}</span>
          <span>aberta em {dataHora(i.openedAt)}</span>
          {i.closedAt && <span>encerrada em {dataHora(i.closedAt)}</span>}
          {i.atrasado && <Atrasado />}
        </span>
      }>{voltar}</CabecalhoPagina>

      <div className="grid items-start gap-3 min-[1100px]:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          <Bloco id="situacao" titulo="Situação">
            <div className="grid grid-cols-1 gap-3 p-3.5 min-[600px]:grid-cols-3">
              <label className="text-texto-secundario">Situação
                <select value={i.status} disabled={atualizar.isPending} aria-describedby={pendentes && !fechada ? 'inc-status-ajuda' : undefined} className={CAMPO}
                  onChange={(e) => salvar({ status: e.target.value as StatusIncidente }, e.target.value === 'CLOSED' ? 'Tratativa encerrada.' : 'Situação atualizada.')}>
                  {STATUS.map((s) => <option key={s} value={s} disabled={s === 'CLOSED' && pendentes > 0}>{ROTULO_STATUS_INCIDENTE[s]}</option>)}
                </select>
              </label>
              <label className="text-texto-secundario">Responsável
                <select value={i.assignedTo?.id ?? ''} disabled={fechada || atualizar.isPending} onChange={(e) => salvar({ assignedToId: e.target.value || null }, 'Responsável atualizado.')} className={CAMPO}>
                  <option value="">Sem responsável</option>
                  {lista.map((u) => <option key={u.id} value={u.id}>{u.name}, {ROTULO_PAPEL[u.role]}</option>)}
                </select>
              </label>
              <label className="text-texto-secundario">Prazo
                <input type="date" disabled={fechada} defaultValue={paraCampoData(i.dueAt)} key={i.dueAt ?? 'sem'} className={CAMPO}
                  onBlur={(e) => {
                    const novo = prazoDoDia(e.target.value);
                    if (paraCampoData(novo) !== paraCampoData(i.dueAt)) salvar({ dueAt: novo }, 'Prazo atualizado.');
                  }} />
              </label>
              {pendentes > 0 && !fechada && (
                <p id="inc-status-ajuda" className="text-[13px] text-texto-secundario min-[600px]:col-span-3">Para encerrar, conclua ou cancele {pendentes === 1 ? 'a ação pendente' : `as ${pendentes} ações pendentes`}.</p>
              )}
            </div>
          </Bloco>
          <Bloco id="acoes" titulo="Ações" acoes={i.acoes.total > 0 && <span className="text-texto-secundario">{numero(i.acoes.total - pendentes)} de {numero(i.acoes.total)} concluídas ou canceladas</span>}>
            {i.acoesLista.length === 0 ? <Vazio titulo="Nenhuma ação registrada." /> : <ul className="divide-y divide-linha">{i.acoesLista.map((a) => <LinhaAcao key={a.id} a={a} fechado={fechada} />)}</ul>}
            {fechada ? <p className="border-t border-linha px-3.5 py-2.5 text-texto-secundario">Tratativa encerrada. Para registrar outra ação, mude a situação para Em andamento.</p>
              : <NovaAcao incidenteId={i.id} usuarios={lista} />}
          </Bloco>
        </div>

        <Bloco id="historico" titulo="Histórico">
          {i.historico.length === 0 && <Vazio titulo="Nenhuma mudança desde a abertura." />}
          <ol className="divide-y divide-linha">
            {i.historico.map((h) => {
              const resumo = resumoMetadados(h.action, h.metadata);
              return (
                <li key={h.id} className="px-3.5 py-2">
                  <p>{nomeDaAcao(h.action)}{resumo && <span className="text-texto-secundario">, {resumo}</span>}</p>
                  <p className="num text-[13px] text-texto-secundario">{dataHora(h.createdAt)}, {h.usuario ?? 'sistema'}</p>
                </li>
              );
            })}
          </ol>
        </Bloco>
      </div>

      <Bloco id="registros" titulo={quantosRegistros(i.eventos)}><TabelaEventos eventos={i.eventosLista} rotulo="Registros desta tratativa" semTratativa /></Bloco>
    </div>
  );
}
