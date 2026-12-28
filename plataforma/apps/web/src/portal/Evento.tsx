import { ROTULO_MOTIVO, rotuloDoTipo, type EventoDetalhe, type Evidencia, type MotivoRevisao } from '@sst/contracts';
import { LockKeyhole } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { toast } from 'sonner';
import { ErroApi, mensagemErro } from '@/api/cliente.ts';
import { useEvento, usePlanta, useRevisao, useSessao, useVerEvidencia } from '@/api/consultas.ts';
import { dataHora, idCurto, maiuscula, numero, utc } from '@/lib/formato.ts';
import { Button } from '@/ui/button.tsx';
import { Aviso, CabecalhoPagina, Coordenada, EstadoEpi, Falha, Instante, LinhasCarregando, Painel, TipoEvento, Vazio } from '@/ui/marcas.tsx';
import { AbrirIncidente } from './AbrirIncidente.tsx';
import { PlantaEvento } from './componentes.tsx';
import { Bloco, LINK } from './painel/base.tsx';
import { CAMPO } from './painel/Filtros.tsx';
import { podeTratar } from './permissoes.ts';

const MOTIVOS = Object.keys(ROTULO_MOTIVO) as MotivoRevisao[];

function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-4 px-3.5 py-[7px] min-[600px]:grid-cols-[180px_minmax(0,1fr)]">
      <dt className="text-texto-secundario">{rotulo}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

const confianca = (v: number | null) => (v === null ? 'sem dado' : numero(v, 2));

function BlocoEvidencia({ id, temEvidencia, simulado }: { id: string; temEvidencia: boolean; simulado: boolean }) {
  const ver = useVerEvidencia();
  const [evidencia, setEvidencia] = useState<Evidencia | null>(null);
  return (
    <Bloco id="evidencia" titulo="Evidência">
      <div className="flex flex-col items-start gap-2.5 p-3.5">
        <p className="text-texto-secundario">{simulado ? 'Sem foto (dados simulados).' : 'A foto fica na placa.'} O servidor guarda só o resumo SHA-256, para conferir que ela não foi trocada.</p>
        {!temEvidencia ? <p>Este registro não tem evidência.</p>
          : evidencia ? (
            <dl>
              <dt className="text-texto-secundario">SHA-256</dt>
              <dd className="dado mt-0.5 break-all">{evidencia.evidenceSha256}</dd>
            </dl>
          ) : (
            <>
              <Button variant="outline" size="sm" onClick={() => ver.mutate(id, { onSuccess: setEvidencia })} disabled={ver.isPending} aria-busy={ver.isPending}>
                <LockKeyhole aria-hidden strokeWidth={1.5} /> Ver evidência
              </Button>
              {ver.isError && <Aviso tom="erro">{mensagemErro(ver.error)}</Aviso>}
            </>
          )}
        <p className="text-[13px] text-texto-secundario">Cada consulta vai para a auditoria.</p>
      </div>
    </Bloco>
  );
}

function BlocoRevisao({ id, atual }: { id: string; atual: EventoDetalhe['review'] }) {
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
        toast.success('Marcado como detecção errada.');
      },
    });
  };
  return (
    <Bloco id="revisao" titulo="Detecção errada">
      {editando ? (
        <form onSubmit={enviar} className="flex flex-col gap-3 p-3.5">
          <label className="text-texto-secundario">Motivo
            <select required value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoRevisao)} className={CAMPO}>
              <option value="">Escolher</option>
              {MOTIVOS.map((m) => <option key={m} value={m}>{ROTULO_MOTIVO[m]}</option>)}
            </select>
          </label>
          <label className="text-texto-secundario">Observação (opcional)
            <textarea value={nota} onChange={(e) => setNota(e.target.value)} maxLength={500} rows={2} className={`${CAMPO} py-2`} />
          </label>
          <p className="text-[13px] text-texto-secundario">Marcar não muda o tempo em risco. Não escreva nome de pessoas.</p>
          {salvar.isError && <Aviso tom="erro">{mensagemErro(salvar.error)}</Aviso>}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={!motivo || salvar.isPending} aria-busy={salvar.isPending}>Salvar</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setEditando(false)}>Cancelar</Button>
          </div>
        </form>
      ) : atual ? (
        <div className="flex flex-col gap-2 p-3.5">
          <p><span className="font-semibold">{ROTULO_MOTIVO[atual.reason]}</span>{atual.note && <span className="text-texto-secundario">, {atual.note}</span>}</p>
          <p className="text-texto-secundario">Por {atual.reviewedBy}, em {dataHora(atual.createdAt)}.</p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={abrir}>Mudar</Button>
            <Button size="sm" variant="outline" onClick={() => remover.mutate(undefined, { onSuccess: () => toast.success('Marcação desfeita.'), onError: (e) => toast.error(mensagemErro(e)) })} disabled={remover.isPending}>Desfazer</Button>
          </div>
        </div>
      ) : (
        <div className="p-3.5"><Button size="sm" variant="outline" onClick={abrir}>Marcar detecção errada</Button></div>
      )}
    </Bloco>
  );
}

