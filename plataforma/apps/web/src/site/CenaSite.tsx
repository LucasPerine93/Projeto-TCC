import { pontoEmPoligono, type PontoXZ } from '@sst/contracts';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import {
  BoxGeometry, BufferGeometry, CapsuleGeometry, Color, CylinderGeometry, DoubleSide, EdgesGeometry, Float32BufferAttribute, Group,
  InstancedMesh, Line, LineBasicMaterial, LineDashedMaterial, Matrix4, MeshBasicMaterial, MeshLambertMaterial, PerspectiveCamera,
  PlaneGeometry, RingGeometry, SphereGeometry, Vector3,
} from 'three';
import { COR } from '@/cena3d/cores.ts';
import { Frustum } from '@/cena3d/Frustum.tsx';
import { geometriaZona } from '@/cena3d/Zonas3D.tsx';
import {
  CAMERA, CANTOS, N_FILA, N_LIVRES, PISO, PIXELS_CALIBRACAO, PLACA, ROTA_REDE, SERVIDOR, TAN_IMAGEM, TORRE, ZONAS, contagemRede, etapaRede,
  etapaZona, faixa, limitar, noPlanoDaImagem, posicaoLivre, posicaoRoteiro, projetar, suave,
} from './cenario.ts';
import { INDICE, narrativa } from './narrativa.ts';
import { Sobreposicao, type Camada } from './Sobreposicao.tsx';

type V3 = [number, number, number];

/** Estado do quadro, calculado uma vez por frame pelo Motor e lido pelos outros componentes. */
export type Quadro = {
  t: number;
  g: number;
  livres: PontoXZ[];
  roteiro: PontoXZ;
  pPixel: number;
  pZona: number;
  eZona: number;
  pRede: number;
  eRede: number;
  zonasVisiveis: number;
};
const q: Quadro = {
  t: 0, g: 0, livres: Array.from({ length: N_LIVRES }, () => ({ x: 0, z: 0 })), roteiro: { x: 0, z: 0 },
  pPixel: 0, pZona: 0, eZona: 0, pRede: 0, eRede: 0, zonasVisiveis: 0,
};

function Motor() {
  useFrame((s) => {
    q.t = s.clock.elapsedTime;
    q.g = narrativa.g;
    for (let i = 0; i < N_LIVRES; i++) q.livres[i] = posicaoLivre(i, q.t);
    q.pPixel = limitar(q.g - INDICE['pixel-ao-piso']);
    q.pZona = limitar(q.g - INDICE.zonas);
    q.eZona = etapaZona(q.pZona);
    q.roteiro = posicaoRoteiro(q.pZona);
    q.pRede = limitar(q.g - INDICE.offline);
    q.eRede = etapaRede(q.pRede);
    q.zonasVisiveis = suave(faixa(q.g, 4.0, 4.2));
  }, -2);
  return null;
}

// ---------- Câmera da cena: poses por ponto da narrativa ----------

/** `kCel`: fator de afastamento em tela estreita, quando o padrão deixaria a cena pequena demais. */
type Pose = { g: number; pos: V3; alvo: V3; fov: number | 'cam'; kCel?: number };
const CAM: Pick<Pose, 'pos' | 'alvo' | 'fov'> = { pos: CAMERA.posicao, alvo: CAMERA.alvo, fov: 'cam' };
const ALTO: Pick<Pose, 'pos' | 'alvo' | 'fov'> = { pos: [3.6, 16.5, 10.5], alvo: [3, 0, 4], fov: 38 };
const INICIO: Pick<Pose, 'pos' | 'alvo' | 'fov'> = { pos: [4.6, 12.8, 11.8], alvo: [3, 0, 4.1], fov: 38 };
const POSES: Pose[] = [
  { g: 0, ...INICIO },
  { g: 1, ...ALTO },
  { g: 1.9, ...INICIO },
  { g: 2.45, ...CAM },
  { g: 3.2, ...CAM },
  { g: 3.8, pos: [7.6, 9.6, 19.8], alvo: [3.2, 0.6, 6.6], fov: 40, kCel: 1.55 },
  { g: 4.2, pos: [11, 9, 14], alvo: [3.4, 0, 4.4], fov: 38, kCel: 1.35 },
  { g: 4.95, pos: [11, 9, 14], alvo: [3.4, 0, 4.4], fov: 38, kCel: 1.35 },
  { g: 5.3, pos: [7.8, 12.4, 19.6], alvo: [5.9, 0, 6.8], fov: 38 },
  { g: 5.95, pos: [7.8, 12.4, 19.6], alvo: [5.9, 0, 6.8], fov: 38 },
  { g: 6.4, ...ALTO },
];

