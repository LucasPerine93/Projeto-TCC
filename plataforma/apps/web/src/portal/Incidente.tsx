import {
  ROTULO_PAPEL, ROTULO_STATUS_ACAO, ROTULO_STATUS_INCIDENTE, ROTULO_TIPO_ACAO, type Acao, type StatusIncidente, type TipoAcao, type UsuarioResumo,
} from '@sst/contracts';
import { cn } from 'cn';
import { ArrowLeft, Check, RotateCcw, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';
import { ErroApi, mensagemErro } from '@/api/cliente.ts';
import { useAtualizarAcao, useAtualizarIncidente, useCriarAcao, useIncidente, useUsuarios } from '@/api/consultas.ts';
import { resumoMetadados, ROTULO_ACAO_AUDITORIA } from '@/lib/auditoria.ts';
import { curto, data, dataHora, paraCampoData, prazoDoDia } from '@/lib/formato.ts';
import { Button } from '@/ui/button.tsx';
import { Input } from '@/ui/input.tsx';
import { Label } from '@/ui/label.tsx';
import { Atrasado, Aviso, LinhasCarregando, Painel, SeveridadeMarca, StatusIncidenteMarca, Vazio } from '@/ui/marcas.tsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/ui/select.tsx';
import { Textarea } from '@/ui/textarea.tsx';
import { TabelaEventos } from './componentes.tsx';

const NINGUEM = 'ninguem';
const TIPOS: TipoAcao[] = ['GUIDANCE', 'INSPECTION', 'MAINTENANCE', 'TRAINING', 'OTHER'];
const STATUS: StatusIncidente[] = ['OPEN', 'IN_PROGRESS', 'CLOSED'];

const responsaveis = (u?: UsuarioResumo[]) => u?.filter((x) => x.role !== 'OPERADOR') ?? [];

function LinhaAcao({ a, fechado }: { a: Acao; fechado: boolean }) {
  const atualizar = useAtualizarAcao();
  const vencida = a.status === 'PENDING' && a.dueAt && new Date(a.dueAt) < new Date();
  const mudar = (status: string, msg: string) =>
    atualizar.mutate({ id: a.id, status }, { onSuccess: () => toast.success(msg), onError: (e) => toast.error(mensagemErro(e)) });
  return (
    <li className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <p className={cn('text-sm', a.status === 'CANCELLED' && 'text-texto-secundario line-through')}>{a.description}</p>
        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-texto-secundario">
          <span className="font-medium text-texto">{ROTULO_TIPO_ACAO[a.kind]}</span>
          <span>{a.owner.name}</span>
          {a.dueAt && <span className="flex items-center gap-1.5">prazo <span className="dado">{data(a.dueAt)}</span>{vencida && <span className="text-texto"><Atrasado /></span>}</span>}
          <span className={cn(a.status === 'DONE' && 'text-texto')}>{ROTULO_STATUS_ACAO[a.status]}{a.completedAt && ` em ${curto(a.completedAt)}`}</span>
        </p>
      </div>
      {!fechado && (
        <div className="flex shrink-0 gap-1">
          {a.status === 'PENDING' ? (
            <>
              <Button size="sm" variant="outline" onClick={() => mudar('DONE', 'Ação concluída.')} disabled={atualizar.isPending}>
                <Check aria-hidden strokeWidth={1.5} /> Concluir
              </Button>
              <Button size="sm" variant="ghost" onClick={() => mudar('CANCELLED', 'Ação cancelada.')} disabled={atualizar.isPending} aria-label={`Cancelar a ação: ${a.description}`}>
                <X aria-hidden strokeWidth={1.5} /> Cancelar
              </Button>
            </>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => mudar('PENDING', 'Ação reaberta.')} disabled={atualizar.isPending}>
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
    <form onSubmit={enviar} className="space-y-4 border-t border-linha p-4">
      <p className="text-sm font-medium">Nova ação corretiva</p>
      <div className="space-y-1.5">
        <Label htmlFor="acao-desc">Descrição</Label>
        <Textarea id="acao-desc" value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={500} placeholder="O que será feito, onde e por quê." />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="acao-tipo">Tipo</Label>
          <Select value={tipo} onValueChange={(v) => setTipo(v as TipoAcao)}>
            <SelectTrigger id="acao-tipo" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{TIPOS.map((t) => <SelectItem key={t} value={t}>{ROTULO_TIPO_ACAO[t]}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="acao-dono">Responsável</Label>
          <Select value={dono} onValueChange={setDono}>
            <SelectTrigger id="acao-dono" className="w-full"><SelectValue placeholder="Escolha" /></SelectTrigger>
            <SelectContent>{usuarios.map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="acao-prazo">Prazo</Label>
          <Input id="acao-prazo" type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
        </div>
      </div>
      {criar.isError && <Aviso tom="erro">{mensagemErro(criar.error)}</Aviso>}
      <Button type="submit" variant="outline" size="sm" disabled={descricao.trim().length < 3 || !dono || criar.isPending} aria-busy={criar.isPending}>
        Registrar ação
      </Button>
    </form>
  );
}

export function Incidente() {
  const { id = '' } = useParams();
  const { data: i, isPending, error } = useIncidente(id);
  const { data: usuarios } = useUsuarios();
  const atualizar = useAtualizarIncidente(id);

  const voltar = (
    <Link to="/app/tratativas" className="mb-4 inline-flex items-center gap-1.5 text-[0.8125rem] text-texto-secundario hover:text-texto">
      <ArrowLeft aria-hidden className="size-3.5" /> Incidentes
    </Link>
  );
  if (error) return <>{voltar}<Vazio titulo={error instanceof ErroApi && error.status === 404 ? 'Incidente não encontrado' : 'Não foi possível carregar o incidente'}>{mensagemErro(error)}</Vazio></>;
  if (isPending) return <>{voltar}<LinhasCarregando linhas={8} /></>;

  const fechado = i.status === 'CLOSED';
  const pendentes = i.acoes.pendentes;
  const salvar = (p: Parameters<typeof atualizar.mutate>[0], msg: string) =>
    atualizar.mutate(p, { onSuccess: () => toast.success(msg), onError: (e) => toast.error(mensagemErro(e)) });
  const lista = responsaveis(usuarios);

  return (
    <>
      {voltar}
      <header className="mb-6">
        <h1 className="titulo text-[1.75rem] leading-tight text-balance">{i.title}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-texto-secundario">
          <span className="text-texto"><StatusIncidenteMarca status={i.status} /></span>
          <span className="text-texto"><SeveridadeMarca severidade={i.severity} /></span>
          {i.zona && <span><span className="dado">{i.zona.id}</span> {i.zona.name}</span>}
          <span>aberto em <span className="dado">{dataHora(i.openedAt)}</span></span>
          {i.closedAt && <span>encerrado em <span className="dado">{dataHora(i.closedAt)}</span></span>}
          {i.atrasado && <span className="text-texto"><Atrasado /></span>}
        </p>
      </header>

      <Painel titulo="Tratativa" id="tratativa" className="mb-6">
        <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="inc-status">Situação</Label>
            <Select value={i.status} onValueChange={(v) => salvar({ status: v as StatusIncidente }, v === 'CLOSED' ? 'Incidente encerrado.' : 'Situação atualizada.')}>
              <SelectTrigger id="inc-status" className="w-full" aria-describedby={pendentes && !fechado ? 'inc-status-ajuda' : undefined}><SelectValue /></SelectTrigger>
              <SelectContent>
                {STATUS.map((s) => (
                  <SelectItem key={s} value={s} disabled={s === 'CLOSED' && pendentes > 0}>{ROTULO_STATUS_INCIDENTE[s]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {pendentes > 0 && !fechado && (
              <p id="inc-status-ajuda" className="text-xs text-texto-secundario">
                Para encerrar, conclua ou cancele {pendentes === 1 ? 'a ação pendente' : `as ${pendentes} ações pendentes`}.
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="inc-resp">Responsável</Label>
            <Select value={i.assignedTo?.id ?? NINGUEM} disabled={fechado} onValueChange={(v) => salvar({ assignedToId: v === NINGUEM ? null : v }, 'Responsável atualizado.')}>
              <SelectTrigger id="inc-resp" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NINGUEM}>Sem responsável</SelectItem>
                {lista.map((u) => <SelectItem key={u.id} value={u.id}>{u.name} · {ROTULO_PAPEL[u.role]}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="inc-prazo">Prazo</Label>
            <Input id="inc-prazo" type="date" disabled={fechado} defaultValue={paraCampoData(i.dueAt)} key={i.dueAt ?? 'sem'}
              onBlur={(e) => {
                const novo = prazoDoDia(e.target.value);
                if ((novo ?? null) !== (i.dueAt ?? null) && paraCampoData(novo) !== paraCampoData(i.dueAt)) salvar({ dueAt: novo }, 'Prazo atualizado.');
              }} />
          </div>
        </div>
      </Painel>

      <div className="grid gap-6 min-[1200px]:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="space-y-6">
          <Painel titulo={`Ações corretivas${i.acoes.total ? ` · ${i.acoes.total - pendentes} de ${i.acoes.total} concluídas ou canceladas` : ''}`} id="acoes">
            {i.acoesLista.length === 0 ? (
              <p className="p-4 text-sm text-texto-secundario">Nenhuma ação registrada. Descreva o que será feito para tratar a causa: orientação, inspeção, manutenção ou treinamento.</p>
            ) : (
              <ul className="divide-y divide-linha">{i.acoesLista.map((a) => <LinhaAcao key={a.id} a={a} fechado={fechado} />)}</ul>
            )}
            {fechado ? (
              <p className="border-t border-linha p-4 text-sm text-texto-secundario">Incidente encerrado. Mude a situação para Em tratativa para registrar novas ações.</p>
            ) : (
              <NovaAcao incidenteId={i.id} usuarios={lista} />
            )}
          </Painel>

        </div>

        <Painel titulo="Histórico" id="historico" className="self-start">
          <ol className="divide-y divide-linha">
            {i.historico.map((h) => (
              <li key={h.id} className="px-4 py-2.5 text-sm">
                <p>{ROTULO_ACAO_AUDITORIA[h.action] ?? h.action}{resumoMetadados(h.action, h.metadata) && <span className="text-texto-secundario"> · {resumoMetadados(h.action, h.metadata)}</span>}</p>
                <p className="mt-0.5 text-xs text-texto-secundario"><span className="dado">{dataHora(h.createdAt)}</span> · {h.usuario ?? 'sistema'}</p>
              </li>
            ))}
          </ol>
        </Painel>
      </div>

      <Painel titulo={`Eventos vinculados · ${i.eventos}`} id="eventos" className="mt-6">
        <TabelaEventos eventos={i.eventosLista} rotulo="Eventos vinculados ao incidente" semIncidente />
      </Painel>
    </>
  );
}
