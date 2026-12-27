import {
  CodigoEpi, foraDoPiso, ROTULO_SEVERIDADE, validarPoligono, type Severidade, type ZonaPlanta,
} from '@sst/contracts';
import { cn } from 'cn';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { ErroApi, mensagemErro } from '@/api/cliente.ts';
import { useAtivarZona, useGemeo, useSalvarZona, useSessao, useVersoesZona, useZonas } from '@/api/consultas.ts';
import { Cena, type Vista } from '@/cena3d/Cena.tsx';
import { COR } from '@/cena3d/cores.ts';
import { ajustar, EditorPoligono, rotulosVertices, type Vertice } from '@/cena3d/EditorPoligono.tsx';
import { Frustum, rotuloCamera } from '@/cena3d/Frustum.tsx';
import { Planta2D } from '@/cena3d/Planta2D.tsx';
import { rotulosZonas, VolumeZona } from '@/cena3d/Zonas3D.tsx';
import { dataHora, numero } from '@/lib/formato.ts';
import { Button } from '@/ui/button.tsx';
import { Checkbox } from '@/ui/checkbox.tsx';
import { Aviso, CabecalhoPagina, Falha, SemPermissao, SeveridadeMarca, Vazio } from '@/ui/marcas.tsx';
import { FerramentasVista, QuadroGemeo, SecaoPainel, SemCena } from './gemeo/Estrutura.tsx';
import { LINK } from './painel/base.tsx';
import { CAMPO } from './painel/Filtros.tsx';
import { podeTratar } from './permissoes.ts';

const EPIS: [CodigoEpi, string][] = [['HELMET', 'Capacete'], ['VEST', 'Colete']];
const exigidos = (z: { requiredEpi: CodigoEpi[] }) => (z.requiredEpi.length ? `exige ${z.requiredEpi.map((c) => (c === 'HELMET' ? 'capacete' : 'colete')).join(' e ')}` : 'sem EPI exigido');
const SEVERIDADES: Severidade[] = ['LOW', 'MEDIUM', 'HIGH'];

type Rascunho = { id: string | null; versaoBase: number | null; name: string; severity: Severidade; restricted: boolean; requiredEpi: CodigoEpi[]; vertices: Vertice[] };

const deZona = (z: ZonaPlanta): Rascunho => ({
  id: z.id, versaoBase: z.version, name: z.name, severity: z.severity, restricted: z.restricted, requiredEpi: [...z.requiredEpi], vertices: z.polygonXZ.map((p) => ({ ...p })),
});
const nova = (): Rascunho => ({ id: null, versaoBase: null, name: '', severity: 'MEDIUM', restricted: false, requiredEpi: ['HELMET', 'VEST'], vertices: [] });

function Marcar({ id, rotulo, marcado, aoMudar }: { id: string; rotulo: ReactNode; marcado: boolean; aoMudar: (v: boolean) => void }) {
  return (
    <span className="flex items-center gap-2 max-[899px]:min-h-11">
      <Checkbox id={id} checked={marcado} onCheckedChange={(v) => aoMudar(v === true)} />
      <label htmlFor={id} className="cursor-pointer max-[899px]:py-2.5">{rotulo}</label>
    </span>
  );
}

function Historico({ id }: { id: string }) {
  const { data, error, isPending, refetch } = useVersoesZona(id);
  if (error) return <div className="-mx-3.5 -my-3"><Falha mensagem={mensagemErro(error)} tentar={() => void refetch()} /></div>;
  if (isPending) return <p className="text-texto-secundario">Carregando</p>;
  return (
    <ol className="num flex flex-col gap-2.5">
      {data.map((v) => (
        <li key={v.version}>
          <p className="flex justify-between gap-3"><span className="font-semibold">Versão {v.version}</span><span className="text-texto-secundario">{dataHora(v.createdAt)}</span></p>
          <p className="text-[13px] text-texto-secundario">
            {v.name}, severidade {ROTULO_SEVERIDADE[v.severity].toLowerCase()}, {v.restricted && 'zona de risco, '}{exigidos(v)}, {v.polygonXZ.length} vértices{v.createdBy && `. Por ${v.createdBy.name}`}
          </p>
        </li>
      ))}
    </ol>
  );
}

