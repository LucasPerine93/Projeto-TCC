import { createRequire } from 'node:module';
import {
  FiltroEventos, PAPEIS_TRATATIVA, ROTULO_EPI, ROTULO_MOTIVO, ROTULO_PAPEL, ROTULO_STATUS_INCIDENTE, ROTULO_TIPO, type Indicadores,
} from '@sst/contracts';
import { Router, type Response } from 'express';
import PDFDocument from 'pdfkit';
import type { Banco } from '../banco.ts';
import { validar } from '../validar.ts';
import { auditar } from './auditoria.ts';
import { filtroPrisma, ORDEM_EVENTOS } from './eventos.ts';
import { calcularIndicadores, lerPeriodo } from './indicadores.ts';
import { exigirPapel } from './sessao.ts';

const FUSO = 'America/Sao_Paulo';
const LIMITE_LINHAS_CSV = 100_000;
const exigir = createRequire(import.meta.url);
const FONTES = {
  texto: exigir.resolve('@fontsource/hanken-grotesk/files/hanken-grotesk-latin-400-normal.woff'),
  forte: exigir.resolve('@fontsource/hanken-grotesk/files/hanken-grotesk-latin-600-normal.woff'),
  dado: exigir.resolve('@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff'),
};

const num = (v: number, casas = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
const pct = (v: number | null) => (v === null ? 'sem base' : `${num(v * 100, 1)}%`);
const quando = (d: Date | string) => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, dateStyle: 'short', timeStyle: 'short' }).format(new Date(d));
const carimbo = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');

