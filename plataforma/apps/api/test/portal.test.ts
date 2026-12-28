import { randomUUID } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { FiltroAnalise, tempo, type EventoResumo, type IncidenteDetalhe, type Indicadores, type PaginaAuditoria, type PaginaEventos } from '@sst/contracts';
import PDFDocument from 'pdfkit';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { semear } from '../prisma/seed.ts';
import { exigir } from '../src/ambiente.ts';
import { calcularAnalise } from '../src/portal/analise.ts';
import { Barramento } from '../src/tempo-real/barramento.ts';
import { banco, bancoLimpo, criarAppTeste } from './auxiliar.ts';

const ORIGEM = 'http://localhost:5173';
const DISPOSITIVO = exigir('SEED_DEVICE_ID');
const credencial = (papel: 'ADMIN' | 'TECNICO' | 'OPERADOR') => ({ email: exigir(`SEED_${papel}_EMAIL`), senha: exigir(`SEED_${papel}_PASSWORD`) });

let app: ReturnType<typeof criarAppTeste>;
beforeEach(async () => {
  await bancoLimpo();
  app = criarAppTeste({ origens: [ORIGEM] });
});

async function entrar(papel: 'ADMIN' | 'TECNICO' | 'OPERADOR', alvo = app) {
  const agente = request.agent(alvo);
  await agente.post('/api/v1/auth/login').set('Origin', ORIGEM).send(credencial(papel)).expect(200);
  return agente;
}

type Parcial = Partial<{ eventType: 'PPE_MISSING' | 'ZONE_INTRUSION' | 'INDETERMINATE' | 'EVENT_RESOLVED'; zoneId: string; capturedAt: Date; helmet: 'PRESENT' | 'NOT_DETECTED' | 'UNKNOWN'; relatedEventId: string }>;
async function criarEvento(p: Parcial = {}) {
  const eventId = randomUUID();
  await banco.detectionEvent.create({
    data: {
      eventId, deviceId: DISPOSITIVO, eventType: p.eventType ?? 'PPE_MISSING', capturedAt: p.capturedAt ?? new Date(),
      zoneId: p.zoneId ?? 'Z02', zoneVersion: 1, homographyVersion: 1, modelVersion: 'm1', xMeters: 1.5, zMeters: 4.25,
      helmet: p.helmet ?? 'NOT_DETECTED', vest: 'PRESENT', personConfidence: 0.91, vestConfidence: 0.8,
      evidenceSha256: 'a'.repeat(64), relatedEventId: p.relatedEventId ?? null,
    },
  });
  return eventId;
}
const acoes = async (action: string) => banco.auditLog.findMany({ where: { action } });

