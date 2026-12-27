import type { PontoXZ } from '@sst/contracts';
import { nomeEmLinhas } from '@/lib/formato.ts';
import { CANTOS, CAMERA, EPI_LIVRES, N_FILA, PISO, PIXELS_CALIBRACAO, TORRE, ZONAS, posicaoLivre, projetar } from './cenario.ts';

/**
 * Versão estática da narrativa (sem WebGL ou com movimento reduzido), desenhada com os mesmos números
 * da cena 3D. Também serve de imagem provisória do início enquanto a cena carrega.
 */

const C = {
  grafite: '#0E1011', superficie: '#16191B', linha: '#2A2F32', borda: '#6B7377', texto: '#ECEAE4', secundario: '#9BA1A3',
  sinal: '#F2A900', conforme: '#3FA66B', risco: '#D9473F', riscoTexto: '#E5645C', desconhecido: '#8E9599',
};
const dec = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const mono = { fontFamily: 'var(--font-mono)' } as const;

/** Instantes fixos dos laços: a ilustração é um quadro parado da mesma cena. */
const POSES_FIXAS = [0, 1, 2, 3].map((i) => posicaoLivre(i, 7.5));

function Grade({ s, ox, oy }: { s: number; ox: number; oy: number }) {
  const linhas = [];
  for (let x = 1; x < PISO.widthM; x++) linhas.push(<line key={`x${x}`} x1={ox + x * s} y1={oy} x2={ox + x * s} y2={oy + PISO.lengthM * s} />);
  for (let z = 1; z < PISO.lengthM; z++) linhas.push(<line key={`z${z}`} x1={ox} y1={oy + z * s} x2={ox + PISO.widthM * s} y2={oy + z * s} />);
  return (
    <g>
      <rect x={ox} y={oy} width={PISO.widthM * s} height={PISO.lengthM * s} fill={C.superficie} stroke={C.borda} />
      <g stroke={C.linha}>{linhas}</g>
    </g>
  );
}

function Capsula({ p, s, ox, oy, cor = C.texto }: { p: PontoXZ; s: number; ox: number; oy: number; cor?: string }) {
  return (
    <g>
      <circle cx={ox + p.x * s} cy={oy + p.z * s} r={0.35 * s} fill="none" stroke={cor} />
      <circle cx={ox + p.x * s} cy={oy + p.z * s} r={0.25 * s} fill={cor} />
    </g>
  );
}

