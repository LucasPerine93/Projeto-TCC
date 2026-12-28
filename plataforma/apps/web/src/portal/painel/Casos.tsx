import type { CasoResumo, EpiNoCaso, Painel, Planta, SituacaoCaso } from '@sst/contracts';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { diaMes, horaMin, numero, tempo } from '@/lib/formato.ts';
import { QuadroReconstituido } from '@/ui/QuadroReconstituido.tsx';
import { Bloco, LINK } from './base.tsx';

export const TIPO_CASO: Record<CasoResumo['eventType'], string> = { ZONE_INTRUSION: 'Entrada em zona de risco', PPE_MISSING: 'EPI faltando' };
export const SITUACAO_CASO: Record<SituacaoCaso, string> = { REVISAR: 'para revisar', TRATATIVA: 'com tratativa', REGISTRADO: 'só registrado', DETECCAO_ERRADA: 'detecção errada' };

/** O quadro é de um registro só; aqui vale o caso inteiro. Por isso, com mais de um registro, sai escrito em quantos. */
function epiEmTexto({ estado, exigido, faltou, semVerificacao }: EpiNoCaso) {
  if (estado === 'NAO_EXIGIDO') return 'não exigido';
  if (estado === 'COM') return 'com';
  const [palavra, n] = estado === 'SEM' ? ['sem', faltou] : ['sem verificação', semVerificacao];
  return exigido > 1 ? `${palavra} em ${numero(n)} de ${numero(exigido)}` : palavra;
}
export const duracaoDoCaso = (c: CasoResumo) => (c.duracaoS === null ? 'fim não registrado' : tempo(c.duracaoS));
export const quantosRegistros = (n: number) => `${numero(n)} ${n === 1 ? 'registro' : 'registros'}`;
/** Abre no registro que a miniatura mostra: a pessoa cai no mesmo quadro em que clicou. */
export const enderecoDoCaso = (c: CasoResumo, filtros: string) => `/app/ocorrencias/${c.quadro.eventId}${filtros}`;

/** Losango para zona de risco, círculo para EPI: a forma diz o mesmo que a cor. */
export function MarcaTipo({ tipo }: { tipo: CasoResumo['eventType'] }) {
  return (
    <svg aria-hidden width="12" height="12" viewBox="0 0 12 12" className="shrink-0">
      {tipo === 'ZONE_INTRUSION' ? <path d="M6 1L11 6L6 11L1 6Z" fill="var(--color-risco)" /> : <circle cx="6" cy="6" r="4.5" fill="var(--color-parcial)" />}
    </svg>
  );
}
const Epi = ({ epi }: { epi: EpiNoCaso }) => <span className={epi.estado === 'SEM' ? 'font-semibold' : 'text-texto-secundario'}>{epiEmTexto(epi)}</span>;

/** Dia e hora nunca se separam em duas linhas. */
export const Inicio = ({ iso, comDia }: { iso: string; comDia: boolean }) => <span className="whitespace-nowrap">{comDia && `${diaMes(iso)} `}{horaMin(iso)}</span>;