describe('sessão', () => {
  it('login abre sessão em cookie httpOnly, SameSite=Strict, com o token guardado só como hash', async () => {
    const r = await request(app).post('/api/v1/auth/login').set('Origin', ORIGEM).send(credencial('TECNICO')).expect(200);
    expect(r.body).toMatchObject({ role: 'TECNICO_SST', name: 'Técnico de segurança do trabalho (demo)' });
    expect(r.body).not.toHaveProperty('passwordHash');
    const cookie = String(r.headers['set-cookie']);
    expect(cookie).toMatch(/sst_sessao=[\w-]{43};/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/api/);
    const token = cookie.match(/sst_sessao=([\w-]+)/)![1]!;
    expect(await banco.session.count({ where: { tokenHash: token } })).toBe(0);
    expect(await banco.session.count()).toBe(1);
    expect(await acoes('LOGIN')).toHaveLength(1);
  });

  it('senha errada e usuário inexistente recebem a mesma resposta e ficam na auditoria', async () => {
    for (const corpo of [{ ...credencial('TECNICO'), senha: 'errada' }, { email: 'ninguem@demo.local', senha: 'x' }]) {
      const r = await request(app).post('/api/v1/auth/login').set('Origin', ORIGEM).send(corpo).expect(401);
      expect(r.body).toEqual({ error: 'INVALID_CREDENTIALS' });
    }
    expect(await acoes('LOGIN_FAILED')).toHaveLength(2);
  });

  it('limita tentativas de login por IP e e-mail', async () => {
    const limitado = criarAppTeste({ origens: [ORIGEM], tentativasLogin: 2 });
    const errado = { ...credencial('ADMIN'), senha: 'errada' };
    await request(limitado).post('/api/v1/auth/login').set('Origin', ORIGEM).send(errado).expect(401);
    await request(limitado).post('/api/v1/auth/login').set('Origin', ORIGEM).send(errado).expect(401);
    await request(limitado).post('/api/v1/auth/login').set('Origin', ORIGEM).send(credencial('ADMIN')).expect(429);
  });

  it('sem sessão é 401; depois do logout a sessão deixa de valer', async () => {
    await request(app).get('/api/v1/portal/eventos').expect(401);
    const agente = await entrar('OPERADOR');
    await agente.get('/api/v1/auth/me').expect(200);
    await agente.post('/api/v1/auth/logout').set('Origin', ORIGEM).expect(204);
    await agente.get('/api/v1/auth/me').expect(401);
    expect(await banco.session.count()).toBe(0);
  });

  it('sessão vencida ou usuário desativado é 401', async () => {
    const agente = await entrar('TECNICO');
    await banco.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
    await agente.get('/api/v1/auth/me').expect(401);
    const outro = await entrar('TECNICO');
    await banco.user.updateMany({ where: { role: 'TECNICO_SST' }, data: { active: false } });
    await outro.get('/api/v1/auth/me').expect(401);
  });

  it('pedido que altera estado sem a origem do portal é recusado', async () => {
    const agente = await entrar('TECNICO');
    const id = await criarEvento();
    await agente.put(`/api/v1/portal/eventos/${id}/revisao`).send({ reason: 'REFLECTION' }).expect(403, { error: 'ORIGIN_REJECTED' });
    await agente.put(`/api/v1/portal/eventos/${id}/revisao`).set('Origin', 'http://malicioso.example').send({ reason: 'REFLECTION' }).expect(403);
    await agente.put(`/api/v1/portal/eventos/${id}/revisao`).set('Sec-Fetch-Site', 'same-origin').send({ reason: 'REFLECTION' }).expect(204);
  });
});

describe('autorização por papel', () => {
  it('operador vê a linha do tempo, mas não a evidência; a tentativa fica registrada', async () => {
    const id = await criarEvento();
    const op = await entrar('OPERADOR');
    const lista = await op.get('/api/v1/portal/eventos').expect(200);
    expect(JSON.stringify(lista.body)).not.toContain('a'.repeat(64));
    const detalhe = await op.get(`/api/v1/portal/eventos/${id}`).expect(200);
    expect(detalhe.body).toMatchObject({ temEvidencia: true });
    expect(detalhe.body).not.toHaveProperty('evidenceSha256');
    await op.get(`/api/v1/portal/eventos/${id}/evidencia`).expect(403);
    expect(await acoes('EVIDENCE_DENIED')).toMatchObject([{ entityId: id }]);
    expect(await acoes('EVIDENCE_VIEW')).toHaveLength(0);
  });

  it('técnico vê a evidência e cada acesso vai para a auditoria', async () => {
    const id = await criarEvento();
    const tec = await entrar('TECNICO');
    const r = await tec.get(`/api/v1/portal/eventos/${id}/evidencia`).expect(200);
    expect(r.body).toMatchObject({ eventId: id, evidenceSha256: 'a'.repeat(64) });
    expect(r.headers['cache-control']).toBe('no-store');
    expect(await acoes('EVIDENCE_VIEW')).toMatchObject([{ entityId: id }]);
  });

  it.each([
    ['OPERADOR', '/api/v1/portal/incidentes', 403],
    ['OPERADOR', '/api/v1/portal/relatorios/eventos.csv', 403],
    ['OPERADOR', '/api/v1/portal/usuarios', 403],
    ['OPERADOR', '/api/v1/portal/auditoria', 403],
    ['TECNICO', '/api/v1/portal/auditoria', 403],
    ['ADMIN', '/api/v1/portal/auditoria', 200],
    ['OPERADOR', '/api/v1/portal/painel', 200],
    ['OPERADOR', '/api/v1/portal/indicadores', 200],
  ] as const)('%s em %s → %i', async (papel, url, status) => {
    await (await entrar(papel)).get(url).expect(status);
  });

  it('operador não cria incidente nem marca detecção incorreta', async () => {
    const id = await criarEvento();
    const op = await entrar('OPERADOR');
    await op.post('/api/v1/portal/incidentes').set('Origin', ORIGEM).send({ title: 'Teste', eventIds: [id] }).expect(403);
    await op.put(`/api/v1/portal/eventos/${id}/revisao`).set('Origin', ORIGEM).send({ reason: 'OCCLUSION' }).expect(403);
  });
});

