import { cn } from 'cn';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { movimentoReduzido } from '@/cena3d/cores.ts';
import { Bancada, Caixas, CONTORNO, GRADE_1M, Maquina, medidas, Pessoa, pt, Quadro, Sala } from './cenaPlana.tsx';

const GENTE = [
  { x: 3.75, z: 6.5, epi: { capacete: false, colete: true } },
  { x: 2.05, z: 5.1, epi: { capacete: true, colete: true } },
  { x: 3.2, z: 1.4, epi: { capacete: true, colete: true } },
];
const n = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1 });
const CANTOS = [[0, 0], [6, 0], [6, 8], [0, 8]] as const;
const R = medidas(GENTE[0]!.x, GENTE[0]!.z);

type Folha = { nome: string; desenho: ReactNode; titulo: string; texto: string; placa: string; sim: string; conta?: boolean };
/** As cinco folhas têm o mesmo enquadramento: empilhadas, formam a imagem completa. */
const FOLHAS: Folha[] = [
  {
    nome: 'Imagem', titulo: 'Primeiro, só uma imagem', texto: 'Uma câmera comum fica parada, virada para o piso. A imagem é analisada na própria placa e não vai para a nuvem.',
    placa: 'A câmera fica ligada na Arduino UNO Q.', sim: 'Não tem câmera: as pessoas e as posições são simuladas.',
    desenho: <><Sala saida={false} /><Bancada />{GENTE.slice(1).map((g) => <Pessoa key={g.x} {...g} />)}<Maquina /><Pessoa {...GENTE[0]!} /></>,
  },
  {
    nome: 'Equipamentos', titulo: 'A IA procura capacete e colete', texto: 'Ela acha cada pessoa e desenha uma caixa em volta do capacete e do colete. Não procura rosto e não sabe quem é.',
    placa: 'Diz se cada EPI foi detectado ou não.', sim: 'Também mostra "sem verificação", para quando não dá para ver direito.',
    desenho: <>{GENTE.map((g) => <Caixas key={g.x} {...g} nomes />)}</>,
  },
  {
    nome: 'Posição', titulo: 'Os pés dizem onde a pessoa está', texto: 'Na instalação, alguém marca quatro pontos do piso na imagem e informa as medidas. Depois disso, os pés de cada pessoa viram uma posição em metros.',
    placa: 'Mostra as pessoas em uma vista 3D do piso.', sim: 'Usa a posição para montar o mapa de onde há mais risco.', conta: true,
    desenho: (
      <g>
        <path d={GRADE_1M} stroke="#8e9599" strokeOpacity=".8" fill="none" />
        {CANTOS.map(([x, z], i) => <g key={i}><circle cx={pt(x, z).x} cy={pt(x, z).y} r="6.5" fill="#f2a900" /><text className="cena-texto" fill="#f2a900" x={pt(x, z).x + (x ? -10 : 12)} y={pt(x, z).y - 11} textAnchor={x ? 'end' : 'start'}>P{i + 1}</text></g>)}
        {GENTE.map((g) => { const p = pt(g.x, g.z); return <g key={g.x}><ellipse cx={p.x} cy={p.y} rx="17" ry="6" fill="none" stroke="#eceae4" strokeWidth="2" /><circle cx={p.x} cy={p.y} r="3" fill="#eceae4" /><text className="cena-texto" x={p.x + 23} y={p.y + 5} fill="#eceae4" stroke="#0e1011" strokeWidth="4" paintOrder="stroke">{n(g.x)} m, {n(g.z)} m</text></g>; })}
      </g>
    ),
  },
  {
    nome: 'Área', titulo: 'Cada área tem a sua regra', texto: 'Uma área pode pedir um EPI ou ser de risco. Aqui, a pessoa da frente entrou onde não devia.',
    placa: 'A área é um retângulo marcado na imagem da câmera.', sim: 'A área é desenhada em metros e só confirma depois de 1,5 s, para evitar alarme por engano.',
    desenho: (
      <g>
        {CONTORNO.map((c, i) => <polygon key={c} points={c} fill={i === 2 ? '#d9473f' : '#eceae4'} fillOpacity={i === 2 ? 0.4 : 0.05} stroke={i === 2 ? '#ff6a5e' : '#aab3b5'} strokeWidth="2.2" strokeDasharray={i === 2 ? undefined : '7 6'} />)}
        <g className="cena-texto" fill="#eceae4" stroke="#0e1011" strokeWidth="4" paintOrder="stroke"><text {...pt(4, 4)} fontWeight="600">Entorno da máquina</text><text {...pt(0.5, 7.9)}>Bancada</text><text {...pt(0.6, 1.5)}>Circulação</text></g>
      </g>
    ),
  },
  {
    nome: 'Registro', titulo: 'O que sobra é um registro', texto: 'Hora, lugar e o que faltava. É isso que fica guardado, e é daqui que o técnico parte.',
    placa: 'Grava o registro e a foto no pendrive.', sim: 'Guarda a cena redesenhada, sem foto.',
    desenho: (
      <g>
        <path d={`M${R.x0 - 26} ${R.topo + 12}v-26h26M${R.x0 + R.w} ${R.topo - 14}h26v26M${R.x0 + R.w + 26} ${R.pe.y - 12}v26h-26M${R.x0} ${R.pe.y + 14}h-26v-26`} fill="none" stroke="#f2a900" strokeWidth="4" />
        <path d={`M${R.x0 + R.w + 26} ${R.topo + 4}L${470} ${110}`} stroke="#f2a900" strokeWidth="1.6" />
        <rect x="424" y="74" width="206" height="92" fill="#eceae4" />
        <g className="folha-ficha" fill="#16191b"><text x="436" y="98" fontWeight="600">14:02</text><text x="436" y="126">entorno da máquina</text><text x="436" y="152" fill="#b3261e" fontWeight="600">sem capacete</text></g>
      </g>
    ),
  },
];

