import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BufferGeometry, Float32BufferAttribute, Plane, Vector3 } from 'three';
import { COR } from './cores.ts';
import type { Piso, Rotulo } from './Cena.tsx';

export type Vertice = { x: number; z: number };

export const rotulosVertices = (vertices: readonly Vertice[]): Rotulo[] =>
  vertices.map((v, i) => ({ id: `v${i}`, x: v.x + 0.14, y: 0.12, z: v.z + 0.14, conteudo: <span className="font-mono text-xs text-texto">{i + 1}</span> }));

export const ajustar = (v: number, snap: boolean, max: number) => {
  const r = snap ? Math.round(v / 0.25) * 0.25 : Math.round(v * 100) / 100;
  return Math.min(Math.max(r, 0), max);
};

type Props = {
  vertices: Vertice[];
  aoMudar: (v: Vertice[]) => void;
  desenhando: boolean;
  snap: boolean;
  piso: Piso;
  /** Vértice selecionado na tabela ou na cena. */
  selecionado: number | null;
  aoSelecionar: (i: number | null) => void;
  aoArrastar: (ativo: boolean) => void;
  invalido: boolean;
};

const PISO_Y = new Plane(new Vector3(0, 1, 0), 0);

/**
 * Desenho de polígono sobre o piso: clique adiciona vértice (com ajuste opcional a 0,25 m); arrastar
 * um vértice move-o. A tabela de vértices ao lado oferece o mesmo pelo teclado.
 */
export function EditorPoligono({ vertices, aoMudar, desenhando, snap, piso, selecionado, aoSelecionar, aoArrastar, invalido }: Props) {
  const invalidate = useThree((s) => s.invalidate);
  const arrastando = useRef<number | null>(null);
  const ponto = useMemo(() => new Vector3(), []);
  const contorno = useMemo(() => {
    const g = new BufferGeometry();
    const p: number[] = [];
    vertices.forEach((v) => p.push(v.x, 0.02, v.z));
    if (vertices.length >= 3) p.push(vertices[0]!.x, 0.02, vertices[0]!.z);
    g.setAttribute('position', new Float32BufferAttribute(p, 3));
    return g;
  }, [vertices]);
  useEffect(() => () => contorno.dispose(), [contorno]);
  useEffect(() => invalidate(), [vertices, selecionado, invalidate]);

  const noPiso = (e: ThreeEvent<PointerEvent | MouseEvent>) => {
    if (!e.ray.intersectPlane(PISO_Y, ponto)) return null;
    return { x: ajustar(ponto.x, snap, piso.widthM), z: ajustar(ponto.z, snap, piso.lengthM) };
  };

  const clicarPiso = (e: ThreeEvent<MouseEvent>) => {
    // Clique depois de girar a câmera não conta como vértice.
    if (!desenhando || e.delta > 4) return;
    e.stopPropagation();
    const p = noPiso(e);
    if (!p) return;
    aoMudar([...vertices, p]);
    aoSelecionar(vertices.length);
  };

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[piso.widthM / 2, 0, piso.lengthM / 2]} onClick={clicarPiso} visible={false}>
        <planeGeometry args={[piso.widthM, piso.lengthM]} />
      </mesh>
      <line>
        <primitive object={contorno} attach="geometry" />
        <lineBasicMaterial color={invalido ? COR.risco : COR.texto} />
      </line>
      {vertices.map((v, i) => (
        <group key={i} position={[v.x, 0.06, v.z]}>
          <mesh
            onPointerDown={(e) => {
              e.stopPropagation();
              (e.target as Element).setPointerCapture(e.pointerId);
              arrastando.current = i;
              aoSelecionar(i);
              aoArrastar(true);
            }}
            onPointerMove={(e) => {
              if (arrastando.current !== i) return;
              e.stopPropagation();
              const p = noPiso(e);
              if (p && (p.x !== v.x || p.z !== v.z)) aoMudar(vertices.map((w, j) => (j === i ? p : w)));
            }}
            onPointerUp={(e) => {
              if (arrastando.current !== i) return;
              (e.target as Element).releasePointerCapture(e.pointerId);
              arrastando.current = null;
              aoArrastar(false);
            }}
            onPointerOver={() => (document.body.style.cursor = 'grab')}
            onPointerOut={() => (document.body.style.cursor = '')}
          >
            <boxGeometry args={selecionado === i ? [0.22, 0.12, 0.22] : [0.16, 0.08, 0.16]} />
            <meshBasicMaterial color={selecionado === i ? COR.texto : COR.secundario} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
