import { createRequire } from 'node:module';
import {
  DIAS_ANTES_DEPOIS, diasNoGrafico, fechouEm, FUSO_SITE, linhasDaSemana, motivoSemComparacao, nomeDasOutras, passoDoEixo, ROTULO_PARCELA, ROTULO_STATUS_INCIDENTE, ROTULO_TIPO, SEMANA_CURTA, tempo,
  type Analise, type Indicadores, type StatusIncidente,
} from '@sst/contracts';
import PDFDocument from 'pdfkit';

const exigir = createRequire(import.meta.url);
const FONTES = {
  texto: exigir.resolve('@fontsource/hanken-grotesk/files/hanken-grotesk-latin-400-normal.woff'),
  forte: exigir.resolve('@fontsource/hanken-grotesk/files/hanken-grotesk-latin-600-normal.woff'),
};
// As cores do tema claro do portal, sobre papel branco.
const COR = { texto: '#16191b', suave: '#555d60', linha: '#d3d8d9', controle: '#7b8487', barra: '#5e686c', fraca: '#c3cacc', risco: '#c0372e', riscoTexto: '#b02e26' };
const MARGEM = 48;
const LARGURA = 595.28 - MARGEM * 2;
const RODAPE = 60;

const num = (v: number, casas = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
const pct = (v: number | null, casas = 0) => (v === null ? 'sem dado' : `${num(v * 100, casas)}%`);
const ouSemDado = (v: number | null, f: (n: number) => string) => (v === null ? 'sem dado' : f(v));
const parte = (v: number, total: number | null) => (!total ? '' : v > 0 && v / total < 0.005 ? 'menos de 1%' : pct(v / total));
const quando = (d: Date | string) => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO_SITE, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(d)).replace(',', '');
const dataDe = (d: Date) => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO_SITE }).format(d);
const diaCurto = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
/** Minutos em palavras, do mesmo jeito que o portal: "40 min", "5,2 h", "1,5 dias". */
const espera = (min: number | null) => (min === null ? 'sem dado' : min < 60 ? `${num(min)} min` : min < 1440 ? `${num(min / 60, 1)} h` : `${num(min / 1440, 1)} dias`);
const plural = (n: number, um: string, muitos: string) => `${num(n)} ${n === 1 ? um : muitos}`;

type Coluna = { titulo: string; largura: number; direita?: boolean };
export type DadosRelatorio = {
  ind: Indicadores;
  /** A mesma conta da tela Análise: tempo em risco, todas as zonas e turnos. */
  analise: Analise;
  tratativas: { titulo: string; status: StatusIncidente; responsavel: string | null; prazo: Date | null; zona: string | null }[];
  autor: string;
};

