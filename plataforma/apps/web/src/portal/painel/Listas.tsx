import type { Painel } from '@sst/contracts';
import { cn } from 'cn';
import { Link } from 'react-router';
import { diaMes, numero } from '@/lib/formato.ts';
import { Bloco, escreverTempo, LINK, ouSemDado, tempoOuNada, Variacao } from './base.tsx';

export function BlocoZonas({ p, style }: { p: Painel; style?: React.CSSProperties }) {
  const maximo = Math.max(1, ...p.porZona.map((z) => z.risco.valor ?? 0));
  return (
    <Bloco id="b-zonas" titulo="Por zona" style={style}>
      <table className="grade folgada">
          <thead><tr><th scope="col">Zona</th><th scope="col" className="min-[900px]:w-[38%]">Tempo em risco</th><th scope="col" className="direita">Variação</th><th scope="col" className="direita">Sem verificação</th></tr></thead>
          <tbody>
            {[...p.porZona].sort((a, b) => (b.risco.valor ?? -1) - (a.risco.valor ?? -1)).map((z) => (
              <tr key={z.zoneId}>
                <th scope="row">{z.nome}</th>
                <td>
                  <span className="flex items-center gap-2">
                    <span className="min-[900px]:w-[76px] min-[900px]:shrink-0 min-[900px]:whitespace-nowrap min-[900px]:text-right">{tempoOuNada(z.risco.valor)}</span>
                    <span aria-hidden className="flex-1 max-[899px]:hidden"><span className="block h-2.5 bg-barra" style={{ width: `${((z.risco.valor ?? 0) / maximo) * 100}%` }} /></span>
                  </span>
                </td>
                <td className="direita"><Variacao {...z.risco} escrever={escreverTempo} /></td>
                <td className={cn('direita', z.semVerificacao !== null && z.semVerificacao >= p.semVerificacao.avisoAcimaDe && 'font-semibold text-parcial-texto')}>
                  {ouSemDado(z.semVerificacao, (v) => `${numero(Math.round(v * 100))}%`)}
                </td>
              </tr>
            ))}
          </tbody>
      </table>
    </Bloco>
  );
}

export function BlocoTratativas({ p, style }: { p: Painel; style?: React.CSSProperties }) {
  const t = p.tratativas;
  if (!t) return null;
  return (
    <Bloco id="b-tratativas" titulo="Tratativas" style={style} acoes={<Link to="/app/tratativas" className={LINK}>Ver todas</Link>}>
      {t.itens.length === 0 ? <p className="px-3.5 py-3 text-texto-secundario">Nenhuma tratativa aberta.</p> : (
        <ul className="divide-y divide-linha">
          {t.itens.map((i) => (
            <li key={i.id}>
              <Link to={`/app/tratativas/${i.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 px-3.5 py-[9px] hover:bg-elevada min-[900px]:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_88px]">
                <span className="font-semibold">{i.acao ?? i.title}</span>
                <span className="truncate text-texto-secundario max-[899px]:order-last max-[899px]:col-span-2" title={i.responsavel?.name}>{i.responsavel?.name ?? 'sem responsável'}</span>
                <span className={cn('num text-right whitespace-nowrap', i.vencida ? 'text-risco-texto' : 'text-texto-secundario')}>{i.dueAt ? `${i.vencida ? 'venceu' : 'até'} ${diaMes(i.dueAt)}` : 'sem prazo'}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Bloco>
  );
}
