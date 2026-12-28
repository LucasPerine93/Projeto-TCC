import { cn } from 'cn';
import { useState } from 'react';

const DUPLA = [
  { nome: 'Lucas Helou Perine', curto: 'Lucas', faz: 'Fez a placa, a câmera e a inteligência artificial.', x: 400 },
  { nome: 'Victor Rodrigues Ferreira', curto: 'Victor', faz: 'Fez o portal, o site e a identidade do Confere.', x: 742 },
];

function Etiqueta({ x, y, children, forte }: { x: number; y: number; children: string; forte?: boolean }) {
  const w = children.length * (forte ? 11.5 : 9.2) + 20;
  return <g><rect x={x} y={y - 24} width={w} height={30} fill={forte ? 'var(--color-sinal)' : '#0e1011'} /><text x={x + 10} y={y - 3} fontSize={forte ? 20 : 17} fontWeight={forte ? 600 : 400} fill={forte ? '#16191b' : '#eceae4'}>{children}</text></g>;
}

/**
 * A dupla vista pelo próprio sistema. As cápsulas ficam no lugar de vocês dois até a foto existir.
 */
export function Quem() {
  const [aberto, setAberto] = useState(false);
  return (
    <section data-corredor="0.5" aria-labelledby="quem-t" className="relative z-[1] lg:pl-(--m)">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <h2 id="quem-t" className="titulo max-w-[20ch] text-[clamp(1.875rem,3.4vw,3rem)] leading-[1.08] text-balance">Para o sistema, somos só duas pessoas</h2>
        <button type="button" onClick={() => setAberto((a) => !a)} aria-pressed={aberto} className="inline-flex min-h-12 items-center rounded-sm bg-texto px-5 font-semibold text-grafite hover:opacity-90">{aberto ? 'Ver como o sistema vê' : 'Mostrar quem somos'}</button>
      </div>
      <div data-tema="escuro" className="relative mt-6 overflow-hidden bg-grafite">
        <svg role="img" aria-label="Duas cápsulas de capacete e colete, com caixas de detecção em volta." viewBox="0 0 1232 520" preserveAspectRatio="xMidYMid slice" className="block h-[clamp(240px,42vw,520px)] w-full">
          {/* FOTO DA DUPLA: entra aqui, como <image> deste SVG, no lugar do piso (os dois <path>), da sombra e da cápsula de cada um.
              Capacete, colete, câmera e placa aparecendo. Depois, ajustar as caixas e as etiquetas por cima e trocar o aria-label. */}
          <path d="M250 250H982L1232 470V520H0V470Z" fill="#16191b" />
          <path d="M250 250H982M190 303H1042M118 366H1114M30 443H1202M250 250L0 470M372 250L190 520M494 250L402 520M616 250V520M738 250L830 520M860 250L1042 520M982 250L1232 470" stroke="#2f3538" fill="none" strokeWidth="1.5" />
          {DUPLA.map((p) => (
            <g key={p.nome}>
              <ellipse cx={p.x + 46} cy="468" rx="92" ry="17" fill="#0a0c0d" />
              <rect x={p.x - 20} y="118" width="132" height="350" rx="66" fill="#c9cdce" />
              <path d={`M${p.x - 20} 236h132v112h-132z`} fill="#e5a019" /><path d={`M${p.x + 8} 236v112M${p.x + 84} 236v112`} stroke="#eceae4" strokeWidth="13" />
              <path d={`M${p.x - 24} 178a70 70 0 0 1 140 0zM${p.x - 38} 178h168v13h-168z`} fill="#f2a900" />
              <rect x={p.x - 52} y="92" width="196" height="390" fill="none" stroke="#eceae4" strokeOpacity=".7" strokeWidth="2" />
              <rect x={p.x - 42} y="102" width="176" height="94" fill="none" stroke="#6fd39b" strokeWidth="2.5" />
              <rect x={p.x - 30} y="228" width="152" height="128" fill="none" stroke="#6fd39b" strokeWidth="2.5" />
              {aberto ? <Etiqueta x={p.x - 53} y={85} forte>{p.curto}</Etiqueta> : <Etiqueta x={p.x - 53} y={85}>pessoa</Etiqueta>}
              <Etiqueta x={p.x + 135} y={126}>capacete</Etiqueta><Etiqueta x={p.x + 123} y={252}>colete</Etiqueta>
            </g>
          ))}
        </svg>
      </div>
      <div aria-live="polite" className="mt-5 grid gap-x-10 gap-y-4 text-lg md:grid-cols-3">
        {DUPLA.map((p) => <p key={p.nome} className={cn(!aberto && 'text-texto-secundario')}><strong className="block text-xl font-semibold text-texto">{p.nome}</strong>{p.faz}</p>)}
        <p className="text-texto-secundario"><strong className="block text-xl font-semibold text-texto">Prof. Henrique Fernandes Costa</strong>Orientou o trabalho, no Técnico em Informática do UNASP, campus Engenheiro Coelho.</p>
      </div>
    </section>
  );
}