describe('linha do tempo', () => {
  it('filtra por tipo, zona e estado e pagina por cursor', async () => {
    const base = Date.now() - 60_000;
    for (let i = 0; i < 5; i++) await criarEvento({ capturedAt: new Date(base + i * 1000) });
    await criarEvento({ eventType: 'ZONE_INTRUSION', zoneId: 'Z03', capturedAt: new Date(base + 10_000) });
    await criarEvento({ eventType: 'INDETERMINATE', helmet: 'UNKNOWN', capturedAt: new Date(base + 11_000) });
    const tec = await entrar('TECNICO');

    const intrusao = (await tec.get('/api/v1/portal/eventos?tipo=ZONE_INTRUSION').expect(200)).body as PaginaEventos;
    expect(intrusao.itens.map((e) => e.zone?.id)).toEqual(['Z03']);
    const incerto = (await tec.get('/api/v1/portal/eventos?estado=UNKNOWN').expect(200)).body as PaginaEventos;
    expect(incerto.itens.map((e) => e.eventType)).toEqual(['INDETERMINATE']);
    await tec.get('/api/v1/portal/eventos?tipo=QUALQUER').expect(400);

    const p1 = (await tec.get('/api/v1/portal/eventos?zona=Z02&limite=3').expect(200)).body as PaginaEventos;
    expect(p1.itens).toHaveLength(3);
    const p2 = (await tec.get(`/api/v1/portal/eventos?zona=Z02&limite=3&cursor=${p1.proximoCursor}`).expect(200)).body as PaginaEventos;
    expect(p2.itens).toHaveLength(3);
    expect(p2.proximoCursor).toBeNull();
    const todos = [...p1.itens, ...p2.itens].map((e) => e.capturedAt);
    expect(todos).toEqual([...todos].sort().reverse());
    expect(new Set([...p1.itens, ...p2.itens].map((e) => e.eventId)).size).toBe(6);
  });

  it('detalhe traz a cadeia do evento e marca a origem simulada', async () => {
    const origem = await criarEvento();
    const fim = await criarEvento({ eventType: 'EVENT_RESOLVED', relatedEventId: origem });
    const tec = await entrar('TECNICO');
    const d = (await tec.get(`/api/v1/portal/eventos/${origem}`).expect(200)).body;
    expect(d.relacionados.map((e: EventoResumo) => e.eventId)).toEqual([fim]);
    expect(d).toMatchObject({ simulado: true, zone: { id: 'Z02', name: 'Bancada de montagem', version: 1 }, position: { x: 1.5, z: 4.25 } });
    await tec.get('/api/v1/portal/eventos/nao-e-uuid').expect(404);
    await tec.get(`/api/v1/portal/eventos/${randomUUID()}`).expect(404);
  });

  it('marcar e desfazer detecção incorreta, com auditoria', async () => {
    const id = await criarEvento();
    const tec = await entrar('TECNICO');
    await tec.put(`/api/v1/portal/eventos/${id}/revisao`).set('Origin', ORIGEM).send({ reason: 'SIMILAR_CLOTHING', note: 'colete laranja de outra equipe' }).expect(204);
    const d = (await tec.get(`/api/v1/portal/eventos/${id}`).expect(200)).body;
    expect(d.review).toMatchObject({ reason: 'SIMILAR_CLOTHING', note: 'colete laranja de outra equipe', reviewedBy: 'Técnico de segurança do trabalho (demo)' });
    await tec.put(`/api/v1/portal/eventos/${id}/revisao`).set('Origin', ORIGEM).send({ reason: 'MOTIVO' }).expect(400);
    await tec.delete(`/api/v1/portal/eventos/${id}/revisao`).set('Origin', ORIGEM).expect(204);
    expect(await banco.eventReview.count()).toBe(0);
    expect((await acoes('EVENT_REVIEW')).length + (await acoes('EVENT_REVIEW_REMOVE')).length).toBe(2);
  });
});

