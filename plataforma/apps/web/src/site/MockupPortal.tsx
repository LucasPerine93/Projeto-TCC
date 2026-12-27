import type { Planta } from '@sst/contracts';
import { cn } from 'cn';
import type { ReactNode } from 'react';
import { Marca } from '@/ui/Marca.tsx';
import { SeloOrigem } from '@/ui/marcas.tsx';
import { QuadroReconstituido } from '@/ui/QuadroReconstituido.tsx';

/**
 * Seção 7: a tela de um caso do portal, em miniatura. Usa o mesmo quadro reconstituído, os mesmos temas e as mesmas palavras.
 * Não tem controles: o que parece botão ou campo é desenho. Dados de demonstração, com o selo "dados simulados" à vista.
 */
const PLANTA: Pick<Planta, 'piso' | 'calibracao'> = {
  piso: { widthM: 6, lengthM: 8 },
  calibracao: {
    imagem: { w: 640, h: 480 },
    pontosImagem: [{ x: 212, y: 168 }, { x: 447, y: 175 }, { x: 610, y: 452 }, { x: 38, y: 440 }],
    pontosPiso: [{ x: 0, z: 0 }, { x: 6, z: 0 }, { x: 6, z: 8 }, { x: 0, z: 8 }],
  },
};
const QUADRO = {
  position: { x: 4.6, z: 4.9 }, ppe: { helmet: 'NOT_DETECTED', vest: 'PRESENT' }, requiredEpi: ['HELMET', 'VEST'],
  zona: { restricted: true, polygonXZ: [{ x: 3.5, z: 3.5 }, { x: 5.75, z: 3 }, { x: 5.75, z: 7 }, { x: 4.25, z: 7.5 }, { x: 3.25, z: 5.5 }] },
} satisfies Parameters<typeof QuadroReconstituido>[0]['quadro'];

const MENU = ['Painel', 'Ocorrências', 'Análise', 'Piso 3D', 'Tratativas'];
const HORARIOS = ['14:02', '14:05', '14:11'];
const FICHA: [string, ReactNode][] = [
  ['Neste registro', 'sem capacete, com colete, 1 min'],
  ['Capacete', <strong key="c" className="font-semibold">sem em 2, com em 1</strong>],
  ['Colete', 'com, nos 3 registros'],
  ['Pessoas', 'não identificadas; pode ser uma ou várias'],
  ['Foto original', 'sem foto (dados simulados)'],
];
const ACOES = ['Refazer a marcação do piso', 'Conversar com a equipe da tarde', 'Outra ação'];

const Campo = ({ rotulo, valor }: { rotulo: string; valor: string }) => (
  <p className="text-texto-secundario">{rotulo}<span className="num mt-1 flex min-h-9 items-center border border-borda-controle bg-campo px-2.5 text-texto">{valor}</span></p>
);

export function MockupPortal() {
  return (
    <figure className="m-0">
      <div data-tema="claro" className="overflow-hidden border border-borda-controle bg-grafite text-sm leading-normal">
        <div data-tema="escuro" className="flex min-h-11 items-center gap-5 bg-superficie px-3.5">
          <Marca fundo="escuro" />
          <ul className="flex gap-4 text-[13px] text-texto-secundario max-xl:hidden">
            {MENU.map((m) => <li key={m} className={cn('flex min-h-11 items-center border-b-2 border-transparent', m === 'Ocorrências' && 'border-texto font-semibold text-texto')}>{m}</li>)}
          </ul>
          <SeloOrigem className="ml-auto shrink-0" />
        </div>
        <div className="grid items-start gap-3 p-3 md:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
          <section aria-labelledby="mini-caso" className="border border-linha bg-superficie">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 px-3.5 py-2.5">
              <h3 id="mini-caso" className="text-base leading-snug font-semibold">Entrada em zona de risco, Entorno da máquina</h3>
              <span className="num text-[13px] text-texto-secundario">23/12, 14:02 a 14:12</span>
            </div>
            <div className="relative">
              <QuadroReconstituido planta={PLANTA} quadro={QUADRO} className="w-full" rotulo="Reconstituição do registro 1 de 3, às 14:02: sem capacete, com colete. Não é foto." />
              <span aria-hidden className="num absolute inset-0 flex flex-col justify-between p-2.5 text-[13px] text-white">
                <span className="flex justify-between"><span>uno-q-001</span><span>23/12 14:02:11</span></span>
                <span>reconstituição, registro 1 de 3</span>
              </span>
            </div>
            <ol aria-label="Registros do caso" className="num grid grid-cols-3 divide-x divide-linha border-b border-linha text-center text-[13px]">
              {HORARIOS.map((h, i) => <li key={h} className={cn('border-t-[3px] py-2', i ? 'border-t-transparent' : 'border-t-risco bg-elevada')}>{h}</li>)}
            </ol>
            <dl className="divide-y divide-linha">
              {FICHA.map(([nome, valor]) => <div key={nome} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-3 px-3.5 py-1.5"><dt className="text-texto-secundario">{nome}</dt><dd>{valor}</dd></div>)}
            </dl>
          </section>
          <section aria-labelledby="mini-resolver" className="border border-linha bg-superficie">
            <h3 id="mini-resolver" className="border-b border-linha px-3.5 py-2.5 font-semibold">Resolver</h3>
            <div className="flex flex-col gap-3 p-3.5">
              <div>
                <p className="text-texto-secundario">Ação</p>
                <ul className="mt-1.5 flex flex-col gap-2">
                  {ACOES.map((a, i) => (
                    <li key={a} className="flex items-start gap-2">
                      <span aria-hidden className={cn('mt-0.5 size-4 shrink-0 rounded-full border bg-campo', i ? 'border-borda-controle' : 'border-[5px] border-texto')} />{a}
                    </li>
                  ))}
                </ul>
              </div>
              <Campo rotulo="Responsável" valor="Ana (demo)" />
              <Campo rotulo="Prazo" valor="28/12/2026" />
              <p className="bg-texto px-3 py-2.5 text-center font-semibold text-superficie">Abrir tratativa</p>
              <p className="flex gap-2 text-center text-[13px]">
                <span className="flex-1 border border-borda-controle px-1 py-2">Só registrar</span>
                <span className="flex-1 border border-borda-controle px-1 py-2">Detecção errada</span>
              </p>
            </div>
          </section>
        </div>
      </div>
      <figcaption className="mt-3 text-[0.8125rem] text-texto-secundario">
        Tela de um caso no portal, em miniatura e com dados simulados. A imagem é redesenhada a partir da posição e do EPI registrados; não é foto.
      </figcaption>
    </figure>
  );
}
