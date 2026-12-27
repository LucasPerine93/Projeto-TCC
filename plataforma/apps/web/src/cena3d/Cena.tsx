import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { cn } from 'cn';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { COR, temWebGL } from './cores.ts';

export type Piso = { widthM: number; lengthM: number };
export type Vista = 'perspectiva' | 'topo';

function grade(L: number, C: number, passo: number) {
  const p: number[] = [];
  for (let x = 0; x <= L + 1e-9; x += passo) p.push(x, 0, 0, x, 0, C);
  for (let z = 0; z <= C + 1e-9; z += passo) p.push(0, 0, z, L, 0, z);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(p, 3));
  return g;
}

const ROTULO_EIXO = 'num text-xs tabular-nums text-texto-secundario';

/** Rótulo em DOM ancorado num ponto da cena (metros). A posição na tela é recalculada a cada quadro. */
export type Rotulo = { id: string; x: number; y: number; z: number; conteudo: ReactNode; centro?: boolean };

function rotulosDoPiso({ widthM: L, lengthM: C }: Piso): Rotulo[] {
  const r: Rotulo[] = [];
  for (let i = 0; i <= Math.floor(L); i++) r.push({ id: `x${i}`, x: i, y: 0, z: -0.3, centro: true, conteudo: <span className={ROTULO_EIXO}>{i}</span> });
  for (let k = 0; k <= Math.floor(C); k++) r.push({ id: `z${k}`, x: -0.3, y: 0, z: k, centro: true, conteudo: <span className={ROTULO_EIXO}>{k}</span> });
  r.push({ id: 'ex', x: L + 0.85, y: 0, z: -0.3, centro: true, conteudo: <span className={ROTULO_EIXO}>x (m)</span> });
  r.push({ id: 'ez', x: -0.3, y: 0, z: C + 0.45, centro: true, conteudo: <span className={ROTULO_EIXO}>z (m)</span> });
  return r;
}

type Ancoras = Map<string, { p: Vector3; el: HTMLElement | null; centro: boolean }>;

/** Projeta as âncoras e move os rótulos por transform, sem passar pelo React (nada de setState por quadro). */
function ProjetorRotulos({ ancoras }: { ancoras: Ancoras }) {
  const v = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    // Sob demanda pode haver um quadro só: sem isto, os rótulos sairiam com a câmera do quadro anterior.
    camera.updateMatrixWorld();
    for (const a of ancoras.values()) {
      if (!a.el) continue;
      v.copy(a.p).project(camera);
      const visivel = v.z < 1 && Math.abs(v.x) <= 1.2 && Math.abs(v.y) <= 1.2;
      a.el.style.visibility = visivel ? 'visible' : 'hidden';
      if (!visivel) continue;
      const x = ((v.x + 1) / 2) * size.width;
      const y = ((1 - v.y) / 2) * size.height;
      a.el.style.transform = a.centro ? `translate(${x}px, ${y}px) translate(-50%, -50%)` : `translate(${x}px, ${y}px)`;
    }
  });
  return null;
}

/** Piso em metros: X = largura, Z = comprimento, origem no primeiro ponto de calibração. */
function PisoMetros({ piso, subdivisao }: { piso: Piso; subdivisao: boolean }) {
  const { widthM: L, lengthM: C } = piso;
  const metro = useMemo(() => grade(L, C, 1), [L, C]);
  const quarto = useMemo(() => (subdivisao ? grade(L, C, 0.25) : null), [L, C, subdivisao]);
  useEffect(() => () => { metro.dispose(); quarto?.dispose(); }, [metro, quarto]);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[L / 2, -0.002, C / 2]}>
        <planeGeometry args={[L, C]} />
        <meshBasicMaterial color={COR.superficie} />
      </mesh>
      {quarto && (
        <lineSegments geometry={quarto} position-y={0.0005}>
          <lineBasicMaterial color={COR.elevada} />
        </lineSegments>
      )}
      <lineSegments geometry={metro} position-y={0.001}>
        <lineBasicMaterial color={COR.linha} />
      </lineSegments>
    </group>
  );
}

type PropsControles = { alvo: [number, number, number]; ativo: boolean; maxPolar: number; minDist: number; maxDist: number };

/** OrbitControls do próprio three, registrado como controle padrão da cena e ligado à renderização sob demanda. */
function Controles({ alvo, ativo, maxPolar, minDist, maxDist }: PropsControles) {
  const camera = useThree((s) => s.camera);
  const dom = useThree((s) => s.gl.domElement);
  const set = useThree((s) => s.set);
  const invalidate = useThree((s) => s.invalidate);
  const controles = useMemo(() => new OrbitControls(camera, dom), [camera, dom]);
  useEffect(() => {
    controles.target.set(...alvo);
    controles.update();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controles]);
  useEffect(() => {
    const mudou = () => invalidate();
    controles.addEventListener('change', mudou);
    set({ controls: controles });
    return () => {
      controles.removeEventListener('change', mudou);
      controles.dispose();
      set({ controls: null });
    };
  }, [controles, invalidate, set]);
  useEffect(() => {
    Object.assign(controles, { enabled: ativo, maxPolarAngle: maxPolar, minDistance: minDist, maxDistance: maxDist, enableDamping: false });
  }, [controles, ativo, maxPolar, minDist, maxDist]);
  return null;
}

