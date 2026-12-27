import { FiltroCasos, type CasoDetalhe, type CasoJaResolvido, type CasoResumo, type PedidoResolverCaso, type Planta } from '@sst/contracts';
import { cn } from 'cn';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { ErroApi, mensagemErro } from '@/api/cliente.ts';
import { useCaso, useCasos, useDesfazer, usePlanta, useResolverCaso, useSessao } from '@/api/consultas.ts';
import { curto, diaMes, horaMin, maiuscula, numero } from '@/lib/formato.ts';
import { LinhasCarregando } from '@/ui/marcas.tsx';
import { QuadroReconstituido } from '@/ui/QuadroReconstituido.tsx';
import { Bloco, LINK } from '../painel/base.tsx';
import { enderecoDoCaso, quantosRegistros, SITUACAO_CASO, TIPO_CASO } from '../painel/Casos.tsx';
import { CONTROLE } from '../painel/Filtros.tsx';
import { podeTratar } from '../permissoes.ts';
import { HistoricoDaZona } from './Historico.tsx';
import { Registros } from './Registros.tsx';
import { Resolver } from './Resolver.tsx';

const nome = (c: CasoResumo) => `${c.zone?.name ?? 'Fora das zonas'}, ${horaMin(c.inicio)}`;
const FEITO = { TRATATIVA: 'Tratativa aberta', REGISTRO: 'Caso só registrado', DETECCAO_ERRADA: 'Marcado como detecção errada' } as const;

type Aviso = { texto: string; erro?: boolean; resolucaoId?: string; incidentId?: string | null; endereco?: string };

/** "Só o que está gravado": quem chega em segundo sabe quem resolveu, quando e que o seu pedido não valeu. */
function textoDoErro(e: unknown) {
  const d = e instanceof ErroApi && e.codigo === 'CASE_ALREADY_RESOLVED' ? (e.detalhe as CasoJaResolvido | undefined) : undefined;
  if (!d) return mensagemErro(e);
  return d.por && d.em ? `${d.por} já resolveu este caso em ${curto(d.em)} (${SITUACAO_CASO[d.situacao]}). Nada foi gravado.` : 'Este caso já tem tratativa. Nada foi gravado.';
}

