import { ROTULO_TIPO, type Indicadores as TIndicadores } from '@sst/contracts';
import { useMemo, useState } from 'react';
import { mensagemErro } from '@/api/cliente.ts';
import { useIndicadores } from '@/api/consultas.ts';
import { curto, data, deCampoLocal, duracao, hora, numero, paraCampoLocal, pct } from '@/lib/formato.ts';
import { Grafico, type Cores } from '@/ui/Grafico.tsx';
import { Input } from '@/ui/input.tsx';
import { Label } from '@/ui/label.tsx';
import { Aviso, CabecalhoPagina, LinhasCarregando, Painel, SeloOrigem, TipoEvento } from '@/ui/marcas.tsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/ui/select.tsx';

const PERIODOS = { '24h': ['Últimas 24 horas', 24], '7d': ['Últimos 7 dias', 168], '30d': ['Últimos 30 dias', 720] } as const;
type Chave = keyof typeof PERIODOS | 'personalizado';

function Serie({ ind }: { ind: TIndicadores }) {
  const opcao = useMemo(() => (cor: Cores) => {
    const rotulos = ind.serie.map((s) => (ind.granularidade === 'hora' ? hora(s.inicio).slice(0, 5) : data(s.inicio).slice(0, 5)));
    return {
      xAxis: { type: 'category', data: rotulos, axisLine: { lineStyle: { color: cor.linha } }, axisTick: { show: false }, axisLabel: { color: cor['texto-secundario'], fontFamily: 'IBM Plex Mono', fontSize: 11 } },
      yAxis: [
        { type: 'value', minInterval: 1, splitLine: { lineStyle: { color: cor.linha } }, axisLabel: { color: cor['texto-secundario'], fontSize: 11 } },
        { type: 'value', min: 0, max: 1, splitLine: { show: false }, axisLabel: { color: cor['texto-secundario'], fontSize: 11, formatter: (v: number) => `${Math.round(v * 100)}%` } },
      ],
      series: [
        { name: 'Ocorrências registradas', type: 'bar', data: ind.serie.map((s) => s.ocorrencias), itemStyle: { color: cor.barra }, barMaxWidth: 14 },
        { name: 'Conformidade observada (TC)', type: 'line', yAxisIndex: 1, data: ind.serie.map((s) => s.tc), connectNulls: false, showSymbol: false, lineStyle: { color: cor.texto, width: 1.5 }, itemStyle: { color: cor.texto } },
      ],
      tooltip: {
        valueFormatter: (v: number | null) => (v === null || v === undefined ? 'sem base' : v <= 1 && !Number.isInteger(v) ? pct(v) : numero(v)),
      },
    };
  }, [ind]);
  if (!ind.serie.length) return <p className="p-4 text-sm text-texto-secundario">Sem ocorrências nem amostras no período.</p>;
  return (
    <div className="p-4">
      <Grafico opcao={opcao} rotulo={`Ocorrências registradas e conformidade observada por ${ind.granularidade}, de ${curto(ind.periodo.de)} a ${curto(ind.periodo.ate)}.`} />
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-texto-secundario hover:text-texto">Ver os dados do gráfico em tabela</summary>
        <div className="mt-2 max-h-72 overflow-y-auto">
          <table className="tabela">
            <thead><tr><th>Início</th><th className="direita">Ocorrências</th><th className="direita">TC</th></tr></thead>
            <tbody>{ind.serie.map((s) => <tr key={s.inicio}><td className="dado" data-rotulo="Início">{curto(s.inicio)}</td><td className="direita num" data-rotulo="Ocorrências">{numero(s.ocorrencias)}</td><td className="direita num" data-rotulo="TC">{pct(s.tc)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/** Uma medida por linha: nome, valor, base e a fórmula. Nada de número sem origem. */
function LinhaMedida({ nome, valor, base, formula }: { nome: string; valor: string; base: string; formula?: string }) {
  return (
    <tr>
      <td className="principal" data-rotulo="Indicador">{nome}</td>
      <td className="direita num text-[1rem] font-medium text-texto" data-rotulo="Valor">{valor}</td>
      <td className="text-[0.8125rem] text-texto-secundario" data-rotulo="Base">{base}{formula && <span className="dado block text-texto-secundario">{formula}</span>}</td>
    </tr>
  );
}

export function Indicadores() {
  const [chave, setChave] = useState<Chave>('24h');
  const [faixa, setFaixa] = useState(() => ({ de: new Date(Date.now() - 86_400_000).toISOString(), ate: new Date().toISOString() }));
  const escolher = (v: string) => {
    setChave(v as Chave);
    if (v !== 'personalizado') {
      const ate = new Date();
      setFaixa({ de: new Date(ate.getTime() - PERIODOS[v as keyof typeof PERIODOS][1] * 3_600_000).toISOString(), ate: ate.toISOString() });
    }
  };
  const { data: ind, isPending, error, isFetching } = useIndicadores(faixa.de, faixa.ate);
  const c = ind?.conformidade;

  return (
    <>
      <CabecalhoPagina
        titulo="Análise"
        descricao="Medidas do período sobre eventos observados e amostras de conformidade. Nenhuma delas mede acidentes evitados."
      >
        {ind?.simulado && <SeloOrigem />}
      </CabecalhoPagina>

      <div className="mb-6 flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="ind-periodo" className="text-xs text-texto-secundario">Período</Label>
          <Select value={chave} onValueChange={escolher}>
            <SelectTrigger id="ind-periodo" size="sm" className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(PERIODOS).map(([k, [r]]) => <SelectItem key={k} value={k}>{r}</SelectItem>)}
              <SelectItem value="personalizado">Intervalo definido</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {chave === 'personalizado' && (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="ind-de" className="text-xs text-texto-secundario">De</Label>
              <Input id="ind-de" type="datetime-local" className="h-8 w-auto" value={paraCampoLocal(faixa.de)} onChange={(e) => e.target.value && setFaixa((f) => ({ ...f, de: deCampoLocal(e.target.value)! }))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ind-ate" className="text-xs text-texto-secundario">Até</Label>
              <Input id="ind-ate" type="datetime-local" className="h-8 w-auto" value={paraCampoLocal(faixa.ate)} onChange={(e) => e.target.value && setFaixa((f) => ({ ...f, ate: deCampoLocal(e.target.value)! }))} />
            </div>
          </>
        )}
        {ind && <p className="pb-1.5 text-xs text-texto-secundario" aria-live="polite">{isFetching ? 'Atualizando…' : <>De <span className="dado">{curto(ind.periodo.de)}</span> a <span className="dado">{curto(ind.periodo.ate)}</span></>}</p>}
      </div>

      {error ? <Aviso tom="erro">{mensagemErro(error)}</Aviso> : isPending || !ind || !c ? <LinhasCarregando linhas={8} /> : (
        <div className="space-y-6">
          <Painel titulo="Medidas do período" id="medidas">
            <div className="overflow-x-auto">
              <table className="tabela">
                <caption className="sr-only">Medidas do período, com a base de cada uma</caption>
                <thead><tr><th>Indicador</th><th className="direita">Valor</th><th>Base</th></tr></thead>
                <tbody>
                  <LinhaMedida nome="Taxa de conformidade observada (TC)" valor={pct(c.tc)}
                    base={`${numero(c.conformes)} conformes em ${numero(c.amostras - c.indeterminadas)} amostras verificáveis`} formula="TC = conformes / (amostras − indeterminadas)" />
                  <LinhaMedida nome="Taxa de indeterminação" valor={pct(c.taxaIndeterminacao)}
                    base={`${numero(c.indeterminadas)} de ${numero(c.amostras)} amostras em que não foi possível verificar o EPI`} formula="indeterminadas / amostras" />
                  <LinhaMedida nome="Ocorrências registradas" valor={numero(ind.ocorrencias)} base="EPI exigido não detectado, entrada em zona de risco e verificação impossível. Encerramentos não contam." />
                  <LinhaMedida nome="Ocorrências por hora observada" valor={ind.ocorrenciasPorHora === null ? '—' : numero(ind.ocorrenciasPorHora, 2)}
                    base={`${numero(ind.horasObservadas, 1)} h com observação registrada`} formula="ocorrências / horas observadas" />
                  <LinhaMedida nome="Tempo até abrir incidente (mediana)" valor={duracao(ind.resposta.medianaAberturaMin)}
                    base={`${numero(ind.resposta.incidentes)} incidentes abertos no período, contando da captura do primeiro evento`} />
                  <LinhaMedida nome="Tempo até encerrar incidente (mediana)" valor={duracao(ind.resposta.medianaEncerramentoMin)}
                    base={`${numero(ind.resposta.encerrados)} incidentes encerrados`} />
                </tbody>
              </table>
            </div>
          </Painel>

          <Painel titulo={`Ocorrências e conformidade por ${ind.granularidade}`} id="serie"><Serie ind={ind} /></Painel>

          <div className="grid gap-6 min-[1200px]:grid-cols-2">
            <Painel titulo="Distribuição percentual por tipo de ocorrência registrada" id="distribuicao">
              {ind.ocorrencias === 0 ? <p className="p-4 text-sm text-texto-secundario">Sem ocorrências no período.</p> : (
                <ul className="space-y-4 p-4">
                  {ind.distribuicao.map((d) => (
                    <li key={d.tipo}>
                      <div className="mb-1.5 flex items-baseline justify-between gap-4 text-sm">
                        <TipoEvento tipo={d.tipo} />
                        <span className="num text-texto">{pct(d.pct)} <span className="text-texto-secundario">· {numero(d.n)}</span></span>
                      </div>
                      <div className="h-1.5 rounded-[1px] bg-linha" aria-hidden>
                        <div className="h-full rounded-[1px] bg-texto-secundario" style={{ width: `${(d.pct ?? 0) * 100}%` }} />
                      </div>
                      <span className="sr-only">{ROTULO_TIPO[d.tipo]}: {pct(d.pct)} das ocorrências</span>
                    </li>
                  ))}
                </ul>
              )}
            </Painel>

            <Painel titulo="Por zona" id="por-zona">
              <div className="overflow-x-auto">
                <table className="tabela">
                  <caption className="sr-only">Indicadores por zona</caption>
                  <thead><tr><th>Zona</th><th className="direita">Ocorrências</th><th className="direita">Amostras</th><th className="direita">Indeterminadas</th><th className="direita">TC</th></tr></thead>
                  <tbody>
                    {c.porZona.map((z) => (
                      <tr key={z.zoneId}>
                        <td className="principal" data-rotulo="Zona"><span className="dado text-texto-secundario">{z.zoneId}</span> {z.nome}</td>
                        <td className="direita num" data-rotulo="Ocorrências">{numero(z.ocorrencias)}</td>
                        <td className="direita num" data-rotulo="Amostras">{numero(z.amostras)}</td>
                        <td className="direita num" data-rotulo="Indeterminadas">{numero(z.indeterminadas)}</td>
                        <td className="direita num" data-rotulo="TC">{pct(z.tc)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Painel>
          </div>

          <p className="max-w-[75ch] text-xs text-texto-secundario">
            Uma amostra por rastro, por zona, por segundo, só em zonas com EPI exigido. Conforme: todos os EPIs exigidos presentes. Indeterminada: nenhum EPI não detectado e algum que não pôde ser verificado; fica fora do denominador da TC. Os eventos não carregam identidade de pessoas.
          </p>
        </div>
      )}
    </>
  );
}