/** Na pose da câmera física, o campo de visão é aberto o bastante para o quadro 4:3 caber na área livre da tela. */
function fovQuadro(aspecto: number, largo: boolean) {
  const t = Math.max(TAN_IMAGEM.v / 0.74, TAN_IMAGEM.h / ((largo ? 0.54 : 0.92) * aspecto));
  return (Math.atan(t) * 360) / Math.PI;
}

const vA = new Vector3();
const vB = new Vector3();
const vTopo = new Vector3();
/** Topo das cápsulas na borda do fundo do piso: o ponto mais alto da cena na pose do início. */
const TOPO_FUNDO: V3[] = [[0, 1.85, 0], [PISO.widthM, 1.85, 0]];

function Rig() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const tamanho = useThree((s) => s.size);
  // Onde termina o texto do início (topo do palco do celular), em coordenadas da página.
  const palcoTopo = useRef(0);
  useEffect(() => {
    const inicio = document.getElementById('inicio');
    if (!inicio) return;
    const medir = () => {
      const palco = inicio.querySelector('[data-palco]');
      palcoTopo.current = palco ? palco.getBoundingClientRect().top + window.scrollY : 0;
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(inicio);
    return () => ro.disconnect();
  }, []);
  useFrame(() => {
    const { width: W, height: H } = tamanho;
    const aspecto = W / Math.max(1, H);
    const largo = W >= 1024;
    let i = 0;
    while (i < POSES.length - 2 && q.g >= POSES[i + 1]!.g) i++;
    const a = POSES[i]!;
    const b = POSES[i + 1]!;
    const t = suave(faixa(q.g, a.g, b.g));
    const fov = (p: Pose) => (p.fov === 'cam' ? fovQuadro(aspecto, largo) : p.fov);
    const naCamera = (p: Pose) => p.fov === 'cam';
    // Em tela estreita, as poses abertas se afastam para o piso caber na largura.
    const afastar = (p: Pose) => (naCamera(p) || largo ? 1 : (p.kCel ?? Math.max(1, 1.15 / aspecto) ** 0.62));
    const k = afastar(a) + (afastar(b) - afastar(a)) * t;
    vA.fromArray(a.alvo).lerp(vB.fromArray(b.alvo), t);
    const alvo = vA.clone();
    vA.fromArray(a.pos).lerp(vB.fromArray(b.pos), t);
    camera.position.copy(alvo).addScaledVector(vA.sub(alvo), k);
    camera.lookAt(alvo);
    camera.fov = fov(a) + (fov(b) - fov(a)) * t;
    // Desloca a imagem: no desktop a cena fica à direita do texto; no celular, no início, o piso começa abaixo do texto,
    // com o topo das cápsulas do fundo 12 px abaixo do fim do texto, para nenhuma ficar cortada.
    const ox = largo ? -0.2 * W : 0;
    let oy = 0;
    if (!largo && q.g < 1 && palcoTopo.current > 0) {
      camera.clearViewOffset();
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      let topo = Infinity;
      for (const p of TOPO_FUNDO) topo = Math.min(topo, ((1 - vTopo.fromArray(p).project(camera).y) / 2) * H);
      oy = -Math.max(0, palcoTopo.current + 12 - topo) * (1 - faixa(window.scrollY, 0, 0.7 * H));
    }
    camera.setViewOffset(W, H, ox, oy, W, H);
    camera.updateProjectionMatrix();
  }, -1);
  return null;
}

// ---------- Utilidades ----------

function useDescartar(...itens: { dispose: () => void }[]) {
  useEffect(() => () => itens.forEach((i) => i.dispose()), []); // eslint-disable-line react-hooks/exhaustive-deps
}

