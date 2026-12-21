import type { PoseCamera } from '@sst/contracts';
import { useEffect, useMemo } from 'react';
import { BufferGeometry, Float32BufferAttribute, PerspectiveCamera, Vector3 } from 'three';
import type { Piso, Rotulo } from './Cena.tsx';
import { COR } from './cores.ts';

export const rotuloCamera = (pose: PoseCamera): Rotulo => ({
  id: 'camera', x: pose.position.x, y: pose.position.y + 0.3, z: pose.position.z, centro: true,
  conteudo: <span className="font-mono text-xs text-texto-secundario">CAM-01</span>,
});

type P = { x: number; z: number };

/** Recorte de Sutherland–Hodgman do quadrilátero visto pela câmera contra o retângulo do piso. */
function recortar(poligono: P[], piso: Piso): P[] {
  const lados: [(p: P) => boolean, (a: P, b: P) => P][] = [
    [(p) => p.x >= 0, (a, b) => ({ x: 0, z: a.z + ((b.z - a.z) * (0 - a.x)) / (b.x - a.x) })],
    [(p) => p.x <= piso.widthM, (a, b) => ({ x: piso.widthM, z: a.z + ((b.z - a.z) * (piso.widthM - a.x)) / (b.x - a.x) })],
    [(p) => p.z >= 0, (a, b) => ({ x: a.x + ((b.x - a.x) * (0 - a.z)) / (b.z - a.z), z: 0 })],
    [(p) => p.z <= piso.lengthM, (a, b) => ({ x: a.x + ((b.x - a.x) * (piso.lengthM - a.z)) / (b.z - a.z), z: piso.lengthM })],
  ];
  let saida = poligono;
  for (const [dentro, cruzar] of lados) {
    const entrada = saida;
    saida = [];
    entrada.forEach((atual, i) => {
      const anterior = entrada[(i + entrada.length - 1) % entrada.length]!;
      if (dentro(atual)) {
        if (!dentro(anterior)) saida.push(cruzar(anterior, atual));
        saida.push(atual);
      } else if (dentro(anterior)) saida.push(cruzar(anterior, atual));
    });
  }
  return saida;
}

/**
 * Câmera física: uma pirâmide curta mostra para onde ela aponta, e o contorno no piso mostra o trecho
 * que a imagem cobre, recortado aos limites do piso calibrado.
 */
export function Frustum({ pose, piso }: { pose: PoseCamera; piso: Piso }) {
  const geometria = useMemo(() => {
    const cam = new PerspectiveCamera(pose.fovDeg, pose.aspect, 0.1, 50);
    cam.position.set(pose.position.x, pose.position.y, pose.position.z);
    cam.lookAt(pose.target.x, 0, pose.target.z);
    cam.updateMatrixWorld();
    const o = cam.position.clone();
    const dirs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([nx, ny]) => new Vector3(nx, ny, 0.5).unproject(cam).sub(o).normalize());
    const p: number[] = [];
    const PIRAMIDE = 0.9;
    const pontas = dirs.map((d) => o.clone().addScaledVector(d, PIRAMIDE));
    pontas.forEach((c, i) => {
      const n = pontas[(i + 1) % 4]!;
      p.push(o.x, o.y, o.z, c.x, c.y, c.z, c.x, c.y, c.z, n.x, n.y, n.z);
    });
    // Raio que não desce até o piso segue na horizontal por 30 m: o recorte limita ao piso.
    const pegada = dirs.map((d) => {
      const t = d.y < -1e-3 ? -o.y / d.y : 30;
      return { x: o.x + d.x * t, z: o.z + d.z * t };
    });
    const visto = recortar(pegada, piso);
    visto.forEach((a, i) => {
      const b = visto[(i + 1) % visto.length]!;
      p.push(a.x, 0.004, a.z, b.x, 0.004, b.z);
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(p, 3));
    return g;
  }, [pose, piso]);
  useEffect(() => () => geometria.dispose(), [geometria]);
  return (
    <group>
      <lineSegments geometry={geometria}>
        <lineBasicMaterial color={COR.borda} />
      </lineSegments>
      <mesh position={[pose.position.x, pose.position.y, pose.position.z]}>
        <boxGeometry args={[0.24, 0.16, 0.16]} />
        <meshLambertMaterial color={COR.secundario} />
      </mesh>
    </group>
  );
}
