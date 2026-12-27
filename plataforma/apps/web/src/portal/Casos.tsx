import { FiltroCasos, type CasoResumo } from '@sst/contracts';
import { Link } from 'react-router';
import { mensagemErro } from '@/api/cliente.ts';
import { useCasos, usePlanta } from '@/api/consultas.ts';
import { diaMes, numero } from '@/lib/formato.ts';
import { LinhasCarregando } from '@/ui/marcas.tsx';
import { Bloco, LINK } from './painel/base.tsx';
import { ListaDeCasos, SITUACAO_CASO } from './painel/Casos.tsx';
import { Filtros, Seletor, useFiltro } from './painel/Filtros.tsx';

/** Todos os casos do período, sem o limite de linhas do Painel. */
export function Casos() {
  const [busca, definir] = useFiltro();
  const f = FiltroCasos.pick({ periodo: true, turno: true, zona: true, situacao: true }).safeParse(Object.fromEntries(busca)).data ?? {};
  const periodo = f.periodo ?? 'hoje';
  const { data: planta } = usePlanta();
  const { data: l, error, refetch, isPlaceholderData } = useCasos({ periodo, turno: f.turno, zona: f.zona, situacao: f.situacao });
  const filtros = new URLSearchParams(busca);
  filtros.delete('situacao');
  return (
    <div className="flex flex-col gap-3">
      <h1 className="sr-only">Casos</h1>
      <Filtros periodo={periodo} turno={f.turno} zona={f.zona} definir={definir} ativos={[f.turno, f.zona, f.situacao].filter(Boolean).length}
        periodos={[['hoje', `Hoje, ${diaMes(new Date().toISOString())}`], ['ontem', 'Ontem'], ['7d', '7 dias'], ['30d', '30 dias']]}
        depois={<Seletor id="fsit" rotulo="Situação" valor={f.situacao ?? ''} aoMudar={(v) => definir('situacao', v)} opcoes={[['', 'Todas'], ...Object.entries(SITUACAO_CASO).map(([v, r]) => [v, r.charAt(0).toUpperCase() + r.slice(1)] as [string, string])]} />} />
      <Bloco id="casos" titulo="Casos" acoes={<>
        {l && <span className="text-texto-secundario">{numero(l.itens.length)}{l.itens.length < l.total && !f.situacao ? ` de ${numero(l.total)}` : ''}</span>}
        <Link to="/app/ocorrencias" className={LINK}>Ver por registro</Link>
      </>}>
        {error ? <p role="alert" className="flex flex-wrap items-center gap-x-3 px-3.5 py-3 text-risco-texto">{mensagemErro(error)} <button type="button" className={LINK} onClick={() => void refetch()}>Tentar de novo</button></p>
          : !l ? <LinhasCarregando linhas={10} />
          : l.itens.length === 0 ? <p className="px-3.5 py-3 text-texto-secundario">{f.situacao === 'REVISAR' && l.total ? 'Nenhum caso para revisar.' : 'Nenhum caso no período.'}</p>
          : (
            <div aria-busy={isPlaceholderData} className={isPlaceholderData ? 'opacity-60' : undefined}>
              <ListaDeCasos casos={l.itens} planta={planta} comDia={periodo === '7d' || periodo === '30d'} filtros={filtros.size ? `?${filtros}` : ''} {...(!f.situacao && { situacao: (c: CasoResumo) => SITUACAO_CASO[c.situacao] })} />
            </div>
          )}
      </Bloco>
    </div>
  );
}