function segmentos(pontos: V3[][]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pontos.flat(2), 3));
  return g;
}

// ---------- Piso ----------

function Piso() {
  const { grade, borda, plano } = useMemo(() => {
    const linhas: V3[][] = [];
    for (let x = 1; x < PISO.widthM; x++) linhas.push([[x, 0.002, 0], [x, 0.002, PISO.lengthM]]);
    for (let z = 1; z < PISO.lengthM; z++) linhas.push([[0, 0.002, z], [PISO.widthM, 0.002, z]]);
    const c = CANTOS.map((p) => [p.x, 0.003, p.z] as V3);
    const plano = new PlaneGeometry(PISO.widthM, PISO.lengthM);
    plano.rotateX(-Math.PI / 2);
    plano.translate(PISO.widthM / 2, 0, PISO.lengthM / 2);
    return { grade: segmentos(linhas), borda: segmentos(c.map((p, i) => [p, c[(i + 1) % 4]!])), plano };
  }, []);
  useDescartar(grade, borda, plano);
  return (
    <group>
      <mesh geometry={plano}>
        <meshBasicMaterial color={COR.superficie} />
      </mesh>
      <lineSegments geometry={grade}>
        <lineBasicMaterial color={COR.linha} />
      </lineSegments>
      <lineSegments geometry={borda}>
        <lineBasicMaterial color={COR.borda} />
      </lineSegments>
    </group>
  );
}

// ---------- Trabalhadores ----------

const N_FIGURAS = N_LIVRES + 1;
const m4 = new Matrix4();
const ESCONDIDO = new Matrix4().makeScale(0, 0, 0);
const cTexto = new Color(COR.texto);
const cConforme = new Color(COR.conforme);
const cRisco = new Color(COR.risco);
const ZONAS_COM_EXIGENCIA = ZONAS.filter((z) => !z.risco);

