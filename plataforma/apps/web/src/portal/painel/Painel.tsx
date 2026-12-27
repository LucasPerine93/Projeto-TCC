import { FiltroPainel, PREFERENCIAS_PADRAO, type BlocoPainel, type Comparacao, type Painel as Dados, type PeriodoPainel } from '@sst/contracts';
import { cn } from 'cn';
import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router';
import { consulta, mensagemErro } from '@/api/cliente.ts';
import { usePainel, usePlanta, usePreferencias, useSessao } from '@/api/consultas.ts';
import { diaMes, horaMin, maiuscula } from '@/lib/formato.ts';
import { LinhasCarregando } from '@/ui/marcas.tsx';
import { podeTratar } from '../permissoes.ts';
import { LINK, nomeSemanaAntes } from './base.tsx';
import { BlocoCasos } from './Casos.tsx';
import { CONTROLE, Filtros, Seletor, useFiltro } from './Filtros.tsx';
import { BlocoTratativas, BlocoZonas } from './Listas.tsx';
import { BlocoMapa } from './Mapa.tsx';
import { Numeros } from './Numeros.tsx';
import { BlocoPorHora } from './PorHora.tsx';

/** Blocos largos ficam na coluna da esquerda; os outros, na da direita. A ordem dentro de cada coluna é a que a pessoa escolheu. */
const ESQUERDA: readonly BlocoPainel[] = ['casos', 'hora'];

export function Painel() {
  const [busca, definir] = useFiltro();
  const lido = FiltroPainel.safeParse(Object.fromEntries(busca));
  // Endereço com filtro inválido (link antigo, digitado à mão) cai no padrão em vez de virar erro.
  const f = lido.data ?? FiltroPainel.parse({});
  const { data: usuario } = useSessao();
  const { data: planta } = usePlanta();
  const { data: preferencias, isPending: lendoPreferencias } = usePreferencias();
  const { data: p, error, refetch, isFetching, isPlaceholderData } = usePainel(f);

  const umDia = f.periodo === 'hoje' || f.periodo === 'ontem';
  const agora = p?.agora ?? new Date().toISOString();
  const hoje = f.periodo === 'hoje';
  const periodos: [PeriodoPainel, string][] = [['hoje', `Hoje, ${diaMes(agora)}`], ['ontem', 'Ontem'], ['7d', '7 dias'], ['30d', '30 dias']];
  const inicio = hoje ? agora : new Date(Date.parse(agora) - 86_400_000).toISOString();
  const comparacoes: [Comparacao | 'periodo', string][] = umDia
    ? [['semana', maiuscula(nomeSemanaAntes(inicio, hoje))], ['ontem', hoje ? 'Ontem' : 'Dia anterior'], ['media30', 'Média de 30 dias']]
    : [['periodo', 'Período anterior']];
  const ativos = [f.turno, f.zona, umDia && f.comparar !== 'semana'].filter(Boolean).length;

  const intervalo = p && { de: p.periodo.de, ate: p.periodo.ate };
  const blocos = (preferencias?.blocos ?? PREFERENCIAS_PADRAO.blocos).filter((b) => b !== 'tratativas' || podeTratar(usuario));

  return (
    <div className="flex flex-col gap-3">
      <h1 className="sr-only">Painel</h1>

      <Filtros periodo={f.periodo} periodos={periodos} turno={f.turno} zona={f.zona} definir={definir} ativos={ativos}
        depois={<Seletor id="fcom" rotulo="Comparar com" valor={umDia ? f.comparar : 'periodo'} desligado={!umDia} aoMudar={(v) => definir('comparar', v)} opcoes={comparacoes} />}
        acoes={<>
          {podeTratar(usuario) && <Link to={`/app/relatorios${intervalo ? consulta(intervalo) : ''}`} className={cn(CONTROLE, 'inline-flex items-center px-3')}>Exportar</Link>}
          <Link to="/app/ajustes" className={cn(CONTROLE, 'inline-flex items-center px-3')}>Editar painel</Link>
        </>} />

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
      case 'casos': return <BlocoCasos p={dados} planta={planta} filtros={lido.success ? busca : new URLSearchParams()} style={style} />;
      case 'hora': return <BlocoPorHora p={dados} turno={f.turno} style={style} />;
      case 'mapa': return <BlocoMapa p={dados} planta={planta} zonaFiltrada={f.zona} style={style} />;
      case 'zonas': return <BlocoZonas p={dados} style={style} />;
      case 'tratativas': return <BlocoTratativas p={dados} style={style} />;
    }
  }
}