describe('incidentes e ações corretivas', () => {
  it('técnico trata um evento de ponta a ponta', async () => {
    const e1 = await criarEvento({ capturedAt: new Date(Date.now() - 120_000) });
    const e2 = await criarEvento({ eventType: 'ZONE_INTRUSION', zoneId: 'Z03' });
    const tec = await entrar('TECNICO');
    const responsavel = (await banco.user.findFirstOrThrow({ where: { role: 'TECNICO_SST' } })).id;
    const prazo = new Date(Date.now() + 86_400_000).toISOString();

    const { body: { id } } = await tec.post('/api/v1/portal/incidentes').set('Origin', ORIGEM)
      .send({ title: 'Capacete ausente na bancada', eventIds: [e2, e1], assignedToId: responsavel, dueAt: prazo }).expect(201);
    // Evento já vinculado não entra em outro incidente.
    await tec.post('/api/v1/portal/incidentes').set('Origin', ORIGEM).send({ title: 'Duplicado', eventIds: [e1] }).expect(409);

    let d = (await tec.get(`/api/v1/portal/incidentes/${id}`).expect(200)).body as IncidenteDetalhe;
    expect(d).toMatchObject({ status: 'IN_PROGRESS', severity: 'HIGH', firstEventId: e1, eventos: 2, assignedTo: { id: responsavel }, atrasado: false });

    const { body: acao } = await tec.post(`/api/v1/portal/incidentes/${id}/acoes`).set('Origin', ORIGEM)
      .send({ kind: 'GUIDANCE', description: 'Orientar a equipe da bancada sobre o uso do capacete', ownerId: responsavel }).expect(201);
    await tec.patch(`/api/v1/portal/incidentes/${id}`).set('Origin', ORIGEM).send({ status: 'CLOSED' }).expect(409, { error: 'ACTIONS_PENDING' });
    await tec.patch(`/api/v1/portal/acoes/${acao.id}`).set('Origin', ORIGEM).send({ status: 'DONE' }).expect(204);
    await tec.patch(`/api/v1/portal/incidentes/${id}`).set('Origin', ORIGEM).send({ status: 'CLOSED' }).expect(204);

    d = (await tec.get(`/api/v1/portal/incidentes/${id}`).expect(200)).body as IncidenteDetalhe;
    expect(d.status).toBe('CLOSED');
    expect(d.closedAt).not.toBeNull();
    expect(d.acoesLista).toMatchObject([{ status: 'DONE', owner: { id: responsavel } }]);
    expect(d.acoesLista[0]!.completedAt).not.toBeNull();
    expect(d.historico.map((h) => h.action)).toEqual(['INCIDENT_CREATE', 'ACTION_CREATE', 'ACTION_UPDATE', 'INCIDENT_UPDATE']);
    // Encerrado: não recebe ação nova.
    await tec.post(`/api/v1/portal/incidentes/${id}/acoes`).set('Origin', ORIGEM).send({ kind: 'OTHER', description: 'Mais uma', ownerId: responsavel }).expect(409);

    const lista = (await tec.get('/api/v1/portal/incidentes?status=CLOSED').expect(200)).body;
    expect(lista).toMatchObject([{ id, acoes: { total: 1, pendentes: 0 }, zona: { id: 'Z02' } }]);
  });

  it('prazo vencido aparece como atrasado; responsável inexistente é recusado', async () => {
    const e = await criarEvento();
    const tec = await entrar('TECNICO');
    await tec.post('/api/v1/portal/incidentes').set('Origin', ORIGEM).send({ title: 'Teste', eventIds: [e], assignedToId: randomUUID() }).expect(422);
    await tec.post('/api/v1/portal/incidentes').set('Origin', ORIGEM).send({ title: 'Teste', eventIds: [randomUUID()] }).expect(422);
    const { body: { id } } = await tec.post('/api/v1/portal/incidentes').set('Origin', ORIGEM)
      .send({ title: 'Teste', eventIds: [e], dueAt: new Date(Date.now() - 1000).toISOString() }).expect(201);
    const lista = (await tec.get('/api/v1/portal/incidentes').expect(200)).body;
    expect(lista).toMatchObject([{ id, status: 'OPEN', atrasado: true }]);
  });
});