/** Casos em tabela no computador e em lista no celular. `comDia`: com vários dias, só a hora não diz quando foi. */
export function ListaDeCasos({ casos, planta, comDia, filtros, situacao, semNota }: { casos: CasoResumo[]; planta: Planta | undefined; comDia: boolean; filtros: string; situacao?: (c: CasoResumo) => ReactNode; semNota?: boolean }) {
  const inicio = (c: CasoResumo) => <Inicio iso={c.inicio} comDia={comDia} />;
  return (
    <>
      <div className="hidden overflow-x-auto min-[900px]:block">
        <table className="grade min-w-[690px]">
          <thead>
            <tr><th scope="col">Quadro</th><th scope="col">Tipo</th><th scope="col">Zona</th><th scope="col">Início</th><th scope="col">Duração</th><th scope="col" className="direita">Registros</th><th scope="col">Capacete</th><th scope="col">Colete</th>{situacao && <th scope="col">Situação</th>}</tr>
          </thead>
          <tbody>
            {casos.map((c) => (
              <tr key={c.id} className="relative hover:bg-elevada">
                <td><QuadroReconstituido planta={planta} quadro={c.quadro} perto className="w-[85px]" /></td>
                <td>
                  <Link to={enderecoDoCaso(c, filtros)} className="flex items-center gap-[7px] font-semibold whitespace-nowrap after:absolute after:inset-0">
                    <MarcaTipo tipo={c.eventType} />{TIPO_CASO[c.eventType]}
                  </Link>
                </td>
                <td>{c.zone?.name ?? 'fora das zonas'}</td>
                <td className="whitespace-nowrap">{inicio(c)}</td>
                <td className="whitespace-nowrap">{duracaoDoCaso(c)}</td>
                <td className="direita">{numero(c.registros)}</td>
                <td><Epi epi={c.epi.helmet} /></td>
                <td><Epi epi={c.epi.vest} /></td>
                {situacao && <td className="text-texto-secundario">{situacao(c)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-linha min-[900px]:hidden">
        {casos.map((c) => (
          <li key={c.id}>
            <Link to={enderecoDoCaso(c, filtros)} className="flex items-center gap-3 px-3.5 py-[9px]">
              <QuadroReconstituido planta={planta} quadro={c.quadro} perto className="w-24 shrink-0" />
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold">{c.zone?.name ?? 'Fora das zonas'}, {inicio(c)}</span>
                <span className="block text-texto-secundario">{TIPO_CASO[c.eventType]}</span>
                <span className="block text-texto-secundario">{quantosRegistros(c.registros)}, {duracaoDoCaso(c)}</span>
                {situacao && <span className="block text-texto-secundario">{situacao(c)}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {!semNota && <p className="border-t border-linha px-3.5 py-[9px] text-[13px] text-texto-secundario">
        Quadro de um registro de cada caso, redesenhado a partir da posição e do EPI. {casos.some((c) => c.simulado) ? 'Sem foto (dados simulados).' : 'A foto original fica na placa.'}
      </p>}
    </>
  );
}

export function BlocoCasos({ p, planta, filtros, style }: { p: Painel; planta: Planta | undefined; filtros: URLSearchParams; style?: React.CSSProperties }) {
  const { itens, total, paraRevisar } = p.casos;
  const faltam = paraRevisar - itens.length;
  const q = new URLSearchParams(filtros);
  q.delete('comparar');
  const paraRevisarTodos = new URLSearchParams(q);
  paraRevisarTodos.set('situacao', 'REVISAR');
  const lista = (b: URLSearchParams) => `/app/ocorrencias${b.size ? `?${b}` : ''}`;
  const links = (
    <>
      {faltam > 0 && <Link to={lista(paraRevisarTodos)} className={LINK}>Ver {faltam === 1 ? 'o que falta' : `os ${numero(faltam)} que faltam`}</Link>}
      {total > paraRevisar && <Link to={lista(q)} className={LINK}>Ver todos os {numero(total)} casos</Link>}
    </>
  );
  return (
    <Bloco id="b-casos" titulo="Casos para revisar" style={style}
      acoes={<>
        {paraRevisar > 0 && <span className="text-texto-secundario">{faltam > 0 ? `${numero(itens.length)} de ${numero(paraRevisar)}` : numero(paraRevisar)}</span>}
        <span className="flex gap-x-3.5 max-[899px]:hidden">{links}</span>
      </>}>
      {itens.length === 0 ? <p className="px-3.5 py-3 text-texto-secundario">{total ? 'Nenhum caso para revisar.' : 'Nenhum caso no período.'}</p>
        : <ListaDeCasos casos={itens} planta={planta} comDia={p.periodo.dias > 1} filtros={q.size ? `?${q}` : ''} />}
      {total > 0 && (faltam > 0 || total > paraRevisar) && <p className="flex flex-wrap gap-x-5 border-t border-linha px-3.5 py-2.5 text-[13px] min-[900px]:hidden">{links}</p>}
    </Bloco>
  );
}
