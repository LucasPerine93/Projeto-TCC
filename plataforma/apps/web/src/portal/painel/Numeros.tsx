import type { Painel } from '@sst/contracts';
import { cn } from 'cn';
import type { ReactNode } from 'react';
import { diaMes, numero, tempo } from '@/lib/formato.ts';
import { escreverPontos, escreverTempo, ouSemDado, tempoOuNada, Variacao } from './base.tsx';

const inteiro = (v: number) => numero(v);
const parcela = (v: number) => `${numero(Math.round(v * 100))}%`;

export function Numero({ rotulo, valor, children, className, nome }: { rotulo: string; valor: string; children?: ReactNode; className?: string; /** O valor é um nome, não um número: letra menor, para caber em uma linha. */ nome?: boolean }) {
  return (
    <div className={cn('bg-superficie px-3.5 py-2.5 min-[900px]:px-4 min-[900px]:py-3', className)}>
      <dt className="text-[13px] text-texto-secundario">{rotulo}</dt>
      <dd className={cn('num font-semibold', nome ? 'text-[17px] leading-[1.3] min-[900px]:text-[19px] min-[900px]:leading-[1.65]' : 'text-[22px] leading-tight min-[900px]:text-[25px] min-[900px]:tracking-[-0.015em]')}>{valor}</dd>
      <dd className="text-[13px] text-texto-secundario">{children}</dd>
    </div>
  );
}

/** Os números do dia. Não dá para esconder. No celular ficam os quatro da tela de referência. */
export function Numeros({ p }: { p: Painel }) {
  const { risco, ocorrencias: oc, semVerificacao: sv, casos, tratativas: tr } = p;
  const alerta = sv.aviso || (sv.piorZona !== null && sv.piorZona.parcela >= sv.avisoAcimaDe);
  const maior = casos.porZona[0];
  const vencida = tr?.itens.find((t) => t.vencida)?.dueAt;
  const ontem = vencida && diaMes(vencida) === diaMes(new Date(Date.parse(p.agora) - 86_400_000).toISOString());
  return (
    <dl aria-label="Números do período" className={cn('grid grid-cols-2 gap-px border border-linha bg-linha', tr ? 'min-[900px]:grid-cols-5' : 'min-[900px]:grid-cols-4')}>
      <Numero rotulo="Tempo em risco" valor={tempoOuNada(risco.valor)}>
        <Variacao {...risco} escrever={escreverTempo} />
        {risco.metaS !== null && <span className={cn('max-[899px]:hidden', risco.acimaDaMeta && 'text-risco-texto')}>. Meta: até {tempo(risco.metaS)}</span>}
      </Numero>
      <Numero rotulo="Ocorrências" valor={ouSemDado(oc.valor, inteiro)}>
        {oc.valor !== null && <>
          <span className="max-[899px]:hidden"><Variacao {...oc} escrever={inteiro} />, </span>
          em {numero(oc.casos)} {oc.casos === 1 ? 'caso' : 'casos'}
        </>}
      </Numero>
      <Numero rotulo="Sem verificação" valor={ouSemDado(sv.valor, parcela)}>
        <span className={cn(alerta && 'text-parcial-texto')}>
          <span className="max-[899px]:hidden"><Variacao valor={sv.valor} antes={sv.antes} escrever={escreverPontos} subiu={alerta ? 'text-parcial-texto' : 'text-texto-secundario'} />{sv.piorZona && '. '}</span>
          {sv.piorZona && `${sv.piorZona.nome}: ${parcela(sv.piorZona.parcela)}`}
        </span>
      </Numero>
      <Numero rotulo="Casos para revisar" valor={inteiro(casos.paraRevisar)} className={cn(tr && 'max-[899px]:hidden')}>
        {maior && `${maior.nome}: ${maior.n}`}{casos.porZona.length > 1 && `, outras zonas: ${casos.paraRevisar - maior!.n}`}
      </Numero>
      {tr && (
        <Numero rotulo="Tratativas abertas" valor={inteiro(tr.abertas)}>
          {tr.vencidas > 0 && (
            <span className="text-risco-texto">
              {tr.vencidas} {tr.vencidas === 1 ? 'vencida' : 'vencidas'}
              {vencida && <span className="max-[899px]:hidden"> desde {ontem ? 'ontem' : diaMes(vencida)}</span>}
            </span>
          )}
        </Numero>
      )}
    </dl>
  );
}
