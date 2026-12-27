import { AJUSTES, DIAS_ANTES_DEPOIS, DURACAO_MAX_CASO_MIN, MINIMO_ANTES_DEPOIS, MINIMO_DIA_COMPLETO, MINIMO_OBSERVADO, TURNOS } from '@sst/contracts';
import { useState } from 'react';
import { Link } from 'react-router';
import { mensagemErro } from '@/api/cliente.ts';
import { useIndicadores } from '@/api/consultas.ts';
import { diaMes, duracao, numero, pct } from '@/lib/formato.ts';
import { LinhasCarregando } from '@/ui/marcas.tsx';
import { Bloco, LINK } from '../painel/base.tsx';

const p = (v: number) => `${numero(v * 100)}%`;
/** Os números vêm das mesmas constantes que a API usa: mudar a regra muda o texto. */
const DEFINICOES: [string, string][] = [
  ['Tempo em risco', 'Soma do tempo de cada pessoa em zona de risco, com ou sem EPI, ou sem algum EPI que a zona exige. Duas pessoas em risco por 1 minuto somam 2 minutos. Em zonas sobrepostas, a pessoa conta uma vez só. Vale a regra da zona no momento do registro: editar a zona não muda o passado.'],
  ['Sem verificação', 'Parte do tempo com gente em zona monitorada em que não deu para ver algum EPI. Não conta como falta. Se aconteceu dentro de zona de risco, também está no tempo em risco; por isso os dois não se somam.'],
  ['Ocorrência', 'EPI faltando ou presença em zona de risco. "Sem verificação" não é ocorrência.'],
  ['Caso', `Ocorrências seguidas da mesma placa, na mesma zona, do mesmo tipo e no mesmo dia, com até ${AJUSTES.agruparMin.padrao} minutos entre o fim de uma e o começo da outra (valor padrão). Dura no máximo ${DURACAO_MAX_CASO_MIN} minutos. Não quer dizer que é a mesma pessoa.`],
  ['Zero e sem dado', 'Zero: a placa estava ligada e não houve risco. Sem dado: a placa não mandou nada naquele minuto.'],
  ['Turnos', `${TURNOS.map((t) => `${t.rotulo}, das ${t.inicioH}h às ${t.fimH}h`).join('; ')}. O resto é fora do turno.`],
  ['Dia incompleto', `Dia em que a placa viu menos de ${p(MINIMO_DIA_COMPLETO)} das horas dos turnos. Aparece listrado e fica fora das médias. Conta como acima da meta só se já tiver passado dela.`],
  ['Comparação do Painel', `Mesmo horário de corte e mesmo dia da semana. Se um lado tiver menos de ${p(MINIMO_OBSERVADO)} do tempo observado do outro, a tela mostra "sem comparação".`],
  ['Antes e depois de uma ação', `Média por dia na zona da ação, nos ${DIAS_ANTES_DEPOIS} dias úteis antes e nos ${DIAS_ANTES_DEPOIS} depois, sem o dia em que ela fechou. Com menos de ${MINIMO_ANTES_DEPOIS} dias completos de um lado, não há comparação. A diferença pode ter outras causas: a tela não diz que a ação causou a mudança.`],
  ['Meta', 'Vale para o dia inteiro e todas as zonas. Cada dia é comparado com a meta que valia nele.'],
];

export function Calculos() {
  const [faixa] = useState(() => ({ de: new Date(Date.now() - 30 * 86_400_000).toISOString(), ate: new Date().toISOString() }));
  const { data: i, error, refetch } = useIndicadores(faixa.de, faixa.ate);
  const c = i?.conformidade;
  const linhas: [string, string, string][] = i && c ? [
    ['Taxa de conformidade (TC)', c.tc === null ? 'sem base' : pct(c.tc), `${numero(c.conformes)} segundos com todo o EPI exigido, em ${numero(c.amostras - c.indeterminadas)} em que deu para ver`],
    ['Tempo sem verificação do EPI', c.taxaIndeterminacao === null ? 'sem base' : pct(c.taxaIndeterminacao), `${numero(c.indeterminadas)} de ${numero(c.amostras)} segundos, só em zona que exige EPI`],
    ['Ocorrências por hora observada', i.ocorrenciasPorHora === null ? 'sem base' : numero(i.ocorrenciasPorHora, 2), `${numero(i.ocorrencias)} ocorrências em ${numero(i.horasObservadas, 1)} horas com a placa ligada`],
    ['Tempo até abrir a tratativa', duracao(i.resposta.medianaAberturaMin), `mediana de ${numero(i.resposta.incidentes)} ${i.resposta.incidentes === 1 ? 'tratativa' : 'tratativas'}, contando do primeiro registro`],
    ['Tempo até encerrar a tratativa', duracao(i.resposta.medianaEncerramentoMin), `mediana de ${numero(i.resposta.encerrados)} ${i.resposta.encerrados === 1 ? 'encerrada' : 'encerradas'}`],
  ] : [];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-h-[34px] flex-wrap items-center justify-between gap-2.5">
        <h1 className="text-xl leading-tight font-semibold">Como calculamos</h1>
        <Link to="/app/ajustes" className={LINK}>Voltar aos ajustes</Link>
      </div>
      <Bloco id="calc-def" titulo="Definições">
        <dl className="divide-y divide-linha">
          {DEFINICOES.map(([nome, texto]) => (
            <div key={nome} className="grid gap-x-4 gap-y-0.5 px-3.5 py-2.5 min-[900px]:grid-cols-[210px_minmax(0,1fr)]"><dt className="font-semibold">{nome}</dt><dd className="max-w-[80ch]">{texto}</dd></div>
          ))}
        </dl>
      </Bloco>
      <Bloco id="calc-tc" titulo="Taxa de conformidade e outras medidas, 30 dias" acoes={<span className="text-texto-secundario">{diaMes(faixa.de)} a {diaMes(faixa.ate)}{i?.simulado && ', dados simulados'}</span>}>
        {error ? <p role="alert" className="flex flex-wrap items-center gap-x-3 px-3.5 py-3 text-risco-texto">{mensagemErro(error)} <button type="button" className={LINK} onClick={() => void refetch()}>Tentar de novo</button></p>
          : !i ? <LinhasCarregando linhas={5} /> : (
            <dl className="divide-y divide-linha">{linhas.map(([nome, valor, base]) => (
              <div key={nome} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 px-3.5 py-2.5 min-[900px]:grid-cols-[260px_120px_minmax(0,1fr)]"><dt className="font-semibold">{nome}</dt><dd className="num text-right font-semibold">{valor}</dd><dd className="col-span-2 text-texto-secundario min-[900px]:col-span-1">{base}</dd></div>
            ))}</dl>
          )}
        <p className="border-t border-linha px-3.5 py-[9px] text-[13px] text-texto-secundario">TC = tempo com todo o EPI exigido ÷ tempo em que deu para ver. É outra medida, não outro nome para o tempo em risco: quem está com o EPI completo dentro de zona de risco conta como conforme na TC e entra no tempo em risco.</p>
      </Bloco>
    </div>
  );
}