describe('indicadores', () => {
  it('TC = conformes / (amostras − indeterminadas); horas observadas contam cada janela uma vez', async () => {
    const janela = new Date(Date.now() - 30 * 60_000);
    await banco.observationAggregate.createMany({
      data: [
        { deviceId: DISPOSITIVO, zoneId: 'Z02', zoneVersion: 1, periodStart: janela, periodSeconds: 60, totalSamples: 100, compliantSamples: 70, unknownSamples: 20 },
        { deviceId: DISPOSITIVO, zoneId: 'Z01', zoneVersion: 1, periodStart: janela, periodSeconds: 60, totalSamples: 50, compliantSamples: 40, unknownSamples: 0 },
      ],
    });
    await criarEvento();
    await criarEvento();
    await criarEvento({ eventType: 'INDETERMINATE', helmet: 'UNKNOWN' });
    await criarEvento({ eventType: 'EVENT_RESOLVED' });
    const ind = (await (await entrar('OPERADOR')).get('/api/v1/portal/indicadores').expect(200)).body as Indicadores;

    expect(ind.conformidade).toMatchObject({ amostras: 150, conformes: 110, indeterminadas: 20 });
    expect(ind.conformidade.tc).toBeCloseTo(110 / 130);
    expect(ind.conformidade.taxaIndeterminacao).toBeCloseTo(20 / 150);
    expect(ind.conformidade.porZona.find((z) => z.zoneId === 'Z02')).toMatchObject({ ocorrencias: 2 });
    expect(ind.conformidade.porZona.find((z) => z.zoneId === 'Z02')!.tc).toBeCloseTo(70 / 80);
    expect(ind.conformidade.porZona.find((z) => z.zoneId === 'Z03')!.tc).toBeNull();
    // Nem EVENT_RESOLVED nem INDETERMINATE são ocorrência (D-77).
    expect(ind.ocorrencias).toBe(2);
    expect(ind.distribuicao.find((d) => d.tipo === 'PPE_MISSING')).toMatchObject({ n: 2 });
    expect(ind.horasObservadas).toBeCloseTo(60 / 3600);
    expect(ind.ocorrenciasPorHora).toBeCloseTo(2 / (60 / 3600));
    expect(ind.simulado).toBe(true);
    expect(ind.granularidade).toBe('hora');
  });

  it('sem amostras, a TC é indefinida (não zero); período inválido é 400', async () => {
    const op = await entrar('OPERADOR');
    const ind = (await op.get('/api/v1/portal/indicadores').expect(200)).body as Indicadores;
    expect(ind.conformidade.tc).toBeNull();
    expect(ind.ocorrenciasPorHora).toBeNull();
    expect(ind.simulado).toBe(false);
    await op.get('/api/v1/portal/indicadores?de=2026-12-02T00:00:00Z&ate=2026-12-01T00:00:00Z').expect(400);
  });
});

