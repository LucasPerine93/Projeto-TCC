import { CHAVES_AJUSTE, type Ajuste, type Ajustes, type ChaveAjuste } from '@sst/contracts';
import { cn } from 'cn';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { mensagemErro } from '@/api/cliente.ts';
import { useAjustes, usePrevia, useSalvarAjustes } from '@/api/consultas.ts';
import { diaMes, numero } from '@/lib/formato.ts';
import { LinhasCarregando } from '@/ui/marcas.tsx';
import { Bloco, LINK } from '../painel/base.tsx';
import { quantosRegistros } from '../painel/Casos.tsx';
import { CONTROLE } from '../painel/Filtros.tsx';

const TEXTO: Record<ChaveAjuste, { nome: string; dica: string; unidade: string }> = {
  metaRiscoMin: { nome: 'Tempo em risco por dia', dica: 'Acima disso, o painel mostra em vermelho', unidade: 'min' },
  verificacaoBaixaPct: { nome: 'Aviso de verificação baixa', dica: 'Quando a câmera não consegue ver o EPI', unidade: '%' },
  prazoTratativaDias: { nome: 'Prazo das tratativas', dica: 'Dá para mudar em cada uma', unidade: 'dias' },
  agruparMin: { nome: 'Juntar registros próximos', dica: 'Mesma zona e mesmo tipo viram um caso', unidade: 'min' },
};
const METAS: ChaveAjuste[] = ['metaRiscoMin', 'verificacaoBaixaPct', 'prazoTratativaDias'];
const escrever = (chave: ChaveAjuste, v: number | null) => (v === null ? 'sem meta' : chave === 'verificacaoBaixaPct' ? `${v}%` : `${v} ${v === 1 && chave === 'prazoTratativaDias' ? 'dia' : TEXTO[chave].unidade}`);

/** O que a pessoa digitou e ainda não salvou. Só guarda o que ela mexeu; o resto segue o que está gravado. */
export function useRascunho() {
  const { data: ajustes, error, refetch } = useAjustes();
  const salvar = useSalvarAjustes();
  const [texto, setTexto] = useState<Partial<Record<ChaveAjuste, string>>>({});
  const gravado = (c: ChaveAjuste) => String(ajustes?.[c].valor ?? '');
  const valor = (c: ChaveAjuste) => texto[c] ?? gravado(c);
  const erro = (c: ChaveAjuste) => {
    const { min, max, padrao } = ajustes![c];
    const v = valor(c).trim();
    // Só a meta pode ficar vazia: vazio quer dizer "sem meta".
    if (v === '') return padrao === null ? null : `Escreva um número de ${min} a ${max}.`;
    return /^\d+$/.test(v) && +v >= min && +v <= max ? null : `Use um número inteiro de ${min} a ${max}.`;
  };
  const mudados = ajustes ? CHAVES_AJUSTE.filter((c) => ajustes[c].podeMudar && valor(c).trim() !== gravado(c)) : [];
  const enviar = (mudancas: [ChaveAjuste, number | null][], feito: string) =>
    salvar.mutate(mudancas, { onSuccess: () => { setTexto({}); toast.success(feito); }, onError: (e) => toast.error(mensagemErro(e)) });
  return {
    ajustes, erroAoLer: error, reler: refetch, valor, erro, mudados, salvando: salvar.isPending,
    mudar: (c: ChaveAjuste, v: string) => setTexto((t) => ({ ...t, [c]: v })),
    podeAlgum: !!ajustes && CHAVES_AJUSTE.some((c) => ajustes[c].podeMudar),
    foraDoPadrao: ajustes ? CHAVES_AJUSTE.filter((c) => ajustes[c].podeMudar && ajustes[c].valor !== ajustes[c].padrao) : [],
    salvar: () => enviar(mudados.map((c) => [c, valor(c).trim() === '' ? null : Number(valor(c))]), 'Ajustes salvos.'),
    voltarAoPadrao: (chaves: ChaveAjuste[]) => enviar(chaves.map((c) => [c, null]), 'Ajustes gerais no padrão.'),
  };
}
type Rascunho = ReturnType<typeof useRascunho>;

