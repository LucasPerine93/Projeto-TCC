import { cn } from 'cn';
import { ArrowUpRight, CircleCheck, CircleDashed, OctagonAlert, TriangleAlert } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { temWebGL, movimentoReduzido } from '@/cena3d/cores.ts';
import { Marca } from '@/ui/Marca.tsx';
import { SeloOrigem } from '@/ui/marcas.tsx';
import { contagemRede, ETAPAS_REDE, H, CANTOS, PIXELS_CALIBRACAO } from './cenario.ts';
import { IlustracaoHomografia, IlustracaoPiso, IlustracaoQuadro, IlustracaoRede } from './Ilustracoes.tsx';
import { FormularioInteresse } from './FormularioInteresse.tsx';
import { MockupPortal } from './MockupPortal.tsx';
import { ETAPAS_PIXEL, useEtapas, useNarrativa } from './narrativa.ts';

const CenaSite = lazy(() => import('./CenaSite.tsx'));

/** Instituição, autores e orientação: os mesmos da capa e da folha de rosto do TCC. */
const CREDITOS = {
  instituicao: 'UNASP, campus Engenheiro Coelho',
  curso: 'Ensino Médio com Habilitação Profissional de Técnico em Informática',
  autores: ['Lucas Helou Perine', 'Victor Rodrigues Ferreira'],
  orientacao: 'Prof. Henrique Fernandes Costa',
  local: 'Engenheiro Coelho, SP, 2027',
};

const FONTE_MTE = 'https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/seguranca-e-saude-no-trabalho/canpat-2/canpat-2025/acidentes-de-trabalho-2016-a-2025.pdf';