/** Seção 1 e 5: o piso de 6 × 8 m visto de cima. */
export function IlustracaoPiso({ zonas = false, className }: { zonas?: boolean; className?: string }) {
  const s = 46;
  const ox = 40;
  const oy = 24;
  const roteiro = { x: 4.7, z: 5.3 };
  const descricao = zonas
    ? 'Piso de 6 por 8 metros visto de cima, com três zonas. Uma pessoa sem capacete está dentro da zona de risco, que aparece em vermelho, e a torre simulada acende o vermelho.'
    : 'Piso de 6 por 8 metros visto de cima, com grade de 1 metro e quatro pessoas representadas por círculos, duas delas com a posição em metros ao lado.';
  return (
    <svg viewBox="0 0 400 420" role="img" aria-label={descricao} className={className}>
      <Grade s={s} ox={ox} oy={oy} />
      {zonas &&
        ZONAS.map((z) => (
          <polygon
            key={z.id}
            points={z.poligono.map((v) => `${ox + v.x * s},${oy + v.z * s}`).join(' ')}
            fill={z.risco ? C.risco : C.texto}
            fillOpacity={z.risco ? 0.22 : 0.06}
            stroke={z.risco ? C.risco : C.borda}
          />
        ))}
      {zonas &&
        ZONAS.map((z) => {
          // Nome em duas linhas: a zona mais estreita tem 2,5 m. Na de risco, a borda de cima é inclinada e o texto entra mais.
          const [dx, dy] = z.risco ? [30, 30] : [6, 16];
          const x = ox + Math.min(...z.poligono.map((v) => v.x)) * s + dx;
          return (
            <text key={`t${z.id}`} x={x} y={oy + Math.min(...z.poligono.map((v) => v.z)) * s + dy} fill={C.texto} fontSize="12" style={mono}>
              {nomeEmLinhas(z.nome).map((l, k) => <tspan key={l} x={x} dy={k * 14}>{l}</tspan>)}
            </text>
          );
        })}
      {POSES_FIXAS.map((p, i) => (
        <Capsula key={i} p={p} s={s} ox={ox} oy={oy} cor={zonas && ZONAS.slice(0, 2).some((z) => dentro(p, z.poligono)) ? C.conforme : C.texto} />
      ))}
      {!zonas &&
        POSES_FIXAS.slice(0, 2).map((p, i) => (
          <text key={i} x={ox + p.x * s + 20} y={oy + p.z * s + 4} fill={C.texto} fontSize="12" style={mono}>
            x {dec(p.x)} m · z {dec(p.z)} m
          </text>
        ))}
      {zonas && (
        <>
          <Capsula p={roteiro} s={s} ox={ox} oy={oy} cor={C.risco} />
          {/* Duas linhas curtas, dentro da Z03: o rótulo não cruza a borda da zona nem a Z02. */}
          <text x={ox + roteiro.x * s} y={oy + roteiro.z * s + 32} fill={C.riscoTexto} stroke={C.grafite} strokeWidth={4} paintOrder="stroke" fontSize="12" textAnchor="middle" style={mono}>
            <tspan x={ox + roteiro.x * s}>Confirmado</tspan>
            <tspan x={ox + roteiro.x * s} dy={15}>sem capacete</tspan>
          </text>
          <g transform={`translate(${ox + TORRE[0] * s}, ${oy + TORRE[2] * s})`}>
            <rect x={-7} y={-30} width={14} height={9} fill={C.risco} />
            <rect x={-7} y={-20} width={14} height={9} fill={C.linha} />
            <rect x={-7} y={-10} width={14} height={9} fill={C.linha} />
            <line x1={0} y1={0} x2={0} y2={-1} stroke={C.borda} />
          </g>
        </>
      )}
      <text x={ox + PISO.widthM * s} y={oy + PISO.lengthM * s + 18} fill={C.secundario} fontSize="12" textAnchor="end" style={mono}>
        x = 6 m · z = 8 m
      </text>
    </svg>
  );
}

function dentro(p: PontoXZ, poligono: readonly PontoXZ[]) {
  let d = false;
  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const a = poligono[i]!;
    const b = poligono[j]!;
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) d = !d;
  }
  return d;
}

/** Linhas do piso como a câmera as vê: retas que convergem, em pixels. */
function GradeEmPerspectiva({ escala = 1, ox = 0, oy = 0 }: { escala?: number; ox?: number; oy?: number }) {
  const pt = (x: number, z: number) => {
    const p = projetar([x, 0, z]);
    return `${ox + p.x * escala},${oy + p.y * escala}`;
  };
  const linhas = [];
  for (let x = 0; x <= PISO.widthM; x++) linhas.push(<polyline key={`x${x}`} points={`${pt(x, 0)} ${pt(x, PISO.lengthM)}`} />);
  for (let z = 0; z <= PISO.lengthM; z++) linhas.push(<polyline key={`z${z}`} points={`${pt(0, z)} ${pt(PISO.widthM, z)}`} />);
  return (
    <g stroke={C.linha} fill="none">
      {linhas}
    </g>
  );
}

/** Seção 3: o quadro da câmera com caixas estilizadas. Instante escolhido para as pessoas não se sobreporem. */
const POSES_QUADRO = [0, 1, 2, 3].map((i) => posicaoLivre(i, 2));

