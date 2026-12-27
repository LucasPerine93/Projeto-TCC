import type { ZonaPlanta } from '@sst/contracts';
import { useEffect, useMemo } from 'react';
import { DoubleSide, EdgesGeometry, ExtrudeGeometry, Shape, Vector2 } from 'three';
import type { Rotulo } from './Cena.tsx';
import { ALTURA_ZONA, COR } from './cores.ts';

/** Volume extrudado a partir do polígono no piso. A forma é desenhada em (x, -z) e girada para ficar de pé. */
export function geometriaZona(poligono: readonly { x: number; z: number }[], altura: number) {
  const forma = new Shape(poligono.map((p) => new Vector2(p.x, -p.z)));
  const g = new ExtrudeGeometry(forma, { depth: altura, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  return g;
}

export function cantoDaZona(poligono: readonly { x: number; z: number }[]) {
  return { x: Math.min(...poligono.map((p) => p.x)), z: Math.min(...poligono.map((p) => p.z)) };
}

type ZonaDesenho = Pick<ZonaPlanta, 'id' | 'name' | 'severity' | 'polygonXZ'>;
type PropsZona = { zona: ZonaDesenho; cor?: string; destaque?: boolean; opacidade?: number };

/**
 * Rótulo no canto de menor x e z, no topo do volume: não cobre o que acontece dentro da zona.
 * O código só aparece na tela Zonas; no celular, fica no lugar do nome, que está na lista embaixo.
 */
export const rotulosZonas = (zonas: readonly ZonaDesenho[], comCodigo = false): Rotulo[] =>
  zonas.map((z) => {
    const c = cantoDaZona(z.polygonXZ);
    return {
      id: `zona-${z.id}`, x: c.x + 0.08, y: ALTURA_ZONA[z.severity], z: c.z + 0.08,
      conteudo: <span className="block rounded-sm bg-grafite/80 px-1.5 py-0.5 text-xs leading-tight text-texto">{comCodigo && <span className="text-texto-secundario">{z.id}<span className="max-[899px]:hidden"> </span></span>}<span className={comCodigo ? 'max-[899px]:hidden' : 'max-[899px]:block max-[899px]:max-w-[76px] max-[899px]:whitespace-normal'}>{z.name}</span></span>,
    };
  });

/** Contorno de 1 px e volume a 12% de opacidade, neutro em repouso; ganha a cor de estado só durante um evento. */
export function VolumeZona({ zona, cor = COR.texto, destaque = false, opacidade = 0.12 }: PropsZona) {
  const altura = ALTURA_ZONA[zona.severity];
  const chave = JSON.stringify(zona.polygonXZ);
  const { volume, arestas } = useMemo(() => {
    const volume = geometriaZona(zona.polygonXZ, altura);
    return { volume, arestas: new EdgesGeometry(volume, 1) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, altura]);
  useEffect(() => () => { volume.dispose(); arestas.dispose(); }, [volume, arestas]);
  const neutra = cor === COR.texto;
  return (
    <group>
      <mesh geometry={volume} renderOrder={1}>
        <meshBasicMaterial color={cor} transparent opacity={neutra ? opacidade : opacidade * 2} depthWrite={false} side={DoubleSide} />
      </mesh>
      <lineSegments geometry={arestas} renderOrder={2}>
        <lineBasicMaterial color={neutra ? (destaque ? COR.texto : COR.borda) : cor} />
      </lineSegments>
    </group>
  );
}

export function Zonas3D({ zonas, cores = {}, destaque }: { zonas: ZonaPlanta[]; cores?: Record<string, string>; destaque?: string | null }) {
  return (
    <>
      {zonas.filter((z) => z.active).map((z) => (
        <VolumeZona key={`${z.id}@${z.version}`} zona={z} cor={cores[z.id]} destaque={z.id === destaque} />
      ))}
    </>
  );
}
