import { BaseCalor, pontoEmPoligono, type CelulaCalor, type MapaCalor as TMapaCalor } from '@sst/contracts';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { mensagemErro } from '@/api/cliente.ts';
import { useCalor, useGemeo } from '@/api/consultas.ts';
import { alturaCalor, Calor3D, corCalor } from '@/cena3d/Calor3D.tsx';
import { Cena, type Vista } from '@/cena3d/Cena.tsx';
import { Planta2D } from '@/cena3d/Planta2D.tsx';
import { rotulosZonas, Zonas3D } from '@/cena3d/Zonas3D.tsx';
import { dataHora, numero } from '@/lib/formato.ts';
import { Label } from '@/ui/label.tsx';
import { Aviso, CabecalhoPagina, SeloOrigem } from '@/ui/marcas.tsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/ui/select.tsx';
import { AbasGemeo, FerramentasVista, QuadroGemeo, SecaoPainel } from './Estrutura.tsx';

const HORA = 3_600_000;
const PERIODOS = { '1h': ['Última hora', 1], '24h': ['Últimas 24 horas', 24], '7d': ['Últimos 7 dias', 168], '30d': ['Últimos 30 dias', 720] } as const;
type Periodo = keyof typeof PERIODOS;
/** Permanência e tempo em risco vêm das posições, guardadas por 24 h: períodos maiores ficariam incompletos. */
const PERIODOS_BASE: Record<BaseCalor, Periodo[]> = { eventos: ['1h', '24h', '7d', '30d'], permanencia: ['1h', '24h'], risco: ['1h', '24h'] };

const BASES: Record<BaseCalor, { rotulo: string; explica: string }> = {
  eventos: {
    rotulo: 'Ocorrências',
    explica: 'Conta, em cada célula, os eventos de EPI exigido não detectado e de entrada em zona de risco, pela posição em que foram observados. Encerramentos e "não foi possível verificar" não contam. Eventos marcados como detecção incorreta continuam contados, como nos indicadores.',
  },
  permanencia: {
    rotulo: 'Permanência',
    explica: 'Conta, em cada célula, os segundos em que algum rastro esteve ali. Mostra onde as pessoas passam tempo, sem dizer quem: as posições não têm identidade e são apagadas depois de 24 horas.',
  },
  risco: {
    rotulo: 'Tempo em risco',
    explica: 'Conta, em cada célula, os segundos em que alguém estava em zona de risco ou sem um EPI que a zona exige. Usa as posições, apagadas depois de 24 horas.',
  },
};

const intervaloCelula = (c: CelulaCalor, m: number) =>
  `x ${numero(c.i * m, 1)}–${numero((c.i + 1) * m, 1)} m · z ${numero(c.k * m, 1)}–${numero((c.k + 1) * m, 1)} m`;

function rotuloValor(base: BaseCalor, v: number) {
  if (base === 'eventos') return `${numero(v)} ${v === 1 ? 'ocorrência' : 'ocorrências'}`;
  const oQue = base === 'risco' ? 'em risco' : 'de permanência';
  return v < 120 ? `${numero(v)} s ${oQue}` : `${numero(v / 60, 1)} min ${oQue}`;
}