export function IlustracaoQuadro({ className }: { className?: string }) {
  const caixa = (x: number, z: number, dx: number, y0: number, y1: number) => {
    const a = projetar([x - dx, y1, z]);
    const b = projetar([x + dx, y0, z]);
    return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
  };
  // Mais distante primeiro, para a pessoa da frente cobrir a de trás.
  const ordem = [0, 1, 2, 3].sort((a, b) => POSES_QUADRO[a]!.z - POSES_QUADRO[b]!.z);
  return (
    <svg viewBox="-12 -40 664 556" role="img" className={className} aria-label="Quadro ilustrativo da câmera CAM-01, 640 por 480 pixels: o piso aparece em perspectiva e cada pessoa, representada por uma cápsula, recebe caixas de pessoa, capacete e colete. Uma está sem capacete e outra com o capacete sem verificação.">
      <rect x={0} y={0} width={CAMERA.largura} height={CAMERA.altura} fill={C.grafite} stroke={C.linha} />
      <GradeEmPerspectiva />
      {ordem.map((i) => {
        const p = POSES_QUADRO[i]!;
        const corpo = caixa(p.x, p.z, 0.25, 0, 1.7);
        const pessoa = caixa(p.x, p.z, 0.3, 0, 1.78);
        const cap = caixa(p.x, p.z, 0.2, 1.42, 1.8);
        const col = caixa(p.x, p.z, 0.28, 0.82, 1.38);
        const epi = EPI_LIVRES[i]!;
        const meio = pessoa.x + pessoa.w / 2;
        return (
          <g key={i} fontSize="12" style={mono}>
            <rect x={corpo.x} y={corpo.y} width={corpo.w} height={corpo.h} rx={corpo.w / 2} fill={C.texto} fillOpacity={0.75} />
            <rect x={pessoa.x} y={pessoa.y} width={pessoa.w} height={pessoa.h} fill="none" stroke={C.texto} strokeOpacity={0.6} />
            {epi.capacete === 'PRESENT' && <rect x={cap.x} y={cap.y} width={cap.w} height={cap.h} fill="none" stroke={C.conforme} />}
            {epi.capacete === 'UNKNOWN' && <rect x={cap.x} y={cap.y} width={cap.w} height={cap.h} fill="none" stroke={C.desconhecido} strokeDasharray="4 3" />}
            <rect x={col.x} y={col.y} width={col.w} height={col.h} fill="none" stroke={C.conforme} />
            {i === 0 && (
              <>
                <text x={meio} y={pessoa.y + pessoa.h + 16} fill={C.texto} textAnchor="middle">pessoa</text>
                <text x={cap.x + cap.w + 8} y={cap.y + 10} fill={C.texto}>capacete</text>
                <text x={col.x + col.w + 8} y={col.y + col.h / 2 + 4} fill={C.texto}>colete</text>
              </>
            )}
            {epi.capacete === 'NOT_DETECTED' && <text x={pessoa.x + pessoa.w + 8} y={cap.y + 10} fill={C.texto}>sem capacete</text>}
            {epi.capacete === 'UNKNOWN' && (
              // À direita da pessoa, abaixo da figura do fundo, com uma linha-guia até a caixa do capacete.
              <>
                <polyline points={`${cap.x + cap.w},${cap.y + cap.h / 2} ${pessoa.x + pessoa.w + 14},${pessoa.y + pessoa.h * 0.42}`} fill="none" stroke={C.borda} />
                <text x={pessoa.x + pessoa.w + 18} y={pessoa.y + pessoa.h * 0.42 + 4} fill={C.texto}>capacete: sem verificação</text>
              </>
            )}
          </g>
        );
      })}
      <g stroke={C.texto} fill="none">
        <path d="M0 24V0h24M616 0h24v24M640 456v24h-24M24 480H0v-24" />
      </g>
      <text x={0} y={-16} fill={C.texto} fontSize="12" style={mono}>CAM-01 · ilustração</text>
      <text x={640} y={-16} fill={C.secundario} fontSize="12" textAnchor="end" style={mono}>640 × 480 px</text>
    </svg>
  );
}