describe('relatórios', () => {
  it('CSV para Excel em pt-BR, com fórmula neutralizada e exportação auditada', async () => {
    await criarEvento();
    await banco.zone.update({ where: { id: 'Z02' }, data: { name: '=HYPERLINK("x")' } });
    const tec = await entrar('TECNICO');
    const r = await tec.get('/api/v1/portal/relatorios/eventos.csv?zona=Z02').buffer(true).parse((res, cb) => {
      let s = '';
      res.on('data', (c: Buffer) => (s += c.toString('utf8')));
      res.on('end', () => cb(null, s));
    }).expect(200);
    expect(r.headers['content-type']).toMatch(/text\/csv/);
    const linhas = (r.body as string).split('\r\n');
    expect(linhas[0]!.startsWith('\uFEFFevento_id;tipo;')).toBe(true);
    expect(linhas[1]).toContain(';EPI faltando;');
    expect(linhas[1]).toContain(';1,50;4,25;');
    expect(linhas[1]).toContain(';"\'=HYPERLINK(""x"")";');
    expect(await acoes('REPORT_EXPORT')).toMatchObject([{ entityId: 'eventos.csv', metadata: { linhas: 1 } }]);
  });
  it('registro sem posição sai escrito no CSV e nulo no detalhe, nunca como 0,00', async () => {
    const id = await criarEvento({ eventType: 'EVENT_RESOLVED' });
    await banco.detectionEvent.update({ where: { eventId: id }, data: { xMeters: null, zMeters: null } });
    const tec = await entrar('TECNICO');
    const { text } = await tec.get('/api/v1/portal/relatorios/eventos.csv').expect(200);
    expect(text.split('\r\n')[1]).toContain(';sem posição;sem posição;');
    expect((await tec.get(`/api/v1/portal/eventos/${id}`).expect(200)).body.position).toBeNull();
  });

  it('PDF do período gerado no servidor', async () => {
    await criarEvento();
    const tec = await entrar('TECNICO');
    const r = await tec.get('/api/v1/portal/relatorios/periodo.pdf').buffer(true).parse((res, cb) => {
      const partes: Buffer[] = [];
      res.on('data', (c: Buffer) => partes.push(c));
      res.on('end', () => cb(null, Buffer.concat(partes)));
    }).expect(200);
    expect(r.headers['content-type']).toBe('application/pdf');
    expect((r.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    expect((r.body as Buffer).length).toBeGreaterThan(5000);
    expect(await acoes('REPORT_EXPORT')).toMatchObject([{ entityId: 'periodo.pdf' }]);
  });

  it('PDF com os números da Análise, as palavras novas, a TC com a definição e a origem dos dados', async () => {
    // Quarta-feira, 9/12/2026, um dia útil inteiro: 40 s em risco por minuto na primeira hora.
    const inicio = Date.parse('2026-12-09T06:00:00-03:00');
    await banco.observationAggregate.createMany({
      data: Array.from({ length: 12 * 60 }, (_, i) => {
        const r = i < 60 ? 40 : 0;
        return {
          deviceId: DISPOSITIVO, zoneId: 'Z02', zoneVersion: 1, periodStart: new Date(inicio + i * 60_000), periodSeconds: 60, totalSamples: 60, compliantSamples: 60 - r, unknownSamples: 0,
          presenceSamples: 60, unverifiedSamples: 0, riskSamples: r, withoutHelmet: r, withoutVest: 0, withoutBoth: 0, fullPpeInRiskZone: 0, unverifiedInRiskZone: 0,
        };
      }),
    });
    const evento = await criarEvento({ capturedAt: new Date(inicio) });
    const tec = await entrar('TECNICO');
    await tec.post('/api/v1/portal/incidentes').set('Origin', ORIGEM).send({ title: 'Título escrito pela pessoa', eventIds: [evento] }).expect(201);
    await banco.incident.updateMany({ data: { openedAt: new Date(inicio + 3_600_000) } });
    const [de, ate] = [new Date('2026-12-09T03:00:00Z'), new Date('2026-12-10T03:00:00Z')];

    const escrito = vi.spyOn(PDFDocument.prototype, 'text');
    const textoDoPdf = async () => {
      escrito.mockClear();
      await tec.get(`/api/v1/portal/relatorios/periodo.pdf?de=${de.toISOString()}&ate=${ate.toISOString()}`).buffer(true).parse((res, cb) => { res.on('data', () => undefined); res.on('end', () => cb(null, null)); }).expect(200);
      return escrito.mock.calls.map((c) => String(c[0])).join('\n');
    };
    const pdf = await textoDoPdf();
    const a = await calcularAnalise(banco, FiltroAnalise.parse({}), true, ate, { de, ate, dias: 1 });
    expect(a.total).toBe(2400);
    for (const parte of [
      tempo(a.total!), 'Bancada de montagem', '6h às 8h', 'Minutos em risco por dia útil', 'Dia da semana e hora, minutos', 'EPI faltando', 'Sem capacete',
      'Taxa de conformidade (TC)', '94,4%', 'TC = tempo com todo o EPI exigido ÷ tempo em que deu para ver.', 'Tratativas abertas no período', 'Título escrito pela pessoa', 'Dados simulados.',
    ]) expect(pdf).toContain(parte);
    expect(pdf).not.toMatch(/\b(incidentes?|eventos?|amostras?|indetermina\w*|outbox|SST|Z0\d)\b|não foi possível verificar|não detectado|evita/i);
    expect(pdf).not.toContain('montados');

    await banco.site.updateMany({ data: { staged: true } });
    const montado = await textoDoPdf();
    expect(montado).toContain('Dados simulados.');
    expect(montado).toContain('Dados montados para demonstração.');
    expect(montado).toMatch(/Contém dados simulados e dados montados/);
    escrito.mockRestore();
  });

  it('registros antigos da auditoria saem como foram gravados, e nada no portal altera ou apaga', async () => {
    const { id: userId } = await banco.user.findFirstOrThrow({ where: { role: 'TECNICO_SST' } });
    await banco.auditLog.createMany({
      data: [
        { userId, action: 'INCIDENT_CREATE', entity: 'Incident', entityId: randomUUID(), metadata: { eventos: 2, severity: 'HIGH' }, createdAt: new Date('2026-12-21T12:00:00Z') },
        { userId, action: 'EVENT_REVIEW', entity: 'DetectionEvent', entityId: randomUUID(), metadata: { reason: 'OCCLUSION' }, createdAt: new Date('2026-12-21T12:05:00Z') },
        // Código que esta versão não conhece: continua na lista, sem tradução.
        { userId, action: 'CODIGO_DE_OUTRA_VERSAO', entity: 'Coisa', entityId: 'x1', createdAt: new Date('2026-12-21T12:10:00Z') },
      ],
    });
    const antigos = () => banco.auditLog.findMany({ where: { createdAt: { lt: new Date('2026-12-22T00:00:00Z') } }, orderBy: { id: 'asc' } });
    const antes = await antigos();
    const admin = await entrar('ADMIN');
    const lida = (await admin.get('/api/v1/portal/auditoria').expect(200)).body as PaginaAuditoria;
    for (const r of antes) expect(lida.itens.find((i) => i.id === String(r.id))).toMatchObject({ action: r.action, entity: r.entity, entityId: r.entityId, metadata: r.metadata });
    for (const metodo of ['put', 'patch', 'delete'] as const) await admin[metodo](`/api/v1/portal/auditoria/${antes[0]!.id}`).set('Origin', ORIGEM).send({}).expect(404);
    expect(await antigos()).toEqual(antes);
  });
});

describe('tempo real', () => {
  it('evento aceito pela borda chega ao portal por SSE, sem evidência', async () => {
    const barramento = new Barramento();
    const appSse = criarAppTeste({ origens: [ORIGEM], barramento });
    const servidor = appSse.listen(0, '127.0.0.1');
    await new Promise((ok) => servidor.once('listening', ok));
    const porta = (servidor.address() as AddressInfo).port;
    try {
      const login = await request(appSse).post('/api/v1/auth/login').set('Origin', ORIGEM).send(credencial('OPERADOR')).expect(200);
      const cookie = String(login.headers['set-cookie']).split(';')[0]!;
      const recebido = new Promise<string>((ok, falha) => {
        const req = http.get({ host: '127.0.0.1', port: porta, path: '/api/v1/portal/tempo-real', headers: { cookie } }, (res) => {
          expect(res.headers['content-type']).toMatch(/text\/event-stream/);
          let acumulado = '';
          res.on('data', (c: Buffer) => {
            acumulado += c.toString();
            if (acumulado.includes('event: evento')) {
              req.destroy();
              ok(acumulado);
            }
          });
        });
        req.on('error', (e) => (e.message.includes('aborted') || (e as NodeJS.ErrnoException).code === 'ECONNRESET' ? null : falha(e)));
        // Dá tempo para a assinatura existir antes do envio.
        setTimeout(async () => {
          const eventId = randomUUID();
          await request(appSse).post('/api/v1/edge/events/batch').set('Authorization', `Bearer ${exigir('SEED_DEVICE_TOKEN')}`).send({
            deviceId: DISPOSITIVO, batchId: randomUUID(), events: [{
              eventId, eventType: 'PPE_MISSING', capturedAt: new Date().toISOString(), zoneId: 'Z02', zoneVersion: 1, homographyVersion: 1,
              modelVersion: 'm1', position: { x: 1, z: 4 }, ppe: { helmet: 'NOT_DETECTED', vest: 'PRESENT' },
              confidence: { person: 0.9, helmet: null, vest: 0.8 }, evidenceSha256: 'b'.repeat(64),
            }],
          }).expect(200);
        }, 150);
      });
      const fluxo = await recebido;
      expect(fluxo).toContain('"zone":{"id":"Z02"');
      expect(fluxo).not.toContain('b'.repeat(64));
    } finally {
      servidor.closeAllConnections();
      await new Promise((ok) => servidor.close(ok));
    }
  });
});

describe('dispositivos', () => {
  it('todos os papéis veem a saúde da placa', async () => {
    const d = (await (await entrar('OPERADOR')).get('/api/v1/portal/dispositivos').expect(200)).body;
    expect(d).toMatchObject([{ id: DISPOSITIVO, simulado: true }]);
  });
});

describe('planta', () => {
  it('devolve o piso calibrado e as zonas com polígono em metros', async () => {
    const p = (await (await entrar('OPERADOR')).get('/api/v1/portal/planta').expect(200)).body;
    expect(p.piso).toEqual({ widthM: 6, lengthM: 8 });
    expect(p.zonas.map((z: { id: string }) => z.id)).toEqual(['Z01', 'Z02', 'Z03']);
    expect(p.zonas[2]).toMatchObject({ restricted: true, severity: 'HIGH' });
    expect(p.zonas[0].polygonXZ.length).toBeGreaterThanOrEqual(3);
    expect(p.calibracao).toMatchObject({ imagem: { w: 640, h: 480 } });
    expect([p.calibracao.pontosImagem.length, p.calibracao.pontosPiso.length]).toEqual([4, 4]);
  });
});

describe('seed', () => {
  it('troca o nome antigo do técnico de demonstração, com a sigla SST, e não mexe em nome editado', async () => {
    const email = exigir('SEED_TECNICO_EMAIL');
    await banco.user.update({ where: { email }, data: { name: 'Técnico SST (demo)' } });
    await semear(banco);
    expect((await banco.user.findUniqueOrThrow({ where: { email } })).name).toBe('Técnico de segurança do trabalho (demo)');
    await banco.user.update({ where: { email }, data: { name: 'Ana, técnica' } });
    await semear(banco);
    expect((await banco.user.findUniqueOrThrow({ where: { email } })).name).toBe('Ana, técnica');
  });
});