export function CabecalhoAjustes({ r }: { r: Rascunho }) {
  const [confirmando, setConfirmando] = useState(false);
  const botao = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (confirmando) botao.current?.focus(); }, [confirmando]);
  const chaves = r.foraDoPadrao;
  const invalido = r.mudados.some((c) => r.erro(c));
  return (
    <div className="mb-3 flex flex-col gap-3">
      <div className="flex min-h-[34px] flex-wrap items-center justify-between gap-2.5">
        <h1 className="text-xl leading-tight font-semibold">Ajustes</h1>
        {r.podeAlgum && (
          <div className="flex gap-2">
            <button type="button" disabled={!chaves.length || r.salvando} onClick={() => setConfirmando(true)} className={cn(CONTROLE, 'px-3')}>Voltar ao padrão</button>
            <button type="button" disabled={!r.mudados.length || invalido || r.salvando} aria-busy={r.salvando} onClick={r.salvar} className="min-h-11 cursor-pointer rounded-sm bg-texto px-3.5 font-semibold text-superficie disabled:cursor-default disabled:opacity-60 min-[900px]:min-h-[34px]">Salvar</button>
          </div>
        )}
      </div>
      {confirmando && r.ajustes && chaves.length > 0 && (
        <div role="alertdialog" aria-labelledby="padrao-t" aria-describedby="padrao-d" onKeyDown={(e) => e.key === 'Escape' && setConfirmando(false)} className="flex flex-wrap items-center gap-x-4 gap-y-2 border border-borda-controle bg-superficie px-3.5 py-2.5">
          <span className="mr-auto min-w-0">
            <strong id="padrao-t" className="font-semibold">Voltar ao padrão para todos?</strong>
            <span id="padrao-d" className="block text-texto-secundario">{chaves.map((c) => `${TEXTO[c].nome}: de ${escrever(c, r.ajustes![c].valor)} para ${escrever(c, r.ajustes![c].padrao)}`).join('. ')}. O seu painel não muda.</span>
          </span>
          <button ref={botao} type="button" className={cn(CONTROLE, 'px-3')} onClick={() => { setConfirmando(false); r.voltarAoPadrao(chaves); }}>Confirmar</button>
          <button type="button" className={cn(CONTROLE, 'px-3')} onClick={() => setConfirmando(false)}>Cancelar</button>
        </div>
      )}
    </div>
  );
}

function Historico({ chave, a }: { chave: ChaveAjuste; a: Ajuste }) {
  const [ultima, ...outras] = a.historico;
  if (!ultima) return 'nunca mudou';
  return (
    <>
      {ultima.por}, {diaMes(ultima.em)}
      {outras.length > 0 && (
        <details>
          <summary className="cursor-pointer text-[13px] underline max-[899px]:py-2.5">Anteriores ({outras.length})<span className="sr-only">, {TEXTO[chave].nome}</span></summary>
          <ul className="text-[13px]">{a.historico.map((h) => <li key={h.em}>{diaMes(h.em)}: {escrever(chave, h.valor)}, {h.por}</li>)}</ul>
        </details>
      )}
    </>
  );
}

function Campo({ chave, a, r }: { chave: ChaveAjuste; a: Ajuste; r: Rascunho }) {
  const { nome, unidade } = TEXTO[chave];
  const erro = r.erro(chave);
  if (!a.podeMudar) return <span className="font-semibold">{escrever(chave, a.valor)}</span>;
  const valor = r.valor(chave);
  if (chave === 'agruparMin') {
    const passo = (d: number) => r.mudar(chave, String(Math.min(a.max, Math.max(a.min, Number(valor) + d))));
    const b = 'h-11 w-11 cursor-pointer text-lg hover:bg-elevada disabled:cursor-default disabled:opacity-50 min-[900px]:h-9 min-[900px]:w-[38px]';
    return (
      <span role="group" aria-label={nome} className="inline-flex items-center rounded-sm border border-borda-controle">
        <button type="button" aria-label="Diminuir" disabled={Number(valor) <= a.min} onClick={() => passo(-1)} className={b}>−</button>
        <span aria-live="polite" className="min-w-[62px] text-center font-semibold">{valor} min</span>
        <button type="button" aria-label="Aumentar" disabled={Number(valor) >= a.max} onClick={() => passo(1)} className={b}>+</button>
      </span>
    );
  }
  return (
    <span className="inline-flex flex-col">
      <span className="inline-flex items-center gap-[7px]">
        <input aria-label={nome} inputMode="numeric" value={valor} placeholder={a.padrao === null ? 'sem' : undefined} aria-invalid={!!erro} aria-describedby={erro ? `erro-${chave}` : undefined} onChange={(e) => r.mudar(chave, e.target.value)}
          className={cn(CONTROLE, 'w-[60px] cursor-text px-2 text-right min-[900px]:min-h-9', erro && 'border-risco')} />{unidade}
      </span>
      {erro && <span id={`erro-${chave}`} role="alert" className="mt-1 text-[13px] whitespace-normal text-risco-texto">{erro}</span>}
    </span>
  );
}