export function Caso() {
  const { id = '' } = useParams();
  const [busca] = useSearchParams();
  const navegar = useNavigate();
  const filtros = busca.size ? `?${busca}` : '';
  const f = FiltroCasos.pick({ periodo: true, turno: true, zona: true }).safeParse(Object.fromEntries(busca)).data ?? {};
  const { data: usuario } = useSessao();
  const { data: planta } = usePlanta();
  const { data: l } = useCasos({ periodo: f.periodo ?? 'hoje', turno: f.turno, zona: f.zona, situacao: 'REVISAR' });
  const { data: c, error, refetch } = useCaso(id);
  const resolver = useResolverCaso();
  const desfazer = useDesfazer();
  // Mora fora do caso: a barra com "Desfazer" continua na tela quando o próximo caso abre.
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const focar = useRef(false);

  // Registro que não é ocorrência (sem verificação, encerramento) não tem caso: abre os dados dele.
  if (error instanceof ErroApi && error.status === 404) return <Navigate to={`/app/ocorrencias/${id}/registro${filtros}`} replace />;

  const itens = l?.itens ?? [];
  // A lista pode ter mudado de primeiro registro; por isso vale qualquer registro do caso.
  const doCaso = new Set(c ? c.registrosLista.map((r) => r.eventId) : [id]);
  const posicao = itens.findIndex((x) => doCaso.has(x.id) || doCaso.has(x.quadro.eventId));
  const comDia = f.periodo === '7d' || f.periodo === '30d';
  const [anterior, proximo] = [itens[posicao - 1], itens[posicao + 1]];
  const contagem = posicao >= 0 ? `${numero(posicao + 1)} de ${numero(itens.length)}` : numero(itens.length);
  const lista = new URLSearchParams(busca);
  lista.set('situacao', 'REVISAR');

  const aoResolver = (p: PedidoResolverCaso) => {
    if (!c) return;
    const seguinte = proximo ?? itens.find((_, i) => i !== posicao);
    const aqui = `/app/ocorrencias/${id}${filtros}`;
    resolver.mutate({ id, pedido: p }, {
      onSuccess: (r) => {
        setAviso({ texto: `${FEITO[p.desfecho]}: ${nome(c)}.${seguinte ? '' : ' Nenhum outro caso para revisar.'}`, resolucaoId: r.resolucaoId, incidentId: r.incidentId, endereco: aqui });
        focar.current = true;
        if (seguinte) void navegar(enderecoDoCaso(seguinte, filtros));
      },
      onError: (e) => setAviso({ texto: textoDoErro(e), erro: true }),
    });
  };
  const aoDesfazer = (resolucaoId: string, endereco: string, incidentId?: string | null) =>
    desfazer.mutate(resolucaoId, {
      onSuccess: () => {
        setAviso({ texto: 'Desfeito. O caso voltou para a lista.' });
        focar.current = true;
        void navegar(endereco);
      },
      onError: (e) => setAviso({ texto: mensagemErro(e), erro: true, incidentId: incidentId ?? null }),
    });

  return (
    <div className="flex flex-col gap-3">
      <div role="status" className={aviso ? 'flex flex-wrap items-center gap-x-5 gap-y-1 border border-borda-controle bg-superficie px-3.5 py-2.5' : 'sr-only'}>
        {aviso && (
          <>
            <span className={cn('mr-auto', aviso.erro && 'text-risco-texto')}>{aviso.texto}</span>
            {aviso.incidentId && <Link to={`/app/tratativas/${aviso.incidentId}`} className={LINK}>Ver tratativa</Link>}
            {aviso.resolucaoId && <button type="button" className={LINK} disabled={desfazer.isPending} onClick={() => aoDesfazer(aviso.resolucaoId!, aviso.endereco!, aviso.incidentId)}>Desfazer</button>}
            <button type="button" className={LINK} onClick={() => setAviso(null)}>Fechar</button>
          </>
        )}
      </div>

      <nav aria-label="Casos para revisar" className="flex items-center gap-2 min-[900px]:hidden">
        {([['Anterior', anterior], ['Próximo', proximo]] as const).map(([rotulo, x], i) => (
          <span key={rotulo} className={cn('flex', i && 'order-3')}>
            {x ? <Link to={enderecoDoCaso(x, filtros)} className={cn(CONTROLE, 'flex items-center px-3')}>{rotulo}</Link> : <span className={cn(CONTROLE, 'flex cursor-default items-center px-3 opacity-60')}>{rotulo}</span>}
          </span>
        ))}
        <Link to={`/app/ocorrencias/casos?${lista}`} className="order-2 flex min-h-11 flex-1 items-center justify-center underline">{posicao >= 0 ? `Caso ${contagem}` : 'Ver a lista'}</Link>
      </nav>

      <div className="flex flex-col gap-3 min-[900px]:flex-row min-[900px]:flex-wrap min-[900px]:items-start">
        <ListaParaRevisar itens={itens} carregando={!l} posicao={posicao} contagem={contagem} filtros={filtros} comDia={comDia} planta={planta} />
        {error ? (
          <p role="alert" className="flex min-w-0 flex-[6_1_520px] flex-wrap items-center gap-x-3 border border-linha bg-superficie px-3.5 py-3 text-risco-texto">
            {mensagemErro(error)} <button type="button" className={LINK} onClick={() => void refetch()}>Tentar de novo</button>
          </p>
        ) : !c ? <div className="min-w-0 flex-[6_1_520px] border border-linha bg-superficie"><LinhasCarregando linhas={12} /></div>
          : <CasoAberto key={id} c={c} id={id} planta={planta} filtros={filtros} focar={focar}
              resolucao={c.situacao === 'REVISAR'
                ? podeTratar(usuario) ? <Resolver c={c} enviando={resolver.isPending} aoResolver={aoResolver} /> : <p className="p-3.5 text-texto-secundario">Só o técnico de segurança do trabalho e a administração resolvem casos.</p>
                : <Resolvido c={c} trata={podeTratar(usuario)} enviando={desfazer.isPending} aoDesfazer={() => aoDesfazer(c.resolucao!.id, `/app/ocorrencias/${id}${filtros}`, c.incidentId)} />} />}
      </div>
    </div>
  );
}

