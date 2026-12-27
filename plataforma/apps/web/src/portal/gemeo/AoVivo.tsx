import { CodigoEpi, estadoPresenca, type EstadoPresenca, type EventoResumo, type ZonaPlanta } from '@sst/contracts';
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { mensagemErro } from '@/api/cliente.ts';
import { useDispositivos, useGemeo } from '@/api/consultas.ts';
import { Cena, type Vista } from '@/cena3d/Cena.tsx';
import { COR, COR_PRESENCA } from '@/cena3d/cores.ts';
import { Figuras, type Fonte } from '@/cena3d/Figuras.tsx';
import { Frustum, rotuloCamera } from '@/cena3d/Frustum.tsx';
import { Planta2D } from '@/cena3d/Planta2D.tsx';
import { rastrosAoVivo, zonasEm } from '@/cena3d/rastros.ts';
import { rotulosZonas, Zonas3D } from '@/cena3d/Zonas3D.tsx';
import { numero, relativo } from '@/lib/formato.ts';
import { CabecalhoPagina, Falha, Instante, SeloOrigem, TipoEvento, Vazio } from '@/ui/marcas.tsx';
import { LINK } from '../painel/base.tsx';
import { AbasGemeo, contagemVazia, FerramentasVista, LegendaPresenca, QuadroGemeo, SecaoPainel, SemCena } from './Estrutura.tsx';

const NOME_EPI: Record<CodigoEpi, string> = { HELMET: 'capacete', VEST: 'colete' };

/** Liga a chegada de posições pelo SSE à renderização sob demanda. */
function AoVivoNaCena({ fonte }: { fonte: Fonte }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => rastrosAoVivo.ouvir(invalidate), [invalidate]);
  return <Figuras fonte={fonte} />;
}

/** Resumo das cápsulas para o painel, uma vez por segundo: o painel não acompanha o quadro a quadro. */
function useResumoAoVivo(zonas: ZonaPlanta[]) {
  const [resumo, setResumo] = useState(() => ({ contagem: contagemVazia(), pontos: [] as { x: number; z: number; estado: EstadoPresenca }[], ultima: null as number | null }));
  useEffect(() => {
    const ler = () => {
      const contagem = contagemVazia();
      const pontos = rastrosAoVivo.presentes().map((p) => {
        const estado = estadoPresenca(p.ppe, zonasEm(p, zonas));
        contagem[estado]++;
        return { x: p.x, z: p.z, estado };
      });
      setResumo({ contagem, pontos, ultima: rastrosAoVivo.ultimaChegada });
    };
    ler();
    const t = setInterval(ler, 1000);
    return () => clearInterval(t);
  }, [zonas]);
  return resumo;
}

function corDasZonas(abertos: EventoResumo[]) {
  const cores: Record<string, string> = {};
  for (const e of abertos) {
    if (!e.zone) continue;
    if (e.eventType === 'ZONE_INTRUSION') cores[e.zone.id] = COR.risco;
    else if (cores[e.zone.id] !== COR.risco) cores[e.zone.id] = COR.parcial;
  }
  return cores;
}