/** Rótulos novos precisam de um quadro para ganhar posição na renderização sob demanda. */
function InvalidarAoMudar({ valor }: { valor: unknown }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [valor, invalidate]);
  return null;
}

/** Posiciona a câmera de acordo com a vista escolhida fora do canvas. */
function ControleVista({ piso, vista, pedido }: { piso: Piso; vista: Vista; pedido: number }) {
  const camera = useThree((s) => s.camera);
  const aspecto = useThree((s) => s.size.width / Math.max(1, s.size.height));
  const controles = useThree((s) => s.controls) as { target: Vector3; update: () => void } | null;
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const { widthM: L, lengthM: C } = piso;
    // Tela estreita (celular) afasta a câmera para o piso caber inteiro na largura.
    const maior = Math.max(L, C) * Math.max(1, 1.15 / aspecto);
    // Na vista de cima, o centro sobe um pouco: os rótulos do eixo x não ficam sob a barra de ferramentas.
    const alvoZ = vista === 'topo' ? C / 2 - 0.45 : C / 2;
    if (vista === 'topo') camera.position.set(L / 2, maior * 1.7, alvoZ + 0.001);
    else camera.position.set(L / 2 + maior * 0.35, maior * 0.95, C + maior * 0.75);
    controles?.target.set(L / 2, 0, alvoZ);
    controles?.update();
    invalidate();
  }, [camera, controles, invalidate, piso, vista, pedido, aspecto]);
  return null;
}

type PropsCena = {
  piso: Piso;
  rotulo: string;
  children?: ReactNode;
  subdivisao?: boolean;
  vista?: Vista;
  /** Incrementar recentraliza a câmera mesmo sem mudar a vista. */
  recentrar?: number;
  /** Laço contínuo só quando há animação (replay tocando); no resto, renderiza sob demanda. */
  continuo?: boolean;
  controlesAtivos?: boolean;
  fallback: ReactNode;
  rotulos?: Rotulo[];
};

/**
 * Uma única Canvas por página (B.9): dpr de 1 a 2, renderização sob demanda, OrbitControls com os
 * limites do DESIGN.md (ângulo polar até 85°, distância de 2 m a 2,5 vezes o maior lado do piso).
 */
const SEM_ROTULOS: Rotulo[] = [];

export function Cena({ piso, rotulo, children, subdivisao = false, vista = 'perspectiva', recentrar = 0, continuo = false, controlesAtivos = true, fallback, rotulos = SEM_ROTULOS }: PropsCena) {
  const [webgl] = useState(temWebGL);
  const ancoras = useRef<Ancoras>(new Map()).current;
  const todos = useMemo(() => [...rotulosDoPiso(piso), ...rotulos], [piso, rotulos]);
  // Mantém só as âncoras atuais; o elemento chega pelo ref de cada rótulo.
  const ids = new Set(todos.map((r) => r.id));
  for (const id of ancoras.keys()) if (!ids.has(id)) ancoras.delete(id);
  for (const r of todos) {
    const a = ancoras.get(r.id);
    if (a) {
      a.p.set(r.x, r.y, r.z);
      a.centro = !!r.centro;
    } else ancoras.set(r.id, { p: new Vector3(r.x, r.y, r.z), el: null, centro: !!r.centro });
  }
  if (!webgl) return <>{fallback}</>;
  const maior = Math.max(piso.widthM, piso.lengthM);
  return (
    <div role="img" aria-label={rotulo} className="relative size-full">
      <Canvas
        frameloop={continuo ? 'always' : 'demand'}
        dpr={[1, 2]}
        camera={{ fov: 40, near: 0.1, far: 200, position: [piso.widthM / 2 + maior * 0.35, maior * 0.95, piso.lengthM + maior * 0.75] }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        flat
      >
        <color attach="background" args={[COR.grafite]} />
        <ambientLight intensity={0.9} />
        <directionalLight position={[piso.widthM, 10, piso.lengthM * 1.5]} intensity={1.6} />
        <Controles alvo={[piso.widthM / 2, 0, piso.lengthM / 2]} ativo={controlesAtivos} maxPolar={(85 * Math.PI) / 180} minDist={2} maxDist={maior * 2.5} />
        <ControleVista piso={piso} vista={vista} pedido={recentrar} />
        <PisoMetros piso={piso} subdivisao={subdivisao} />
        <ProjetorRotulos ancoras={ancoras} />
        <InvalidarAoMudar valor={todos} />
        {children}
      </Canvas>
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {todos.map((r) => (
          <div
            key={r.id}
            ref={(el) => {
              const a = ancoras.get(r.id);
              if (a) a.el = el;
            }}
            className={cn('absolute top-0 left-0 select-none whitespace-nowrap will-change-transform')}
            style={{ visibility: 'hidden' }}
          >
            {r.conteudo}
          </div>
        ))}
      </div>
    </div>
  );
}
