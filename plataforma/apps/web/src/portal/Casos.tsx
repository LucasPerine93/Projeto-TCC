import { FiltroCasos, type CasoResumo } from '@sst/contracts';
import { Link, Navigate } from 'react-router';
import { mensagemErro } from '@/api/cliente.ts';
import { useCasos, usePlanta } from '@/api/consultas.ts';
import { diaMes, maiuscula, numero } from '@/lib/formato.ts';
import { CabecalhoPagina, LinhasCarregando } from '@/ui/marcas.tsx';
import { Bloco, LINK } from './painel/base.tsx';
import { ListaDeCasos, SITUACAO_CASO } from './painel/Casos.tsx';
import { Filtros, Seletor, useFiltro } from './painel/Filtros.tsx';

/** Filtros que só a lista de registros tem. Este endereço era dela: um link guardado com eles abre a lista de registros. */
const daListaDeRegistros = (b: URLSearchParams) =>
  ['tipo', 'estado', 'dispositivo', 'incidente', 'de', 'ate'].some((k) => b.has(k)) || ['1h', '24h', 'personalizado'].includes(b.get('periodo') ?? '');

/** Ocorrências: os casos do período, com o que falta revisar primeiro. */
export function Casos() {
  const [busca, definir] = useFiltro();
  if (daListaDeRegistros(busca)) return <Navigate to={`/app/ocorrencias/registros?${busca}`} replace />;
  return <Lista busca={busca} definir={definir} />;
}

function Lista({ busca, definir }: { busca: URLSearchParams; definir: (k: string, v: string) => void }) {
  const f = FiltroCasos.pick({ periodo: true, turno: true, zona: true, situacao: true }).safeParse(Object.fromEntries(busca)).data ?? {};
  const periodo = f.periodo ?? 'hoje';
  const { data: planta } = usePlanta();
  const { data: l, error, refetch, isPlaceholderData } = useCasos({ periodo, turno: f.turno, zona: f.zona, situacao: f.situacao });
  const filtros = new URLSearchParams(busca);
  filtros.delete('situacao');
  const situacoes = Object.entries(SITUACAO_CASO).map(([v, r]) => [v, maiuscula(r)] as [string, string]);
  const paraRevisar = l?.itens.filter((c) => c.situacao === 'REVISAR') ?? [];
  const resolvidos = l?.itens.filter((c) => c.situacao !== 'REVISAR') ?? [];
  const lista = (casos: CasoResumo[], comSituacao: boolean, semNota = false) => (
    <div aria-busy={isPlaceholderData} className={isPlaceholderData ? 'opacity-60' : undefined}>
      <ListaDeCasos casos={casos} planta={planta} comDia={periodo === '7d' || periodo === '30d'} filtros={filtros.size ? `?${filtros}` : ''} semNota={semNota} {...(comSituacao && { situacao: (c: CasoResumo) => SITUACAO_CASO[c.situacao] })} />
    </div>
  );
  const quantos = (n: number, de: number) => <span className="text-texto-secundario">{numero(n)}{n < de ? ` de ${numero(de)}` : ''}</span>;
  const nada = (texto: string) => <p className="px-3.5 py-3 text-texto-secundario">{texto}</p>;
  return (
    <div className="flex flex-col gap-3">
      <CabecalhoPagina titulo="Ocorrências"><Link to="/app/ocorrencias/registros" className={LINK}>Ver por registro</Link></CabecalhoPagina>
      <Filtros periodo={periodo} turno={f.turno} zona={f.zona} definir={definir} ativos={[f.turno, f.zona, f.situacao].filter(Boolean).length}
        periodos={[['hoje', `Hoje, ${diaMes(new Date().toISOString())}`], ['ontem', 'Ontem'], ['7d', '7 dias'], ['30d', '30 dias']]}
        depois={<Seletor id="fsit" rotulo="Situação" valor={f.situacao ?? ''} aoMudar={(v) => definir('situacao', v)} opcoes={[['', 'Todas'], ...situacoes]} />} />
      {error || !l || !l.total ? (
        <Bloco id="casos" titulo="Casos">
          {error ? <p role="alert" className="flex flex-wrap items-center gap-x-3 px-3.5 py-3 text-risco-texto">{mensagemErro(error)} <button type="button" className={LINK} onClick={() => void refetch()}>Tentar de novo</button></p>
            : !l ? <LinhasCarregando linhas={10} /> : nada('Nenhum caso no período.')}
        </Bloco>
      ) : f.situacao && f.situacao !== 'REVISAR' ? (
        <Bloco id="casos" titulo={maiuscula(SITUACAO_CASO[f.situacao])} acoes={quantos(l.itens.length, l.itens.length)}>
          {l.itens.length ? lista(l.itens, false) : nada('Nenhum caso nesta situação.')}
        </Bloco>
      ) : (
        <>
          <Bloco id="casos" titulo="Para revisar" acoes={quantos(paraRevisar.length, l.paraRevisar)}>
            {paraRevisar.length ? lista(paraRevisar, false, resolvidos.length > 0) : nada('Nenhum caso para revisar.')}
          </Bloco>
          {!f.situacao && l.total > l.paraRevisar && (
            <Bloco id="resolvidos" titulo="Já resolvidos" acoes={quantos(resolvidos.length, l.total - l.paraRevisar)}>
              {resolvidos.length ? lista(resolvidos, true) : nada('Filtre pela situação para ver estes casos.')}
            </Bloco>
          )}
        </>
      )}
    </div>
  );
}