/** Tudo o que a placa mandou de um registro, mais o que as pessoas marcaram nele. */
export function Evento() {
  const { id = '' } = useParams();
  const { search } = useLocation();
  const { data: e, isPending, error, refetch } = useEvento(id);
  const { data: planta } = usePlanta();
  const { data: usuario } = useSessao();
  const [abrindo, setAbrindo] = useState(false);
  const tratar = podeTratar(usuario);

  // Só ocorrência tem caso; "sem verificação" e fim voltam para a lista.
  const temCaso = e?.eventType === 'PPE_MISSING' || e?.eventType === 'ZONE_INTRUSION';
  const voltar = <Link to={temCaso ? `/app/ocorrencias/${id}${search}` : '/app/ocorrencias/registros'} className={LINK}>{temCaso ? 'Voltar ao caso' : 'Voltar aos registros'}</Link>;
  if (error || isPending) {
    return (
      <div className="flex flex-col gap-3">
        <CabecalhoPagina titulo="Registro">{voltar}</CabecalhoPagina>
        <Painel>
          {!error ? <LinhasCarregando linhas={8} />
            : error instanceof ErroApi && error.status === 404 ? <Vazio titulo="Registro não encontrado." />
              : <Falha mensagem={mensagemErro(error)} tentar={() => void refetch()} />}
        </Painel>
      </div>
    );
  }

  const latencia = (new Date(e.receivedAt).getTime() - new Date(e.capturedAt).getTime()) / 1000;
  return (
    <div className="flex flex-col gap-3">
      <CabecalhoPagina titulo={`${maiuscula(rotuloDoTipo(e.eventType, e.ppe))}, ${e.zone?.name ?? 'fora das zonas'}`} descricao={<span className="num">{dataHora(e.capturedAt)}</span>}>
        {voltar}
        {tratar && !e.incidentId && e.eventType !== 'EVENT_RESOLVED' && <Button variant="outline" onClick={() => setAbrindo(true)}>Abrir tratativa</Button>}
      </CabecalhoPagina>

      <div className="grid items-start gap-3 min-[1100px]:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div className="flex min-w-0 flex-col gap-3">
          <Bloco id="observacao" titulo="O que a placa registrou">
            <dl className="num divide-y divide-linha">
              <Linha rotulo="Capacete"><EstadoEpi estado={e.ppe.helmet} /></Linha>
              <Linha rotulo="Colete"><EstadoEpi estado={e.ppe.vest} /></Linha>
              <Linha rotulo="Zona">{e.zone ? <>{e.zone.name}<span className="text-texto-secundario">, regra na versão {e.zone.version}</span></> : 'fora das zonas'}</Linha>
              <Linha rotulo="Posição no piso">{e.position ? <Coordenada x={e.position.x} z={e.position.z} /> : 'sem posição'}</Linha>
              <Linha rotulo="Registrado em">{dataHora(e.capturedAt)}<span className="text-texto-secundario">, {utc(e.capturedAt)}</span></Linha>
              <Linha rotulo="Chegou ao servidor em">
                {dataHora(e.receivedAt)}
                <span className="text-texto-secundario">, {latencia < 1 ? 'menos de 1 s' : `${numero(latencia, latencia < 10 ? 1 : 0)} s`} depois{latencia > 60 && ', porque esperou a rede'}</span>
              </Linha>
              <Linha rotulo="Confiança do modelo">pessoa {confianca(e.confidence.person)}, capacete {confianca(e.confidence.helmet)}, colete {confianca(e.confidence.vest)}</Linha>
              <Linha rotulo="Rastro">{e.trackRef ? <span className="dado">{e.trackRef}</span> : 'sem dado'}<span className="text-texto-secundario">, temporário, não identifica a pessoa</span></Linha>
              <Linha rotulo="Versões">modelo {e.modelVersion ?? 'sem dado'}, calibração {e.homographyVersion ?? 'sem dado'}, placa {e.deviceId}</Linha>
              <Linha rotulo="Código"><span className="dado">{idCurto(e.eventId)}</span></Linha>
            </dl>
          </Bloco>

          <Bloco id="cadeia" titulo="Começo e fim">
            {e.relacionados.length === 0 ? <Vazio titulo={e.eventType === 'EVENT_RESOLVED' ? 'O registro do começo ainda não chegou.' : 'Fim não registrado.'} /> : (
              <ol className="divide-y divide-linha">
                {e.relacionados.map((r) => (
                  <li key={r.eventId}>
                    <Link to={`/app/ocorrencias/${r.eventId}/registro`} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 px-3.5 py-[7px] hover:bg-elevada min-[900px]:min-h-9">
                      <TipoEvento tipo={r.eventType} ppe={r.ppe} />
                      <Instante iso={r.capturedAt} />
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </Bloco>
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <Bloco id="onde" titulo="Onde">
            <div className="flex justify-center p-3.5">
              {planta ? (
                <PlantaEvento planta={planta} ponto={e.position} zonaId={e.zone?.id}
                  rotulo={`Planta do piso${e.position ? ` com o ponto do registro, em x ${numero(e.position.x, 2)} m, z ${numero(e.position.z, 2)} m` : ', registro sem posição'}${e.zone ? `, na zona ${e.zone.name}` : ''}.`} />
              ) : <LinhasCarregando linhas={4} />}
            </div>
          </Bloco>
          {e.eventType !== 'EVENT_RESOLVED' && (
            <Bloco id="tratativa" titulo="Tratativa">
              <p className="p-3.5">
                {!e.incidentId ? <span className="text-texto-secundario">Sem tratativa.</span>
                  : tratar ? <Link to={`/app/tratativas/${e.incidentId}`} className={LINK}>Ver tratativa</Link> : 'Com tratativa.'}
              </p>
            </Bloco>
          )}
          {tratar ? (
            <>
              <BlocoRevisao id={e.eventId} atual={e.review} />
              <BlocoEvidencia id={e.eventId} temEvidencia={e.temEvidencia} simulado={e.simulado} />
            </>
          ) : (
            <Bloco id="evidencia" titulo="Evidência"><Vazio titulo="Só o técnico de segurança do trabalho e a administração veem evidências." /></Bloco>
          )}
        </div>
      </div>
      {tratar && <AbrirIncidente eventos={[e]} aberto={abrindo} aoFechar={() => setAbrindo(false)} />}
    </div>
  );
}
