import { FiltroAnalise, turnoDaHora, type Analise as Dados, type MudancaDepoisDaAcao, type ParcelaRisco } from '@sst/contracts';
import { cn } from 'cn';
import { useState } from 'react';
import { Link } from 'react-router';
import { consulta, mensagemErro } from '@/api/cliente.ts';
import { useAnalise, useSessao } from '@/api/consultas.ts';
import { numero, tempo } from '@/lib/formato.ts';
import { LinhasCarregando } from '@/ui/marcas.tsx';
import { Bloco, BotaoTabela, LINK, ouSemDado, Variacao } from '../painel/base.tsx';
import { CONTROLE, Filtros, Seletor, useFiltro } from '../painel/Filtros.tsx';
import { Numero } from '../painel/Numeros.tsx';
import { diaCurto, GraficoDias, type MarcaDia } from '../painel/PorDia.tsx';
import { podeTratar } from '../permissoes.ts';

const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const PARCELA: Record<ParcelaRisco, string> = {
  withoutHelmet: 'Sem capacete', withoutVest: 'Sem colete', withoutBoth: 'Sem os dois', fullPpeInRiskZone: 'Com EPI, em zona de risco', unverifiedInRiskZone: 'Sem verificação, em zona de risco',
};
const parte = (v: number, total: number | null) => (!total ? '' : v > 0 && v / total < 0.005 ? 'menos de 1%' : `${numero(Math.round((v / total) * 100))}%`);
const pct = (v: number) => `${numero(Math.round(v * 100))}%`;

/** Como escrever um valor na medida escolhida. A média de ocorrências pode ter casa decimal. */
function escritor(medir: Dados['medir']) {
  const risco = medir === 'risco';
  return {
    risco,
    valor: (v: number) => (risco ? tempo(v) : `${numero(v)} ${v === 1 ? 'ocorrência' : 'ocorrências'}`),
    media: (v: number) => (risco ? tempo(v) : numero(v, 1)),
    /** Diferença pequena demais para virar seta. */
    diferenca: (v: number) => (risco ? (v < 60 ? '0' : tempo(v)) : v < 0.05 ? '0' : numero(v, 1)),
    curto: (v: number) => numero(risco ? Math.round(v / 60) : v),
    nome: risco ? 'Minutos em risco' : 'Ocorrências',
  };
}

function Numeros({ a, filtrada }: { a: Dados; filtrada: boolean }) {
  const e = escritor(a.medir);
  const maior = a.porZona[0];
  const sv = a.semVerificacao;
  return (
    <dl aria-label="Números do período" className="grid grid-cols-2 gap-px border border-linha bg-linha min-[900px]:grid-cols-5">
      <Numero rotulo={e.risco ? 'Tempo em risco' : 'Ocorrências'} valor={ouSemDado(a.total, e.risco ? tempo : (v) => numero(v))} className="max-[899px]:col-span-2">
        {a.media ? `média de ${e.media(a.media.valor)} por dia útil` : 'sem dia útil completo'}
      </Numero>
      <Numero rotulo="Dias acima da meta" valor={a.meta ? `${a.meta.acima} de ${a.meta.de}` : filtrada ? 'não se aplica' : 'sem meta'} nome={!a.meta}>
        {a.meta ? a.meta.atual ? <span className={cn(a.meta.acima > 0 && 'text-risco-texto')}>meta: até {tempo(a.meta.atual)}</span> : 'hoje sem meta'
          : filtrada && 'a meta é de tempo em risco, no dia inteiro e em todas as zonas'}
      </Numero>
      <Numero rotulo={e.risco ? 'Zona com mais tempo' : 'Zona com mais ocorrências'} valor={maior?.valor ? maior.nome : 'nenhuma'} nome>{!!maior?.valor && `${parte(maior.valor, a.total)} do total`}</Numero>
      <Numero rotulo={e.risco ? 'Horário com mais tempo' : 'Horário com mais ocorrências'} valor={a.faixa ? `${a.faixa.hora}h às ${a.faixa.hora + 2}h` : 'nenhum'}>{a.faixa && `${parte(a.faixa.valor, a.total)} do total`}</Numero>
      <Numero rotulo="Sem verificação" valor={ouSemDado(sv.valor, pct)}>{sv.piorZona && <span className={cn((sv.aviso || sv.piorZona.parcela >= sv.avisoAcimaDe) && 'text-parcial-texto')}>{sv.piorZona.nome}: {pct(sv.piorZona.parcela)}</span>}</Numero>
    </dl>
  );
}

