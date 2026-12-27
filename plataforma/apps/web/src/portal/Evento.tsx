import { ROTULO_MOTIVO, ROTULO_SEVERIDADE, type Evidencia, type MotivoRevisao } from '@sst/contracts';
import { ArrowLeft, Link2, LockKeyhole } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { toast } from 'sonner';
import { ErroApi, mensagemErro } from '@/api/cliente.ts';
import { useEvento, usePlanta, useRevisao, useSessao, useVerEvidencia } from '@/api/consultas.ts';
import { dataHora, idCurto, numero, utc } from '@/lib/formato.ts';
import { Button } from '@/ui/button.tsx';
import { Label } from '@/ui/label.tsx';
import { Aviso, Coordenada, EstadoEpi, Instante, LinhasCarregando, Painel, SeloOrigem, TipoEvento, Vazio } from '@/ui/marcas.tsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/ui/select.tsx';
import { Textarea } from '@/ui/textarea.tsx';
import { AbrirIncidente } from './AbrirIncidente.tsx';
import { PlantaEvento } from './componentes.tsx';
import { podeTratar } from './permissoes.ts';

const MOTIVOS: MotivoRevisao[] = ['OCCLUSION', 'WRONG_ASSOCIATION', 'REFLECTION', 'SIMILAR_CLOTHING', 'OTHER'];

function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 gap-1 px-4 py-2.5 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4">
      <dt className="text-[0.8125rem] text-texto-secundario">{rotulo}</dt>
      <dd className="min-w-0 text-sm">{children}</dd>
    </div>
  );
}

const confianca = (v: number | null) => (v === null ? '—' : numero(v, 2));

function PainelEvidencia({ id, temEvidencia }: { id: string; temEvidencia: boolean }) {
  const ver = useVerEvidencia();
  const [evidencia, setEvidencia] = useState<Evidencia | null>(null);
  return (
    <Painel titulo="Evidência" id="evidencia">
      <div className="space-y-3 p-4 text-sm">
        <p className="text-texto-secundario">
          A imagem fica na placa. O servidor guarda só o resumo SHA-256 dela, para conferir que a evidência não foi trocada. Cada consulta fica registrada na auditoria.
        </p>
        {!temEvidencia ? (
          <p>Este evento não tem evidência associada.</p>
        ) : evidencia ? (
          <dl className="space-y-2">
            <div>
              <dt className="text-xs text-texto-secundario">SHA-256 da imagem</dt>
              <dd className="dado mt-0.5 break-all">{evidencia.evidenceSha256}</dd>
            </div>
            <p className="text-xs text-texto-secundario">Acesso registrado em nome de quem está conectado.</p>
          </dl>
        ) : (
          <>
            <Button variant="outline" size="sm" onClick={() => ver.mutate(id, { onSuccess: setEvidencia })} disabled={ver.isPending} aria-busy={ver.isPending}>
              <LockKeyhole aria-hidden strokeWidth={1.5} /> Ver evidência
            </Button>
            {ver.isError && <Aviso tom="erro">{mensagemErro(ver.error)}</Aviso>}
          </>
        )}
      </div>
    </Painel>
  );
}

