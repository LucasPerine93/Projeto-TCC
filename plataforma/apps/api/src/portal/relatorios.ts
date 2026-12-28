import { FiltroAnalise, FiltroEventos, PAPEIS_TRATATIVA, ROTULO_EPI, ROTULO_MOTIVO, ROTULO_PAPEL, rotuloDoTipo } from '@sst/contracts';
import { Router, type Response } from 'express';
import type { Banco } from '../banco.ts';
import { validar } from '../validar.ts';
import { calcularAnalise } from './analise.ts';
import { auditar } from './auditoria.ts';
import { filtroPrisma, ORDEM_EVENTOS } from './eventos.ts';
import { calcularIndicadores, lerPeriodo } from './indicadores.ts';
import { gerarPdf } from './relatorio-pdf.ts';
import { exigirPapel } from './sessao.ts';

const LIMITE_LINHAS_CSV = 100_000;
const num = (v: number, casas = 0) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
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
    'x_m', 'z_m', 'capacete', 'colete', 'tratativa_id', 'deteccao_errada', 'evidencia_sha256'];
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
        e.eventId, rotuloDoTipo(e.eventType), e.capturedAt.toISOString(), e.receivedAt.toISOString(), e.deviceId, e.device.simulated ? 'sim' : 'não',
        e.zoneId, e.zone?.name, e.zoneVersion, e.xMeters ?? 'sem posição', e.zMeters ?? 'sem posição', ROTULO_EPI[e.helmet], ROTULO_EPI[e.vest], e.incidentId,
        e.review ? ROTULO_MOTIVO[e.review.reason] : null, e.evidenceSha256,
      ].map(celula).join(';') + '\r\n');
    }
    total += linhas.length;
    if (linhas.length < 1000) break;
    cursor = linhas.at(-1)!.eventId;
  }
  return total;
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
    // O fim do período faz o papel de "agora": o relatório de um mês passado não olha o que veio depois dele.
    const [ind, analise, tratativas] = await Promise.all([
      calcularIndicadores(banco, de, ate),
      calcularAnalise(banco, FiltroAnalise.parse({}), true, ate, { de, ate, dias: Math.ceil((ate.getTime() - de.getTime()) / 86_400_000) }),
      banco.incident.findMany({
        where: { openedAt: { gte: de, lt: ate } }, orderBy: { openedAt: 'asc' }, take: 200,
        select: { title: true, status: true, dueAt: true, assignedTo: { select: { name: true } }, firstEvent: { select: { zone: { select: { name: true } } } } },
      }),
    ]);
    const u = req.usuario!;
    await auditar(banco, u.id, 'REPORT_EXPORT', 'Report', 'periodo.pdf', { de: de.toISOString(), ate: ate.toISOString() });
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="relatorio-${carimbo()}.pdf"`, 'Cache-Control': 'no-store' });
    gerarPdf({
      ind, analise, autor: `${u.name} (${ROTULO_PAPEL[u.role]})`,
      tratativas: tratativas.map((t) => ({ titulo: t.title, status: t.status, prazo: t.dueAt, responsavel: t.assignedTo?.name ?? null, zona: t.firstEvent.zone?.name ?? null })),
    }).pipe(res);
  });

  return r;
}