function PorDia({ a }: { a: Dados }) {
  const [tabela, setTabela] = useState(false);
  const e = escritor(a.medir);
  // Fim de semana e feriado só aparecem quando têm valor: assim as barras somam o total e o gráfico não fica cheio de vazio.
  const dias = a.dias.filter((d) => d.util || !!d.valor);
  const acoes = [...(a.acoes ?? [])].reverse();
  const marcas = acoes.flatMap((x, i): (MarcaDia & { inteiro: string })[] => {
    const dia = dias.find((d) => d.dia >= x.dia)?.dia;
    return dia ? [{ n: i + 1, dia, texto: `${x.descricao}, ${diaCurto(x.dia)}`, inteiro: `${x.descricao}, ${diaCurto(x.dia)}${x.zona ? `, ${x.zona.name}` : ''}` }] : [];
  });
  // As médias são da zona da ação; só fazem sentido sobre a parte escura, que é a mesma zona.
  const comparada = a.acoes?.find((x) => !x.semComparacao && x.zona?.id === a.destaque?.id);
  const naTela = (de: string, ate: string) => [dias.find((d) => d.dia >= de)?.dia, dias.findLast((d) => d.dia <= ate)?.dia] as const;
  const medias = comparada ? ([['antes', comparada.antes], ['depois', comparada.depois]] as const).flatMap(([nome, l]) => {
    const [de, ate] = naTela(l.de!, l.ate!);
    return de && ate && de <= ate ? [{ de, ate, valor: l.media!, nome: `Média ${nome} de ${comparada.descricao}, em ${comparada.zona!.name}` }] : [];
  }) : [];
  const temMeta = dias.some((d) => d.meta !== null);
  const outras = a.porZona.length > 1;
  const chave = (cor: string, texto: string) => <span className="flex items-center gap-1.5 text-texto-secundario"><span aria-hidden className={cn('size-[11px]', cor)} />{texto}</span>;
  return (
    <Bloco id="a-dia" titulo={`${e.nome} por dia útil`} acoes={<>
      {a.destaque && chave('bg-barra', a.destaque.nome)}
      {outras && chave('bg-fraca', a.destaque ? 'outras zonas' : 'todas as zonas')}
      {medias.length > 0 && <span className="flex items-center gap-1.5 text-texto-secundario"><span aria-hidden className="h-[3px] w-4 bg-texto" />média antes e depois da ação</span>}
      {temMeta && <span className="flex items-center gap-1.5 text-texto-secundario"><span aria-hidden className="w-4 border-t-2 border-dashed border-risco" />meta</span>}
      <BotaoTabela aberta={tabela} aoMudar={setTabela} de={`${e.nome.toLowerCase()} por dia útil`} />
    </>}>
      {tabela ? (
        <div className="max-h-[420px] overflow-auto" tabIndex={0} role="region" aria-label={`${e.nome} por dia, em tabela`}>
          <table className="grade">
            <thead><tr><th scope="col">Dia</th><th scope="col" className="direita">Total</th>{a.destaque && outras && <th scope="col" className="direita">{a.destaque.nome}</th>}{temMeta && <th scope="col" className="direita">Meta</th>}{a.acoes && <th scope="col">Ação concluída</th>}</tr></thead>
            <tbody>{dias.map((d) => (
              <tr key={d.dia}>
                <td>{diaCurto(d.dia)}</td>
                <td className="direita">{ouSemDado(d.valor, e.risco ? tempo : (v) => numero(v))}{d.valor !== null && !d.completo && ', incompleto'}</td>
                {a.destaque && outras && <td className="direita">{ouSemDado(d.destaque, e.risco ? tempo : (v) => numero(v))}</td>}
                {temMeta && <td className="direita">{d.meta === null ? 'sem meta' : tempo(d.meta)}</td>}
                {a.acoes && <td>{marcas.filter((m) => m.dia === d.dia).map((m) => m.inteiro).join('; ')}</td>}
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : (
        <div className="px-3.5 pt-3 pb-2">
          <GraficoDias dias={dias.map((d) => ({ dia: d.dia, valor: d.valor, completo: d.completo, ...(a.destaque && { destaque: d.destaque ?? 0 }) }))} altura={240} eixo divisor={e.risco ? 60 : 1} escrever={e.valor}
            marcas={marcas} medias={medias} {...(temMeta && { metas: dias.map((d) => d.meta) })}
            rotulo={`${e.nome} por dia útil. Total: ${ouSemDado(a.total, e.valor)}.${marcas.map((m) => ` Ação concluída: ${m.inteiro}.`).join('')}${medias.map((m) => ` ${m.nome}: ${e.media(m.valor)} por dia.`).join('')} Os valores de cada dia estão em "Ver em tabela".`} />
          {marcas.length > 1 && <ol className="mt-1.5 text-[13px] text-texto-secundario">{marcas.map((m) => <li key={m.n}>{m.n}. {m.inteiro}</li>)}</ol>}
          {dias.some((d) => !d.completo) && <p className="mt-1.5 text-[13px] text-texto-secundario">Listrado: dia incompleto ou sem dado. Fica fora das médias.</p>}
        </div>
      )}
    </Bloco>
  );
}

function SemanaHora({ a, turno }: { a: Dados; turno: string | undefined }) {
  const e = escritor(a.medir);
  const valor = new Map(a.semanaHora.map((c) => [`${c.semana}-${c.hora}`, c.valor]));
  const maximo = Math.max(1, ...a.semanaHora.map((c) => c.valor ?? 0));
  // Fora dos turnos e no fim de semana, só o que teve valor: a tabela continua somando o total.
  const horas = Array.from({ length: 24 }, (_, h) => h).filter((h) => (turnoDaHora(h) !== 'fora' && (!turno || turnoDaHora(h) === turno)) || a.semanaHora.some((c) => c.hora === h && c.valor));
  const semanas = [1, 2, 3, 4, 5, 6, 0].filter((s) => (s > 0 && s < 6) || a.semanaHora.some((c) => c.semana === s && c.valor));
  const titulo = `Dia da semana e hora, ${e.risco ? 'minutos' : 'ocorrências'}`;
  return (
    <Bloco id="a-semana" titulo={titulo}>
      <div className="overflow-x-auto px-3.5 py-3" tabIndex={0} role="region" aria-label={titulo}>
        <table className="num w-full min-w-[440px] table-fixed border-separate border-spacing-[2px] text-center text-[13px]">
          <thead><tr><th scope="col" className="w-[34px]"><span className="sr-only">Dia</span></th>{horas.map((h) => <th key={h} scope="col" className="font-normal text-texto-secundario">{h}h</th>)}</tr></thead>
          <tbody>{semanas.map((s) => (
            <tr key={s}>
              <th scope="row" className="text-left font-normal text-texto-secundario">{SEMANA[s]}</th>
              {horas.map((h) => {
                const v = valor.get(`${s}-${h}`) ?? null;
                return (
                  <td key={h} className="relative h-8 bg-grafite p-0" title={`${SEMANA[s]}, ${h}h: ${ouSemDado(v, e.valor)}`}>
                    <span aria-hidden className="absolute inset-0 bg-risco" style={{ opacity: 0.5 * ((v ?? 0) / maximo) }} />
                    <span className="relative">{v === null ? <><span aria-hidden>·</span><span className="sr-only">sem dado</span></> : e.curto(v)}</span>
                  </td>
                );
              })}
            </tr>
          ))}</tbody>
        </table>
      </div>
    </Bloco>
  );
}

function EpiFaltando({ a }: { a: Dados }) {
  const e = escritor(a.medir);
  const maximo = Math.max(1, ...(a.epi ?? []).map((p) => p.valor));
  return (
    <Bloco id="a-epi" titulo="EPI faltando">
      {!a.epi ? <p className="px-3.5 py-3 text-texto-secundario">Sem dado no período.</p> : (
        <table className="grade folgada">
          <thead className="sr-only"><tr><th scope="col">Situação</th><th scope="col">Barra</th><th scope="col">{e.nome}</th><th scope="col">Parte do total</th></tr></thead>
          <tbody>{a.epi.map((p) => (
            <tr key={p.parcela}>
              <td>{PARCELA[p.parcela]}</td>
              <td className="w-[30%]"><span aria-hidden className="block h-2.5 bg-barra" style={{ width: `${(p.valor / maximo) * 100}%` }} /></td>
              <td className="direita whitespace-nowrap">{e.risco ? tempo(p.valor) : numero(p.valor)}</td>
              <td className="direita text-texto-secundario">{parte(p.valor, a.total)}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </Bloco>
  );
}

/** Por que não dá para comparar, com os números que faltaram. */
function motivo({ semComparacao, antes, depois }: MudancaDepoisDaAcao) {
  if (semComparacao === 'POUCOS_DIAS') return `Não dá para comparar: ${depois.dias === 0 ? 'nenhum dia útil' : depois.dias === 1 ? 'só 1 dia útil' : `só ${depois.dias} dias úteis`} depois da ação`;
  const [quando, l] = depois.completos < antes.completos ? ['depois', depois] as const : ['antes', antes] as const;
  return `Não dá para comparar: placa parada em ${l.dias - l.completos} dos ${l.dias} dias úteis ${quando}`;
}
const fechou = (x: MudancaDepoisDaAcao) => {
  const n = Math.round((Date.parse(x.dia) - Date.parse(new Date(Date.parse(x.criadaEm) - 3 * 3_600_000).toISOString().slice(0, 10))) / 86_400_000);
  return n <= 0 ? 'no mesmo dia' : n === 1 ? '1 dia' : `${n} dias`;
};

function DepoisDasAcoes({ a }: { a: Dados }) {
  const e = escritor(a.medir);
  if (!a.acoes) return null;
  const unidade = e.risco ? 'Tempo em risco' : 'Ocorrências';
  const linhas = a.acoes.map((x) => ({
    x, antes: ouSemDado(x.antes.media, e.media), depois: ouSemDado(x.depois.media, e.media),
    diferenca: x.semComparacao ? motivo(x) : <Variacao valor={x.depois.media} antes={x.antes.media} escrever={e.diferenca} />,
  }));
  return (
    <Bloco id="a-acoes" titulo="O que mudou depois de cada ação">
      {!linhas.length ? <p className="px-3.5 py-3 text-texto-secundario">Nenhuma ação concluída no período.</p> : (
        <>
          <table className="grade folgada max-[899px]:hidden">
            <thead><tr><th scope="col">Ação concluída</th><th scope="col">Zona</th><th scope="col" className="direita">Data</th><th scope="col" className="direita">Fechou em</th><th scope="col" className="direita">Antes</th><th scope="col" className="direita">Depois</th><th scope="col" className="direita">Diferença</th></tr></thead>
            <tbody>{linhas.map(({ x, antes, depois, diferenca }) => (
              <tr key={x.id}>
                <th scope="row"><Link to={`/app/tratativas/${x.incidentId}`} className={LINK}>{x.descricao}</Link></th>
                <td>{x.zona?.name ?? 'todas'}</td><td className="direita">{diaCurto(x.dia)}</td><td className="direita">{fechou(x)}</td>
                {x.semComparacao ? <td colSpan={3} className="direita text-texto-secundario">{diferenca}</td> : <><td className="direita">{antes}</td><td className="direita">{depois}</td><td className="direita">{diferenca}</td></>}
              </tr>
            ))}</tbody>
          </table>
          <ul className="divide-y divide-linha min-[900px]:hidden">{linhas.map(({ x, antes, depois, diferenca }) => (
            <li key={x.id} className="px-3.5 py-2.5">
              <Link to={`/app/tratativas/${x.incidentId}`} className={cn(LINK, 'font-semibold')}>{x.descricao}</Link>
              <span className="block text-texto-secundario">{x.zona?.name ?? 'Todas as zonas'}, {diaCurto(x.dia)}, fechou em {fechou(x).replace('no mesmo dia', 'menos de 1 dia')}</span>
              {x.semComparacao ? <span className="block text-texto-secundario">{diferenca}</span> : <span className="block">antes {antes}, depois {depois} {diferenca}</span>}
            </li>
          ))}</ul>
        </>
      )}
      {linhas.length > 0 && <p className="border-t border-linha px-3.5 py-[9px] text-[13px] text-texto-secundario">{unidade} por dia, na zona da ação, nos 7 dias úteis antes e nos 7 depois. A diferença pode ter outras causas.</p>}
    </Bloco>
  );
}

export function Analise() {
  const [busca, definir] = useFiltro();
  const f = FiltroAnalise.safeParse(Object.fromEntries(busca)).data ?? FiltroAnalise.parse({});
  const { data: usuario } = useSessao();
  const { data: a, error, refetch, isPlaceholderData } = useAnalise(f);
  const trata = podeTratar(usuario);
  return (
    <div className="flex flex-col gap-3">
      <h1 className="sr-only">Análise</h1>
      <Filtros periodo={f.periodo} turno={f.turno} zona={f.zona} definir={definir} periodos={[['7d', '7 dias'], ['30d', '30 dias'], ['90d', '90 dias']]}
        ativos={[f.turno, f.zona, f.medir !== 'risco'].filter(Boolean).length}
        antes={<Seletor id="fmed" rotulo="Medir por" valor={f.medir} aoMudar={(v) => definir('medir', v)} opcoes={[['risco', 'Tempo em risco'], ['ocorrencias', 'Ocorrências']]} />}
        acoes={trata && <>
          <Link to={`/app/relatorios${a ? consulta({ de: a.periodo.de, ate: a.periodo.ate }) : ''}`} className={cn(CONTROLE, 'inline-flex items-center px-3')}>Exportar</Link>
          <Link to="/app/ajustes" className={cn(CONTROLE, 'inline-flex items-center px-3')}>Mudar meta</Link>
        </>} />
      {a?.montado && <p className="border border-parcial bg-superficie px-3.5 py-2.5"><strong className="font-semibold">Dados montados para demonstração.</strong> O efeito da ação foi escrito antes da simulação. Nada aqui foi medido.</p>}
      {error && <p role="alert" className="flex flex-wrap items-center gap-x-3 border border-linha bg-superficie px-3.5 py-2.5 text-risco-texto">{mensagemErro(error)} <button type="button" className={LINK} onClick={() => void refetch()}>Tentar de novo</button></p>}
      {!a ? !error && <div className="border border-linha bg-superficie"><LinhasCarregando linhas={12} /></div> : (
        <div aria-busy={isPlaceholderData} className={cn('flex flex-col gap-3 transition-opacity', isPlaceholderData && 'opacity-60')}>
          <Numeros a={a} filtrada={a.medir !== 'risco' || !!f.zona || !!f.turno} />
          <PorDia a={a} />
          <div className="flex flex-col gap-3 min-[900px]:flex-row min-[900px]:flex-wrap min-[900px]:items-start">
            <div className="min-w-0 min-[900px]:flex-[8_1_520px]"><SemanaHora a={a} turno={f.turno} /></div>
            <div className="min-w-0 min-[900px]:flex-[5_1_380px]"><EpiFaltando a={a} /></div>
          </div>
          <DepoisDasAcoes a={a} />
        </div>
      )}
    </div>
  );
}
