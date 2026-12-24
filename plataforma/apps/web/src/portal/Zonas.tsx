import {
  CodigoEpi, foraDoPiso, ROTULO_SEVERIDADE, validarPoligono, type Severidade, type ZonaPlanta,
} from '@sst/contracts';
import { cn } from 'cn';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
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
import { Input } from '@/ui/input.tsx';
import { Label } from '@/ui/label.tsx';
import { Aviso, CabecalhoPagina, SeveridadeMarca } from '@/ui/marcas.tsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/ui/select.tsx';
import { FerramentasVista, QuadroGemeo, SecaoPainel } from './gemeo/Estrutura.tsx';
import { podeTratar } from './permissoes.ts';

const EPIS: [CodigoEpi, string][] = [['HELMET', 'Capacete'], ['VEST', 'Colete']];
const SEVERIDADES: Severidade[] = ['LOW', 'MEDIUM', 'HIGH'];

type Rascunho = { id: string | null; versaoBase: number | null; name: string; severity: Severidade; restricted: boolean; requiredEpi: CodigoEpi[]; vertices: Vertice[] };

const deZona = (z: ZonaPlanta): Rascunho => ({
  id: z.id, versaoBase: z.version, name: z.name, severity: z.severity, restricted: z.restricted, requiredEpi: [...z.requiredEpi], vertices: z.polygonXZ.map((p) => ({ ...p })),
});
const nova = (): Rascunho => ({ id: null, versaoBase: null, name: '', severity: 'MEDIUM', restricted: false, requiredEpi: ['HELMET', 'VEST'], vertices: [] });

function Historico({ id }: { id: string }) {
  const { data, error, isPending } = useVersoesZona(id);
  if (error) return <Aviso tom="erro">{mensagemErro(error)}</Aviso>;
  if (isPending) return <p className="text-sm text-texto-secundario">Carregando…</p>;
  return (
    <ol className="space-y-2.5">
      {data.map((v) => (
        <li key={v.version} className="text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-medium">Versão {v.version}</span>
            <span className="text-xs text-texto-secundario">{dataHora(v.createdAt)}</span>
          </div>
          <p className="text-xs text-texto-secundario">
            {v.name} · {ROTULO_SEVERIDADE[v.severity].toLowerCase()}{v.restricted && ' · zona de risco'} · {v.requiredEpi.length ? v.requiredEpi.map((c) => (c === 'HELMET' ? 'capacete' : 'colete')).join(' e ') : 'sem EPI exigido'} · {v.polygonXZ.length} vértices
            {v.createdBy && ` · ${v.createdBy.name}`}
          </p>
        </li>
      ))}
    </ol>
  );
}