/** Onde cada folha fica. Fechado: uma sobre a outra. Aberto: a escolhida de frente e as outras de lado, como um leque. */
function lugar(i: number, sel: number, aberto: boolean, largo: boolean): CSSProperties {
  if (!aberto) return { transform: 'translate(-50%, 0)', zIndex: i };
  const d = i - sel;
  const zIndex = d === 0 ? 20 : 10 - Math.abs(d);
  if (largo) {
    // Mantém o leque inteiro no centro, seja qual for a folha escolhida.
    const ponta = (quantas: number) => (quantas ? 330 + (quantas - 1) * 118 + 146 : 306);
    const x = (ponta(sel) - ponta(FOLHAS.length - 1 - sel)) / 2;
    if (d === 0) return { transform: `translate(calc(-50% + ${x}px), 0)`, zIndex };
    return { transform: `translate(calc(-50% + ${x + Math.sign(d) * (330 + (Math.abs(d) - 1) * 118)}px), 0) rotateY(${d < 0 ? 56 : -56}deg) scale(.88)`, zIndex };
  }
  if (d === 0) return { transform: `translate(-50%, ${sel * 40}px)`, zIndex };
  return { transform: `translate(-50%, ${d < 0 ? i * 40 - 50 : 150 + (i - 1) * 40}px) rotateX(62deg) scale(.94)`, zIndex: d < 0 ? 10 + i : 10 - i };
}

export function Folhas() {
  const [aberto, setAberto] = useState(false);
  const [sel, setSel] = useState(1);
  const [largo, setLargo] = useState(true);
  const palco = useRef<HTMLDivElement>(null);
  const mexeu = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const medir = () => setLargo(mq.matches);
    medir();
    mq.addEventListener('change', medir);
    let t = 0;
    const olho = new IntersectionObserver(([e]) => {
      if (!e!.isIntersecting) return;
      olho.disconnect();
      t = window.setTimeout(() => !mexeu.current && setAberto(true), movimentoReduzido() ? 0 : 1300);
    }, { threshold: 0.5 });
    olho.observe(palco.current!);
    return () => { mq.removeEventListener('change', medir); olho.disconnect(); clearTimeout(t); };
  }, []);
  const escolher = (i: number) => { mexeu.current = true; setSel(i); setAberto(true); };
  const f = FOLHAS[sel]!;

  return (
    <section aria-labelledby="folhas-t">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
        <h2 id="folhas-t" className="titulo text-[clamp(1.75rem,3vw,2.625rem)] leading-[1.1] text-balance">Uma imagem, separada em cinco folhas</h2>
        <button type="button" onClick={() => { mexeu.current = true; setAberto((a) => !a); }} aria-pressed={aberto} className="inline-flex min-h-12 items-center rounded-sm border border-borda-controle bg-superficie px-5 font-semibold hover:border-texto">{aberto ? 'Juntar tudo' : 'Separar as folhas'}</button>
      </div>
      <div ref={palco} aria-hidden className={cn('folhas relative mt-7 lg:h-[352px]', aberto ? 'aberta max-lg:h-[calc(57.5vw+11.5rem)]' : 'max-lg:h-[57.5vw]')}>
        {FOLHAS.map((x, i) => (
          <button key={x.nome} type="button" tabIndex={-1} onClick={() => escolher(i)} style={lugar(i, sel, aberto, largo)}
            className={cn('folha absolute top-0 left-1/2 block w-[min(100%,612px)] cursor-pointer', aberto && 'solta', aberto && i !== sel && 'atras')}>
            <Quadro>{i > 0 && <g className="fundo-folha">{FOLHAS[0]!.desenho}</g>}{x.desenho}</Quadro>
          </button>
        ))}
      </div>
      <div role="group" aria-label="Folhas da imagem" className="mt-5 grid grid-cols-5 border-t border-texto">
        {FOLHAS.map((x, i) => (
          <button key={x.nome} type="button" onClick={() => escolher(i)} aria-pressed={aberto && sel === i} aria-label={x.nome} className={cn('min-h-12 border-t-4 pt-2 text-left font-semibold max-md:text-center', aberto && sel === i ? 'border-sinal text-texto' : 'border-transparent text-texto-secundario hover:text-texto')}><span className="num">{i + 1}</span><span className="max-md:hidden">. {x.nome}</span></button>
        ))}
      </div>
      <div aria-live="polite" className="mt-4 min-h-[11rem]">
        {aberto ? (
          <div key={sel} className="surgir grid gap-x-12 gap-y-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <div><h3 className="titulo text-2xl">{f.titulo}</h3><p className="mt-2 text-lg text-texto-secundario">{f.texto}</p>
              {f.conta && <details className="mt-1"><summary className="flex min-h-11 w-fit cursor-pointer items-center underline">Ver a conta</summary><p className="text-texto-secundario">Cada ponto da imagem (x, y) vira um ponto do piso (X, Z) por uma matriz 3 × 3, a homografia. Quatro pontos conhecidos bastam para calcular a matriz. Vale para piso plano e câmera fixa.</p></details>}
            </div>
            <p className="lg:pt-1.5"><strong className="block font-semibold">Na placa, hoje</strong><span className="text-texto-secundario">{f.placa}</span></p>
            <p className="lg:pt-1.5"><strong className="block font-semibold">No simulador</strong><span className="text-texto-secundario">{f.sim}</span></p>
          </div>
        ) : <p className="max-w-[60ch] text-lg text-texto-secundario">Juntas, elas são tudo o que o Confere vê neste instante. Separe para entender cada uma.</p>}
      </div>
    </section>
  );
}