/** Seção 4: os quatro pontos na imagem e os mesmos pontos no piso, em metros. */
export function IlustracaoHomografia({ className }: { className?: string }) {
  const e = 0.7;
  const fx = 560;
  const fy = 36;
  const s = 40;
  const trapezio = PIXELS_CALIBRACAO.map((p) => `${p.x * e},${30 + p.y * e}`).join(' ');
  return (
    <svg viewBox="0 0 840 400" role="img" className={className} aria-label="À esquerda, a imagem da câmera em pixels, com o piso em forma de trapézio e quatro pontos de calibração marcados. À direita, o mesmo piso visto de cima em metros, de 6 por 8, com os quatro cantos correspondentes. A homografia H leva um lado ao outro.">
      <g>
        <rect x={0} y={30} width={CAMERA.largura * e} height={CAMERA.altura * e} fill={C.grafite} stroke={C.linha} />
        <GradeEmPerspectiva escala={e} oy={30} />
        <polygon points={trapezio} fill="none" stroke={C.texto} />
        {PIXELS_CALIBRACAO.map((p, i) => (
          <g key={i}>
            <circle cx={p.x * e} cy={30 + p.y * e} r={4.5} fill={C.sinal} />
            <text x={p.x * e + (i === 0 || i === 2 ? -8 : 8)} y={30 + p.y * e + (i < 2 ? -10 : 20)} fill={C.texto} fontSize="13" textAnchor={i === 0 || i === 2 ? 'end' : 'start'} style={mono}>
              P{i + 1} ({p.x}, {p.y}) px
            </text>
          </g>
        ))}
        <text x={0} y={16} fill={C.secundario} fontSize="12" style={mono}>imagem · pixels</text>
      </g>
      <g fill="none" stroke={C.borda}>
        <path d="M462 200h72m-8-6 8 6-8 6" />
      </g>
      <text x={498} y={190} fill={C.sinal} fontSize="16" textAnchor="middle" style={{ fontFamily: 'var(--font-sans)', fontStyle: 'italic' }}>
        H
      </text>
      <Grade s={s} ox={fx} oy={fy + 10} />
      {CANTOS.map((c, i) => (
        <g key={i}>
          <circle cx={fx + c.x * s} cy={fy + 10 + c.z * s} r={4.5} fill={C.sinal} />
          <text x={fx + c.x * s + (c.x === 0 ? -8 : 8)} y={fy + 10 + c.z * s + (c.z === 0 ? -8 : 18)} fill={C.texto} fontSize="12" textAnchor={c.x === 0 ? 'end' : 'start'} style={mono}>
            P{i + 1}
          </text>
        </g>
      ))}
      <text x={fx} y={16} fill={C.secundario} fontSize="12" style={mono}>piso · metros</text>
    </svg>
  );
}

/** Seção 6: a fila da Outbox na placa e o envio sem duplicar. */
export function IlustracaoRede({ className }: { className?: string }) {
  const fila = Array.from({ length: N_FILA }, (_, i) => i);
  return (
    <svg viewBox="0 0 640 330" role="img" className={className} aria-label="Duas linhas do tempo. Na primeira, a conexão com o servidor caiu e cinco registros esperam a rede na placa simulada. Na segunda, a rede voltou: os cinco chegam ao servidor, que registra cinco recebidos e nenhuma duplicata.">
      {[0, 1].map((linha) => {
        const y = 40 + linha * 150;
        const online = linha === 1;
        return (
          <g key={linha} fontSize="12" style={mono}>
            <text x={0} y={y - 16} fill={C.secundario}>{online ? 'rede voltou · reenvio' : 'sem conexão com o servidor'}</text>
            <rect x={0} y={y} width={180} height={70} fill={C.superficie} stroke={C.texto} />
            <text x={12} y={y + 22} fill={C.texto}>UNO Q simulada</text>
            <text x={12} y={y + 42} fill={C.secundario}>Esperando a rede: {online ? 0 : N_FILA}</text>
            {!online && fila.map((i) => <rect key={i} x={194 + i * 22} y={y + 46} width={16} height={16} fill={C.texto} />)}
            <line x1={180} y1={y + 35} x2={470} y2={y + 35} stroke={online ? C.texto : C.borda} strokeDasharray={online ? undefined : '6 5'} />
            {online && fila.map((i) => <rect key={i} x={250 + i * 30} y={y + 27} width={16} height={16} fill={C.texto} />)}
            <rect x={470} y={y} width={170} height={70} fill={C.superficie} stroke={C.texto} />
            <text x={482} y={y + 22} fill={C.texto}>Servidor</text>
            <text x={482} y={y + 42} fill={C.secundario}>{online ? '5 recebidos' : '0 recebidos'}</text>
            <text x={482} y={y + 60} fill={C.secundario}>0 duplicados</text>
          </g>
        );
      })}
    </svg>
  );
}