export function GemeoAoVivo() {
  const { data: g, error, isPending, refetch } = useGemeo();
  const { data: dispositivos } = useDispositivos();
  const [vista, setVista] = useState<Vista>('perspectiva');
  const [recentrar, setRecentrar] = useState(0);
  const zonas = useMemo(() => g?.planta.zonas.filter((z) => z.active) ?? [], [g]);
  const zonasRef = useRef(zonas);
  zonasRef.current = zonas;
  const fonte = useMemo(() => rastrosAoVivo.fonte(() => zonasRef.current), []);
  const resumo = useResumoAoVivo(zonas);
  const rotulos = useMemo(() => [...rotulosZonas(zonas), ...(g?.planta.camera ? [rotuloCamera(g.planta.camera)] : [])], [zonas, g?.planta.camera]);

  // Posições dos últimos 10 s: a cena abre com quem já está no piso, em vez de esperar o próximo lote.
  useEffect(() => {
    g?.rastros.forEach((l) => rastrosAoVivo.receber(l.deviceId, l.amostras));
  }, [g?.rastros]);

  const abertos = g?.abertos ?? [];
  const cores = useMemo(() => corDasZonas(abertos), [abertos]);
  const abertosPorZona = useMemo(() => {
    const m = new Map<string, number>();
    abertos.forEach((e) => e.zone && m.set(e.zone.id, (m.get(e.zone.id) ?? 0) + 1));
    return m;
  }, [abertos]);
  const dispositivo = dispositivos?.[0];
  const total = Object.values(resumo.contagem).reduce((a, b) => a + b, 0);

  if (error) {
    return (
      <div className="flex flex-col gap-3">
        <CabecalhoPagina titulo="Piso 3D"><AbasGemeo /></CabecalhoPagina>
        <Falha solto mensagem={mensagemErro(error)} tentar={() => void refetch()} />
      </div>
    );
  }

  const rotuloCena = `Planta 3D do piso de ${g ? `${numero(g.planta.piso.widthM, 1)} por ${numero(g.planta.piso.lengthM, 1)} metros` : 'trabalho'}, com ${zonas.length} zonas e ${total} ${total === 1 ? 'pessoa' : 'pessoas'} agora. O painel ao lado traz as mesmas informações em texto.`;

  return (
    <div className="flex flex-col gap-3">
      <CabecalhoPagina titulo="Piso 3D">
        <AbasGemeo />
      </CabecalhoPagina>
      <QuadroGemeo
        rotuloPainel="Estado do piso"
        cena={
          isPending || !g ? (
            <SemCena />
          ) : (
            <Cena
              piso={g.planta.piso}
              rotulo={rotuloCena}
              vista={vista}
              recentrar={recentrar}
              rotulos={rotulos}
              fallback={
                <Planta2D piso={g.planta.piso} zonas={g.planta.zonas} rotulo={rotuloCena}>
                  {(m) => resumo.pontos.map((p, i) => <circle key={i} cx={p.x * m} cy={p.z * m} r={7} fill={COR_PRESENCA[p.estado]} />)}
                </Planta2D>
              }
            >
              <Zonas3D zonas={g.planta.zonas} cores={cores} />
              {g.planta.camera && <Frustum pose={g.planta.camera} piso={g.planta.piso} />}
              <AoVivoNaCena fonte={fonte} />
            </Cena>
          )
        }
        ferramentas={g && <FerramentasVista vista={vista} aoMudar={setVista} aoRecentrar={() => setRecentrar((n) => n + 1)} />}
        painel={
          <>
            <SecaoPainel id="p-cena" titulo="Agora" acoes={g?.simulado && <SeloOrigem />}>
              <p className="mb-2 text-texto-secundario" aria-live="polite">{total === 0 ? 'Ninguém no piso.' : `${total} ${total === 1 ? 'pessoa' : 'pessoas'} no piso.`}</p>
              <LegendaPresenca contagem={resumo.contagem} />
            </SecaoPainel>
            <SecaoPainel id="p-zonas" titulo="Zonas">
              <ul className="flex flex-col gap-2.5">
                {zonas.map((z) => {
                  const n = abertosPorZona.get(z.id) ?? 0;
                  return (
                    <li key={z.id}>
                      <p className="flex justify-between gap-3"><span className="font-semibold">{z.name}</span>{n > 0 && <span className="num">{n} {n === 1 ? 'aberta' : 'abertas'}</span>}</p>
                      <p className="text-texto-secundario">{z.restricted && 'zona de risco, '}{z.requiredEpi.length ? `exige ${z.requiredEpi.map((c) => NOME_EPI[c]).join(' e ')}` : 'sem EPI exigido'}</p>
                    </li>
                  );
                })}
              </ul>
            </SecaoPainel>
            <SecaoPainel id="p-abertos" titulo="Ocorrências abertas" acoes={<Link to="/app/ocorrencias" className={`${LINK} text-[13px]`}>Ver todas</Link>}>
              {abertos.length === 0 ? (
                <div className="-mx-3.5 -my-1"><Vazio titulo="Nenhuma sem fim nas últimas 2 horas." /></div>
              ) : (
                <ul className="-mx-3.5 divide-y divide-linha">
                  {abertos.slice(0, 8).map((e) => (
                    <li key={e.eventId}>
                      <Link to={`/app/ocorrencias/${e.eventId}`} className="block px-3.5 py-2 -outline-offset-2 hover:bg-elevada">
                        <TipoEvento tipo={e.eventType} ppe={e.ppe} />
                        <span className="block text-texto-secundario">{e.zone?.name ?? 'fora das zonas'}, <Instante iso={e.capturedAt} /></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </SecaoPainel>
          </>
        }
        barra={
          <>
            <span>{dispositivo ? <>{dispositivo.name}: <span className="text-texto">{dispositivo.online ? 'recebendo' : 'sem contato'}</span></> : 'Nenhuma placa cadastrada'}</span>
            {dispositivo?.ultimaMetrica && <span>Registros esperando a rede: <span className="text-texto">{dispositivo.ultimaMetrica.outboxPending}</span></span>}
            <span>Última posição: <span className="text-texto">{resumo.ultima ? relativo(new Date(resumo.ultima).toISOString()) : 'nenhuma ainda'}</span></span>
          </>
        }
      />
    </div>
  );
}
