import type { CelulaCalor, MapaCalor } from '@sst/contracts';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BoxGeometry, Color, Object3D, type InstancedMesh } from 'three';
import { COR } from './cores.ts';

/** Escala monocromática (linha → off-white): verde, âmbar e vermelho ficam reservados aos estados de EPI. */
export const corCalor = (t: number) => new Color(COR.linha).lerp(new Color(COR.texto), Math.max(0, Math.min(1, t)));
export const alturaCalor = (t: number) => 0.03 + 0.55 * t;

/** Uma instância por célula de 0,5 m com contagem; altura e tom proporcionais ao máximo do período. */
export function Calor3D({ mapa, apontada, aoApontar }: { mapa: MapaCalor; apontada: CelulaCalor | null; aoApontar: (c: CelulaCalor | null) => void }) {
  const ref = useRef<InstancedMesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  const caixa = useMemo(() => new BoxGeometry(mapa.celulaM * 0.9, 1, mapa.celulaM * 0.9), [mapa.celulaM]);
  useEffect(() => () => caixa.dispose(), [caixa]);
  const n = mapa.celulas.length;

  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new Object3D();
    mapa.celulas.forEach((c, i) => {
      const t = mapa.maximo ? c.valor / mapa.maximo : 0;
      const h = alturaCalor(t);
      o.position.set((c.i + 0.5) * mapa.celulaM, h / 2, (c.k + 0.5) * mapa.celulaM);
      o.scale.set(1, h, 1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, corCalor(t));
    });
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    invalidate();
  }, [mapa, n, invalidate]);

  const apontar = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const c = e.instanceId === undefined ? null : mapa.celulas[e.instanceId] ?? null;
    if (c !== apontada) aoApontar(c);
  };

  return (
    <group>
      {n > 0 && (
        <instancedMesh key={n} ref={ref} args={[caixa, undefined, n]} onPointerMove={apontar} onPointerOut={() => aoApontar(null)}>
          <meshLambertMaterial />
        </instancedMesh>
      )}
    </group>
  );
}
