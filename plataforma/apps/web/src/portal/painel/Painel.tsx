import { FiltroPainel, IDS_TURNO, PREFERENCIAS_PADRAO, ROTULO_TURNO, type BlocoPainel, type Comparacao, type Painel as Dados, type PeriodoPainel } from '@sst/contracts';
import { cn } from 'cn';
import { Fragment, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { consulta, mensagemErro } from '@/api/cliente.ts';
import { usePainel, usePlanta, usePreferencias, useSessao } from '@/api/consultas.ts';
import { diaMes, horaMin, maiuscula } from '@/lib/formato.ts';
import { LinhasCarregando } from '@/ui/marcas.tsx';
import { podeTratar } from '../permissoes.ts';
import { LINK, nomeSemanaAntes } from './base.tsx';
import { BlocoCasos } from './Casos.tsx';
import { BlocoTratativas, BlocoZonas } from './Listas.tsx';
import { BlocoMapa } from './Mapa.tsx';
import { Numeros } from './Numeros.tsx';
import { BlocoPorHora } from './PorHora.tsx';

const CONTROLE = 'min-h-11 cursor-pointer rounded-sm border border-borda-controle bg-campo text-texto hover:border-texto disabled:cursor-default disabled:opacity-60 min-[900px]:min-h-[34px]';
/** Blocos largos ficam na coluna da esquerda; os outros, na da direita. A ordem dentro de cada coluna é a que a pessoa escolheu. */
const ESQUERDA: readonly BlocoPainel[] = ['casos', 'hora'];

function Seletor({ id, rotulo, valor, opcoes, aoMudar, desligado }: { id: string; rotulo: string; valor: string; opcoes: [string, string][]; aoMudar: (v: string) => void; desligado?: boolean }) {
  return (
    <span className="flex items-center gap-[7px] max-[899px]:justify-between">
      <label htmlFor={id} className="text-texto-secundario">{rotulo}</label>
      <select id={id} value={valor} disabled={desligado} onChange={(e) => aoMudar(e.target.value)} className={cn(CONTROLE, 'px-2 max-[899px]:w-[60%]')}>
        {opcoes.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
      </select>
    </span>
  );
}

export function Painel() {
  const [busca, setBusca] = useSearchParams();
  const lido = FiltroPainel.safeParse(Object.fromEntries(busca));
  // Endereço com filtro inválido (link antigo, digitado à mão) cai no padrão em vez de virar erro.
  const f = lido.data ?? FiltroPainel.parse({});
  const { data: usuario } = useSessao();
  const { data: planta } = usePlanta();
  const { data: preferencias, isPending: lendoPreferencias } = usePreferencias();
  const { data: p, error, refetch, isFetching, isPlaceholderData } = usePainel(f);
  const [filtros, setFiltros] = useState(false);

  const definir = (k: string, v: string) => {
    const n = new URLSearchParams(busca);
    if (v) n.set(k, v);
    else n.delete(k);
    setBusca(n, { replace: true });
  };

  const umDia = f.periodo === 'hoje' || f.periodo === 'ontem';
  const agora = p?.agora ?? new Date().toISOString();
  const hoje = f.periodo === 'hoje';
  const periodos: [PeriodoPainel, string][] = [['hoje', `Hoje, ${diaMes(agora)}`], ['ontem', 'Ontem'], ['7d', '7 dias'], ['30d', '30 dias']];
  const inicio = hoje ? agora : new Date(Date.parse(agora) - 86_400_000).toISOString();
  const comparacoes: [Comparacao | 'periodo', string][] = umDia
    ? [['semana', maiuscula(nomeSemanaAntes(inicio, hoje))], ['ontem', hoje ? 'Ontem' : 'Dia anterior'], ['media30', 'Média de 30 dias']]
    : [['periodo', 'Período anterior']];
  const ativos = [f.turno, f.zona, umDia && f.comparar !== 'semana'].filter(Boolean).length;
  const zonasDoFiltro = planta?.zonas.filter((z) => z.active || z.id === f.zona) ?? [];

  const intervalo = p && { de: p.periodo.de, ate: p.periodo.ate };
  const todos = `/app/ocorrencias${intervalo ? consulta({ periodo: 'personalizado', ...intervalo, zona: f.zona }) : ''}`;
  const blocos = (preferencias?.blocos ?? PREFERENCIAS_PADRAO.blocos).filter((b) => b !== 'tratativas' || podeTratar(usuario));

  return (
    <div className="flex flex-col gap-3">
      <h1 className="sr-only">Painel</h1>

      <div role="group" aria-label="Filtros" className="flex flex-wrap items-center gap-2 min-[900px]:gap-x-4 min-[900px]:gap-y-2.5">
        <span className="flex flex-1 items-center gap-[7px] min-[900px]:flex-none">
          <label htmlFor="fper" className="text-texto-secundario max-[899px]:sr-only">Período</label>
          <select id="fper" value={f.periodo} onChange={(e) => definir('periodo', e.target.value)} className={cn(CONTROLE, 'w-full px-3 min-[900px]:w-auto min-[900px]:px-2')}>
            {periodos.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
          </select>
        </span>
        <button type="button" aria-expanded={filtros} aria-controls="mais-filtros" onClick={() => setFiltros(!filtros)} className={cn(CONTROLE, 'px-4 min-[900px]:hidden')}>
          Filtros{ativos > 0 && ` (${ativos})`}
        </button>
        <div id="mais-filtros" className={cn('basis-full flex-col gap-2 min-[900px]:contents', filtros ? 'flex' : 'hidden')}>
          <Seletor id="ftur" rotulo="Turno" valor={f.turno ?? ''} aoMudar={(v) => definir('turno', v)} opcoes={[['', 'Todos'], ...IDS_TURNO.map((t) => [t, ROTULO_TURNO[t]] as [string, string])]} />
          <Seletor id="fzon" rotulo="Zona" valor={f.zona ?? ''} aoMudar={(v) => definir('zona', v)} opcoes={[['', 'Todas'], ...zonasDoFiltro.map((z) => [z.id, z.name] as [string, string])]} />
          <Seletor id="fcom" rotulo="Comparar com" valor={umDia ? f.comparar : 'periodo'} desligado={!umDia} aoMudar={(v) => definir('comparar', v)} opcoes={comparacoes} />
        </div>
        <span className="flex gap-2.5 max-[899px]:hidden min-[900px]:ml-auto">
          {podeTratar(usuario) && <Link to={`/app/relatorios${intervalo ? consulta(intervalo) : ''}`} className={cn(CONTROLE, 'inline-flex items-center px-3')}>Exportar</Link>}
          <Link to="/app/ajustes" className={cn(CONTROLE, 'inline-flex items-center px-3')}>Editar painel</Link>
        </span>
      </div>

      {error && (
        <p role="alert" className="flex flex-wrap items-center gap-x-3 border border-linha bg-superficie px-3.5 py-2.5 text-risco-texto">
          {mensagemErro(error)}{p && ` Mostrando os números das ${horaMin(p.agora)}.`}
          <button type="button" className={LINK} onClick={() => void refetch()} disabled={isFetching}>Tentar de novo</button>
        </p>
      )}
      {!p || lendoPreferencias ? !error && <div className="border border-linha bg-superficie"><LinhasCarregando linhas={12} /></div> : (
        <div aria-busy={isPlaceholderData} className={cn('flex flex-col gap-3 transition-opacity', isPlaceholderData && 'opacity-60')}>
          <Numeros p={p} />
          <div className="flex flex-col gap-3 min-[900px]:flex-row min-[900px]:flex-wrap min-[900px]:items-start">
            {[ESQUERDA, null].map((coluna) => {
              const meus = blocos.filter((b) => (coluna ? coluna.includes(b) : !ESQUERDA.includes(b)));
              return meus.length > 0 && (
                <div key={coluna ? 'esquerda' : 'direita'} className={cn('min-w-0 max-[899px]:contents min-[900px]:flex min-[900px]:flex-col min-[900px]:gap-3', coluna ? 'min-[900px]:flex-[8_1_640px]' : 'min-[900px]:flex-[5_1_380px]')}>
                  {/* No celular as colunas somem e a ordem é a da pessoa, de cima para baixo. */}
                  {meus.map((b) => <Fragment key={b}>{desenhar(b, p, { order: blocos.indexOf(b) })}</Fragment>)}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );

  function desenhar(b: BlocoPainel, dados: Dados, style: React.CSSProperties): ReactNode {
    switch (b) {
      case 'casos': return <BlocoCasos p={dados} planta={planta} todos={todos} style={style} />;
      case 'hora': return <BlocoPorHora p={dados} turno={f.turno} style={style} />;
      case 'mapa': return <BlocoMapa p={dados} planta={planta} zonaFiltrada={f.zona} style={style} />;
      case 'zonas': return <BlocoZonas p={dados} style={style} />;
      case 'tratativas': return <BlocoTratativas p={dados} style={style} />;
    }
  }
}
