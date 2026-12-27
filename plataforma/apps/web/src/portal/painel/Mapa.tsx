import type { Painel, Planta } from '@sst/contracts';
import { cn } from 'cn';
import { useState } from 'react';
import { Link } from 'react-router';
import { numero, tempo } from '@/lib/formato.ts';
import { Bloco, BotaoTabela, LINK, tempoOuNada, useLargura } from './base.tsx';

const PERIODO_3D = { hoje: '24h', ontem: '7d', '7d': '7d', '30d': '30d' } as const;

/**
 * Piso visto de cima, com o comprimento (z) na horizontal. É a vista de cima girada um quarto de volta, sem espelhar:
 * x = 0 fica embaixo e z = 0 à esquerda.
 */
export function BlocoMapa({ p, planta, zonaFiltrada, style }: { p: Painel; planta: Planta | undefined; zonaFiltrada: string | undefined; style?: React.CSSProperties }) {
  const [tabela, setTabela] = useState(false);
  const [ref, largura] = useLargura<HTMLDivElement>(480);
  const { mapa } = p;
  const { widthM: X, lengthM: Z } = mapa.piso;
  const porRisco = mapa.base === 'risco';
  const m = (largura - 2) / Z;
  const cel = mapa.celulaM * m;
  const px = (z: number) => 1 + z * m;
  const py = (x: number) => 1 + (X - x) * m;
  const zonas = (planta?.zonas ?? []).filter((z) => z.active && (!zonaFiltrada || z.id === zonaFiltrada));
  // O total da zona vem sempre do agregado, não das posições do mapa.
  const total = (id: string) => p.porZona.find((z) => z.zoneId === id)?.risco.valor ?? null;
  const escrever = (v: number) => (porRisco ? tempo(v) : `${numero(v)} ${v === 1 ? 'ocorrência' : 'ocorrências'}`);
  const titulo = porRisco ? 'Tempo em risco no piso' : 'Ocorrências no piso';
  const maiores = [...mapa.celulas].sort((a, b) => b.valor - a.valor);
  const faixa = (i: number) => `${numero(i * mapa.celulaM, 1)} a ${numero((i + 1) * mapa.celulaM, 1)} m`;
  return (
    <Bloco id="b-mapa" titulo={titulo} style={style}
      acoes={<>
        <BotaoTabela aberta={tabela} aoMudar={setTabela} de={titulo.toLowerCase()} />
        <Link to={`/app/piso/calor?base=${mapa.base}&periodo=${PERIODO_3D[p.periodo.tipo]}`} className={LINK}>Abrir em 3D</Link>
      </>}>
      <div className="p-3.5">
        <div ref={ref} className="min-w-0">
          {tabela ? (
            <div className="max-h-[360px] overflow-y-auto" tabIndex={0} role="region" aria-label={`${titulo}, em tabela`}>
              <table className="grade">
                <thead><tr><th scope="col">Largura do piso (x)</th><th scope="col">Comprimento (z)</th><th scope="col" className="direita">{porRisco ? 'Tempo em risco' : 'Ocorrências'}</th></tr></thead>
                <tbody>{maiores.map((c) => <tr key={`${c.i}-${c.k}`}><td>{faixa(c.i)}</td><td>{faixa(c.k)}</td><td className="direita">{porRisco ? tempo(c.valor) : numero(c.valor)}</td></tr>)}</tbody>
              </table>
            </div>
          ) : (
            <div className="relative">
              <svg width={largura} height={X * m + 2} role="img" className="block"
                aria-label={`${titulo}, piso de ${numero(X)} por ${numero(Z)} metros. ${zonas.map((z) => `${z.name}: ${tempoOuNada(total(z.id))}`).join('. ')}.`}>
                <rect x={1} y={1} width={Z * m} height={X * m} fill="var(--color-grafite)" stroke="var(--color-borda-controle)" />
                {mapa.celulas.map((c) => (
                  <rect key={`${c.i}-${c.k}`} x={px(c.k * mapa.celulaM)} y={py((c.i + 1) * mapa.celulaM)} width={cel - 1} height={cel - 1} fill="var(--color-risco)" fillOpacity={0.07 + 0.85 * Math.sqrt(c.valor / (mapa.maximo || 1))}>
                    <title>{escrever(c.valor)}</title>
                  </rect>
                ))}
                {zonas.map((z) => (
                  <polygon key={z.id} points={z.polygonXZ.map((v) => `${px(v.z)},${py(v.x)}`).join(' ')} fill="none" stroke="var(--color-texto)" strokeWidth="1.4" strokeDasharray={z.restricted ? undefined : '5 4'} />
                ))}
              </svg>
              {zonas.map((z) => {
                const [zs, xs] = [z.polygonXZ.map((v) => v.z), z.polygonXZ.map((v) => v.x)];
                return (
                  <span key={z.id} aria-hidden className={cn('pointer-events-none absolute truncate px-1 text-xs leading-5 font-semibold min-[900px]:px-[7px] min-[900px]:py-px min-[900px]:text-[13px]', z.restricted ? 'bg-texto text-superficie' : 'bg-superficie')}
                    style={{ left: px(Math.min(...zs)), top: py(Math.max(...xs)), maxWidth: largura - px(Math.min(...zs)) }}>
                    {z.name}, {tempoOuNada(total(z.id))}
                  </span>
                );
              })}
              {!mapa.celulas.length && <p className="absolute inset-x-0 bottom-3 text-center"><span className="bg-superficie px-2 py-1 text-[13px]">{porRisco ? 'Nenhuma posição de risco gravada' : 'Nenhuma ocorrência com posição'}</span></p>}
              <p aria-hidden className="num mt-0.5 flex justify-between text-xs text-texto-secundario"><span>0 m</span><span>{numero(Z)} m</span></p>
            </div>
          )}
        </div>
        {!tabela && (
          <p className="mt-1.5 flex items-center gap-2 text-[13px] text-texto-secundario">
            menos<span aria-hidden className="h-[9px] w-[110px] border border-linha" style={{ background: 'linear-gradient(90deg, transparent, var(--color-risco))' }} />{porRisco ? 'mais tempo em risco' : 'mais ocorrências'}
          </p>
        )}
      </div>
    </Bloco>
  );
}