export function MapaCalor() {
  const [busca, setBusca] = useSearchParams();
  const base: BaseCalor = BaseCalor.safeParse(busca.get('base')).data ?? 'eventos';
  const pedido = busca.get('periodo') as Periodo | null;
  const periodo: Periodo = pedido && PERIODOS_BASE[base].includes(pedido) ? pedido : '24h';
  const [vista, setVista] = useState<Vista>('perspectiva');
  const [recentrar, setRecentrar] = useState(0);
  // Período arredondado ao minuto: a chave da consulta fica estável entre renderizações.
  const { de, ate } = useMemo(() => {
    const fim = Math.ceil(Date.now() / 60_000) * 60_000;
    return { de: new Date(fim - PERIODOS[periodo][1] * HORA).toISOString(), ate: new Date(fim).toISOString() };
  }, [periodo]);
  const { data: g } = useGemeo();
  const { data: mapa, error, isPending, isFetching } = useCalor(base, de, ate);
  const zonas = useMemo(() => g?.planta.zonas ?? [], [g]);
  const [apontada, setApontada] = useState<CelulaCalor | null>(null);
  const rotulos = useMemo(() => {
    const r = rotulosZonas(zonas.filter((z) => z.active));
    if (apontada && mapa) {
      r.push({
        id: 'celula', x: (apontada.i + 0.5) * mapa.celulaM, y: alturaCalor(apontada.valor / (mapa.maximo || 1)) + 0.12, z: (apontada.k + 0.5) * mapa.celulaM, centro: true,
        conteudo: <span className="block rounded-sm border border-linha bg-elevada px-2 py-1 text-xs text-texto">{intervaloCelula(apontada, mapa.celulaM)} · {rotuloValor(base, apontada.valor)}</span>,
      });
    }
    return r;
  }, [zonas, apontada, mapa, base]);

  const definir = (mudanca: Record<string, string>) => {
    const p = new URLSearchParams(busca);
    Object.entries(mudanca).forEach(([k, v]) => p.set(k, v));
    if (!PERIODOS_BASE[p.get('base') as BaseCalor ?? 'eventos']?.includes(p.get('periodo') as Periodo)) p.set('periodo', '24h');
    setBusca(p, { replace: true });
  };

  const maiores = useMemo(() => [...(mapa?.celulas ?? [])].sort((a, b) => b.valor - a.valor).slice(0, 8), [mapa]);
  const zonaDaCelula = (c: CelulaCalor, m: TMapaCalor) => {
    const centro = { x: (c.i + 0.5) * m.celulaM, z: (c.k + 0.5) * m.celulaM };
    return zonas.filter((z) => z.active && pontoEmPoligono(centro, z.polygonXZ)).map((z) => z.id).join(', ') || '—';
  };

  const rotuloCena = mapa
    ? `Mapa de calor em 3D: ${BASES[base].rotulo.toLowerCase()} em células de ${numero(mapa.celulaM, 1)} m, de ${dataHora(mapa.de)} a ${dataHora(mapa.ate)}. Total ${rotuloValor(base, mapa.total)}; a tabela do painel lista as células com mais registros.`
    : 'Mapa de calor em 3D';

  return (
    <>
      <CabecalhoPagina titulo="Gêmeo digital" descricao="Onde as coisas acontecem no piso, somadas em células de 0,5 m. Escolha o que é contado e o período.">
        <AbasGemeo />
      </CabecalhoPagina>
      <QuadroGemeo
        rotuloPainel="Mapa de calor"
        cena={
          !g || !mapa ? (
            <div aria-busy="true" aria-label="Carregando a cena" className="size-full bg-grafite" />
          ) : (
            <Cena
              piso={g.planta.piso}
              rotulo={rotuloCena}
              vista={vista}
              recentrar={recentrar}
              rotulos={rotulos}
              fallback={
                <Planta2D piso={g.planta.piso} zonas={zonas} rotulo={rotuloCena}>
                  {(m) => mapa.celulas.map((c) => (
                    <rect key={`${c.i},${c.k}`} x={c.i * mapa.celulaM * m} y={c.k * mapa.celulaM * m} width={mapa.celulaM * m} height={mapa.celulaM * m} fill={`#${corCalor(c.valor / (mapa.maximo || 1)).getHexString()}`} />
                  ))}
                </Planta2D>
              }
            >
              <Zonas3D zonas={zonas} />
              <Calor3D mapa={mapa} apontada={apontada} aoApontar={setApontada} />
            </Cena>
          )
        }
        ferramentas={g && <FerramentasVista vista={vista} aoMudar={setVista} aoRecentrar={() => setRecentrar((n) => n + 1)} />}
        painel={
          <>
            <SecaoPainel id="c-base" titulo="O que é contado" acoes={mapa?.simulado && <SeloOrigem />}>
              <fieldset>
                <legend className="sr-only">Base do mapa</legend>
                <div className="inline-flex w-full rounded-sm border border-linha p-0.5">
                  {(Object.keys(BASES) as BaseCalor[]).map((b) => (
                    <label key={b} className="flex-1">
                      <input type="radio" name="base" value={b} checked={base === b} onChange={() => definir({ base: b })} className="peer sr-only" />
                      <span className="flex h-8 cursor-pointer items-center justify-center rounded-[1px] px-2 text-sm text-texto-secundario transition-colors duration-150 peer-checked:bg-elevada peer-checked:font-medium peer-checked:text-texto peer-focus-visible:outline-2 peer-focus-visible:outline-texto hover:text-texto">
                        {BASES[b].rotulo}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <p className="mt-3 text-sm text-texto-secundario">{BASES[base].explica}</p>
              <div className="mt-4 space-y-1.5">
                <Label htmlFor="c-periodo">Período</Label>
                <Select value={periodo} onValueChange={(v) => definir({ periodo: v })}>
                  <SelectTrigger id="c-periodo" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>{PERIODOS_BASE[base].map((p) => <SelectItem key={p} value={p}>{PERIODOS[p][0]}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </SecaoPainel>
            <SecaoPainel id="c-escala" titulo="Escala">
              {error ? <Aviso tom="erro">{mensagemErro(error)}</Aviso> : isPending || !mapa ? <p className="text-sm text-texto-secundario">Carregando…</p> : (
                <div aria-busy={isFetching}>
                  {mapa.alemDaRetencao && <div className="mb-3"><Aviso>Parte do período está além das 24 h em que as posições ficam guardadas.</Aviso></div>}
                  <div aria-hidden className="h-2 rounded-[1px]" style={{ background: `linear-gradient(to right, #${corCalor(0).getHexString()}, #${corCalor(1).getHexString()})` }} />
                  <div className="mt-1 flex justify-between text-xs text-texto-secundario">
                    <span className="num">0</span>
                    <span className="num">{rotuloValor(base, mapa.maximo)}</span>
                  </div>
                  <p className="mt-2 text-xs text-texto-secundario">Altura e tom proporcionais à célula com mais registros. Célula sem registro não aparece.</p>
                  <dl className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5 text-sm">
                    <dt className="text-texto-secundario">Total no período</dt>
                    <dd className="num text-right">{rotuloValor(base, mapa.total)}</dd>
                    <dt className="text-texto-secundario">Células com registro</dt>
                    <dd className="num text-right">{numero(mapa.celulas.length)}</dd>
                  </dl>
                  <p className="mt-2 text-xs text-texto-secundario">De {dataHora(mapa.de)} a {dataHora(mapa.ate)}.</p>
                </div>
              )}
            </SecaoPainel>
            <SecaoPainel id="c-maiores" titulo="Células com mais registros">
              {mapa && maiores.length === 0 ? (
                <p className="text-sm text-texto-secundario">{base === 'eventos' ? 'Nenhuma ocorrência com posição no período.' : 'Nenhuma posição recebida no período.'}</p>
              ) : mapa && (
                <table className="w-full text-sm">
                  <caption className="sr-only">Células com mais registros</caption>
                  <thead>
                    <tr className="text-left text-xs text-texto-secundario">
                      <th scope="col" className="pb-1.5 font-normal">Célula</th>
                      <th scope="col" className="pb-1.5 font-normal">Zona</th>
                      <th scope="col" className="pb-1.5 text-right font-normal">{base === 'eventos' ? 'Ocorrências' : 'Segundos'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {maiores.map((c) => (
                      <tr key={`${c.i},${c.k}`} className="border-t border-linha">
                        <td className="py-1.5 pr-2 font-mono text-xs tabular-nums">{numero(c.i * mapa.celulaM, 1)}; {numero(c.k * mapa.celulaM, 1)}</td>
                        <td className="py-1.5 pr-2 font-mono text-xs text-texto-secundario">{zonaDaCelula(c, mapa)}</td>
                        <td className="num py-1.5 text-right">{numero(c.valor)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {mapa && maiores.length > 0 && <p className="mt-2 text-xs text-texto-secundario">Célula indicada pelo canto de menor x; z, em metros.</p>}
            </SecaoPainel>
          </>
        }
      />
    </>
  );
}