/** Relatório do período: os números, os gráficos e as palavras da Análise, em papel branco (D-100). */
export function gerarPdf({ ind, analise: a, tratativas, autor }: DadosRelatorio) {
  const doc = new PDFDocument({ size: 'A4', margin: MARGEM, lang: 'pt-BR', info: { Title: 'Relatório do período', Author: 'Confere' }, bufferPages: true });
  doc.registerFont('texto', FONTES.texto).registerFont('forte', FONTES.forte);
  const fim = doc.page.height - RODAPE;

  const escrever = (t: string, x: number, y: number, o: { largura?: number; tam?: number; forte?: boolean; cor?: string; alinhar?: 'left' | 'right' | 'center' } = {}) =>
    doc.font(o.forte ? 'forte' : 'texto').fontSize(o.tam ?? 9).fillColor(o.cor ?? COR.texto).text(t, x, y, { width: o.largura ?? LARGURA, align: o.alinhar ?? 'left' });
  const altura = (t: string, largura: number, tam = 9, forte = false) => doc.font(forte ? 'forte' : 'texto').fontSize(tam).heightOfString(t, { width: largura });
  const risco = (x1: number, y1: number, x2: number, y2: number, cor = COR.linha, esp = 0.6) => doc.moveTo(x1, y1).lineTo(x2, y2).lineWidth(esp).strokeColor(cor).stroke();
  /** `precisa`: altura que não pode ser partida. Sem espaço, tudo vai para a próxima página. */
  const titulo = (t: string, precisa = 60) => {
    if (doc.y + 18 + 20 + precisa > fim) doc.addPage();
    else doc.y += 18;
    const y = doc.y;
    escrever(t, MARGEM, y, { tam: 11, forte: true });
    doc.y = y + 20;
  };
  const nota = (t: string) => {
    escrever(t, MARGEM, doc.y + 5, { tam: 8, cor: COR.suave });
  };
  const tabela = (colunas: Coluna[], linhas: string[][]) => {
    const alturaDe = (v: string[], forte: boolean) => Math.max(...v.map((t, i) => altura(t, colunas[i]!.largura - 8, 9, forte))) + 7;
    const desenhar = (v: string[], cabecalho: boolean) => {
      const h = alturaDe(v, false);
      const y = doc.y;
      let x = MARGEM;
      v.forEach((t, i) => {
        const c = colunas[i]!;
        escrever(t, x + (i ? 4 : 0), y + 3.5, { largura: c.largura - (i ? 8 : 4), alinhar: c.direita ? 'right' : 'left', ...(cabecalho && { cor: COR.suave, tam: 8.5 }) });
        x += c.largura;
      });
      risco(MARGEM, y + h, MARGEM + LARGURA, y + h);
      doc.y = y + h;
    };
    const cabeca = colunas.map((c) => c.titulo);
    desenhar(cabeca, true);
    for (const l of linhas) {
      if (doc.y + alturaDe(l, false) > fim) {
        doc.addPage();
        desenhar(cabeca, true);
      }
      desenhar(l, false);
    }
  };
  /** Listras de dia incompleto ou sem dado. */
  const listras = (x: number, y: number, l: number, h: number, cor: string, esp: number) => {
    if (h <= 0) return;
    doc.save().rect(x, y, l, h).clip();
    for (let k = -h; k < l; k += 4) risco(x + k, y + h, x + k + h, y, cor, esp);
    doc.restore();
  };

  // Cabeçalho e avisos de origem
  escrever('Relatório do período', MARGEM, MARGEM, { tam: 18, forte: true });
  escrever(`De ${quando(ind.periodo.de)} a ${quando(ind.periodo.ate)}, horário de Brasília. Todas as zonas e turnos.`, MARGEM, doc.y + 3, { tam: 10 });
  escrever('Confere, ferramenta de apoio à segurança do trabalho.', MARGEM, doc.y + 1, { cor: COR.suave });
  const avisos: [string, string][] = [
    ...(ind.simulado || a.simulado ? [['Dados simulados.', 'Vieram do simulador da placa, não de uma placa em campo.'] as [string, string]] : []),
    ...(a.montado ? [['Dados montados para demonstração.', 'O efeito da ação foi escrito antes da simulação. Nada aqui foi medido.'] as [string, string]] : []),
  ];
  if (avisos.length) {
    const y = doc.y + 10;
    const h = 10 + avisos.length * 14;
    doc.rect(MARGEM, y, LARGURA, h).lineWidth(0.8).strokeColor(COR.texto).stroke();
    avisos.forEach(([forte, resto], i) => {
      const yy = y + 6 + i * 14;
      escrever(forte, MARGEM + 9, yy, { forte: true });
      escrever(resto, MARGEM + 9 + doc.font('forte').fontSize(9).widthOfString(`${forte} `), yy);
    });
    doc.y = y + h;
  }

  // Os cinco números da Análise
  const maior = a.porZona[0];
  const sv = a.semVerificacao;
  const numeros: [string, string, string][] = [
    ['Tempo em risco', ouSemDado(a.total, tempo), a.media ? `média de ${tempo(a.media.valor)} por dia útil` : 'sem dia útil completo'],
    ['Dias acima da meta', a.meta ? `${a.meta.acima} de ${a.meta.de}` : 'sem meta', a.meta ? (a.meta.atual ? `meta: até ${tempo(a.meta.atual)}` : 'hoje sem meta') : ''],
    ['Zona com mais tempo', maior?.valor ? maior.nome : 'nenhuma', maior?.valor ? `${parte(maior.valor, a.total)} do total` : ''],
    ['Horário com mais tempo', a.faixa ? `${a.faixa.hora}h às ${a.faixa.hora + 2}h` : 'nenhum', a.faixa ? `${parte(a.faixa.valor, a.total)} do total` : ''],
    ['Sem verificação', pct(sv.valor), sv.piorZona ? `${sv.piorZona.nome}: ${pct(sv.piorZona.parcela)}` : ''],
  ];
  {
    const y = doc.y + 14;
    const l = LARGURA / 5;
    doc.rect(MARGEM, y, LARGURA, 64).lineWidth(0.6).strokeColor(COR.linha).stroke();
    numeros.forEach(([rotulo, valor, base], i) => {
      const x = MARGEM + l * i;
      if (i) risco(x, y, x, y + 64);
      escrever(rotulo, x + 6, y + 6, { largura: l - 7, tam: 7.8, cor: COR.suave });
      const cabe = doc.font('forte').fontSize(13).widthOfString(valor) <= l - 10;
      escrever(valor, x + 6, y + (cabe ? 19 : 18), { largura: l - 10, tam: cabe ? 13 : 9, forte: true });
      escrever(base, x + 6, y + 42, { largura: l - 7, tam: 7.2, cor: COR.suave });
    });
    doc.y = y + 64;
  }

  // Minutos por dia útil
  const dias = diasNoGrafico(a);
  const acoes = [...(a.acoes ?? [])].reverse();
  const marcas = acoes.flatMap((x, i) => {
    const k = dias.findIndex((d) => d.dia >= x.dia);
    return k < 0 ? [] : [{ n: i + 1, k, texto: `${x.descricao}, ${diaCurto(x.dia)}${x.zona ? `, ${x.zona.name}` : ''}` }];
  });
  // As médias são da zona da ação: só fazem sentido sobre a parte escura, que é a mesma zona.
  const comparada = a.acoes?.find((x) => !x.semComparacao && x.zona?.id === a.destaque?.id);
  const medias = comparada ? [comparada.antes, comparada.depois].flatMap((l) => {
    const [i, f] = [dias.findIndex((d) => d.dia >= l.de!), dias.findLastIndex((d) => d.dia <= l.ate!)];
    return i >= 0 && f >= i ? [{ i, f, valor: l.media! }] : [];
  }) : [];
  const listrado = dias.some((d) => !d.completo);
  const ALT = 150;
  titulo('Minutos em risco por dia útil', ALT + 30);
  if (!dias.length) nota('Nenhum dia útil no período.');
  else {
    let lx = MARGEM;
    const y0 = doc.y;
    const chave = (cor: string, texto: string, traco = false) => {
      if (traco) doc.dash(3, { space: 2 }).moveTo(lx, y0 + 5).lineTo(lx + 12, y0 + 5).lineWidth(1.2).strokeColor(cor).stroke().undash();
      else doc.rect(lx, y0 + 1.5, 8, 8).fill(cor);
      escrever(texto, lx + (traco ? 16 : 12), y0, { tam: 8, cor: COR.suave });
      lx += (traco ? 16 : 12) + doc.widthOfString(texto) + 14;
    };
    if (a.destaque) chave(COR.barra, a.destaque.nome);
    const demais = nomeDasOutras(a);
    if (demais) chave(COR.fraca, demais);
    if (medias.length) {
      risco(lx, y0 + 5, lx + 12, y0 + 5, COR.texto, 2);
      const t = 'média antes e depois da ação';
      escrever(t, lx + 16, y0, { tam: 8, cor: COR.suave });
      lx += 30 + doc.widthOfString(t);
    }
    if (dias.some((d) => d.meta !== null)) chave(COR.risco, 'meta', true);
    const [x0, topo, base] = [MARGEM + 24, y0 + 30, y0 + 14 + ALT];
    const maximo = Math.max(1, ...dias.flatMap((d) => [d.valor ?? 0, d.meta ?? 0])) / 60;
    const passo = passoDoEixo(maximo);
    const teto = Math.max(passo, Math.ceil(maximo / passo) * passo);
    const y = (s: number) => base - (s / 60 / teto) * (base - topo);
    for (let v = 0; v <= teto; v += passo) {
      risco(x0, y(v * 60), MARGEM + LARGURA, y(v * 60), v ? COR.linha : COR.controle);
      escrever(num(v), MARGEM, y(v * 60) - 5, { largura: 19, tam: 8, cor: COR.suave, alinhar: 'right' });
    }
    const col = (MARGEM + LARGURA - x0) / dias.length;
    const barra = Math.min(30, col * 0.74);
    const pulo = Math.max(1, Math.ceil(30 / col));
    dias.forEach((d, i) => {
      const x = x0 + col * i + (col - barra) / 2;
      if (d.valor === null) listras(x, topo, barra, base - topo, COR.fraca, 0.8);
      else if (!d.completo) {
        listras(x, y(d.valor), barra, base - y(d.valor), COR.barra, 1.4);
        doc.rect(x, y(d.valor), barra, base - y(d.valor)).lineWidth(0.6).strokeColor(COR.barra).stroke();
      } else {
        doc.rect(x, y(d.valor), barra, base - y(d.valor)).fill(a.destaque ? COR.fraca : COR.barra);
        if (d.destaque) doc.rect(x, y(d.destaque), barra, base - y(d.destaque)).fill(COR.barra);
      }
      if (d.meta !== null) doc.dash(3, { space: 2 }).moveTo(x0 + col * i, y(d.meta)).lineTo(x0 + col * (i + 1), y(d.meta)).lineWidth(1.2).strokeColor(COR.risco).stroke().undash();
      const ultimo = i === dias.length - 1;
      if (ultimo || (i % pulo === 0 && (dias.length - 1 - i) * col >= 30)) escrever(diaCurto(d.dia), x0 + col * i + col / 2 - 20, base + 4, { largura: 40, tam: 8, cor: COR.suave, alinhar: 'center' });
    });
    for (const m of medias) {
      risco(x0 + col * m.i, y(m.valor), x0 + col * (m.f + 1), y(m.valor), '#ffffff', 3.6);
      risco(x0 + col * m.i, y(m.valor), x0 + col * (m.f + 1), y(m.valor), COR.texto, 1.6);
    }
    for (const m of marcas) {
      const x = x0 + col * m.k;
      risco(x, topo - 12, x, base, COR.texto, 0.9);
      escrever(String(m.n), x + 3, topo - 14, { largura: 14, tam: 8, forte: true });
    }
    doc.y = base + 16;
    const linhas = [
      ...(marcas.length ? [`Ações concluídas: ${marcas.map((m) => `${m.n}. ${m.texto}`).join('; ')}.`] : []),
      ...(listrado ? ['Listrado: dia incompleto ou sem dado. Fica fora das médias.'] : []),
    ];
    if (linhas.length) nota(linhas.join(' '));
  }

  // Dia da semana e hora
  const { horas, semanas } = linhasDaSemana(a);
  const valorHora = new Map(a.semanaHora.map((c) => [`${c.semana}-${c.hora}`, c.valor]));
  const maxHora = Math.max(1, ...a.semanaHora.map((c) => c.valor ?? 0));
  titulo('Dia da semana e hora, minutos', 14 + semanas.length * 16);
  {
    const l = (LARGURA - 26) / horas.length;
    let y = doc.y;
    horas.forEach((h, i) => escrever(`${h}h`, MARGEM + 26 + l * i, y, { largura: l, tam: 8, cor: COR.suave, alinhar: 'center' }));
    y += 13;
    for (const s of semanas) {
      escrever(SEMANA_CURTA[s]!, MARGEM, y + 3, { largura: 26, tam: 8.5, cor: COR.suave });
      horas.forEach((h, i) => {
        const v = valorHora.get(`${s}-${h}`) ?? null;
        const x = MARGEM + 26 + l * i;
        doc.rect(x + 0.75, y + 0.75, l - 1.5, 14.5).fill('#f1f3f3');
        if (v) doc.fillOpacity(0.5 * (v / maxHora)).rect(x + 0.75, y + 0.75, l - 1.5, 14.5).fill(COR.risco).fillOpacity(1);
        escrever(v === null ? '·' : num(Math.round(v / 60)), x, y + 3, { largura: l, tam: 8.5, alinhar: 'center' });
      });
      y += 16;
    }
    doc.y = y;
    if (semanas.some((s) => horas.some((h) => (valorHora.get(`${s}-${h}`) ?? null) === null))) nota('Ponto: sem dado.');
  }

  // EPI faltando
  titulo('EPI faltando', 90);
  if (!a.epi) nota('Sem dado no período.');
  else {
    const maxEpi = Math.max(1, ...a.epi.map((p) => p.valor));
    for (const p of a.epi) {
      const y = doc.y;
      escrever(ROTULO_PARCELA[p.parcela], MARGEM, y + 3.5, { largura: 170 });
      if (p.valor) doc.rect(MARGEM + 176, y + 5, 170 * (p.valor / maxEpi), 7).fill(COR.barra);
      escrever(tempo(p.valor), MARGEM + 350, y + 3.5, { largura: 80, alinhar: 'right' });
      escrever(parte(p.valor, a.total), MARGEM + 430, y + 3.5, { largura: LARGURA - 430, alinhar: 'right', cor: COR.suave });
      risco(MARGEM, y + 18, MARGEM + LARGURA, y + 18);
      doc.y = y + 18;
    }
  }

  // Antes e depois
  titulo('O que mudou depois de cada ação', 50);
  if (!a.acoes?.length) nota('Nenhuma ação concluída no período.');
  else {
    tabela(
      [{ titulo: 'Ação concluída', largura: 110 }, { titulo: 'Zona', largura: 95 }, { titulo: 'Data', largura: 36, direita: true }, { titulo: 'Fechou em', largura: 52, direita: true }, { titulo: 'Antes, depois e diferença', largura: LARGURA - 293, direita: true }],
      a.acoes.map((x) => {
        const [antes, depois] = [x.antes.media, x.depois.media];
        const d = x.semComparacao || antes === null || depois === null ? null : depois - antes;
        return [x.descricao, x.zona?.name ?? 'todas', diaCurto(x.dia), fechouEm(x),
          d === null ? motivoSemComparacao(x) : `antes ${tempo(antes!)}, depois ${tempo(depois!)}, ${Math.abs(d) < 60 ? 'sem mudança' : `${tempo(Math.abs(d))} ${d > 0 ? 'a mais' : 'a menos'}`}`];
      }),
    );
    nota(`Tempo em risco por dia, na zona da ação, nos ${DIAS_ANTES_DEPOIS} dias úteis antes e nos ${DIAS_ANTES_DEPOIS} depois. A diferença pode ter outras causas.`);
  }

  // Por zona e por tipo
  const c = ind.conformidade;
  titulo('Por zona', 70);
  tabela(
    [{ titulo: 'Zona', largura: 170 }, { titulo: 'Tempo em risco', largura: 100, direita: true }, { titulo: 'Ocorrências', largura: 90, direita: true }, { titulo: 'Taxa de conformidade', largura: LARGURA - 360, direita: true }],
    c.porZona.map((z) => [z.nome, ouSemDado(a.porZona.find((x) => x.id === z.zoneId)?.valor ?? null, tempo), num(z.ocorrencias), pct(z.tc, 1)]),
  );
  titulo('Ocorrências por tipo', 60);
  tabela(
    [{ titulo: 'Tipo', largura: 270 }, { titulo: 'Ocorrências', largura: 90, direita: true }, { titulo: 'Parte do total', largura: LARGURA - 360, direita: true }],
    ind.distribuicao.map((d) => [ROTULO_TIPO[d.tipo], num(d.n), pct(d.pct, 1)]),
  );
  nota(ind.ocorrenciasPorHora === null ? 'Sem hora observada no período.' : `${num(ind.ocorrenciasPorHora, 2)} por hora observada: ${plural(ind.ocorrencias, 'ocorrência', 'ocorrências')} em ${num(ind.horasObservadas, 1)} horas com a placa ligada.`);

  // Taxa de conformidade, com a definição junto
  titulo('Taxa de conformidade (TC)', 95);
  tabela(
    [{ titulo: 'Medida', largura: 170 }, { titulo: 'Valor', largura: 70, direita: true }, { titulo: 'Base', largura: LARGURA - 240 }],
    [
      ['Taxa de conformidade', pct(c.tc, 1), `${num(c.conformes)} segundos com todo o EPI exigido, em ${num(c.amostras - c.indeterminadas)} em que deu para ver`],
      ['Tempo sem verificação do EPI', pct(c.taxaIndeterminacao, 1), `${num(c.indeterminadas)} de ${num(c.amostras)} segundos, só em zona que exige EPI`],
    ],
  );
  nota('TC = tempo com todo o EPI exigido ÷ tempo em que deu para ver. É outra medida, não outro nome para o tempo em risco: quem está com o EPI completo dentro de zona de risco conta como conforme na TC e entra no tempo em risco.');

  // Tratativas
  const r = ind.resposta;
  titulo('Tratativas abertas no período', 60);
  if (!tratativas.length) nota('Nenhuma tratativa aberta no período.');
  else {
    tabela(
      [{ titulo: 'Tratativa', largura: 170 }, { titulo: 'Zona', largura: 105 }, { titulo: 'Situação', largura: 75 }, { titulo: 'Responsável', largura: LARGURA - 415 }, { titulo: 'Prazo', largura: 65, direita: true }],
      tratativas.map((t) => [t.titulo, t.zona ?? 'fora das zonas', ROTULO_STATUS_INCIDENTE[t.status], t.responsavel ?? 'sem responsável', t.prazo ? dataDe(t.prazo) : 'sem prazo']),
    );
    nota(`Mediana até abrir: ${espera(r.medianaAberturaMin)}, contando do primeiro registro. Mediana até encerrar: ${espera(r.medianaEncerramentoMin)}, em ${plural(r.encerrados, 'encerrada', 'encerradas')}.`);
  }

  const definicoes = [
    'Tempo em risco: soma do tempo de cada pessoa em zona de risco, com ou sem EPI, ou sem algum EPI que a zona exige.',
    'Sem verificação: não deu para ver o EPI. Não conta como falta.',
    'Os números descrevem o que a câmera observou. Não medem acidentes e não substituem inspeção, treinamento nem dispositivo de segurança. Nenhum registro identifica pessoas.',
  ];
  titulo('Como ler', 60);
  definicoes.forEach((t) => escrever(t, MARGEM, doc.y + 2));

  const paginas = doc.bufferedPageRange();
  for (let i = 0; i < paginas.count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0;
    const origem = [...(avisos.length && avisos[0]![0] === 'Dados simulados.' ? ['dados simulados'] : []), ...(a.montado ? ['dados montados'] : [])].join(' e ');
    escrever(`Gerado em ${quando(new Date())} por ${autor}${origem && `. Contém ${origem}`}`, MARGEM, doc.page.height - 38, { tam: 7.5, cor: COR.suave, largura: LARGURA - 70 });
    escrever(`Página ${i + 1} de ${paginas.count}`, MARGEM + LARGURA - 70, doc.page.height - 38, { tam: 7.5, cor: COR.suave, largura: 70, alinhar: 'right' });
  }
  doc.end();
  return doc;
}