export function Zonas() {
  const { data: usuario } = useSessao();
  const { data: g, error: erroPiso, refetch: lerPiso } = useGemeo();
  const { data: zonas, error, isPending, refetch } = useZonas();
  const salvar = useSalvarZona();
  const ativar = useAtivarZona();
  const [r, setR] = useState<Rascunho | null>(null);
  const [desenhando, setDesenhando] = useState(false);
  const [snap, setSnap] = useState(true);
  const [selecionado, setSelecionado] = useState<number | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const [vista, setVista] = useState<Vista>('topo');
  const [recentrar, setRecentrar] = useState(0);
  const piso = useMemo(() => g?.planta.piso ?? { widthM: 6, lengthM: 8 }, [g]);
  const camera = g?.planta.camera;
  const rotulos = useMemo(
    () => [...rotulosZonas((zonas ?? []).filter((z) => z.active && z.id !== r?.id), true), ...(r ? rotulosVertices(r.vertices) : camera ? [rotuloCamera(camera)] : [])],
    [zonas, r, camera],
  );

  const problema = useMemo(() => {
    if (!r) return null;
    if (r.vertices.length < 3) return `Faltam ${3 - r.vertices.length} ${3 - r.vertices.length === 1 ? 'vértice' : 'vértices'}: a zona precisa de pelo menos 3.`;
    if (foraDoPiso(r.vertices, piso)) return `Todos os vértices precisam ficar dentro do piso de ${numero(piso.widthM, 1)} × ${numero(piso.lengthM, 1)} m.`;
    return validarPoligono(r.vertices);
  }, [r, piso]);

  if (!podeTratar(usuario)) return <SemPermissao titulo="Zonas">A edição de zonas e regras fica disponível para o técnico de segurança do trabalho e a administração.</SemPermissao>;

  const mudar = (m: Partial<Rascunho>) => setR((atual) => atual && { ...atual, ...m });
  const abrir = (proximo: Rascunho) => {
    salvar.reset();
    setR(proximo);
    setSelecionado(null);
    setDesenhando(proximo.vertices.length === 0);
    setVista('topo');
  };
  const fechar = () => {
    setR(null);
    setDesenhando(false);
    setSelecionado(null);
    salvar.reset();
  };

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!r || problema) return;
    const corpo = { name: r.name, severity: r.severity, restricted: r.restricted, requiredEpi: r.requiredEpi, polygonXZ: r.vertices };
    salvar.mutate(r.id ? { id: r.id, ...corpo, versaoBase: r.versaoBase! } : { id: null, ...corpo }, {
      onSuccess: (z) => {
        toast.success(`${z.id} salva na versão ${z.version}. A placa aplica a mudança em até 5 s.`);
        setR(deZona(z));
        setDesenhando(false);
      },
    });
  };

  const alternarAtiva = () => {
    if (!r?.id || r.versaoBase === null) return;
    const zona = zonas?.find((z) => z.id === r.id);
    if (!zona) return;
    ativar.mutate({ id: zona.id, active: !zona.active, versaoBase: zona.version }, {
      onSuccess: (z) => toast.success(z.active ? `${z.id} reativada.` : `${z.id} desativada. A placa deixa de avaliá-la em até 5 s.`),
      onError: (erro) => toast.error(mensagemErro(erro)),
    });
  };

  const adicionarVertice = () => {
    if (!r) return;
    const ultimo = r.vertices.at(-1);
    const p = ultimo ? { x: ajustar(ultimo.x + 0.5, snap, piso.widthM), z: ajustar(ultimo.z, snap, piso.lengthM) } : { x: ajustar(piso.widthM / 2, snap, piso.widthM), z: ajustar(piso.lengthM / 2, snap, piso.lengthM) };
    mudar({ vertices: [...r.vertices, p] });
    setSelecionado(r.vertices.length);
  };
  const editarVertice = (i: number, eixo: 'x' | 'z', valor: string) => {
    if (!r) return;
    const n = Number(valor.replace(',', '.'));
    if (!Number.isFinite(n)) return;
    mudar({ vertices: r.vertices.map((v, j) => (j === i ? { ...v, [eixo]: Math.round(n * 100) / 100 } : v)) });
  };

  const zonaAtual = r?.id ? zonas?.find((z) => z.id === r.id) : null;
  const outras = (zonas ?? []).filter((z) => z.active && z.id !== r?.id);
  const rascunhoZona = r && r.vertices.length >= 3 && !problema ? { id: r.id ?? 'nova', name: r.name || 'Nova zona', severity: r.severity, polygonXZ: r.vertices } : null;
  const conflito = salvar.error instanceof ErroApi && salvar.error.codigo === 'ZONE_VERSION_CONFLICT';
  const rotuloCena = r
    ? `Editor de zona em 3D. ${r.vertices.length} vértices; a tabela de vértices do painel permite editar as mesmas coordenadas pelo teclado.`
    : `Planta 3D com ${zonas?.filter((z) => z.active).length ?? 0} zonas ativas. Escolha uma zona no painel para editar.`;

  return (
    <div className="flex flex-col gap-3">
      <CabecalhoPagina titulo="Zonas"><Link to="/app/ajustes" className={LINK}>Voltar aos ajustes</Link></CabecalhoPagina>
      <QuadroGemeo
        rotuloPainel={r ? 'Edição da zona' : 'Lista de zonas'}
        cena={
          !g ? (
            <SemCena erro={erroPiso} tentar={() => void lerPiso()} />
          ) : (
            <Cena
              piso={piso}
              rotulo={rotuloCena}
              subdivisao={!!r}
              vista={vista}
              recentrar={recentrar}
              controlesAtivos={!arrastando}
              rotulos={rotulos}
              fallback={
                <Planta2D piso={piso} zonas={outras} rotulo={rotuloCena}>
                  {(m) => r && r.vertices.length > 0 && (
                    <g>
                      <polygon points={r.vertices.map((v) => `${v.x * m},${v.z * m}`).join(' ')} fill="var(--color-texto)" fillOpacity="0.12" stroke={problema ? 'var(--color-risco)' : 'var(--color-texto)'} />
                      {r.vertices.map((v, i) => <text key={i} x={v.x * m + 6} y={v.z * m - 6} fill="var(--color-texto)" fontSize="11">{i + 1}</text>)}
                    </g>
                  )}
                </Planta2D>
              }
            >
              {outras.map((z) => <VolumeZona key={`${z.id}@${z.version}`} zona={z} opacidade={r ? 0.06 : 0.12} />)}
              {!r && g.planta.camera && <Frustum pose={g.planta.camera} piso={g.planta.piso} />}
              {rascunhoZona && <VolumeZona zona={rascunhoZona} cor={COR.texto} destaque opacidade={0.18} />}
              {r && (
                <EditorPoligono
                  vertices={r.vertices}
                  aoMudar={(vertices) => mudar({ vertices })}
                  desenhando={desenhando}
                  snap={snap}
                  piso={piso}
                  selecionado={selecionado}
                  aoSelecionar={setSelecionado}
                  aoArrastar={setArrastando}
                  invalido={r.vertices.length >= 3 && !!problema}
                />
              )}
            </Cena>
          )
        }
        ferramentas={
          g && (
            <>
              <FerramentasVista vista={vista} aoMudar={setVista} aoRecentrar={() => setRecentrar((n) => n + 1)} />
              {r && (
                <Button variant={desenhando ? 'default' : 'outline'} size="sm" aria-pressed={desenhando} onClick={() => setDesenhando((d) => !d)}>
                  <Pencil aria-hidden strokeWidth={1.5} /> {desenhando ? 'Clique no piso para adicionar vértices' : 'Desenhar no piso'}
                </Button>
              )}
            </>
          )
        }
        painel={
          !r ? (
            <>
              <SecaoPainel id="z-lista" titulo="Zonas" acoes={<Button size="sm" onClick={() => abrir(nova())}><Plus aria-hidden strokeWidth={1.5} /> Nova zona</Button>}>
                {error ? <div className="-mx-3.5"><Falha mensagem={mensagemErro(error)} tentar={() => void refetch()} /></div> : isPending ? <p className="text-texto-secundario">Carregando</p>
                  : zonas.length === 0 ? <div className="-mx-3.5"><Vazio titulo="Nenhuma zona cadastrada." /></div> : (
                    <ul className="-mx-3.5 divide-y divide-linha border-t border-linha">
                      {zonas.map((z) => (
                        <li key={z.id}>
                          <button type="button" onClick={() => abrir(deZona(z))} className="w-full cursor-pointer px-3.5 py-2 text-left -outline-offset-2 hover:bg-elevada">
                            <span className="num flex justify-between gap-3">
                              <span><span className="text-texto-secundario">{z.id}</span> <span className="font-semibold">{z.name}</span></span>
                              <span className="text-texto-secundario">versão {z.version}</span>
                            </span>
                            <span className="flex flex-wrap items-center gap-x-3 text-texto-secundario">
                              <SeveridadeMarca severidade={z.severity} />
                              <span>{z.restricted && 'zona de risco, '}{exigidos(z)}</span>
                              {!z.active && <span className="text-texto">Desativada</span>}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
              </SecaoPainel>
              <SecaoPainel id="z-como" titulo="Como a placa usa as zonas">
                <p className="text-texto-secundario">A placa busca as zonas a cada 5 s. Sem rede, usa a última versão recebida.</p>
              </SecaoPainel>
            </>
          ) : (
            <form onSubmit={enviar} noValidate>
              <SecaoPainel id="z-dados" titulo={r.id ? `Editar ${r.id}` : 'Nova zona'} acoes={r.versaoBase && <span className="num text-[13px] text-texto-secundario">versão {r.versaoBase}</span>}>
                <div className="flex flex-col gap-2.5">
                  <label className="text-texto-secundario">Nome
                    <input value={r.name} onChange={(e) => mudar({ name: e.target.value })} maxLength={80} required aria-invalid={salvar.isError && !r.name.trim() ? true : undefined} className={CAMPO} />
                  </label>
                  <label className="text-texto-secundario">Severidade
                    <select value={r.severity} onChange={(e) => mudar({ severity: e.target.value as Severidade })} className={CAMPO}>
                      {SEVERIDADES.map((s) => <option key={s} value={s}>{ROTULO_SEVERIDADE[s]}</option>)}
                    </select>
                  </label>
                  <div>
                    <Marcar id="z-risco" rotulo="Zona de risco" marcado={r.restricted} aoMudar={(v) => mudar({ restricted: v })} />
                    <p className="mt-1 text-[13px] text-texto-secundario">Sem EPI exigido, entrar já é ocorrência. Com EPI exigido, entrar sem ele é.</p>
                  </div>
                  <fieldset>
                    <legend className="text-texto-secundario">EPIs exigidos</legend>
                    <div className="mt-1 flex gap-5">
                      {EPIS.map(([c, rotulo]) => (
                        <Marcar key={c} id={`z-epi-${c}`} rotulo={rotulo} marcado={r.requiredEpi.includes(c)} aoMudar={(v) => mudar({ requiredEpi: v ? [...r.requiredEpi, c] : r.requiredEpi.filter((x) => x !== c) })} />
                      ))}
                    </div>
                  </fieldset>
                </div>
              </SecaoPainel>

              <SecaoPainel
                id="z-vertices"
                titulo="Vértices"
                acoes={<span className="text-[13px]"><Marcar id="z-snap" rotulo="Ajustar a 0,25 m" marcado={snap} aoMudar={setSnap} /></span>}
              >
                {r.vertices.length === 0 ? (
                  <p className="text-texto-secundario">Clique no piso para marcar os vértices, em ordem.</p>
                ) : (
                  <table className="num w-full">
                    <caption className="sr-only">Vértices da zona, em metros</caption>
                    <thead>
                      <tr className="text-left text-[13px] text-texto-secundario">
                        <th scope="col" className="w-8 pb-1.5 font-normal">#</th>
                        <th scope="col" className="pb-1.5 font-normal">x (m)</th>
                        <th scope="col" className="pb-1.5 font-normal">z (m)</th>
                        <th scope="col" className="w-9 pb-1.5"><span className="sr-only">Remover</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.vertices.map((v, i) => (
                        <tr key={i} className={cn('border-t border-linha', selecionado === i && 'bg-elevada')} onFocus={() => setSelecionado(i)}>
                          <td className="py-1 text-texto-secundario">{i + 1}</td>
                          <td className="py-1 pr-2">
                            <input aria-label={`x do vértice ${i + 1}`} type="number" step={snap ? 0.25 : 0.01} min={0} max={piso.widthM} value={v.x} onChange={(e) => editarVertice(i, 'x', e.target.value)} className={cn(CAMPO, 'mt-0 min-[900px]:min-h-8')} />
                          </td>
                          <td className="py-1 pr-2">
                            <input aria-label={`z do vértice ${i + 1}`} type="number" step={snap ? 0.25 : 0.01} min={0} max={piso.lengthM} value={v.z} onChange={(e) => editarVertice(i, 'z', e.target.value)} className={cn(CAMPO, 'mt-0 min-[900px]:min-h-8')} />
                          </td>
                          <td className="py-1 text-right">
                            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remover vértice ${i + 1}`} onClick={() => { mudar({ vertices: r.vertices.filter((_, j) => j !== i) }); setSelecionado(null); }}>
                              <Trash2 strokeWidth={1.5} />
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={adicionarVertice}><Plus aria-hidden strokeWidth={1.5} /> Adicionar vértice</Button>
                  {r.vertices.length > 0 && <Button type="button" variant="outline" size="sm" onClick={() => { mudar({ vertices: [] }); setDesenhando(true); }}>Limpar</Button>}
                </div>
                <div className="mt-2.5" aria-live="polite">{problema && <Aviso tom={r.vertices.length >= 3 ? 'erro' : 'neutro'}>{problema}</Aviso>}</div>
              </SecaoPainel>

              <SecaoPainel id="z-salvar" titulo="Gravar">
                {salvar.isError && <div className="mb-3"><Aviso tom="erro">{mensagemErro(salvar.error)}</Aviso></div>}
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={!!problema || !r.name.trim() || salvar.isPending || conflito} aria-busy={salvar.isPending}>
                    {r.id ? 'Salvar nova versão' : 'Criar zona'}
                  </Button>
                  <Button type="button" variant="outline" onClick={fechar}>{conflito ? 'Descartar e recarregar' : 'Voltar à lista'}</Button>
                </div>
                {!r.name.trim() && <p className="mt-2 text-[13px] text-texto-secundario">Dê um nome à zona para gravar.</p>}
                {zonaAtual && (
                  <div className="mt-3 border-t border-linha pt-3">
                    <p>{zonaAtual.active ? 'Zona ativa: a placa avalia esta zona.' : 'Zona desativada: a placa não avalia esta zona.'}</p>
                    <Button type="button" variant="outline" size="sm" className="mt-2" onClick={alternarAtiva} disabled={ativar.isPending}>
                      {zonaAtual.active ? 'Desativar zona' : 'Reativar zona'}
                    </Button>
                    <p className="mt-2 text-[13px] text-texto-secundario">Desativar não apaga a zona nem os registros dela.</p>
                  </div>
                )}
              </SecaoPainel>

              {r.id && (
                <SecaoPainel id="z-historico" titulo="Versões">
                  <Historico id={r.id} />
                </SecaoPainel>
              )}
            </form>
          )
        }
      />
    </div>
  );
}
