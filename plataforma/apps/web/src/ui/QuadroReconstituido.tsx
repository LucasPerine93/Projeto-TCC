import { calcularHomografiaInversa, metroParaPixel, type CalibracaoPlanta, type CasoResumo, type CodigoEpi, type EpiAssessment, type Pixel, type Planta } from '@sst/contracts';
import { cn } from 'cn';
import { memo, useMemo } from 'react';

// Quadro reconstituído (D-86): desenho da cena com a calibração da câmera, a posição em metros e o estado de cada EPI.
// Nunca é foto. A pessoa é sempre a mesma cápsula neutra de 1,70 m. As cores são fixas: o quadro é escuro nos dois temas.
const COR = { fundo: '#2B3133', piso: '#3A4245', grade: '#4C5659', zona: '#9AA3A6', corpo: '#C9CDCE', sombra: '#1B1F20', visto: '#6FD39B', semVer: '#9AA3A6' };
const COR_FALTA: Partial<Record<CodigoEpi, string>> = { HELMET: '#FF6A5E', VEST: '#FFC04A' };
const ALTURA_M = 1.7;
/** A câmera olha de cima para baixo e encurta a altura das pessoas. Vale para inclinação perto de 25 graus, a da instalação prevista. */
const ENCURTAMENTO = 0.9;

type Projecao = { ponto: (x: number, z: number) => Pixel; u: number; w: number; h: number; y0: number };

function projetar(c: CalibracaoPlanta): Projecao | null {
  const volta = calcularHomografiaInversa(c.pontosImagem, c.pontosPiso);
  if (!volta) return null;
  const { w } = c.imagem;
  const h = (w * 9) / 16;
  const base = Math.max(...c.pontosImagem.map((p) => p.y));
  const y0 = Math.max(0, Math.min(c.imagem.h - h, base + h * 0.03 - h));
  return { ponto: (x, z) => metroParaPixel(volta, { x, z }) ?? { x: 0, y: 0 }, u: w / 160, w, h, y0 };
}

const lista = (ps: Pixel[]) => ps.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

function CaixaEpi({ estado, falta, u, ...r }: { estado: EpiAssessment; falta: string; u: number; x: number; y: number; width: number; height: number }) {
  const cor = estado === 'NOT_DETECTED' ? falta : estado === 'PRESENT' ? COR.visto : COR.semVer;
  return <rect {...r} fill="none" stroke={cor} strokeWidth={1.8 * u} strokeDasharray={estado === 'UNKNOWN' ? `${3 * u} ${2 * u}` : undefined} />;
}

type Props = {
  planta: Pick<Planta, 'piso' | 'calibracao'> | undefined;
  /** Traz também o contorno da zona na versão que valia no registro (D-91). */
  quadro: Pick<CasoResumo['quadro'], 'position' | 'ppe' | 'requiredEpi' | 'zona'>;
  className?: string;
  /** Miniatura: mostra só o trecho em volta da pessoa, para ela continuar visível em 85 px. A posição não muda. */
  perto?: boolean;
  /** Sem rótulo, o desenho é ignorado pelo leitor de tela: use quando a linha ao lado já diz tudo. */
  rotulo?: string;
};

export const QuadroReconstituido = memo(function QuadroReconstituido({ planta, quadro, className, perto, rotulo }: Props) {
  const calibracao = planta?.calibracao;
  const p = useMemo(() => (calibracao ? projetar(calibracao) : null), [calibracao]);
  if (!planta) return <span aria-hidden className={cn('block aspect-video', className)} style={{ background: COR.fundo }} />;
  if (!quadro.position || !p) {
    return <span className={cn('grid aspect-video place-items-center text-center text-xs leading-tight', className)} style={{ background: COR.fundo, color: COR.corpo }}>{quadro.position ? 'sem calibração' : 'sem posição'}</span>;
  }
  const { widthM: L, lengthM: C } = planta.piso;
  const { ponto } = p;
  const { zona } = quadro;
  const { x, z } = quadro.position;
  const pe = ponto(x, z);
  const a = ponto(x - 0.5, z), b = ponto(x + 0.5, z);
  const alt = Math.hypot(b.x - a.x, b.y - a.y) * ALTURA_M * ENCURTAMENTO;
  const zoom = perto ? 0.55 : 1;
  // No quadro grande a mesma espessura pareceria traço de marcador: lá a linha é mais fina.
  const u = p.u * zoom * (perto ? 1 : 0.6);
  const entre = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  const [cw, ch] = [p.w * zoom, p.h * zoom];
  const caixa = `${entre(pe.x - cw / 2, 0, p.w - cw).toFixed(1)} ${entre(pe.y - alt * 0.5 - ch / 2, p.y0, p.y0 + p.h - ch).toFixed(1)} ${cw} ${ch}`;
  const raio = alt * 0.105;
  const largura = alt * 0.25;
  const ombro = pe.y - alt * 0.76;
  const folga = 1.4 * u;
  const exige = (e: CodigoEpi) => quadro.requiredEpi.includes(e);
  const reta = (i: Pixel, f: Pixel) => `M${i.x.toFixed(1)} ${i.y.toFixed(1)}L${f.x.toFixed(1)} ${f.y.toFixed(1)}`;
  const grade = [
    ...Array.from({ length: Math.floor(L) + 1 }, (_, i) => reta(ponto(i, 0), ponto(i, C))),
    ...Array.from({ length: Math.floor(C) + 1 }, (_, i) => reta(ponto(0, i), ponto(L, i))),
  ].join('');
  return (
    <svg viewBox={caixa} className={cn('block aspect-video', className)} {...(rotulo ? { role: 'img', 'aria-label': rotulo } : { 'aria-hidden': true })}>
      <rect x={0} y={p.y0} width={p.w} height={p.h} fill={COR.fundo} />
      <polygon points={lista([ponto(0, 0), ponto(L, 0), ponto(L, C), ponto(0, C)])} fill={COR.piso} />
      <path d={grade} stroke={COR.grade} strokeWidth={0.8 * u} fill="none" />
      {zona && <polygon points={lista(zona.polygonXZ.map((v) => ponto(v.x, v.z)))} fill="none" stroke={COR.zona} strokeWidth={u} strokeDasharray={zona.restricted ? undefined : `${4 * u} ${3 * u}`} />}
      <ellipse cx={pe.x} cy={pe.y} rx={largura * 0.85} ry={largura * 0.3} fill={COR.sombra} />
      <rect x={pe.x - largura / 2} y={ombro} width={largura} height={pe.y - ombro} rx={largura / 2} fill={COR.corpo} />
      <circle cx={pe.x} cy={pe.y - alt + raio} r={raio} fill={COR.corpo} />
      {exige('VEST') && <CaixaEpi estado={quadro.ppe.vest} falta={COR_FALTA.VEST!} u={u} x={pe.x - largura / 2 - folga} y={ombro} width={largura + 2 * folga} height={alt * 0.36} />}
      {exige('HELMET') && <CaixaEpi estado={quadro.ppe.helmet} falta={COR_FALTA.HELMET!} u={u} x={pe.x - raio - folga} y={pe.y - alt - folga} width={2 * (raio + folga)} height={2 * raio + 1.2 * folga} />}
    </svg>
  );
});
