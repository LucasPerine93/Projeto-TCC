import type { HistoricoZona } from '@sst/contracts';
import { useState } from 'react';
import { mensagemErro } from '@/api/cliente.ts';
import { useHistoricoZona } from '@/api/consultas.ts';
import { tempo } from '@/lib/formato.ts';
import { LinhasCarregando } from '@/ui/marcas.tsx';
import { Bloco, BotaoTabela, LINK, tempoOuNada } from '../painel/base.tsx';
import { diaCurto, GraficoDias } from '../painel/PorDia.tsx';

const curta = (t: string) => (t.length > 26 ? `${t.slice(0, 25).trimEnd()}…` : t);

function Dias({ h, tabela }: { h: HistoricoZona; tabela: boolean }) {
  // A ação pode ter fechado em fim de semana: a marca vai no próximo dia útil mostrado.
  const marcas = (h.acoes ?? []).flatMap((a, i) => {
    const dia = h.dias.find((d) => d.dia >= a.dia)?.dia;
    return dia ? [{ n: i + 1, dia, texto: `${curta(a.descricao)}, ${diaCurto(a.dia)}`, inteiro: `${a.descricao}, ${diaCurto(a.dia)}` }] : [];
  });
  const ultimo = h.dias.at(-1);
  if (tabela) {
    return (
      <table className="grade">
        <thead><tr><th scope="col">Dia</th><th scope="col" className="direita">Tempo em risco</th>{h.acoes && <th scope="col">Ação concluída</th>}</tr></thead>
        <tbody>{h.dias.map((d) => (
          <tr key={d.dia}><td>{diaCurto(d.dia)}</td><td className="direita">{tempoOuNada(d.valor)}{d.valor !== null && !d.completo && ', incompleto'}</td>{h.acoes && <td>{marcas.filter((m) => m.dia === d.dia).map((m) => m.inteiro).join('; ')}</td>}</tr>
        ))}</tbody>
      </table>
    );
  }
  return (
    <>
      <GraficoDias dias={h.dias} divisor={60} altura={130} marcas={marcas} escrever={tempo} {...(ultimo && { atual: ultimo.dia })}
        rotulo={`Minutos em risco por dia útil em ${h.zona.name}. ${h.dias.map((d) => `${diaCurto(d.dia)}: ${tempoOuNada(d.valor)}`).join(', ')}.${marcas.map((m) => ` Ação concluída: ${m.inteiro}.`).join('')}`} />
      {marcas.length > 1 && <ol className="mt-1.5 text-[13px] text-texto-secundario">{marcas.map((m) => <li key={m.n}>{m.n}. {m.inteiro}</li>)}</ol>}
      {h.montado && <p className="mt-1.5 text-[13px] text-texto-secundario">Dados montados para demonstração.</p>}
      {h.dias.some((d) => !d.completo) && <p className="mt-1.5 text-[13px] text-texto-secundario">Listrado: dia incompleto ou sem dado.</p>}
    </>
  );
}

export function HistoricoDaZona({ zona }: { zona: { id: string; name: string } }) {
  const [tabela, setTabela] = useState(false);
  const { data: h, error, refetch } = useHistoricoZona(zona.id);
  return (
    <Bloco id="historico-zona" titulo={`${zona.name}, minutos em risco por dia útil`} acoes={<BotaoTabela aberta={tabela} aoMudar={setTabela} de="minutos em risco por dia útil" />}>
      <div className={tabela ? '' : 'px-3.5 py-3'}>
        {h ? <Dias h={h} tabela={tabela} />
          : error ? <p role="alert" className="flex flex-wrap items-center gap-x-3 text-risco-texto">{mensagemErro(error)} <button type="button" className={LINK} onClick={() => void refetch()}>Tentar de novo</button></p>
          : <LinhasCarregando linhas={3} />}
      </div>
    </Bloco>
  );
}
