import { cn } from 'cn';

const FEITO = { fill: 'none', stroke: 'var(--color-texto)', strokeWidth: 2 } as const;
const FALTA = { ...FEITO, stroke: 'var(--color-risco-texto)', strokeDasharray: '7 6' } as const;
const CORPO = { ...FEITO, fill: 'var(--color-superficie)' } as const;

function Nome({ x, y, titulo, texto, meio, fim, falta }: { x: number; y: number; titulo: string; texto: string; meio?: boolean; fim?: boolean; falta?: boolean }) {
  const lado = meio ? 'middle' : fim ? 'end' : 'start';
  return (
    <>
      <text x={x} y={y} textAnchor={lado} fontSize="18" fontWeight="600" fill={falta ? 'var(--color-risco-texto)' : 'var(--color-texto)'}>{titulo}</text>
      <text x={x} y={y + 21} textAnchor={lado} fontSize="16" fill="var(--color-texto-secundario)">{texto}</text>
    </>
  );
}
/** Pontinho que corre pelo cabo: mostra para que lado a informação vai. */
const Fluxo = ({ d, t }: { d: string; t: number }) => <circle r="4.5" fill="var(--color-sinal)" stroke="var(--color-texto)" strokeWidth="1" className="fluxo"><animateMotion dur={`${t}s`} repeatCount="indefinite" path={d} /></circle>;

const CABO = 'M70 84V44H575V150';
const REDE = 'M640 150V96H960V128';

function Desenho({ caixa, className }: { caixa: string; className?: string }) {
  return (
    <svg aria-hidden viewBox={caixa} className={cn('block h-auto w-full', className)}>
      {/* câmera, no alto de um poste */}
      <path d="M92 104L205 320H402Z" fill="var(--color-sinal)" fillOpacity=".14" />
      <path d="M92 104L205 320M92 104L402 320" {...FEITO} strokeWidth={1} />
      <path d="M30 320H440M70 320V92" {...FEITO} />
      <path d={CABO} {...FEITO} />
      <g transform="rotate(38 70 92)"><rect x="50" y="78" width="46" height="28" rx="3" {...CORPO} /><path d="M96 84h12v16H96" {...CORPO} /></g>
      <Nome x={122} y={82} titulo="Câmera comum" texto="olha o piso de cima" />
      {/* pessoa */}
      <rect x="282" y="214" width="38" height="106" rx="19" {...CORPO} />
      <path d="M284 250h34v34h-34z" fill="var(--color-elevada)" stroke="var(--color-texto)" strokeWidth="1.5" />
      <path d="M280 230a21 21 0 0 1 42 0Z" fill="var(--color-sinal)" stroke="var(--color-texto)" strokeWidth="2" />
      <circle cx="301" cy="222" r="34" {...FALTA} />
      <path d="M333 212L368 196" {...FALTA} />
      <Nome x={374} y={186} titulo="Precisão" texto="falta medir" falta />
      <path d="M205 334H402M205 326v16M402 326v16" {...FALTA} />
      <Nome x={303} y={362} titulo="Área de risco em metros" texto="hoje é um retângulo na imagem" meio falta />
      {/* placa */}
      <rect x="480" y="150" width="200" height="110" rx="6" {...CORPO} />
      <path d="M470 172h26v24h-26zM500 158h150v9H500zM520 243h135v9H520z" {...CORPO} strokeWidth={1.5} />
      <path d="M540 184h44v44h-44zM606 188h28v20h-28zM606 216h28v12h-28z" fill="var(--color-texto)" />
      <Nome x={574} y={290} titulo="Placa Arduino UNO Q" texto="acha pessoa, capacete e colete" meio />
      {/* pendrive */}
      <path d="M680 200H738" {...FEITO} />
      <path d="M738 184h58a5 5 0 0 1 5 5v22a5 5 0 0 1-5 5h-58z" {...CORPO} /><path d="M722 191h16v18h-16z" {...CORPO} />
      <Nome x={764} y={246} titulo="Pendrive" texto="registro e foto" meio />
      {/* tela na rede local */}
      <path d={REDE} {...FEITO} />
      <rect x="878" y="128" width="164" height="108" rx="4" {...CORPO} /><path d="M862 236h196l-10 14H872z" {...CORPO} />
      <path d="M892 142h136v12H892z" fill="var(--color-texto)" /><path d="M896 222v-20h12v20zM914 222v-34h12v34zM932 222v-14h12v14zM950 222v-42h12v42z" fill="var(--color-borda-controle)" /><path d="M976 164h52v58h-52z" fill="var(--color-risco)" fillOpacity=".25" />
      <Nome x={960} y={290} titulo="Painel na rede local" texto="câmera, gráficos e galeria" meio />
      {/* torre da maquete */}
      <path d="M680 236H698V342H1172V320M1172 320V214" {...FALTA} />
      <path d="M1154 122h36v30h-36zM1154 152h36v30h-36zM1154 182h36v32h-36zM1140 320h64" {...FALTA} />
      <Nome x={1228} y={368} titulo="Torre de sinalização" texto="vai acender na maquete" fim falta />
      <Fluxo d={CABO} t={4} /><Fluxo d="M680 200H738" t={1.6} /><Fluxo d={REDE} t={4} />
    </svg>
  );
}

/** O sistema em um desenho só: traço cheio é o que já funciona, tracejado é o que falta. */
export function Montagem() {
  return (
    <section data-corredor="-0.5" aria-labelledby="montagem-t" className="relative z-[1] lg:pr-(--m)">
      <h2 id="montagem-t" className="titulo text-[clamp(1.875rem,3.4vw,3rem)] leading-[1.08] text-balance">Como está montado hoje</h2>
      <p className="mt-3 flex flex-wrap gap-x-7 gap-y-1 text-lg">
        <span className="inline-flex items-center gap-2.5"><span aria-hidden className="h-0 w-9 border-t-2 border-texto" />já funciona</span>
        <span className="inline-flex items-center gap-2.5 text-risco-texto"><span aria-hidden className="h-0 w-9 border-t-2 border-dashed border-risco-texto" />ainda falta</span>
      </p>
      <p className="sr-only">Já funciona: uma câmera comum ligada à placa Arduino UNO Q, que acha pessoa, capacete e colete, grava registro e foto no pendrive e mostra câmera, gráficos e galeria na rede local. Ainda falta: medir a precisão em ensaios, marcar a área de risco em metros e ligar a torre de sinalização da maquete.</p>
      <Desenho caixa="20 24 1216 372" className="mt-6 max-lg:hidden" />
      <div className="mt-5 grid gap-3 lg:hidden"><Desenho caixa="20 30 444 366" /><Desenho caixa="452 40 392 282" /><Desenho caixa="846 80 390 316" /></div>
    </section>
  );
}