function ListaParaRevisar({ itens, carregando, posicao, contagem, filtros, comDia, planta }: { itens: CasoResumo[]; carregando: boolean; posicao: number; contagem: string; filtros: string; comDia: boolean; planta: Planta | undefined }) {
  const caixa = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const [ol, li] = [caixa.current, caixa.current?.children[posicao] as HTMLElement | undefined];
    if (ol && li && (li.offsetTop < ol.scrollTop || li.offsetTop + li.offsetHeight > ol.scrollTop + ol.clientHeight)) ol.scrollTop = li.offsetTop - 60;
  }, [posicao]);
  return (
    <section aria-labelledby="lista-casos" className="hidden min-w-0 flex-[2_1_250px] border border-linha bg-superficie min-[900px]:block">
      <div className="flex justify-between border-b border-linha px-3 py-2.5">
        <h2 id="lista-casos" className="text-sm font-semibold">Para revisar</h2>
        <span className="num text-texto-secundario">{!carregando && contagem}</span>
      </div>
      {carregando ? <LinhasCarregando linhas={8} /> : itens.length === 0 ? <p className="px-3 py-3 text-texto-secundario">Nenhum caso para revisar.</p> : (
        <ol ref={caixa} className="relative max-h-[860px] divide-y divide-linha overflow-y-auto">
          {itens.map((x, i) => (
            <li key={x.id}>
              <Link to={enderecoDoCaso(x, filtros)} aria-current={i === posicao || undefined} className={cn('flex gap-2.5 px-3 py-2 -outline-offset-2 hover:bg-elevada', i === posicao && 'bg-elevada')}>
                <QuadroReconstituido planta={planta} quadro={x.quadro} perto className="w-[71px] shrink-0 self-start" />
                <span className="min-w-0">
                  <span className="block font-semibold">{x.zone?.name ?? 'Fora das zonas'}, {comDia && `${diaMes(x.inicio)} `}{horaMin(x.inicio)}</span>
                  <span className="block text-[13px] text-texto-secundario">{x.eventType === 'ZONE_INTRUSION' ? 'Zona de risco' : 'EPI faltando'}, {quantosRegistros(x.registros)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function CasoAberto({ c, id, planta, filtros, focar, resolucao }: { c: CasoDetalhe; id: string; planta: Planta | undefined; filtros: string; focar: RefObject<boolean>; resolucao: ReactNode }) {
  // Guarda o registro, não a posição: se um registro atrasado entrar no caso, a pessoa continua no mesmo.
  const [aberto, setAberto] = useState(id);
  const sel = Math.max(0, c.registrosLista.findIndex((r) => r.eventId === aberto));
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!focar.current) return;
    focar.current = false;
    titulo.current?.focus();
  }, [focar, c.situacao]);
  return (
    <>
      <section aria-labelledby="caso" className="min-w-0 border border-linha bg-superficie min-[900px]:flex-[6_1_520px]">
        <div className="flex flex-wrap items-baseline justify-between gap-1.5 px-3.5 py-3">
          <h1 id="caso" ref={titulo} tabIndex={-1} className="text-lg leading-snug font-semibold outline-none">{TIPO_CASO[c.eventType]}, {c.zone?.name ?? 'fora das zonas'}</h1>
          <span className="num text-texto-secundario">{diaMes(c.inicio)}, {horaMin(c.inicio)}{c.fim ? ` a ${horaMin(c.fim)}` : ', fim não registrado'}</span>
        </div>
        <Registros c={c} planta={planta} sel={sel} aoMudar={(i) => setAberto(c.registrosLista[i]!.eventId)} filtros={filtros} />
      </section>
      <div className="flex min-w-0 flex-col gap-3 min-[900px]:flex-[3_1_300px]">
        <Bloco id="resolver" titulo={c.situacao === 'REVISAR' ? 'Resolver' : 'Resolução'}>{resolucao}</Bloco>
        {c.zone && <HistoricoDaZona zona={c.zone} />}
      </div>
    </>
  );
}

function Resolvido({ c, trata, enviando, aoDesfazer }: { c: CasoDetalhe; trata: boolean; enviando: boolean; aoDesfazer: () => void }) {
  return (
    <div className="flex flex-col gap-2 p-3.5">
      <p className="font-semibold">{maiuscula(SITUACAO_CASO[c.situacao])}</p>
      <p className="text-texto-secundario">
        {c.resolucao ? `Por ${c.resolucao.por}, em ${curto(c.resolucao.em)}.` : c.incidentId ? 'A tratativa foi aberta pela lista de ocorrências.' : 'Cada registro foi marcado em separado.'}
        {c.situacao === 'DETECCAO_ERRADA' && ' A marcação não muda o tempo em risco.'}
      </p>
      {trata && (c.incidentId || c.resolucao) && (
        <p className="flex flex-wrap gap-x-5 text-[13px]">
          {c.incidentId && <Link to={`/app/tratativas/${c.incidentId}`} className={LINK}>Ver tratativa</Link>}
          {c.resolucao && <button type="button" className={LINK} disabled={enviando} onClick={aoDesfazer}>Desfazer</button>}
        </p>
      )}
    </div>
  );
}