const num = (v: number, casas = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
const coef = (v: number) => num(Math.abs(v) < 5e-5 ? 0 : v, 4);

export function Site() {
  const [params] = useSearchParams();
  const forcarEstatico = params.get('estatico') === '1';
  const [capaz] = useState(() => temWebGL() && !movimentoReduzido());
  const comCena = capaz && !forcarEstatico;
  const [carregar, setCarregar] = useState(false);
  const [pronta, setPronta] = useState(false);
  const raiz = useRef<HTMLElement>(null);
  useNarrativa(raiz, comCena);

  // A cena (three e R3F) só começa a carregar depois que o texto da página já apareceu.
  useEffect(() => {
    if (!comCena) return;
    const ir = () => setCarregar(true);
    if (document.readyState === 'complete') {
      const id = requestIdleCallback?.(ir, { timeout: 800 }) ?? window.setTimeout(ir, 200);
      return () => (cancelIdleCallback ? cancelIdleCallback(id) : clearTimeout(id));
    }
    window.addEventListener('load', ir, { once: true });
    return () => window.removeEventListener('load', ir);
  }, [comCena]);

  useEffect(() => {
    document.title = 'Do pixel ao piso · Confere';
  }, []);

  const estatico = !comCena;
  return (
    <div className="relative bg-grafite">
      {comCena && carregar && (
        <Suspense fallback={null}>
          <CenaSite aoPronto={() => setPronta(true)} />
        </Suspense>
      )}
      <a href="#conteudo" className="sr-only z-30 rounded-sm bg-texto px-3 py-2 text-grafite focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Pular para o conteúdo
      </a>
      <Cabecalho estatico={estatico} podeCena={capaz} />
      <main id="conteudo" ref={raiz} className="relative z-10">
        <Inicio estatico={estatico} pronta={pronta} />
        <Problema />
        <Camera estatico={estatico} />
        <PixelAoPiso estatico={estatico} />
        <Zonas estatico={estatico} />
        <Offline estatico={estatico} />
        <Gestao />
        <Privacidade />
        <Escopo />
        <Interesse />
      </main>
      <Creditos />
    </div>
  );
}

// ---------- Estrutura ----------

const GRADE = 'mx-auto grid max-w-[1440px] grid-cols-4 gap-x-6 px-6 lg:grid-cols-12 lg:px-16';

function Cabecalho({ estatico, podeCena }: { estatico: boolean; podeCena: boolean }) {
  return (
    <header className="absolute inset-x-0 top-0 z-20">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-6 lg:px-16">
        <Link to="/" className="flex items-center gap-2.5 font-semibold">
          <Marca />
        </Link>
        <nav aria-label="Site" className="flex items-center gap-5 text-sm text-texto-secundario">
          {estatico ? (
            podeCena && <a href="/" className="inline-flex min-h-11 items-center hover:text-texto">Versão com 3D</a>
          ) : (
            <a href="/?estatico=1" className="inline-flex min-h-11 items-center hover:text-texto">Versão sem 3D</a>
          )}
          <Link to="/app" className="inline-flex min-h-11 items-center text-texto hover:underline">Portal</Link>
        </nav>
      </div>
    </header>
  );
}

type PropsSecao = {
  id: string;
  titulo: ReactNode;
  children: ReactNode;
  /** Altura da seção no desktop com a cena: mais rolagem, mais tempo de animação. */
  alturaCena?: string;
  /** Altura do palco no celular, a área livre onde a cena aparece depois do texto. */
  palco?: string;
  estatico?: boolean;
  ilustracao?: ReactNode;
  leitura?: ReactNode;
};

/** Seção narrativa: texto fixo à esquerda enquanto a cena avança ao fundo (ou a ilustração, na versão estática). */
function Narrativa({ id, titulo, children, alturaCena, palco, estatico, ilustracao, leitura }: PropsSecao) {
  return (
    <section id={id} aria-labelledby={`${id}-t`} className={cn('relative', !estatico && alturaCena)}>
      <div className={cn(GRADE, 'max-lg:bg-grafite lg:h-full')}>
        <div className="col-span-4 py-24 lg:col-span-5 lg:py-0">
          <div className={cn(!estatico && 'lg:sticky lg:top-[12vh] lg:pb-[10vh]', estatico && 'lg:py-28')}>
            <h2 id={`${id}-t`} className="titulo text-[clamp(2rem,3.6vw,3.25rem)] leading-[1.1] text-balance">
              {titulo}
            </h2>
            <div className="mt-6 grid max-w-[60ch] gap-4 leading-relaxed text-texto-secundario [&_strong]:font-semibold [&_strong]:text-texto">{children}</div>
          </div>
        </div>
        {estatico && ilustracao && (
          <div className="col-span-4 pb-24 lg:col-span-6 lg:col-start-7 lg:self-center lg:py-28">{ilustracao}</div>
        )}
      </div>
      {!estatico && palco && (
        <div data-palco className={cn('relative lg:hidden', palco)}>
          {leitura && <div className="sticky top-[calc(100svh-5rem)] mx-6 flex justify-start">{leitura}</div>}
        </div>
      )}
    </section>
  );
}

/** No celular, a ilustração larga mantém o texto legível e rola para o lado. */
function Larga({ nome, minimo, children }: { nome: string; minimo: string; children: ReactNode }) {
  return (
    <div tabIndex={0} role="region" aria-label={`${nome}; no celular, role para o lado`} className="rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-texto max-lg:-mx-6 max-lg:overflow-x-auto max-lg:px-6 max-lg:pb-3">
      <div className={minimo}>{children}</div>
    </div>
  );
}

function Etapas({ itens, atual, rotulo }: { itens: readonly { nome: string; texto: string }[]; atual: number | null; rotulo: string }) {
  return (
    <ol aria-label={rotulo} className="mt-1 grid gap-2 border-l border-linha text-[0.9375rem]">
      {itens.map((e, i) => {
        const agora = atual === i;
        const feita = atual !== null && i < atual;
        return (
          <li key={e.nome} aria-current={agora ? 'step' : undefined} className="relative pl-5">
            <span
              aria-hidden
              className={cn(
                'absolute top-[0.5rem] -left-[4.5px] size-2 rounded-full border',
                agora ? 'border-texto bg-texto' : feita ? 'border-texto-secundario bg-texto-secundario' : 'border-borda-controle bg-grafite',
              )}
            />
            <span className={cn('font-semibold', agora || atual === null ? 'text-texto' : 'text-texto-secundario')}>{e.nome}.</span> {e.texto}
          </li>
        );
      })}
    </ol>
  );
}

function Leitura({ children }: { children: ReactNode }) {
  return <p className="rounded-sm border border-borda-controle bg-grafite px-3 py-1.5 font-mono text-xs text-texto">{children}</p>;
}

// ---------- 1. Início ----------

function Relogio() {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setAgora(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const iso = agora.toISOString();
  return <time dateTime={iso}>{`${iso.slice(0, 10)} ${iso.slice(11, 19)} UTC`}</time>;
}

function Inicio({ estatico, pronta }: { estatico: boolean; pronta: boolean }) {
  return (
    <section id="inicio" aria-labelledby="inicio-t" className="relative flex flex-col lg:min-h-svh">
      <div className={cn(GRADE, 'w-full flex-1 content-center pt-28 pb-16 max-lg:bg-grafite lg:pt-16', !estatico && 'max-lg:pb-10')}>
        <div className="col-span-4 lg:col-span-5">
          <h1 id="inicio-t" className="titulo text-[clamp(2.75rem,6.5vw,6rem)] leading-[1.02] text-balance">
            Do pixel ao piso.
          </h1>
          <p className="mt-6 max-w-[46ch] text-lg leading-relaxed text-texto-secundario">
            Uma câmera comum e uma placa Arduino UNO Q observam capacete e colete e localizam cada pessoa no piso, em metros, sem
            reconhecimento facial. A decisão acontece na placa, mesmo sem rede.
          </p>
          <div className="mt-10 flex flex-wrap gap-3">
            <Link
              to="/app/entrar"
              className="inline-flex h-12 items-center rounded-sm bg-sinal px-6 font-semibold text-grafite transition-colors duration-150 ease-[var(--ease-interface)] hover:bg-[#ffbb1f]"
            >
              Ver a demonstração
            </Link>
            <a
              href="/tcc.pdf"
              type="application/pdf"
              className="inline-flex h-12 items-center gap-2 rounded-sm border border-borda-controle px-6 font-semibold text-texto transition-colors duration-150 ease-[var(--ease-interface)] hover:border-texto"
            >
              Ler o TCC <span className="text-sm font-normal text-texto-secundario">PDF</span>
            </a>
          </div>
        </div>
        <div
          aria-hidden={!estatico}
          className={cn(
            'col-span-4 mt-12 transition-opacity duration-700 lg:col-span-5 lg:col-start-8 lg:mt-0',
            !estatico && 'pointer-events-none max-lg:hidden',
            !estatico && pronta && 'opacity-0',
          )}
        >
          <IlustracaoPiso className="mx-auto w-full max-w-[420px]" />
        </div>
      </div>
      <div className={cn(GRADE, 'w-full pb-6 max-lg:bg-grafite')}>
        <p className="col-span-4 flex flex-wrap gap-x-6 gap-y-1 font-mono text-xs text-texto-secundario lg:col-span-12">
          <span>CAM-01 · ilustração</span>
          <Relogio />
          <span>Ferramenta de apoio ao monitoramento da segurança do trabalho</span>
        </p>
      </div>
      {!estatico && (
        <div data-palco className="relative h-[75svh] lg:hidden">
          {/* No celular, a mesma imagem provisória ocupa o palco até a cena 3D chegar. */}
          <div aria-hidden className={cn('pointer-events-none absolute inset-x-6 top-2 transition-opacity duration-700', pronta && 'opacity-0')}>
            <IlustracaoPiso className="mx-auto w-full max-w-[420px]" />
          </div>
        </div>
      )}
    </section>
  );
}

// ---------- 2. O problema ----------

const SERIE_MTE = [
  { valor: '6,4 milhões', texto: 'acidentes registrados de 2016 a 2025' },
  { valor: '27.486', texto: 'óbitos registrados de 2016 a 2025' },
  { valor: '806.011', texto: 'acidentes em 2025, o maior valor da série' },
  { valor: '3.644', texto: 'óbitos em 2025, o maior valor da série' },
  { valor: '+65,8%', texto: 'acidentes de 2020 (486.303) a 2025' },
  { valor: '106 milhões', texto: 'de dias de trabalho perdidos, ao menos, no período' },
];

function Problema() {
  return (
    <section id="problema" aria-labelledby="problema-t" className="relative py-24 max-lg:bg-grafite lg:py-40">
      <div className={GRADE}>
        <div className="col-span-4 lg:col-span-5">
          <h2 id="problema-t" className="titulo text-[clamp(2rem,3.6vw,3.25rem)] leading-[1.1] text-balance">
            Entregar o EPI fica registrado. Usar, não.
          </h2>
          <div className="mt-6 grid max-w-[60ch] gap-4 leading-relaxed text-texto-secundario">
            <p>
              A NR-6 manda a organização fornecer o EPI, <strong className="font-semibold text-texto">exigir o uso</strong> e{' '}
              <strong className="font-semibold text-texto">registrar o fornecimento</strong> (item 6.5.1). O registro prova a entrega: data,
              equipamento, Certificado de Aprovação.
            </p>
            <p>
              Ele não diz se o capacete está na cabeça de quem entra numa área de içamento. Essa verificação depende de rondas, que só observam
              enquanto alguém está lá.
            </p>
          </div>
          <dl className="mt-10 grid max-w-[60ch] grid-cols-[auto_1fr] border-t border-linha text-[0.9375rem]">
            <dt className="border-b border-linha py-3 pr-6 text-texto-secundario">Fornecimento</dt>
            <dd className="border-b border-linha py-3">Registro exigido pela NR-6, em ficha, livro ou sistema eletrônico.</dd>
            <dt className="border-b border-linha py-3 pr-6 text-texto-secundario">Uso no local</dt>
            <dd className="border-b border-linha py-3">Inspeção presencial e intermitente, sem série histórica.</dd>
          </dl>
        </div>
        <figure className="col-span-4 mt-16 lg:col-span-6 lg:col-start-7 lg:mt-0">
          <figcaption className="text-texto">
            <span className="font-semibold">Acidentes do trabalho com CAT registrada no Brasil, 2016 a 2025</span>
          </figcaption>
          <dl className="mt-4 border-t border-linha">
            {SERIE_MTE.map((s) => (
              <div key={s.texto} className="grid grid-cols-[minmax(9rem,auto)_1fr] items-baseline gap-6 border-b border-linha py-4">
                <dt className="order-2 text-texto-secundario">{s.texto}</dt>
                <dd className="order-1 titulo text-[1.75rem] leading-none text-texto tabular-nums">{s.valor}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 max-w-[60ch] text-[0.8125rem] leading-relaxed text-texto-secundario">
            A série conta só acidentes com CAT registrada e não diz se havia EPI, nem se ele teria evitado a lesão. 2020, ano da pandemia, pede
            cautela em comparações.
          </p>
          <p className="mt-3 text-[0.8125rem] text-texto-secundario">
            Fonte:{' '}
            <a href={FONTE_MTE} className="text-texto underline decoration-borda-controle hover:decoration-texto" rel="noreferrer">
              Ministério do Trabalho e Emprego, Acidentes do trabalho no Brasil – 2016 a 2025 (CANPAT)
            </a>
            , citado no TCC, Tabela 1.
          </p>
        </figure>
      </div>
    </section>
  );
}

// ---------- 3. A câmera ----------

const ESTADOS = [
  { Icone: CircleCheck, cor: 'text-conforme', nome: 'Com EPI', texto: 'há um EPI associado à região do corpo.' },
  { Icone: TriangleAlert, cor: 'text-texto', nome: 'Sem EPI', texto: 'a pessoa estava visível e o EPI não apareceu.' },
  { Icone: CircleDashed, cor: 'text-desconhecido', nome: 'Sem verificação', texto: 'oclusão, baixa confiança ou corte da imagem.' },
];

function Camera({ estatico }: { estatico: boolean }) {
  return (
    <Narrativa
      id="camera"
      titulo="Uma câmera fixa, olhando o piso."
      alturaCena="lg:h-[190vh]"
      palco="h-[120svh]"
      estatico={estatico}
      ilustracao={<Larga nome="Quadro da câmera" minimo="max-lg:w-[620px]"><IlustracaoQuadro className="w-full" /></Larga>}
    >
      <p>
        A placa recebe o vídeo de uma câmera comum e roda nela mesma um detector de pessoa, capacete e colete. O vídeo é analisado ali e não vai para servidor nem nuvem.
      </p>
      <p>
        Na placa, hoje, cada EPI é detectado ou não. O simulador e o portal demonstram um terceiro estado, para a incerteza virar
        informação, nunca acusação:
      </p>
      <ul className="mt-2 grid gap-3">
        {ESTADOS.map(({ Icone, cor, nome, texto }) => (
          <li key={nome} className="flex gap-3">
            <Icone aria-hidden className={cn('mt-0.5 size-5 shrink-0', cor)} strokeWidth={1.5} />
            <span>
              <strong>{nome}:</strong> {texto}
            </span>
          </li>
        ))}
      </ul>
    </Narrativa>
  );
}

// ---------- 4. Do pixel ao piso ----------

function Matriz({ linhas, numeros = false }: { linhas: ReactNode[][]; numeros?: boolean }) {
  return (
    <span className="relative inline-grid px-2 align-middle">
      <span aria-hidden className="absolute inset-y-0 left-0 w-1.5 border-y border-l border-texto-secundario" />
      <span aria-hidden className="absolute inset-y-0 right-0 w-1.5 border-y border-r border-texto-secundario" />
      <span className="grid gap-x-4 gap-y-0.5" style={{ gridTemplateColumns: `repeat(${linhas[0]!.length}, auto)` }}>
        {linhas.flat().map((c, i) => (
          <span key={i} className={cn('text-right', numeros ? 'dado text-texto' : 'text-lg italic text-texto')}>
            {c}
          </span>
        ))}
      </span>
    </span>
  );
}

function Equacao() {
  const h = H.map(coef);
  return (
    <div className="mt-2 grid gap-4 rounded-md border border-linha bg-grafite/90 p-4">
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <p className="flex items-center gap-3" aria-label="lambda vezes o vetor X, Z, 1 é igual a H vezes o vetor x, y, 1">
          <span className="text-lg italic text-texto">λ</span>
          <Matriz linhas={[['X'], ['Z'], ['1']]} />
          <span className="text-texto">=</span>
          <span className="text-lg italic text-texto">H</span>
          <Matriz linhas={[['x'], ['y'], ['1']]} />
        </p>
        <p className="flex items-center gap-3">
          <span className="text-lg italic text-texto">H</span>
          <span className="text-texto">=</span>
          <Matriz numeros linhas={[h.slice(0, 3), h.slice(3, 6), h.slice(6, 9)]} />
        </p>
      </div>
      <p className="text-[0.8125rem]">H desta página, calculada agora no navegador a partir dos quatro pontos:</p>
      <table className="w-full text-left text-[0.8125rem]">
        <caption className="sr-only">Pontos de calibração da câmera virtual</caption>
        <thead className="text-texto-secundario">
          <tr>
            <th className="py-0.5 pr-3 font-normal">Ponto</th>
            <th className="py-1 pr-3 font-normal">Imagem (px)</th>
            <th className="py-1 font-normal">Piso (m)</th>
          </tr>
        </thead>
        <tbody className="dado text-texto">
          {PIXELS_CALIBRACAO.map((p, i) => (
            <tr key={i} className="border-t border-linha">
              <td className="py-1 pr-3 text-sinal">P{i + 1}</td>
              <td className="py-1 pr-3">({p.x}, {p.y})</td>
              <td className="py-1">({num(CANTOS[i]!.x, 2)}; {num(CANTOS[i]!.z, 2)})</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const TEXTO_PIXEL = [
  'Quatro pontos marcados na imagem, com posição conhecida no piso.',
  'A imagem é uma grade de 640 × 480 pixels.',
  'H leva cada pixel do chão ao seu ponto no piso, pelos raios da câmera.',
  'A grade assenta no piso: cada passo é 1 m.',
];

function PixelAoPiso({ estatico }: { estatico: boolean }) {
  const etapa = useEtapas((s) => s.pixel);
  const itens = ETAPAS_PIXEL.map((nome, i) => ({ nome, texto: TEXTO_PIXEL[i]! }));
  return (
    <Narrativa
      id="pixel-ao-piso"
      titulo="Quatro pontos bastam para o piso virar metro."
      alturaCena="lg:h-[260vh]"
      palco="h-[200svh]"
      estatico={estatico}
      ilustracao={<Larga nome="Pontos de calibração" minimo="max-lg:w-[760px]"><IlustracaoHomografia className="w-full" /></Larga>}
      leitura={<Leitura>{ETAPAS_PIXEL[etapa]}</Leitura>}
    >
      <p>
        Na calibração, quatro pontos da imagem são ligados a quatro cantos do piso medidos em metros. Cada par dá duas equações, e quatro pares
        determinam a homografia <em className="text-texto">H</em>, uma matriz 3 × 3 com oito graus de liberdade. Daí em diante, a
        base dos pés de cada pessoa vira (<em className="text-texto">X</em>, <em className="text-texto">Z</em>) em
        metros.
      </p>
      <Etapas itens={itens} atual={estatico ? null : etapa} rotulo="Etapas da projeção" />
      <Equacao />
      <p className="text-[0.8125rem]">
        Vale para piso plano, câmera fixa e lente sem distorção forte. O erro real da projeção ainda não foi medido: aguardando o ensaio E2.
      </p>
    </Narrativa>
  );
}

// ---------- 5. Zonas e regras ----------

const ETAPAS_ZONA_TEXTO = [
  { nome: 'Normal', texto: 'A pessoa está fora da zona de risco.' },
  { nome: 'Suspeito', texto: 'No entorno da máquina, sem capacete. O simulador espera 1,5 s de persistência.' },
  { nome: 'Confirmado', texto: 'A condição se manteve: a ocorrência é gravada e a torre simulada acende o vermelho.' },
  { nome: 'Resolvido', texto: 'A pessoa saiu da zona: o fim é gravado e a torre simulada volta ao verde.' },
];

function Zonas({ estatico }: { estatico: boolean }) {
  const etapa = useEtapas((s) => s.zona);
  const atual = etapa === 0 ? null : etapa - 1;
  return (
    <Narrativa
      id="zonas"
      titulo="A zona diz o que é exigido."
      alturaCena="lg:h-[260vh]"
      palco="h-[200svh]"
      estatico={estatico}
      ilustracao={<IlustracaoPiso zonas className="mx-auto w-full max-w-[460px]" />}
      leitura={<Leitura>{etapa === 0 ? 'Zonas' : ETAPAS_ZONA_TEXTO[etapa - 1]!.nome}</Leitura>}
    >
      <p>
        No simulador e no portal, cada zona é um polígono em metros, com os EPIs exigidos e a severidade. O simulador da placa testa a posição
        dos pés contra os polígonos e só confirma depois de um tempo de persistência; só a confirmação gera ocorrência e acende a torre simulada.
      </p>
      <p>
        Na placa, hoje, a área de risco é um retângulo marcado na imagem, testado pelo centro do corpo, e a ocorrência é gravada assim que
        aparece. Levar a área para metros, decidida pelos pés, já está combinado.
      </p>
      <p className="flex items-start gap-2 text-texto">
        <OctagonAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-risco-texto" strokeWidth={1.5} />
        <span>Entorno da máquina: zona de risco, exige capacete e colete.</span>
      </p>
      <Etapas itens={ETAPAS_ZONA_TEXTO} atual={estatico ? null : atual} rotulo="Ciclo de vida da ocorrência" />
      <p className="text-[0.8125rem]">
        A torre desta página é simulada. A sinalização pelo MCU da própria UNO Q ainda não foi feita e será demonstrativa, em maquete de baixa
        tensão: não para máquinas nem substitui dispositivos de segurança. O tempo de 1,5 s é um valor de demonstração, não medido.
      </p>
    </Narrativa>
  );
}

// ---------- 6. Offline-first ----------

const TEXTO_REDE = [
  'Os lotes saem assim que os registros são gerados.',
  'O envio falha. Nada é descartado.',
  'Cada registro ganha um UUID e espera a rede na Outbox SQLite da placa simulada.',
  'Reenvio em lotes, com espera crescente entre tentativas.',
  'O servidor responde quais IDs aceitou e quais já tinha.',
  'Nenhum registro esperando a rede, nenhuma linha duplicada.',
];

function Offline({ estatico }: { estatico: boolean }) {
  const etapa = useEtapas((s) => s.rede);
  const pRede = useEtapas((s) => s.pRede);
  const { pendentes, noServidor } = contagemRede(pRede);
  const itens = ETAPAS_REDE.map((nome, i) => ({ nome, texto: TEXTO_REDE[i]! }));
  return (
    <Narrativa
      id="offline"
      titulo="Sem rede, a placa continua. Nada se repete."
      alturaCena="lg:h-[260vh]"
      palco="h-[200svh]"
      estatico={estatico}
      ilustracao={<Larga nome="Registros esperando a rede e reenvio" minimo="max-lg:w-[600px]"><IlustracaoRede className="w-full" /></Larga>}
      leitura={<Leitura>{`${ETAPAS_REDE[etapa]} · ${pendentes} na placa · ${noServidor} no servidor`}</Leitura>}
    >
      <p>
        Detectar e registrar acontecem na placa, sem depender de rede. No simulador da placa, para juntar várias placas num servidor central,
        cada registro ganha um UUID e entra na fila de envio (Outbox) na mesma transação. O servidor confirma por ID, e um reenvio nunca cria uma linha nova.
      </p>
      <p>
        Outbox, reenvio e servidor central são uma prova de conceito para várias placas, demonstrada no simulador. A placa de hoje grava as
        ocorrências no pendrive e não envia nada para servidor externo; vídeo e fotos aparecem só na interface da placa, na rede local. A
        entrega do TCC usa uma placa só.
      </p>
      {!estatico && (
        <p className="dado text-texto" aria-live="off">
          Esperando a rede: {pendentes}, no servidor: {noServidor}, duplicados: 0
        </p>
      )}
      <Etapas itens={itens} atual={estatico ? null : etapa} rotulo="Etapas da sincronização" />
      <p className="flex flex-wrap items-center gap-2 text-[0.8125rem]">
        <SeloOrigem />
        <span>
          Nos ensaios F1 a F6 do simulador, com 200 registros por falha: perda de 0,0% e duplicidade de 0,0%. Não substituem o ensaio E4 na placa.
        </span>
      </p>
    </Narrativa>
  );
}

// ---------- 7. Gestão ----------

function Gestao() {
  return (
    <section id="gestao" aria-labelledby="gestao-t" className="relative py-24 max-lg:bg-grafite lg:py-40">
      <div className={GRADE}>
        <div className="col-span-4 lg:col-span-4">
          <h2 id="gestao-t" className="titulo text-[clamp(2rem,3.6vw,3.25rem)] leading-[1.1] text-balance">
            Da ocorrência à ação corretiva.
          </h2>
          <div className="mt-6 grid max-w-[60ch] gap-4 leading-relaxed text-texto-secundario">
            <p>
              O portal junta registros próximos em um caso. O técnico de segurança do trabalho revisa o caso e abre uma tratativa, com ação, responsável e prazo.
              A tratativa só encerra quando nenhuma ação está pendente.
            </p>
            <p>
              Um caso também pode ser só registrado, ou marcado como detecção errada, com motivo. Nada é apagado, e toda consulta a evidência fica na auditoria.
            </p>
            <p>
              <Link to="/app/entrar" className="inline-block py-2.5 text-texto underline decoration-borda-controle underline-offset-4 hover:decoration-texto">
                Entrar no portal de demonstração
              </Link>
            </p>
          </div>
        </div>
        <div className="col-span-4 mt-12 lg:col-span-7 lg:col-start-6 lg:mt-0">
          <MockupPortal />
        </div>
      </div>
    </section>
  );
}

// ---------- 8. Privacidade ----------

const PRIVACIDADE = [
  { titulo: 'Sem reconhecimento facial nem biometria.', texto: 'O sistema não sabe quem é a pessoa e não liga nenhuma ocorrência a nome ou cadastro.' },
  { titulo: 'Foto das infrações no pendrive.', texto: 'Quando detecta uma infração, a placa grava uma foto da cena no pendrive, junto do registro, no máximo uma a cada 20 s para a mesma pessoa. A foto mostra quem estava lá e não vai para servidor.' },
  { titulo: 'Processamento local.', texto: 'O vídeo é analisado em memória na placa. Não há gravação contínua: só a foto de cada infração.' },
  { titulo: 'No simulador, só metadados saem da placa.', texto: 'UUID, instante, zona, posição em metros, estados e o hash da evidência; a foto não vai ao servidor. A placa de hoje não envia nada para servidor externo; vídeo e fotos aparecem só na interface da placa, na rede local.' },
  { titulo: 'Rastro temporário.', texto: 'Na placa, o identificador de rastro fica só na memória e é esquecido 20 s depois que a pessoa sai de vista. No portal, as posições são apagadas em 24 h (prazo provisório).' },
  { titulo: 'Só para segurança do trabalho.', texto: 'Nada de avaliação de desempenho, produtividade ou punição automática. Toda ocorrência passa por revisão humana.' },
];

function Privacidade() {
  return (
    <section id="privacidade" aria-labelledby="privacidade-t" className="relative py-24 max-lg:bg-grafite lg:py-40">
      <div className={GRADE}>
        <div className="col-span-4 lg:col-span-5">
          <h2 id="privacidade-t" className="titulo text-[clamp(2rem,3.6vw,3.25rem)] leading-[1.1] text-balance">
            Privacidade faz parte do desenho.
          </h2>
          <ul className="mt-8 grid max-w-[60ch] gap-5 leading-relaxed text-texto-secundario">
            {PRIVACIDADE.map((p) => (
              <li key={p.titulo}>
                <strong className="font-semibold text-texto">{p.titulo}</strong> {p.texto}
              </li>
            ))}
          </ul>
          <p className="mt-8 max-w-[60ch] text-[0.8125rem] leading-relaxed text-texto-secundario">
            Isso é minimização, não anonimização: a foto da infração mostra a pessoa, e horário, zona e trajetória permitem reidentificar alguém
            por correlação. A base legal e o
            relatório de impacto formal cabem a quem implantar o sistema; o TCC traz um mini-RIPD acadêmico (Tabela 26).
          </p>
        </div>
        <figure className="col-span-4 mt-12 lg:col-span-6 lg:col-start-7 lg:mt-0 lg:self-center">
          <figcaption className="mb-3 text-[0.9375rem] text-texto">O que a placa simulada envia ao servidor, em um registro</figcaption>
          <pre className="overflow-x-auto rounded-md border border-linha bg-superficie p-5 font-mono text-[0.8125rem] leading-relaxed text-texto">
{`{
  "eventId": "3f6c1a2e-7d41-4b0e-9a55-0c2f8e1d6b93",
  "eventType": "ZONE_INTRUSION",
  "capturedAt": "2026-12-21T17:02:11.480Z",
  "zoneId": "Z03",
  "zoneVersion": 2,
  "position": { "x": 4.71, "z": 5.38 },
  "ppe": { "helmet": "NOT_DETECTED", "vest": "PRESENT" },
  "evidenceSha256": "9f2c…e41a"
}`}
          </pre>
          <p className="mt-3 text-[0.8125rem] text-texto-secundario">
            Exemplo ilustrativo, no formato do contrato de ingestão. Não há nome, rosto nem imagem.
          </p>
        </figure>
      </div>
    </section>
  );
}

// ---------- 9. Escopo honesto ----------

const ENSAIOS = [
  { grupo: 'E1', o: 'Precisão do detector (pessoa, capacete, colete)' },
  { grupo: 'E2', o: 'Erro espacial da homografia, em metros' },
  { grupo: 'E3', o: 'Desempenho da UNO Q sob carga (quadros por segundo, temperatura)' },
  { grupo: 'E4', o: 'Resiliência sem rede na placa real' },
  { grupo: 'E5', o: 'Latência da sinalização' },
];

const LIMITES = [
  'Só capacete e colete; óculos, luvas e cintos estão fora.',
  'Uma câmera fixa por placa, piso plano e lente sem distorção forte.',
  'O detector erra por oclusão, iluminação e ângulo; por isso existe o estado "sem verificação".',
  'Ensaios em ambiente controlado; nada se generaliza para canteiros reais sem nova validação.',
];

function Escopo() {
  return (
    <section id="escopo" aria-labelledby="escopo-t" className="relative py-24 max-lg:bg-grafite lg:py-40">
      <div className={GRADE}>
        <div className="col-span-4 lg:col-span-5">
          <h2 id="escopo-t" className="titulo text-[clamp(2rem,3.6vw,3.25rem)] leading-[1.1] text-balance">
            Uma ferramenta de apoio. Não um dispositivo de segurança.
          </h2>
          <div className="mt-6 grid max-w-[60ch] gap-4 leading-relaxed text-texto-secundario">
            <p>
              O sistema ajuda a equipe de segurança do trabalho a perceber, localizar e tratar. Não substitui o registro de fornecimento da NR-6, o dever de exigir o
              uso nem a avaliação do profissional. <strong className="font-semibold text-texto">Não comanda máquinas nem aciona disjuntores</strong>,
              e não é dispositivo de segurança funcional certificado.
            </p>
            <ul className="grid gap-2">
              {LIMITES.map((l) => (
                <li key={l} className="flex gap-3">
                  <span aria-hidden className="mt-[0.7rem] h-px w-3 shrink-0 bg-borda-controle" />
                  {l}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="col-span-4 mt-12 lg:col-span-6 lg:col-start-7 lg:mt-0">
          <table className="w-full border-t border-linha text-left text-[0.9375rem]">
            <caption className="mb-3 text-left text-texto">O que ainda não foi medido</caption>
            <thead className="text-[0.8125rem] text-texto-secundario">
              <tr className="border-b border-linha">
                <th scope="col" className="py-2 pr-4 font-normal">Ensaio</th>
                <th scope="col" className="py-2 pr-4 font-normal">Métrica</th>
                <th scope="col" className="py-2 font-normal">Resultado</th>
              </tr>
            </thead>
            <tbody>
              {ENSAIOS.map((e) => (
                <tr key={e.grupo} className="border-b border-linha align-top">
                  <td className="dado py-3 pr-4 text-texto">{e.grupo}</td>
                  <td className="py-3 pr-4 text-texto">{e.o}</td>
                  <td className="py-3 whitespace-nowrap text-texto-secundario">aguardando ensaios</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-[0.8125rem] text-texto-secundario">Protocolo no capítulo 4 do TCC. Nenhum número entra aqui antes de ser medido.</p>
        </div>
      </div>
    </section>
  );
}

// ---------- 10. Interesse ----------

function Interesse() {
  return (
    <section id="interesse" aria-labelledby="interesse-t" className="relative border-t border-linha py-24 max-lg:bg-grafite lg:py-40">
      <div className={GRADE}>
        <div className="col-span-4 lg:col-span-5">
          <h2 id="interesse-t" className="titulo text-[clamp(2rem,3.6vw,3.25rem)] leading-[1.1] text-balance">
            Tem interesse? Fale com a gente.
          </h2>
          <p className="mt-6 max-w-[52ch] leading-relaxed text-texto-secundario">
            O Confere é um trabalho de conclusão do curso técnico em informática, não um produto à venda. Se você trabalha com segurança do trabalho,
            ensina ou pesquisa o tema, ou quer ver uma demonstração, deixe seu contato. A dupla lê cada mensagem e responde pessoalmente.
          </p>
        </div>
        <div className="col-span-4 mt-12 lg:col-span-6 lg:col-start-7 lg:mt-0">
          <FormularioInteresse />
        </div>
      </div>
    </section>
  );
}

// ---------- 11. Créditos ----------

function Creditos() {
  return (
    <footer id="creditos" aria-labelledby="creditos-t" className="relative z-10 border-t border-linha bg-grafite py-20">
      <div className={GRADE}>
        <div className="col-span-4 lg:col-span-6">
          <p className="flex items-center gap-2.5 font-semibold">
            <Marca />
          </p>
          <h2 id="creditos-t" className="mt-6 max-w-[48ch] titulo text-xl leading-snug text-balance">
            Sistema embarcado de visão computacional para apoio ao monitoramento do uso de EPI e da presença em zonas de risco com projeção espacial
            por homografia
          </h2>
          <p className="mt-3 text-texto-secundario">Trabalho de Conclusão de Curso · {CREDITOS.curso}</p>
          <a href="/tcc.pdf" type="application/pdf" className="mt-6 inline-flex items-center gap-1.5 text-texto underline decoration-borda-controle underline-offset-4 hover:decoration-texto">
            Ler o TCC (PDF) <ArrowUpRight aria-hidden className="size-4" strokeWidth={1.5} />
          </a>
        </div>
        <dl className="col-span-4 mt-12 grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-[0.9375rem] lg:col-span-5 lg:col-start-8 lg:mt-0">
          <dt className="text-texto-secundario">Instituição</dt>
          <dd>{CREDITOS.instituicao}</dd>
          <dt className="text-texto-secundario">Autores</dt>
          <dd>
            {CREDITOS.autores.map((a) => (
              <span key={a} className="block">{a}</span>
            ))}
          </dd>
          <dt className="text-texto-secundario">Orientação</dt>
          <dd>{CREDITOS.orientacao}</dd>
          <dt className="text-texto-secundario">Local e ano</dt>
          <dd>{CREDITOS.local}</dd>
        </dl>
        <p className="col-span-4 mt-16 border-t border-linha pt-6 text-[0.8125rem] text-texto-secundario lg:col-span-12">
          As cenas deste site são ilustrações; os números do simulador levam o selo "dados simulados". Nenhuma pessoa real aparece aqui.
        </p>
      </div>
    </footer>
  );
}
