import { cn } from 'cn';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router';
import { mensagemErro } from '@/api/cliente.ts';
import { useSessao, useVisaoGeral } from '@/api/consultas.ts';
import { numero, pct } from '@/lib/formato.ts';
import { Aviso, CabecalhoPagina, EstadoEpi, Instante, LinhasCarregando, Painel, TipoEvento, Vazio } from '@/ui/marcas.tsx';
import { DispositivoLinha, Medida } from './componentes.tsx';
import { podeTratar } from './permissoes.ts';

export function VisaoGeral() {
  const { data: v, isPending, error } = useVisaoGeral();
  const { data: usuario } = useSessao();

  if (error) return <Aviso tom="erro">{mensagemErro(error)}</Aviso>;

  const ind = v?.indicadores;
  const c = ind?.conformidade;
  return (
    <>
      <CabecalhoPagina titulo="Visão geral" descricao="Estado da placa, o que acabou de ser observado e as medidas das últimas 24 horas." />

      <Painel titulo="Dispositivos" id="dispositivos" className="mb-6">
        {isPending ? <LinhasCarregando linhas={1} /> : v!.dispositivos.length === 0 ? (
          <Vazio titulo="Nenhum dispositivo cadastrado">Cadastre a placa no seed ou ligue o simulador com <code className="dado">npm run sim</code>.</Vazio>
        ) : (
          <div className="divide-y divide-linha">{v!.dispositivos.map((d) => <DispositivoLinha key={d.id} d={d} />)}</div>
        )}
      </Painel>

      <div className="grid gap-6 min-[1200px]:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Painel
          titulo="Ocorrências recentes"
          id="recentes"
          acoes={<Link to="/app/eventos" className="inline-flex items-center gap-1 text-[0.8125rem] text-texto-secundario hover:text-texto">Linha do tempo <ArrowRight aria-hidden className="size-3.5" /></Link>}
        >
          {isPending ? <LinhasCarregando /> : v!.recentes.length === 0 ? (
            <Vazio titulo="Nenhuma ocorrência recebida ainda">As ocorrências aparecem aqui assim que a placa as confirma com o servidor. Encerramentos ficam na linha do tempo.</Vazio>
          ) : (
            <ol aria-live="polite" aria-relevant="additions" className="divide-y divide-linha">
              {v!.recentes.map((e) => (
                <li key={e.eventId}>
                  <Link to={`/app/eventos/${e.eventId}`} className="grid grid-cols-[64px_minmax(0,1fr)] items-start gap-x-4 gap-y-1 px-4 py-2.5 text-sm transition-colors hover:bg-elevada min-[1400px]:grid-cols-[64px_minmax(0,1fr)_auto] min-[1400px]:items-center">
                    <Instante iso={e.capturedAt} className="pt-0.5 min-[1400px]:pt-0" />
                    <span className="min-w-0">
                      <TipoEvento tipo={e.eventType} className={cn('whitespace-nowrap', e.eventType === 'EVENT_RESOLVED' && 'text-texto-secundario')} />
                      {e.zone && <span className="block truncate text-[0.8125rem] text-texto-secundario"><span className="dado">{e.zone.id}</span> {e.zone.name}</span>}
                    </span>
                    <span className="col-start-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8125rem] min-[1400px]:col-start-3">
                      <EstadoEpi estado={e.ppe.helmet} epi="Capacete" curto comNome />
                      <EstadoEpi estado={e.ppe.vest} epi="Colete" curto comNome />
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </Painel>

        <div className="space-y-6">
          <Painel titulo="Últimas 24 horas" id="periodo" acoes={<Link to="/app/indicadores" className="inline-flex items-center gap-1 text-[0.8125rem] text-texto-secundario hover:text-texto">Indicadores <ArrowRight aria-hidden className="size-3.5" /></Link>}>
            {isPending || !ind || !c ? <LinhasCarregando linhas={4} /> : (
              <dl className="divide-y divide-linha">
                <Medida destaque rotulo="Conformidade observada (TC)" valor={pct(c.tc)}
                  base={c.amostras ? `${numero(c.amostras - c.indeterminadas)} amostras verificáveis` : 'Sem amostras no período'} />
                <Medida rotulo="Não foi possível verificar" valor={pct(c.taxaIndeterminacao)} base={`${numero(c.indeterminadas)} de ${numero(c.amostras)} amostras`} />
                <Medida rotulo="Ocorrências registradas" valor={numero(ind.ocorrencias)}
                  base={ind.ocorrenciasPorHora === null ? 'Sem horas de observação registradas' : `${numero(ind.ocorrenciasPorHora, 1)} por hora observada, em ${numero(ind.horasObservadas, 1)} h`} />
              </dl>
            )}
          </Painel>

          {podeTratar(usuario) && (
            <Painel titulo="Incidentes" id="incidentes">
              {isPending ? <LinhasCarregando linhas={2} /> : (
                <dl className="divide-y divide-linha">
                  <Medida para="/app/incidentes" rotulo="Abertos ou em tratativa" valor={numero(v!.incidentes.abertos)} />
                  <Medida para="/app/incidentes" rotulo="Com prazo vencido" valor={numero(v!.incidentes.atrasados)} />
                </dl>
              )}
            </Painel>
          )}

          <Painel titulo="Por zona" id="zonas">
            {isPending || !c ? <LinhasCarregando linhas={3} /> : (
              <table className="tabela">
                <caption className="sr-only">Ocorrências e conformidade por zona, últimas 24 horas</caption>
                <thead><tr><th>Zona</th><th className="direita">Ocorrências</th><th className="direita">TC</th></tr></thead>
                <tbody>
                  {c.porZona.map((z) => (
                    <tr key={z.zoneId}>
                      <td className="principal" data-rotulo="Zona"><span className="dado text-texto-secundario">{z.zoneId}</span> {z.nome}</td>
                      <td className="direita num" data-rotulo="Ocorrências">{numero(z.ocorrencias)}</td>
                      <td className="direita num" data-rotulo="TC">{pct(z.tc)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Painel>
        </div>
      </div>
    </>
  );
}