function Tabela({ chaves, ajustes, r }: { chaves: ChaveAjuste[]; ajustes: Ajustes; r: Rascunho }) {
  return (
    // No celular cada ajuste vira um bloco: nome em cima, valor e padrão embaixo.
    <table className="grade folgada max-[899px]:block max-[899px]:[&_tbody]:block max-[899px]:[&_td]:!px-0 max-[899px]:[&_td]:!py-0.5 max-[899px]:[&_tr]:block max-[899px]:[&_tr]:px-3.5 max-[899px]:[&_tr]:py-3">
      <thead className="max-[899px]:sr-only"><tr><th scope="col">Ajuste</th><th scope="col" className="w-[150px]">Valor</th><th scope="col" className="w-[100px]">Padrão</th><th scope="col" className="w-[190px]">Última mudança</th></tr></thead>
      <tbody>{chaves.map((c) => (
        <tr key={c}>
          <th scope="row" className="!font-normal max-[899px]:block max-[899px]:!p-0"><span className="block font-semibold">{TEXTO[c].nome}</span><span className="block text-[13px] text-texto-secundario">{TEXTO[c].dica}</span></th>
          <td className="max-[899px]:my-1.5 max-[899px]:block"><Campo chave={c} a={ajustes[c]} r={r} /></td>
          <td className="whitespace-nowrap text-texto-secundario max-[899px]:block"><span className="min-[900px]:hidden">Padrão: </span>{escrever(c, ajustes[c].padrao)}</td>
          <td className="text-texto-secundario max-[899px]:block"><span className="min-[900px]:hidden">Última mudança: </span><Historico chave={c} a={ajustes[c]} /></td>
        </tr>
      ))}</tbody>
    </table>
  );
}

function Previa({ minutos, padrao }: { minutos: number; padrao: number }) {
  const { data: p } = usePrevia(minutos, true);
  const dica = minutos < padrao ? 'Menos tempo separa mais. A lista fica maior e com casos repetidos.' : minutos === padrao ? 'Valor padrão.'
    : minutos <= 10 ? 'Mais tempo junta mais. A lista encurta.' : 'Atenção: com mais de 10 minutos, situações diferentes podem cair no mesmo caso.';
  return (
    <div className="flex min-h-[74px] flex-wrap items-center gap-x-[18px] gap-y-2.5 border-t border-linha bg-grafite p-3.5">
      {p && (p.registros === 0 ? <span>Hoje ainda não há registros.</span> : <>
        <span aria-live="polite">Hoje, {p.registros === 1 ? 'o único registro viraria' : `os ${quantosRegistros(p.registros)} virariam`} <strong className="font-semibold">{numero(p.casos)} {p.casos === 1 ? 'caso' : 'casos'}</strong></span>
        <span aria-hidden className="h-3 flex-[1_1_160px] bg-linha"><span className="block h-3 bg-barra" style={{ width: `${(p.casos / p.registros) * 100}%` }} /></span>
      </>)}
      <span className="basis-full text-[13px] text-texto-secundario">{dica} Caso já resolvido não muda.</span>
    </div>
  );
}

export function CamposGerais({ r }: { r: Rascunho }) {
  const { ajustes, erroAoLer } = r;
  if (erroAoLer) return <p role="alert" className="flex flex-wrap items-center gap-x-3 border border-linha bg-superficie px-3.5 py-3 text-risco-texto">{mensagemErro(erroAoLer)} <button type="button" className={LINK} onClick={() => void r.reler()}>Tentar de novo</button></p>;
  if (!ajustes) return <div className="border border-linha bg-superficie"><LinhasCarregando linhas={6} /></div>;
  return (
    <>
      <Bloco id="aj-metas" titulo="Metas e avisos" acoes={<span className="text-texto-secundario">Vale para todos. Técnico e administração mudam.</span>}><Tabela chaves={METAS} ajustes={ajustes} r={r} /></Bloco>
      <Bloco id="aj-agrupar" titulo="Agrupamento" acoes={<span className="text-texto-secundario">Vale para todos. Só a administração muda.</span>}>
        <Tabela chaves={['agruparMin']} ajustes={ajustes} r={r} />
        {ajustes.agruparMin.podeMudar && <Previa minutos={Number(r.valor('agruparMin'))} padrao={ajustes.agruparMin.padrao!} />}
      </Bloco>
      <p className="px-0.5 text-[13px] text-texto-secundario">Uma meta nova vale do dia da mudança em diante. Os dias anteriores continuam comparados com a meta antiga.</p>
    </>
  );
}