/** Célula CSV para Excel em pt-BR: separador ";", e texto iniciado por = + - @ neutralizado. */
function celula(v: string | number | boolean | null | undefined): string {
  if (v === null || v === undefined) return '';
  let s = typeof v === 'number' ? num(v, 2) : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[;"\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

async function exportarCsv(banco: Banco, res: Response, query: unknown) {
  const { cursor: _c, limite: _l, ...f } = validar(FiltroEventos, query);
  res.set({
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="eventos-${carimbo()}.csv"`,
    'Cache-Control': 'no-store',
  });
  const colunas = ['evento_id', 'tipo', 'capturado_em_utc', 'recebido_em_utc', 'dispositivo', 'dados_simulados', 'zona', 'zona_nome', 'versao_zona',
    'x_m', 'z_m', 'capacete', 'colete', 'incidente_id', 'detecao_incorreta', 'evidencia_sha256'];
  res.write(`\uFEFF${colunas.join(';')}\r\n`);
  let cursor: string | undefined;
  let total = 0;
  // Em páginas de 1000, para o arquivo não ocupar a memória inteira do servidor.
  while (total < LIMITE_LINHAS_CSV) {
    const linhas = await banco.detectionEvent.findMany({
      where: filtroPrisma({ ...f, limite: 1 }),
      include: { device: { select: { simulated: true } }, zone: { select: { name: true } }, review: { select: { reason: true } } },
      orderBy: ORDEM_EVENTOS,
      take: 1000,
      ...(cursor && { cursor: { eventId: cursor }, skip: 1 }),
    });
    for (const e of linhas) {
      res.write([
        e.eventId, ROTULO_TIPO[e.eventType], e.capturedAt.toISOString(), e.receivedAt.toISOString(), e.deviceId, e.device.simulated ? 'sim' : 'não',
        e.zoneId, e.zone?.name, e.zoneVersion, e.xMeters, e.zMeters, ROTULO_EPI[e.helmet], ROTULO_EPI[e.vest], e.incidentId,
        e.review ? ROTULO_MOTIVO[e.review.reason] : null, e.evidenceSha256,
      ].map(celula).join(';') + '\r\n');
    }
    total += linhas.length;
    if (linhas.length < 1000) break;
    cursor = linhas.at(-1)!.eventId;
  }
  return total;
}

type Coluna = { titulo: string; largura: number; alinhar?: 'left' | 'right'; dado?: boolean };

function gerarPdf(ind: Indicadores, incidentes: { title: string; status: keyof typeof ROTULO_STATUS_INCIDENTE; assignedTo: string | null; dueAt: Date | null; openedAt: Date }[], autor: string) {
  const doc = new PDFDocument({ size: 'A4', margin: 56, info: { Title: 'Relatório do período', Author: 'Plataforma SST Edge' }, bufferPages: true });
  doc.registerFont('texto', FONTES.texto).registerFont('forte', FONTES.forte).registerFont('dado', FONTES.dado);
  const largura = doc.page.width - 112;
  const cinza = '#5F6669';
  const linha = '#C9CCCD';

  const espaco = (altura: number) => {
    if (doc.y + altura > doc.page.height - 72) doc.addPage();
  };
  const titulo = (t: string) => {
    espaco(60);
    doc.moveDown(1.2).font('forte').fontSize(12).fillColor('#111').text(t, 56);
    doc.moveDown(0.4);
  };
  const tabela = (colunas: Coluna[], linhas: string[][]) => {
    const desenhar = (valores: string[], cabecalho: boolean) => {
      const alturas = valores.map((v, i) => doc.font(cabecalho ? 'forte' : colunas[i]!.dado ? 'dado' : 'texto').fontSize(8.5).heightOfString(v, { width: colunas[i]!.largura - 8 }));
      const altura = Math.max(...alturas) + 8;
      espaco(altura);
      const y = doc.y;
      let x = 56;
      valores.forEach((v, i) => {
        const c = colunas[i]!;
        doc.font(cabecalho ? 'forte' : c.dado ? 'dado' : 'texto').fontSize(8.5).fillColor(cabecalho ? cinza : '#111')
          .text(v, x + 4, y + 4, { width: c.largura - 8, align: c.alinhar ?? 'left' });
        x += c.largura;
      });
      doc.moveTo(56, y + altura).lineTo(56 + largura, y + altura).lineWidth(0.5).strokeColor(linha).stroke();
      doc.y = y + altura;
    };
    desenhar(colunas.map((c) => c.titulo), true);
    linhas.forEach((l) => desenhar(l, false));
  };

  doc.font('forte').fontSize(20).fillColor('#111').text('Relatório do período');
  doc.font('texto').fontSize(10).fillColor(cinza)
    .text('Plataforma SST Edge. Ferramenta complementar de apoio ao monitoramento de SST.')
    .moveDown(0.6)
    .fillColor('#111')
    .text(`De ${quando(ind.periodo.de)} a ${quando(ind.periodo.ate)} (horário de Brasília)`)
    .font('dado').fontSize(8).fillColor(cinza).text(`${ind.periodo.de}  →  ${ind.periodo.ate} (UTC)`);

  if (ind.simulado) {
    doc.moveDown(0.8);
    const y = doc.y;
    doc.rect(56, y, largura, 34).lineWidth(1).strokeColor('#111').stroke();
    doc.font('forte').fontSize(9).fillColor('#111').text('Dados simulados.', 66, y + 8, { continued: true })
      .font('texto').text(' Este período contém dados do simulador edge-sim, não de uma placa em campo.', { width: largura - 20 });
    doc.y = y + 34;
  }

  titulo('Indicadores');
  const c = ind.conformidade;
  const r = ind.resposta;
  tabela(
    [{ titulo: 'Indicador', largura: 190 }, { titulo: 'Valor', largura: 80, alinhar: 'right', dado: true }, { titulo: 'Base', largura: largura - 270 }],
    [
      ['Taxa de conformidade observada (TC)', pct(c.tc), `${num(c.amostras - c.indeterminadas)} amostras verificáveis. TC = conformes / (amostras − indeterminadas)`],
      ['Taxa de indeterminação', pct(c.taxaIndeterminacao), `${num(c.indeterminadas)} de ${num(c.amostras)} amostras não puderam ser verificadas`],
      ['Ocorrências registradas', num(ind.ocorrencias), 'Eventos de EPI não detectado, entrada em zona de risco e verificação impossível'],
      ['Ocorrências por hora observada', ind.ocorrenciasPorHora === null ? 'sem base' : num(ind.ocorrenciasPorHora, 2), `${num(ind.horasObservadas, 1)} h com observação registrada`],
      ['Mediana até abrir incidente', r.medianaAberturaMin === null ? 'sem base' : `${num(r.medianaAberturaMin, 0)} min`, `${num(r.incidentes)} incidentes abertos no período`],
      ['Mediana até encerrar incidente', r.medianaEncerramentoMin === null ? 'sem base' : `${num(r.medianaEncerramentoMin, 0)} min`, `${num(r.encerrados)} incidentes encerrados`],
    ],
  );

  titulo('Distribuição percentual por tipo de ocorrência registrada');
  tabela(
    [{ titulo: 'Tipo', largura: 270 }, { titulo: 'Ocorrências', largura: 100, alinhar: 'right', dado: true }, { titulo: 'Parcela', largura: largura - 370, alinhar: 'right', dado: true }],
    ind.distribuicao.map((d) => [ROTULO_TIPO[d.tipo], num(d.n), pct(d.pct)]),
  );

  titulo('Por zona');
  tabela(
    [{ titulo: 'Zona', largura: 190 }, { titulo: 'Ocorrências', largura: 80, alinhar: 'right', dado: true }, { titulo: 'Amostras', largura: 80, alinhar: 'right', dado: true }, { titulo: 'TC', largura: largura - 350, alinhar: 'right', dado: true }],
    c.porZona.map((z) => [`${z.zoneId} · ${z.nome}`, num(z.ocorrencias), num(z.amostras), pct(z.tc)]),
  );

  titulo('Incidentes abertos no período');
  if (incidentes.length === 0) doc.font('texto').fontSize(9).fillColor(cinza).text('Nenhum incidente aberto no período.');
  else tabela(
    [{ titulo: 'Título', largura: 200 }, { titulo: 'Situação', largura: 80 }, { titulo: 'Responsável', largura: 110 }, { titulo: 'Prazo', largura: largura - 390, dado: true }],
    incidentes.map((i) => [i.title, ROTULO_STATUS_INCIDENTE[i.status], i.assignedTo ?? 'sem responsável', i.dueAt ? quando(i.dueAt) : 'sem prazo']),
  );

  titulo('Como ler este relatório');
  doc.font('texto').fontSize(9).fillColor('#111').text(
    'Os números descrevem eventos observados pelo sistema de visão e amostras de conformidade (uma por rastro, por zona, por segundo). ' +
    'Não medem acidentes evitados nem substituem inspeção, treinamento ou dispositivos de segurança. ' +
    'Amostras em que não foi possível verificar o EPI ficam fora do denominador da TC e aparecem na taxa de indeterminação. ' +
    'Os eventos não carregam identidade de pessoas.',
    { width: largura, lineGap: 2 },
  );

  const paginas = doc.bufferedPageRange();
  for (let i = 0; i < paginas.count; i++) {
    doc.switchToPage(i);
    doc.font('texto').fontSize(7.5).fillColor(cinza)
      .text(`Gerado em ${quando(new Date())} por ${autor}. Página ${i + 1} de ${paginas.count}.`, 56, doc.page.height - 40, { width: largura, lineBreak: false });
  }
  doc.end();
  return doc;
}

export function rotasRelatorios(banco: Banco) {
  const r = Router();
  r.use('/relatorios', exigirPapel(...PAPEIS_TRATATIVA));

  r.get('/relatorios/eventos.csv', async (req, res) => {
    const linhas = await exportarCsv(banco, res, req.query);
    // Registrado antes de fechar a resposta: quem recebeu o arquivo inteiro já está na auditoria.
    await auditar(banco, req.usuario!.id, 'REPORT_EXPORT', 'Report', 'eventos.csv', { linhas, filtro: req.query as Record<string, string> });
    res.end();
  });

  r.get('/relatorios/periodo.pdf', async (req, res) => {
    const { de, ate } = lerPeriodo(req.query, 24 * 7);
    const [ind, incidentes] = await Promise.all([
      calcularIndicadores(banco, de, ate),
      banco.incident.findMany({
        where: { openedAt: { gte: de, lt: ate } }, orderBy: { openedAt: 'asc' }, take: 200,
        select: { title: true, status: true, dueAt: true, openedAt: true, assignedTo: { select: { name: true } } },
      }),
    ]);
    const u = req.usuario!;
    await auditar(banco, u.id, 'REPORT_EXPORT', 'Report', 'periodo.pdf', { de: de.toISOString(), ate: ate.toISOString() });
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="relatorio-${carimbo()}.pdf"`, 'Cache-Control': 'no-store' });
    gerarPdf(ind, incidentes.map((i) => ({ ...i, assignedTo: i.assignedTo?.name ?? null })), `${u.name} (${ROTULO_PAPEL[u.role]})`).pipe(res);
  });

  return r;
}
