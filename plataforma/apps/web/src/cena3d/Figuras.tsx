import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, CapsuleGeometry, Color, DynamicDrawUsage, Object3D, RingGeometry, type InstancedMesh, type LineSegments } from 'three';
import { COR } from './cores.ts';

export type Figura = { x: number; z: number; cor: string };
/** Pontos do rastro com idade de 0 (agora) a 1 (10 s atrás). */
export type Trilha = { x: number; z: number; idade: number }[];
export type Quadro = { figuras: Figura[]; trilhas: Trilha[]; animando: boolean };
/** Chamada a cada quadro renderizado, fora do React: nada de setState aqui (B.9). */
export type Fonte = (agoraMs: number, dtSeg: number) => Quadro;

const MAX = 64;
const MAX_SEGMENTOS = MAX * 48;
const ALTURA = 1.7;
const RAIO = 0.25;

/**
 * Trabalhadores como cápsulas abstratas (raio 0,25 m, altura 1,70 m) com anel nos pés e rastro que some
 * em 10 s. Tudo instanciado: duas chamadas de desenho para as cápsulas e uma para os rastros.
 */
export function Figuras({ fonte }: { fonte: Fonte }) {
  const capsulas = useRef<InstancedMesh>(null);
  const aneis = useRef<InstancedMesh>(null);
  const linhas = useRef<LineSegments>(null);
  const geo = useMemo(() => {
    const capsula = new CapsuleGeometry(RAIO, ALTURA - 2 * RAIO, 4, 12);
    const anel = new RingGeometry(RAIO + 0.05, RAIO + 0.11, 32);
    anel.rotateX(-Math.PI / 2);
    const rastro = new BufferGeometry();
    const pos = new BufferAttribute(new Float32Array(MAX_SEGMENTOS * 6), 3).setUsage(DynamicDrawUsage);
    const cor = new BufferAttribute(new Float32Array(MAX_SEGMENTOS * 6), 3).setUsage(DynamicDrawUsage);
    rastro.setAttribute('position', pos);
    rastro.setAttribute('color', cor);
    rastro.setDrawRange(0, 0);
    return { capsula, anel, rastro };
  }, []);
  const tmp = useMemo(() => ({ o: new Object3D(), c: new Color(), fundo: new Color(COR.grafite), traco: new Color(COR.secundario), cores: new Map<string, Color>() }), []);

  useLayoutEffect(() => {
    for (const m of [capsulas.current, aneis.current]) {
      if (!m) continue;
      for (let i = 0; i < MAX; i++) m.setColorAt(i, tmp.fundo);
      m.count = 0;
    }
    return () => {
      geo.capsula.dispose();
      geo.anel.dispose();
      geo.rastro.dispose();
    };
  }, [geo, tmp]);

  const corDe = (hex: string) => {
    let c = tmp.cores.get(hex);
    if (!c) tmp.cores.set(hex, (c = new Color(hex)));
    return c;
  };

  useFrame((estado, dt) => {
    const { figuras, trilhas, animando } = fonte(performance.now(), Math.min(dt, 0.1));
    const cap = capsulas.current!;
    const anel = aneis.current!;
    const n = Math.min(figuras.length, MAX);
    for (let i = 0; i < n; i++) {
      const f = figuras[i]!;
      const cor = corDe(f.cor);
      tmp.o.position.set(f.x, ALTURA / 2, f.z);
      tmp.o.updateMatrix();
      cap.setMatrixAt(i, tmp.o.matrix);
      cap.setColorAt(i, cor);
      tmp.o.position.set(f.x, 0.006, f.z);
      tmp.o.updateMatrix();
      anel.setMatrixAt(i, tmp.o.matrix);
      anel.setColorAt(i, cor);
    }
    for (const m of [cap, anel]) {
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }

    const pos = geo.rastro.getAttribute('position') as BufferAttribute;
    const cor = geo.rastro.getAttribute('color') as BufferAttribute;
    let s = 0;
    for (const t of trilhas) {
      for (let j = 1; j < t.length && s < MAX_SEGMENTOS; j++, s++) {
        const a = t[j - 1]!;
        const b = t[j]!;
        pos.setXYZ(s * 2, a.x, 0.012, a.z);
        pos.setXYZ(s * 2 + 1, b.x, 0.012, b.z);
        tmp.c.copy(tmp.traco).lerp(tmp.fundo, a.idade);
        cor.setXYZ(s * 2, tmp.c.r, tmp.c.g, tmp.c.b);
        tmp.c.copy(tmp.traco).lerp(tmp.fundo, b.idade);
        cor.setXYZ(s * 2 + 1, tmp.c.r, tmp.c.g, tmp.c.b);
      }
    }
    geo.rastro.setDrawRange(0, s * 2);
    pos.needsUpdate = true;
    cor.needsUpdate = true;
    if (animando) estado.invalidate();
  });

  return (
    <group>
      <lineSegments ref={linhas} geometry={geo.rastro} frustumCulled={false}>
        <lineBasicMaterial vertexColors />
      </lineSegments>
      <instancedMesh ref={capsulas} args={[geo.capsula, undefined, MAX]} frustumCulled={false}>
        <meshLambertMaterial />
      </instancedMesh>
      <instancedMesh ref={aneis} args={[geo.anel, undefined, MAX]} frustumCulled={false}>
        <meshBasicMaterial />
      </instancedMesh>
    </group>
  );
}
