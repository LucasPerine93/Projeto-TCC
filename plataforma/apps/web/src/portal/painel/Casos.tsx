import type { CasoResumo, EstadoEpiCaso, Painel, Planta } from '@sst/contracts';
import { cn } from 'cn';
import { Link } from 'react-router';
import { diaMes, horaMin, numero, tempo } from '@/lib/formato.ts';
import { QuadroReconstituido } from '@/ui/QuadroReconstituido.tsx';
import { Bloco, LINK } from './base.tsx';

const TIPO: Record<CasoResumo['eventType'], string> = { ZONE_INTRUSION: 'Entrada em zona de risco', PPE_MISSING: 'EPI faltando' };
const EPI: Record<EstadoEpiCaso, string> = { SEM: 'sem', COM: 'com', SEM_VERIFICACAO: 'sem verificação', NAO_EXIGIDO: 'não exigido' };

const duracao = (c: CasoResumo) => (c.duracaoS === null ? 'fim não registrado' : tempo(c.duracaoS));
const registros = (n: number) => `${numero(n)} ${n === 1 ? 'registro' : 'registros'}`;

/** Losango para zona de risco, círculo para EPI: a forma diz o mesmo que a cor. */
function MarcaTipo({ tipo }: { tipo: CasoResumo['eventType'] }) {
  return (
    <svg aria-hidden width="12" height="12" viewBox="0 0 12 12" className="shrink-0">
      {tipo === 'ZONE_INTRUSION' ? <path d="M6 1L11 6L6 11L1 6Z" fill="var(--color-risco)" /> : <circle cx="6" cy="6" r="4.5" fill="var(--color-parcial)" />}
    </svg>
  );
}
const Epi = ({ estado }: { estado: EstadoEpiCaso }) => <span className={estado === 'SEM' ? 'font-semibold' : 'text-texto-secundario'}>{EPI[estado]}</span>;

export function BlocoCasos({ p, planta, todos, style }: { p: Painel; planta: Planta | undefined; todos: string; style?: React.CSSProperties }) {
  const { itens, total, paraRevisar } = p.casos;
  const zona = (c: CasoResumo) => planta?.zonas.find((z) => z.id === c.zone?.id);
  // Com vários dias na lista, só a hora não diz quando foi.
  const inicio = (c: CasoResumo) => (p.periodo.dias > 1 ? `${diaMes(c.inicio)} ${horaMin(c.inicio)}` : horaMin(c.inicio));
  const simulado = itens.some((c) => c.simulado);
  return (
    <Bloco id="b-casos" titulo="Casos para revisar" style={style}
      acoes={<>
        {total > 0 && <Link to={todos} className={cn(LINK, 'max-[899px]:hidden')}>Ver todos os {numero(total)}</Link>}
        <span className="text-sm text-texto-secundario min-[900px]:hidden">{numero(paraRevisar)}</span>
      </>}>
      {itens.length === 0 ? <p className="px-3.5 py-3 text-texto-secundario">{total ? 'Nenhum caso para revisar.' : 'Nenhum caso no período.'}</p> : (
        <>
          <div className="hidden overflow-x-auto min-[900px]:block">
            <table className="grade min-w-[690px]">
              <thead>
                <tr><th scope="col">Quadro</th><th scope="col">Tipo</th><th scope="col">Zona</th><th scope="col">Início</th><th scope="col">Duração</th><th scope="col" className="direita">Registros</th><th scope="col">Capacete</th><th scope="col">Colete</th></tr>
              </thead>
              <tbody>
                {itens.map((c) => (
                  <tr key={c.id} className="relative hover:bg-elevada">
                    <td><QuadroReconstituido planta={planta} zona={zona(c)} quadro={c.quadro} perto className="w-[85px]" /></td>
                    <td>
                      <Link to={`/app/ocorrencias/${c.id}`} className="flex items-center gap-[7px] font-semibold whitespace-nowrap after:absolute after:inset-0">
                        <MarcaTipo tipo={c.eventType} />{TIPO[c.eventType]}
                      </Link>
                    </td>
                    <td>{c.zone?.name ?? 'fora das zonas'}</td>
                    <td className="whitespace-nowrap">{inicio(c)}</td>
                    <td className="whitespace-nowrap">{duracao(c)}</td>
                    <td className="direita">{numero(c.registros)}</td>
                    <td><Epi estado={c.epi.helmet} /></td>
                    <td><Epi estado={c.epi.vest} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="divide-y divide-linha min-[900px]:hidden">
            {itens.map((c) => (
              <li key={c.id}>
                <Link to={`/app/ocorrencias/${c.id}`} className="flex items-center gap-3 px-3.5 py-[9px]">
                  <QuadroReconstituido planta={planta} zona={zona(c)} quadro={c.quadro} perto className="w-24 shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-[15px] font-semibold">{c.zone?.name ?? 'Fora das zonas'}, {inicio(c)}</span>
                    <span className="block text-texto-secundario">{TIPO[c.eventType]}</span>
                    <span className="block text-texto-secundario">{registros(c.registros)}, {duracao(c)}</span>
                  </span>
                </Link>
              </li>
            ))}
            <li className="px-3.5 py-2.5 text-[13px]"><Link to={todos} className={LINK}>Ver todos os {numero(total)}</Link></li>
          </ul>
          <p className="border-t border-linha px-3.5 py-[9px] text-[13px] text-texto-secundario">
            Quadros redesenhados a partir da posição e do EPI. {simulado ? 'Sem foto (dados simulados).' : 'A foto original fica na placa.'}
          </p>
        </>
      )}
    </Bloco>
  );
}