export function Zonas() {
  const { data: usuario } = useSessao();
  const { data: g } = useGemeo();
  const { data: zonas, error } = useZonas();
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
    () => [...rotulosZonas((zonas ?? []).filter((z) => z.active && z.id !== r?.id)), ...(r ? rotulosVertices(r.vertices) : camera ? [rotuloCamera(camera)] : [])],
    [zonas, r, camera],
  );

  const problema = useMemo(() => {
    if (!r) return null;
    if (r.vertices.length < 3) return `Faltam ${3 - r.vertices.length} ${3 - r.vertices.length === 1 ? 'vértice' : 'vértices'}: a zona precisa de pelo menos 3.`;
    if (foraDoPiso(r.vertices, piso)) return `Todos os vértices precisam ficar dentro do piso de ${numero(piso.widthM, 1)} × ${numero(piso.lengthM, 1)} m.`;
    return validarPoligono(r.vertices);
  }, [r, piso]);

  if (!podeTratar(usuario)) {
    return (
      <>
        <CabecalhoPagina titulo="Zonas" />
        <Aviso>A edição de zonas e regras fica disponível para o técnico de segurança do trabalho e a administração. As zonas vigentes aparecem no gêmeo digital.</Aviso>
      </>
    );
  }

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
        toast.success(`${z.id} salva na versão ${z.version}. A placa aplica a mudança na próxima consulta de configuração, em até 5 s.`);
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
    <>
      <CabecalhoPagina
        titulo="Zonas"
        descricao="Polígonos em metros no piso calibrado, com EPIs exigidos e severidade. Cada gravação cria uma versão nova; os eventos antigos continuam ligados à versão com que foram decididos."
      />
      <QuadroGemeo
        rotuloPainel={r ? 'Edição da zona' : 'Lista de zonas'}
        cena={
          !g ? (
            <div aria-busy="true" aria-label="Carregando a cena" className="size-full bg-grafite" />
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
                      {r.vertices.map((v, i) => <text key={i} x={v.x * m + 6} y={v.z * m - 6} fill="var(--color-texto)" fontFamily="var(--font-mono)" fontSize="11">{i + 1}</text>)}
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
                <Button variant={desenhando ? 'default' : 'outline'} size="sm" className={cn('h-8 text-xs', !desenhando && 'bg-grafite/90')} aria-pressed={desenhando} onClick={() => setDesenhando((d) => !d)}>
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
                {error ? <Aviso tom="erro">{mensagemErro(error)}</Aviso> : (
                  <ul className="-mx-2 space-y-0.5">
                    {zonas?.map((z) => (
                      <li key={z.id}>
                        <button type="button" onClick={() => abrir(deZona(z))} className="w-full rounded-sm px-2 py-2 text-left transition-colors duration-150 hover:bg-elevada">
                          <span className="flex items-baseline justify-between gap-3 text-sm">
                            <span><span className="dado text-texto-secundario">{z.id}</span> {z.name}</span>
                            <span className="dado text-texto-secundario">v{z.version}</span>
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-texto-secundario">
                            <SeveridadeMarca severidade={z.severity} />
                            <span>{z.restricted ? 'Zona de risco' : 'Zona com EPI'}</span>
                            <span>{z.requiredEpi.length ? z.requiredEpi.map((c) => (c === 'HELMET' ? 'capacete' : 'colete')).join(' e ') : 'sem EPI exigido'}</span>
                            {!z.active && <span className="text-texto">Desativada</span>}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </SecaoPainel>
              <SecaoPainel id="z-como" titulo="Como a placa usa as zonas">
                <p className="text-sm text-texto-secundario">
                  A placa consulta a configuração a cada 5 s e decide localmente, com a última versão que recebeu. Sem rede, continua usando a versão em cache.
                  Um ponto sobre a borda da zona conta como dentro.
                </p>
              </SecaoPainel>
            </>
          ) : (
            <form onSubmit={enviar} noValidate>
              <SecaoPainel id="z-dados" titulo={r.id ? `Editar ${r.id}` : 'Nova zona'} acoes={r.versaoBase && <span className="dado text-texto-secundario">a partir da v{r.versaoBase}</span>}>
                <div className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="z-nome">Nome</Label>
                    <Input id="z-nome" value={r.name} onChange={(e) => mudar({ name: e.target.value })} maxLength={80} required aria-invalid={salvar.isError && !r.name.trim() ? true : undefined} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="z-sev">Severidade</Label>
                    <Select value={r.severity} onValueChange={(v) => mudar({ severity: v as Severidade })}>
                      <SelectTrigger id="z-sev" className="w-full"><SelectValue /></SelectTrigger>
                      <SelectContent>{SEVERIDADES.map((s) => <SelectItem key={s} value={s}>{ROTULO_SEVERIDADE[s]}</SelectItem>)}</SelectContent>
                    </Select>
                    <p className="text-xs text-texto-secundario">Define a altura do volume no gêmeo e a severidade dos incidentes abertos a partir desta zona.</p>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Checkbox id="z-risco" checked={r.restricted} onCheckedChange={(v) => mudar({ restricted: v === true })} className="mt-0.5" />
                    <div>
                      <Label htmlFor="z-risco">Zona de risco</Label>
                      <p className="text-xs text-texto-secundario">Sem EPI exigido, a própria entrada já é registrada como ocorrência. Com EPI exigido, a ausência dele vira "entrada em zona de risco".</p>
                    </div>
                  </div>
                  <fieldset>
                    <legend className="text-sm font-medium">EPIs exigidos</legend>
                    <div className="mt-2 flex gap-5">
                      {EPIS.map(([c, rotulo]) => (
                        <div key={c} className="flex items-center gap-2">
                          <Checkbox
                            id={`z-epi-${c}`}
                            checked={r.requiredEpi.includes(c)}
                            onCheckedChange={(v) => mudar({ requiredEpi: v === true ? [...r.requiredEpi, c] : r.requiredEpi.filter((x) => x !== c) })}
                          />
                          <Label htmlFor={`z-epi-${c}`} className="font-normal">{rotulo}</Label>
                        </div>
                      ))}
                    </div>
                  </fieldset>
                </div>
              </SecaoPainel>

              <SecaoPainel
                id="z-vertices"
                titulo="Vértices"
                acoes={
                  <div className="flex items-center gap-2">
                    <Checkbox id="z-snap" checked={snap} onCheckedChange={(v) => setSnap(v === true)} />
                    <Label htmlFor="z-snap" className="text-xs font-normal">Ajustar a 0,25 m</Label>
                  </div>
                }
              >
                {r.vertices.length === 0 ? (
                  <p className="text-sm text-texto-secundario">Clique no piso para marcar os vértices, em ordem, ou adicione pela tabela.</p>
                ) : (
                  <table className="w-full text-sm">
                    <caption className="sr-only">Vértices da zona, em metros</caption>
                    <thead>
                      <tr className="text-left text-xs text-texto-secundario">
                        <th scope="col" className="w-8 pb-1.5 font-normal">#</th>
                        <th scope="col" className="pb-1.5 font-normal">x (m)</th>
                        <th scope="col" className="pb-1.5 font-normal">z (m)</th>
                        <th scope="col" className="w-9 pb-1.5"><span className="sr-only">Remover</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.vertices.map((v, i) => (
                        <tr key={i} className={cn('border-t border-linha', selecionado === i && 'bg-elevada')} onFocus={() => setSelecionado(i)}>
                          <td className="py-1 font-mono text-xs text-texto-secundario">{i + 1}</td>
                          <td className="py-1 pr-2">
                            <Input aria-label={`x do vértice ${i + 1}`} type="number" step={snap ? 0.25 : 0.01} min={0} max={piso.widthM} value={v.x} onChange={(e) => editarVertice(i, 'x', e.target.value)} className="h-8 font-mono text-xs tabular-nums" />
                          </td>
                          <td className="py-1 pr-2">
                            <Input aria-label={`z do vértice ${i + 1}`} type="number" step={snap ? 0.25 : 0.01} min={0} max={piso.lengthM} value={v.z} onChange={(e) => editarVertice(i, 'z', e.target.value)} className="h-8 font-mono text-xs tabular-nums" />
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
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={adicionarVertice}><Plus aria-hidden strokeWidth={1.5} /> Adicionar vértice</Button>
                  {r.vertices.length > 0 && <Button type="button" variant="ghost" size="sm" onClick={() => { mudar({ vertices: [] }); setDesenhando(true); }}>Limpar</Button>}
                </div>
                <div className="mt-3" aria-live="polite">{problema && <Aviso tom={r.vertices.length >= 3 ? 'erro' : 'neutro'}>{problema}</Aviso>}</div>
              </SecaoPainel>

              <SecaoPainel id="z-salvar" titulo="Gravar">
                {salvar.isError && <div className="mb-3"><Aviso tom="erro">{mensagemErro(salvar.error)}</Aviso></div>}
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={!!problema || !r.name.trim() || salvar.isPending || conflito} aria-busy={salvar.isPending}>
                    {r.id ? 'Salvar nova versão' : 'Criar zona'}
                  </Button>
                  <Button type="button" variant="ghost" onClick={fechar}>{conflito ? 'Descartar e recarregar' : 'Voltar à lista'}</Button>
                </div>
                {!r.name.trim() && <p className="mt-2 text-xs text-texto-secundario">Dê um nome à zona para gravar.</p>}
                {zonaAtual && (
                  <div className="mt-4 border-t border-linha pt-4">
                    <p className="text-sm">{zonaAtual.active ? 'Zona ativa: a placa avalia esta zona.' : 'Zona desativada: a placa não avalia esta zona.'}</p>
                    <Button type="button" variant="outline" size="sm" className="mt-2" onClick={alternarAtiva} disabled={ativar.isPending}>
                      {zonaAtual.active ? 'Desativar zona' : 'Reativar zona'}
                    </Button>
                    <p className="mt-2 text-xs text-texto-secundario">Desativar não apaga a zona nem o histórico de eventos ligados a ela.</p>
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
    </>
  );
}