function PainelRevisao({ id, atual }: { id: string; atual: { reason: MotivoRevisao; note: string | null; reviewedBy: string; createdAt: string } | null }) {
  const { salvar, remover } = useRevisao(id);
  const [editando, setEditando] = useState(false);
  const [motivo, setMotivo] = useState<MotivoRevisao | ''>('');
  const [nota, setNota] = useState('');
  const abrir = () => {
    setMotivo(atual?.reason ?? '');
    setNota(atual?.note ?? '');
    setEditando(true);
  };
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!motivo) return;
    salvar.mutate({ reason: motivo, ...(nota.trim() && { note: nota.trim() }) }, {
      onSuccess: () => {
        setEditando(false);
        toast.success('Marcado como detecção incorreta.');
      },
    });
  };
  return (
    <Painel titulo="Detecção incorreta" id="revisao">
      <div className="p-4 text-sm">
        {editando ? (
          <form onSubmit={enviar} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="rev-motivo">Motivo</Label>
              <Select value={motivo} onValueChange={(v) => setMotivo(v as MotivoRevisao)}>
                <SelectTrigger id="rev-motivo" className="w-full"><SelectValue placeholder="Escolha o motivo" /></SelectTrigger>
                <SelectContent>{MOTIVOS.map((m) => <SelectItem key={m} value={m}>{ROTULO_MOTIVO[m]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rev-nota">Observação <span className="text-texto-secundario">(opcional)</span></Label>
              <Textarea id="rev-nota" value={nota} onChange={(e) => setNota(e.target.value)} maxLength={500} placeholder="O que levou o modelo ao erro, sem identificar pessoas." />
            </div>
            {salvar.isError && <Aviso tom="erro">{mensagemErro(salvar.error)}</Aviso>}
            <div className="flex gap-2">
              <Button type="submit" size="sm" disabled={!motivo || salvar.isPending} aria-busy={salvar.isPending}>Salvar marcação</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditando(false)}>Cancelar</Button>
            </div>
          </form>
        ) : atual ? (
          <div className="space-y-3">
            <p><span className="font-medium">{ROTULO_MOTIVO[atual.reason]}</span>{atual.note && <span className="text-texto-secundario"> · {atual.note}</span>}</p>
            <p className="text-xs text-texto-secundario">Por {atual.reviewedBy} em {dataHora(atual.createdAt)}. A marcação alimenta a revisão do modelo, nunca um retreinamento automático.</p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={abrir}>Alterar</Button>
              <Button size="sm" variant="ghost" onClick={() => remover.mutate(undefined, { onSuccess: () => toast.success('Marcação desfeita.') })} disabled={remover.isPending}>Desfazer</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-texto-secundario">Use quando o modelo errou: oclusão, associação errada, reflexo ou roupa semelhante ao EPI. O evento continua registrado.</p>
            <Button size="sm" variant="outline" onClick={abrir}>Marcar detecção incorreta</Button>
          </div>
        )}
      </div>
    </Painel>
  );
}

export function Evento() {
  const { id = '' } = useParams();
  const { search } = useLocation();
  const { data: e, isPending, error } = useEvento(id);
  const { data: planta } = usePlanta();
  const { data: usuario } = useSessao();
  const [abrindo, setAbrindo] = useState(false);
  const tratar = podeTratar(usuario);

  // Só ocorrência tem caso; "sem verificação" e encerramento voltam para a lista.
  const temCaso = e?.eventType === 'PPE_MISSING' || e?.eventType === 'ZONE_INTRUSION';
  const voltar = (
    <Link to={temCaso ? `/app/ocorrencias/${id}${search}` : '/app/ocorrencias'} className="mb-4 inline-flex items-center gap-1.5 text-[0.8125rem] text-texto-secundario hover:text-texto">
      <ArrowLeft aria-hidden className="size-3.5" /> {temCaso ? 'Voltar ao caso' : 'Ocorrências'}
    </Link>
  );
  if (error) {
    return <>{voltar}<Vazio titulo={error instanceof ErroApi && error.status === 404 ? 'Evento não encontrado' : 'Não foi possível carregar o evento'}>{mensagemErro(error)}</Vazio></>;
  }
  if (isPending) return <>{voltar}<LinhasCarregando linhas={8} /></>;

  const latencia = (new Date(e.receivedAt).getTime() - new Date(e.capturedAt).getTime()) / 1000;
  return (
    <>
      {voltar}
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-3 titulo text-[1.75rem] leading-tight">
            <TipoEvento tipo={e.eventType} className="[&_svg]:size-6" />
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-texto-secundario">
            <Instante iso={e.capturedAt} comData />
            {e.zone && <span><span className="dado">{e.zone.id}</span> {e.zone.name}</span>}
            <span className="dado">evento {idCurto(e.eventId)}</span>
            {e.simulado && <SeloOrigem />}
          </p>
        </div>
        {tratar && !e.incidentId && e.eventType !== 'EVENT_RESOLVED' && (
          <Button onClick={() => setAbrindo(true)}>Abrir incidente com este evento</Button>
        )}
      </header>

      <div className="grid gap-6 min-[1200px]:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="space-y-6">
          <Painel titulo="Observação" id="observacao">
            <dl className="divide-y divide-linha">
              <Linha rotulo="Capacete"><EstadoEpi estado={e.ppe.helmet} /></Linha>
              <Linha rotulo="Colete"><EstadoEpi estado={e.ppe.vest} /></Linha>
              <Linha rotulo="Posição no piso">{e.position ? <Coordenada x={e.position.x} z={e.position.z} /> : 'Sem posição'}</Linha>
              <Linha rotulo="Zona">{e.zone ? <>{e.zone.name} <span className="dado text-texto-secundario">· {e.zone.id} · versão {e.zone.version} · severidade {ROTULO_SEVERIDADE[e.zone.severity].toLowerCase()}</span></> : 'Fora das zonas cadastradas'}</Linha>
              <Linha rotulo="Capturado em"><span className="dado">{dataHora(e.capturedAt)}</span> <span className="dado text-texto-secundario">· {utc(e.capturedAt)}</span></Linha>
              <Linha rotulo="Recebido pelo servidor">
                <span className="dado">{dataHora(e.receivedAt)}</span>{' '}
                <span className="text-texto-secundario">· {latencia < 1 ? 'em menos de 1 s' : `${numero(latencia, latencia < 10 ? 1 : 0)} s depois da captura`}{latencia > 60 && ', guardado na Outbox enquanto a rede estava fora'}</span>
              </Linha>
              <Linha rotulo="Confiança do modelo"><span className="dado">pessoa {confianca(e.confidence.person)} · capacete {confianca(e.confidence.helmet)} · colete {confianca(e.confidence.vest)}</span></Linha>
              <Linha rotulo="Rastro temporário">{e.trackRef ? <span className="dado">{e.trackRef}</span> : '—'} <span className="text-texto-secundario">· identificador de sessão, não identifica a pessoa</span></Linha>
              <Linha rotulo="Versões"><span className="dado">modelo {e.modelVersion ?? '—'} · homografia {e.homographyVersion ?? '—'} · placa {e.deviceId}</span></Linha>
            </dl>
          </Painel>

          <Painel titulo="Cadeia do evento" id="cadeia">
            {e.relacionados.length === 0 ? (
              <p className="p-4 text-sm text-texto-secundario">{e.eventType === 'EVENT_RESOLVED' ? 'O evento de origem ainda não chegou ao servidor.' : 'Ainda sem encerramento registrado pela placa.'}</p>
            ) : (
              <ol className="divide-y divide-linha">
                {e.relacionados.map((r) => (
                  <li key={r.eventId}>
                    <Link to={`/app/ocorrencias/${r.eventId}/registro`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm hover:bg-elevada">
                      <TipoEvento tipo={r.eventType} />
                      <Instante iso={r.capturedAt} />
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </Painel>
        </div>

        <div className="space-y-6">
          <Painel titulo="Onde" id="onde">
            <div className="flex justify-center p-4">
              {planta ? (
                <PlantaEvento planta={planta} ponto={e.position} zonaId={e.zone?.id}
                  rotulo={`Planta do piso com o ponto do evento${e.position ? ` em x ${numero(e.position.x, 2)} m, z ${numero(e.position.z, 2)} m` : ''}${e.zone ? `, na zona ${e.zone.name}` : ''}.`} />
              ) : <LinhasCarregando linhas={4} />}
            </div>
          </Painel>

          <Painel titulo="Tratativa" id="tratativa">
            <div className="p-4 text-sm">
              {e.incidentId ? (
                <Link to={`/app/tratativas/${e.incidentId}`} className="inline-flex items-center gap-1.5 underline decoration-borda-controle underline-offset-4 hover:decoration-texto">
                  <Link2 aria-hidden className="size-4" strokeWidth={1.5} /> Ver o incidente vinculado
                </Link>
              ) : (
                <p className="text-texto-secundario">{tratar ? 'Sem incidente. Abra um incidente para registrar responsável, prazo e ações.' : 'Sem incidente vinculado.'}</p>
              )}
            </div>
          </Painel>

          {tratar ? (
            <>
              <PainelRevisao id={e.eventId} atual={e.review} />
              <PainelEvidencia id={e.eventId} temEvidencia={e.temEvidencia} />
            </>
          ) : (
            <Painel titulo="Evidência" id="evidencia">
              <p className="flex items-start gap-2 p-4 text-sm text-texto-secundario">
                <LockKeyhole aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.5} /> Evidências são restritas a técnicos de segurança do trabalho e à administração.
              </p>
            </Painel>
          )}
        </div>
      </div>
      {tratar && <AbrirIncidente eventos={[e]} aberto={abrindo} aoFechar={() => setAbrindo(false)} />}
    </>
  );
}