function Trabalhadores() {
  const capsulas = useRef<InstancedMesh>(null);
  const aneis = useRef<InstancedMesh>(null);
  const { corpo, anel, matCorpo, matAnel } = useMemo(() => {
    const corpo = new CapsuleGeometry(0.25, 1.2, 6, 16);
    corpo.translate(0, 0.85, 0);
    const anel = new RingGeometry(0.3, 0.35, 40);
    anel.rotateX(-Math.PI / 2);
    anel.translate(0, 0.012, 0);
    return { corpo, anel, matCorpo: new MeshLambertMaterial(), matAnel: new MeshBasicMaterial({ side: DoubleSide }) };
  }, []);
  useDescartar(corpo, anel, matCorpo, matAnel);
  useLayoutEffect(() => {
    for (let i = 0; i < N_FIGURAS; i++) {
      capsulas.current!.setColorAt(i, cTexto);
      aneis.current!.setColorAt(i, cTexto);
    }
  }, []);
  useFrame(() => {
    const c = capsulas.current!;
    const a = aneis.current!;
    const comCor = q.zonasVisiveis > 0.99;
    for (let i = 0; i < N_FIGURAS; i++) {
      const roteiro = i === N_LIVRES;
      const ativo = !roteiro || (q.g > 4.18 && q.g < 5.02);
      const p = roteiro ? q.roteiro : q.livres[i]!;
      const m = ativo ? m4.makeTranslation(p.x, 0, p.z) : ESCONDIDO;
      c.setMatrixAt(i, m);
      a.setMatrixAt(i, m);
      let cor = cTexto;
      if (roteiro) cor = q.eZona === 3 ? cRisco : cTexto;
      else if (comCor && ZONAS_COM_EXIGENCIA.some((z) => pontoEmPoligono(p, z.poligono))) cor = cConforme;
      c.setColorAt(i, cor);
      a.setColorAt(i, cor);
    }
    for (const m of [c, a]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  });
  return (
    <>
      <instancedMesh ref={capsulas} args={[corpo, matCorpo, N_FIGURAS]} frustumCulled={false} />
      <instancedMesh ref={aneis} args={[anel, matAnel, N_FIGURAS]} frustumCulled={false} />
    </>
  );
}

// ---------- Câmera física ----------

const POSE_CAM = {
  position: { x: CAMERA.posicao[0], y: CAMERA.posicao[1], z: CAMERA.posicao[2] },
  target: { x: CAMERA.alvo[0], z: CAMERA.alvo[2] },
  fovDeg: CAMERA.fovV,
  aspect: CAMERA.largura / CAMERA.altura,
};

function CameraFisica() {
  const grupo = useRef<Group>(null);
  const poste = useMemo(() => segmentos([[[CAMERA.posicao[0], 0, CAMERA.posicao[2]], CAMERA.posicao]]), []);
  useDescartar(poste);
  useFrame(() => {
    // Some quando o ponto de vista é o da própria câmera.
    grupo.current!.visible = q.g > 1.75 && !(q.g > 2.3 && q.g < 3.45) && q.g < 4.1;
  });
  return (
    <group ref={grupo}>
      <lineSegments geometry={poste}>
        <lineBasicMaterial color={COR.borda} />
      </lineSegments>
      <Frustum pose={POSE_CAM} piso={PISO} />
    </group>
  );
}

// ---------- Do pixel ao piso ----------

const D_IMAGEM = 2;
const GRADE_X = Array.from({ length: PISO.widthM + 1 }, (_, i) => i);
const GRADE_Z = Array.from({ length: PISO.lengthM + 1 }, (_, i) => i);
const SUBDIV = 12;

/** Vértices das linhas de 1 m do piso, cada um com a origem no plano da imagem e o destino no piso. */
function verticesGrade() {
  const pares: { de: V3; para: V3; atraso: number }[] = [];
  const ponto = (x: number, z: number) => {
    const de = noPlanoDaImagem(projetar([x, 0, z]), D_IMAGEM);
    return { de, para: [x, 0.01, z] as V3, atraso: 1 - z / PISO.lengthM };
  };
  for (const x of GRADE_X)
    for (let k = 0; k < SUBDIV; k++) pares.push(ponto(x, (PISO.lengthM * k) / SUBDIV), ponto(x, (PISO.lengthM * (k + 1)) / SUBDIV));
  for (const z of GRADE_Z)
    for (let k = 0; k < SUBDIV; k++) pares.push(ponto((PISO.widthM * k) / SUBDIV, z), ponto((PISO.widthM * (k + 1)) / SUBDIV, z));
  return pares;
}

function Homografia() {
  const recursos = useMemo(() => {
    const cantosImg = [{ x: 0, y: 0 }, { x: CAMERA.largura, y: 0 }, { x: CAMERA.largura, y: CAMERA.altura }, { x: 0, y: CAMERA.altura }].map((p) =>
      noPlanoDaImagem(p, D_IMAGEM),
    );
    const moldura = segmentos(cantosImg.map((p, i) => [p, cantosImg[(i + 1) % 4]!]));
    const linhasPixel: V3[][] = [];
    for (let u = 0; u <= CAMERA.largura; u += 80) linhasPixel.push([noPlanoDaImagem({ x: u, y: 0 }, D_IMAGEM), noPlanoDaImagem({ x: u, y: CAMERA.altura }, D_IMAGEM)]);
    for (let v = 0; v <= CAMERA.altura; v += 80) linhasPixel.push([noPlanoDaImagem({ x: 0, y: v }, D_IMAGEM), noPlanoDaImagem({ x: CAMERA.largura, y: v }, D_IMAGEM)]);
    const gradePixel = segmentos(linhasPixel);
    const naImagem = PIXELS_CALIBRACAO.map((p) => noPlanoDaImagem(p, D_IMAGEM));
    const noPiso = CANTOS.map((c) => [c.x, 0.02, c.z] as V3);
    const raios = segmentos(naImagem.map((p, i) => [p, noPiso[i]!]));
    const pares = verticesGrade();
    const posicoes = new Float32Array(pares.length * 3);
    const grade = new BufferGeometry();
    grade.setAttribute('position', new Float32BufferAttribute(posicoes, 3));
    const esfera = new SphereGeometry(0.07, 16, 12);
    const mats = {
      moldura: new LineBasicMaterial({ color: COR.texto, transparent: true, opacity: 0 }),
      pixel: new LineBasicMaterial({ color: COR.borda, transparent: true, opacity: 0 }),
      raios: new LineBasicMaterial({ color: '#F2A900', transparent: true, opacity: 0 }),
      grade: new LineBasicMaterial({ color: COR.texto, transparent: true, opacity: 0 }),
      pontos: new MeshBasicMaterial({ color: '#F2A900', transparent: true, opacity: 0 }),
    };
    return { moldura, gradePixel, raios, grade, pares, posicoes, esfera, naImagem, noPiso, mats };
  }, []);
  const { mats } = recursos;
  useDescartar(recursos.moldura, recursos.gradePixel, recursos.raios, recursos.grade, recursos.esfera, ...Object.values(mats));
  const grupo = useRef<Group>(null);
  const ultimo = useRef(-1);
  useFrame(() => {
    const pp = q.pPixel;
    const ativo = q.g > 2.95 && q.g < 4.3;
    grupo.current!.visible = ativo;
    if (!ativo) return;
    const sair = 1 - faixa(q.g, 4.05, 4.25);
    mats.moldura.opacity = faixa(pp, 0, 0.1) * (1 - faixa(pp, 0.85, 1)) * 0.9;
    mats.pontos.opacity = faixa(pp, 0.02, 0.14) * sair;
    mats.pixel.opacity = faixa(pp, 0.22, 0.3) * (1 - faixa(pp, 0.44, 0.58));
    mats.raios.opacity = faixa(pp, 0.36, 0.46) * (1 - faixa(pp, 0.88, 1)) * 0.55;
    mats.grade.opacity = faixa(pp, 0.4, 0.46) * sair;
    // A grade desce pelos raios da câmera e assenta no piso, primeiro perto, depois longe.
    if (Math.abs(pp - ultimo.current) > 1e-4) {
      ultimo.current = pp;
      const { pares, posicoes, grade } = recursos;
      pares.forEach((v, i) => {
        const t = suave(faixa(pp, 0.44 + 0.22 * v.atraso, 0.66 + 0.22 * v.atraso));
        for (let k = 0; k < 3; k++) posicoes[i * 3 + k] = v.de[k]! + (v.para[k]! - v.de[k]!) * t;
      });
      grade.attributes.position!.needsUpdate = true;
    }
  });
  return (
    <group ref={grupo} visible={false}>
      <lineSegments geometry={recursos.moldura} material={mats.moldura} />
      <lineSegments geometry={recursos.gradePixel} material={mats.pixel} />
      <lineSegments geometry={recursos.raios} material={mats.raios} />
      <lineSegments geometry={recursos.grade} material={mats.grade} frustumCulled={false} />
      {[...recursos.naImagem, ...recursos.noPiso].map((p, i) => (
        <mesh key={i} geometry={recursos.esfera} material={mats.pontos} position={p} />
      ))}
    </group>
  );
}

// ---------- Zonas ----------

function Zonas() {
  const grupo = useRef<Group>(null);
  const dados = useMemo(
    () =>
      ZONAS.map((z) => {
        const volume = geometriaZona(z.poligono, z.altura);
        return {
          z, volume, arestas: new EdgesGeometry(volume, 1),
          mv: new MeshBasicMaterial({ color: COR.texto, transparent: true, opacity: 0.12, depthWrite: false, side: DoubleSide }),
          ma: new LineBasicMaterial({ color: COR.borda }),
        };
      }),
    [],
  );
  useDescartar(...dados.flatMap((d) => [d.volume, d.arestas, d.mv, d.ma]));
  useFrame(() => {
    const s = q.zonasVisiveis;
    grupo.current!.visible = s > 0.001;
    grupo.current!.scale.y = Math.max(s, 0.001);
    const risco = q.eZona === 3 && q.g < 5.05;
    const z3 = dados[2]!;
    z3.mv.color.set(risco ? COR.risco : COR.texto);
    z3.mv.opacity = risco ? 0.2 : 0.12;
    z3.ma.color.set(risco ? COR.risco : COR.borda);
  });
  return (
    <group ref={grupo} visible={false}>
      {dados.map((d) => (
        <group key={d.z.id}>
          <mesh geometry={d.volume} material={d.mv} renderOrder={1} />
          <lineSegments geometry={d.arestas} material={d.ma} renderOrder={2} />
        </group>
      ))}
    </group>
  );
}

// ---------- Torre Andon (sinalização demonstrativa) ----------

function Torre() {
  const grupo = useRef<Group>(null);
  const r = useMemo(() => {
    const haste = new CylinderGeometry(0.03, 0.03, 0.9, 12);
    haste.translate(0, 0.45, 0);
    const lampada = new CylinderGeometry(0.1, 0.1, 0.17, 24);
    const mats = [COR.conforme, '#F2A900', COR.risco].map(() => new MeshBasicMaterial({ color: COR.elevada }));
    return { haste, lampada, mats, matHaste: new MeshLambertMaterial({ color: COR.borda }) };
  }, []);
  useDescartar(r.haste, r.lampada, r.matHaste, ...r.mats);
  useFrame(() => {
    const s = q.zonasVisiveis;
    grupo.current!.visible = s > 0.001 && q.g < 6.2;
    grupo.current!.scale.y = Math.max(s, 0.001);
    const vermelho = q.eZona === 3 && q.g < 5.05;
    r.mats[0]!.color.set(vermelho ? COR.elevada : COR.conforme);
    r.mats[2]!.color.set(vermelho ? COR.risco : COR.elevada);
  });
  return (
    <group ref={grupo} position={TORRE} visible={false}>
      <mesh geometry={r.haste} material={r.matHaste} />
      {r.mats.map((m, i) => (
        <mesh key={i} geometry={r.lampada} material={m} position={[0, 0.99 + i * 0.19, 0]} />
      ))}
    </group>
  );
}

// ---------- Rede e Outbox ----------

const ROTA: V3[] = [[PLACA[0] + 0.25, 0.06, PLACA[2]], ...ROTA_REDE];
const comprimentos = ROTA.slice(1).map((p, i) => Math.hypot(p[0] - ROTA[i]![0], p[2] - ROTA[i]![2]));
const total = comprimentos.reduce((a, b) => a + b, 0);
function naRota(t: number, alvo: V3) {
  let d = limitar(t) * total;
  for (let i = 0; i < comprimentos.length; i++) {
    const c = comprimentos[i]!;
    if (d <= c || i === comprimentos.length - 1) {
      const a = ROTA[i]!;
      const b = ROTA[i + 1]!;
      const f = c === 0 ? 0 : limitar(d / c);
      alvo[0] = a[0] + (b[0] - a[0]) * f;
      alvo[1] = 0.14;
      alvo[2] = a[2] + (b[2] - a[2]) * f;
      return alvo;
    }
    d -= c;
  }
  return alvo;
}

const N_PACOTES = N_FILA + 2;
const pTmp: V3 = [0, 0, 0];
function Rede() {
  const grupo = useRef<Group>(null);
  const pacotes = useRef<InstancedMesh>(null);
  const r = useMemo(() => {
    const placa = new BoxGeometry(0.42, 0.08, 0.3);
    const servidor = new BoxGeometry(0.6, 1, 0.7);
    const pacote = new BoxGeometry(0.16, 0.16, 0.16);
    const geoRota = new BufferGeometry().setFromPoints(ROTA.map((p) => new Vector3(...p)));
    const solida = new Line(geoRota, new LineBasicMaterial({ color: COR.texto }));
    const tracejada = new Line(geoRota, new LineDashedMaterial({ color: COR.borda, dashSize: 0.18, gapSize: 0.14 }));
    tracejada.computeLineDistances();
    return {
      placa, servidor, pacote, geoRota, solida, tracejada,
      arestasPlaca: new EdgesGeometry(placa), arestasServidor: new EdgesGeometry(servidor),
      matCaixa: new MeshBasicMaterial({ color: COR.superficie }), matAresta: new LineBasicMaterial({ color: COR.texto }),
      matPacote: new MeshLambertMaterial({ color: COR.texto }),
    };
  }, []);
  useDescartar(
    r.placa, r.servidor, r.pacote, r.geoRota, r.arestasPlaca, r.arestasServidor, r.matCaixa, r.matAresta, r.matPacote,
    r.solida.material as LineBasicMaterial, r.tracejada.material as LineDashedMaterial,
  );
  useFrame(() => {
    const visivel = q.g > 4.97 && q.g < 6.05;
    grupo.current!.visible = visivel;
    if (!visivel) return;
    const e = q.eRede;
    const semRede = e === 1 || e === 2;
    r.solida.visible = !semRede;
    r.tracejada.visible = semRede;
    const { pendentes } = contagemRede(q.pRede);
    const f = faixa(q.pRede, 0.64, 0.9) * N_FILA;
    const emTransito = e === 4 && f % 1 > 0 && f < N_FILA;
    const naFila = pendentes - (emTransito ? 1 : 0);
    const m = pacotes.current!;
    for (let i = 0; i < N_PACOTES; i++) {
      let pos: V3 | null = null;
      if (i < N_FILA && i < naFila) pos = [PLACA[0] + 0.62, 0.1 + i * 0.19, PLACA[2]];
      else if (i === N_FILA && emTransito) pos = naRota(f % 1, pTmp);
      else if (i > N_FILA && e === 0) pos = naRota((q.t * 0.3 + (i - N_FILA) * 0.5) % 1, pTmp);
      m.setMatrixAt(i, pos ? m4.makeTranslation(pos[0], pos[1], pos[2]) : ESCONDIDO);
    }
    m.instanceMatrix.needsUpdate = true;
  });
  return (
    <group ref={grupo} visible={false}>
      <group position={PLACA}>
        <mesh geometry={r.placa} material={r.matCaixa} />
        <lineSegments geometry={r.arestasPlaca} material={r.matAresta} />
      </group>
      <group position={SERVIDOR}>
        <mesh geometry={r.servidor} material={r.matCaixa} />
        <lineSegments geometry={r.arestasServidor} material={r.matAresta} />
      </group>
      <primitive object={r.solida} />
      <primitive object={r.tracejada} />
      <instancedMesh ref={pacotes} args={[r.pacote, r.matPacote, N_PACOTES]} frustumCulled={false} />
    </group>
  );
}

// ---------- Escurecimento e rótulos em HTML ----------

const vP = new Vector3();
function Projetor({ camada, escurecer }: { camada: RefObject<Camada | null>; escurecer: RefObject<HTMLDivElement | null> }) {
  const camera = useThree((s) => s.camera);
  const tamanho = useThree((s) => s.size);
  useFrame(() => {
    const g = q.g;
    const problema = 0.9 * Math.min(faixa(g, 0.8, 1.05), 1 - faixa(g, 1.85, 2.1));
    const fim = 0.9 * faixa(g, 5.95, 6.25);
    if (escurecer.current) escurecer.current.style.opacity = String(Math.max(problema, fim));
    const projetar = (p: V3) => {
      vP.set(p[0], p[1], p[2]).project(camera);
      if (vP.z > 1) return null;
      return { x: ((vP.x + 1) / 2) * tamanho.width, y: ((1 - vP.y) / 2) * tamanho.height };
    };
    camada.current?.atualizar(q, projetar);
    // Prioridade 0 de propósito: acima de zero o R3F deixa de renderizar sozinho. Montado por último, roda depois do Rig.
  });
  return null;
}

export default function CenaSite({ aoPronto }: { aoPronto: () => void }) {
  const camada = useRef<Camada>(null);
  const escurecer = useRef<HTMLDivElement>(null);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0">
      <Canvas
        dpr={[1, 2]}
        flat
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        camera={{ fov: 38, near: 0.1, far: 120, position: INICIO.pos }}
        onCreated={() => requestAnimationFrame(aoPronto)}
        style={{ position: 'absolute', inset: 0 }}
      >
        <color attach="background" args={[COR.grafite]} />
        <ambientLight intensity={0.85} />
        <directionalLight position={[6, 10, 8]} intensity={1.6} />
        <Motor />
        <Rig />
        <Piso />
        <Trabalhadores />
        <CameraFisica />
        <Homografia />
        <Zonas />
        <Torre />
        <Rede />
        <Projetor camada={camada} escurecer={escurecer} />
      </Canvas>
      <div ref={escurecer} className="absolute inset-0 bg-grafite opacity-0" />
      <Sobreposicao ref={camada} />
    </div>
  );
}

export type { V3 };
