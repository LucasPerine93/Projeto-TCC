import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Writable } from 'node:stream';
import { CAMPO_ARMADILHA, type InteressadoDetalhe, type InteressadoResumo } from '@sst/contracts';
import { pino } from 'pino';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { exigir } from '../src/ambiente.ts';
import { apagarInteressadosVencidos, limiteInteresseDoAmbiente } from '../src/interesse/rotas.ts';
import { inicioMensagem } from '../src/portal/interessados.ts';
import { problemasDeProducao, VALORES_DE_EXEMPLO } from '../src/producao.ts';
import { banco, bancoLimpo, criarAppTeste } from './auxiliar.ts';

const ORIGEM = 'http://localhost:5173';
type Papel = 'ADMIN' | 'TECNICO' | 'OPERADOR';
const credencial = (papel: Papel) => ({ email: exigir(`SEED_${papel}_EMAIL`), senha: exigir(`SEED_${papel}_PASSWORD`) });
const CONTATO = {
  nome: 'Maria Souza', email: 'Maria@Exemplo.com', empresa: 'Escola Técnica Exemplo',
  mensagem: 'Trabalho com segurança do trabalho e gostaria de ver uma demonstração do Confere.', autorizacao: true,
};

let app: ReturnType<typeof criarAppTeste>;
beforeEach(async () => {
  await bancoLimpo();
  app = criarAppTeste({ origens: [ORIGEM] });
});

const enviar = (corpo: object, alvo = app) => request(alvo).post('/api/v1/interesse').set('Origin', ORIGEM).send(corpo);
async function entrar(papel: Papel) {
  const agente = request.agent(app);
  await agente.post('/api/v1/auth/login').set('Origin', ORIGEM).send(credencial(papel)).expect(200);
  return agente;
}
async function umContato() {
  await enviar(CONTATO).expect(201);
  return (await banco.interessado.findFirstOrThrow()).id;
}

describe('formulário de interesse (público)', () => {
  it('grava o contato sem sessão, com e-mail normalizado, data e versão do aviso, e sem IP', async () => {
    const r = await enviar(CONTATO).expect(201);
    expect(r.body).toEqual({ status: 'RECEBIDO' });
    const [c, ...resto] = await banco.interessado.findMany();
    expect(resto).toHaveLength(0);
    expect(c).toMatchObject({ name: 'Maria Souza', email: 'maria@exemplo.com', organization: 'Escola Técnica Exemplo', status: 'NOVO', answeredAt: null });
    expect(c!.consentAt).toBeInstanceOf(Date);
    expect(c!.noticeVersion).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // Nenhuma coluna guarda IP: confere o registro inteiro.
    expect(JSON.stringify(c)).not.toMatch(/127\.0\.0\.1|::1|::ffff/);
    expect(Object.keys(c!).sort()).toEqual(['answeredAt', 'consentAt', 'createdAt', 'email', 'id', 'message', 'name', 'noticeVersion', 'organization', 'status']);
  });

  it('empresa é opcional; vazia vira nula', async () => {
    await enviar({ ...CONTATO, empresa: '   ' }).expect(201);
    expect((await banco.interessado.findFirstOrThrow()).organization).toBeNull();
  });

  it('recusa campos inválidos com o caminho de cada problema e não grava nada', async () => {
    const casos: [object, string][] = [
      [{ ...CONTATO, nome: '  ' }, 'nome'],
      [{ ...CONTATO, email: 'nao-e-email' }, 'email'],
      [{ ...CONTATO, mensagem: '' }, 'mensagem'],
      [{ ...CONTATO, mensagem: 'a'.repeat(2001) }, 'mensagem'],
      [{ ...CONTATO, nome: 'a'.repeat(121) }, 'nome'],
      [{ ...CONTATO, empresa: 'a'.repeat(161) }, 'empresa'],
    ];
    for (const [corpo, campo] of casos) {
      const r = await enviar(corpo).expect(400);
      expect(r.body.error).toBe('SCHEMA_INVALID');
      expect(r.body.detail.map((d: { path: string }) => d.path)).toContain(campo);
    }
    expect(await banco.interessado.count()).toBe(0);
  });

  it('exige a caixa de autorização marcada', async () => {
    for (const autorizacao of [false, undefined, 'true']) {
      const r = await enviar({ ...CONTATO, autorizacao }).expect(400);
      expect(r.body.detail.map((d: { path: string }) => d.path)).toContain('autorizacao');
    }
    expect(await banco.interessado.count()).toBe(0);
  });

  it('aceita mensagem de 2.000 caracteres e recusa corpo acima de 8 kB', async () => {
    await enviar({ ...CONTATO, mensagem: 'a'.repeat(2000) }).expect(201);
    await enviar({ ...CONTATO, mensagem: 'a'.repeat(9000) }).expect(413);
    expect(await banco.interessado.count()).toBe(1);
  });

  it('campo-armadilha preenchido responde como sucesso, não grava e loga só a contagem', async () => {
    const linhas: string[] = [];
    const destino = new Writable({ write(pedaco, _c, feito) { linhas.push(String(pedaco)); feito(); } });
    const comLog = criarAppTeste({ origens: [ORIGEM], log: pino({ level: 'info' }, destino) });
    for (let i = 0; i < 2; i++) {
      const r = await request(comLog).post('/api/v1/interesse').set('Origin', ORIGEM).set('User-Agent', 'RoboTeste/1.0')
        .send({ ...CONTATO, [CAMPO_ARMADILHA]: 'http://spam.example' }).expect(201);
      expect(r.body).toEqual({ status: 'RECEBIDO' });
    }
    expect(await banco.interessado.count()).toBe(0);
    const barrados = linhas.map((l) => JSON.parse(l)).filter((l) => 'interesseBarrados' in l);
    expect(barrados.map((l) => l.interesseBarrados)).toEqual([1, 2]);
    for (const l of barrados) {
      expect(Object.keys(l).sort()).toEqual(['hostname', 'interesseBarrados', 'level', 'msg', 'pid', 'time']);
      expect(JSON.stringify(l)).not.toMatch(/Maria|exemplo|spam|RoboTeste|127\.0\.0\.1/);
    }
  });

  it('o campo-armadilha não tem nome que o navegador reconheça', () => {
    expect(CAMPO_ARMADILHA).not.toMatch(/site|url|web|name|nome|mail|phone|tel|address|endereco|company|empresa|org/i);
  });

  it('recusa origem de outro site', async () => {
    const r = await request(app).post('/api/v1/interesse').set('Origin', 'https://outro.example').send(CONTATO).expect(403);
    expect(r.body.error).toBe('ORIGIN_REJECTED');
    expect(await banco.interessado.count()).toBe(0);
  });

  it('limita os envios por IP na janela de 1 hora, contando também os recusados', async () => {
    const limitado = criarAppTeste({ origens: [ORIGEM], limiteInteresse: 3 });
    await enviar(CONTATO, limitado).expect(201);
    await enviar({ ...CONTATO, email: 'x' }, limitado).expect(400);
    await enviar(CONTATO, limitado).expect(201);
    const r = await enviar(CONTATO, limitado).expect(429);
    expect(r.body.error).toBe('RATE_LIMITED');
    expect(await banco.interessado.count()).toBe(2);
  });

  it('o limite padrão é 30 por hora e vem de INTERESSE_LIMITE_HORA', () => {
    expect(limiteInteresseDoAmbiente(undefined)).toBe(30);
    expect(limiteInteresseDoAmbiente('45')).toBe(45);
    expect(limiteInteresseDoAmbiente('0')).toBe(30);
    expect(limiteInteresseDoAmbiente('abc')).toBe(30);
  });

  it('o log de acesso não leva o IP do visitante nem o conteúdo do contato', async () => {
    const linhas: string[] = [];
    const destino = new Writable({ write(pedaco, _c, feito) { linhas.push(String(pedaco)); feito(); } });
    const comLog = criarAppTeste({ origens: [ORIGEM], log: pino({ level: 'info' }, destino) });
    await request(comLog).post('/api/v1/interesse').set('Origin', ORIGEM).set('X-Forwarded-For', '203.0.113.9').send(CONTATO).expect(201);
    const log = linhas.join('\n');
    expect(log).toMatch(/\/api\/v1\/interesse/);
    // "host" é o endereço do próprio servidor no teste, não o do visitante.
    expect(log).not.toMatch(/remoteAddress|remotePort|x-forwarded-for|203\.0\.113\.9/);
    expect(log).not.toContain('Maria');
  });
});

describe('painel Interessados (portal)', () => {
  it('anônimo recebe 401; técnico e operador recebem 403 em todas as rotas', async () => {
    const id = await umContato();
    await request(app).get('/api/v1/portal/interessados').expect(401);
    await request(app).get(`/api/v1/portal/interessados/${id}`).expect(401);
    for (const papel of ['TECNICO', 'OPERADOR'] as const) {
      const agente = await entrar(papel);
      await agente.get('/api/v1/portal/interessados').expect(403);
      await agente.get(`/api/v1/portal/interessados/${id}`).expect(403);
      await agente.patch(`/api/v1/portal/interessados/${id}`).set('Origin', ORIGEM).send({ status: 'RESPONDIDO' }).expect(403);
      await agente.delete(`/api/v1/portal/interessados/${id}`).set('Origin', ORIGEM).expect(403);
    }
    expect(await banco.interessado.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: 'NOVO' });
    expect(await banco.auditLog.count({ where: { action: { startsWith: 'INTEREST_' } } })).toBe(0);
  });

  it('admin lista do mais recente para o mais antigo, com começo da mensagem e status', async () => {
    await enviar({ ...CONTATO, nome: 'Primeiro' }).expect(201);
    await enviar({ ...CONTATO, nome: 'Segundo', empresa: undefined, mensagem: 'b '.repeat(200) }).expect(201);
    const admin = await entrar('ADMIN');
    const lista: InteressadoResumo[] = (await admin.get('/api/v1/portal/interessados').expect(200)).body;
    expect(lista.map((i) => i.nome)).toEqual(['Segundo', 'Primeiro']);
    expect(lista[0]).toMatchObject({ empresa: null, status: 'NOVO' });
    expect(lista[0]!.inicio.length).toBeLessThanOrEqual(91);
    expect(lista[0]!.inicio.endsWith('…')).toBe(true);
    expect(lista[0]).not.toHaveProperty('email');
    expect(lista[0]).not.toHaveProperty('mensagem');
  });

  it('admin abre o detalhe, marca como respondido e volta para novo', async () => {
    const id = await umContato();
    const admin = await entrar('ADMIN');
    const d: InteressadoDetalhe = (await admin.get(`/api/v1/portal/interessados/${id}`).expect(200)).body;
    expect(d).toMatchObject({ id, nome: 'Maria Souza', email: 'maria@exemplo.com', mensagem: CONTATO.mensagem, status: 'NOVO', respondidoEm: null });

    await admin.patch(`/api/v1/portal/interessados/${id}`).set('Origin', ORIGEM).send({ status: 'RESPONDIDO' }).expect(204);
    let c = await banco.interessado.findUniqueOrThrow({ where: { id } });
    expect(c.status).toBe('RESPONDIDO');
    expect(c.answeredAt).toBeInstanceOf(Date);

    await admin.patch(`/api/v1/portal/interessados/${id}`).set('Origin', ORIGEM).send({ status: 'NOVO' }).expect(204);
    c = await banco.interessado.findUniqueOrThrow({ where: { id } });
    expect(c).toMatchObject({ status: 'NOVO', answeredAt: null });

    await admin.patch(`/api/v1/portal/interessados/${id}`).set('Origin', ORIGEM).send({ status: 'APAGADO' }).expect(400);
    await admin.patch(`/api/v1/portal/interessados/${id}`).send({ status: 'RESPONDIDO' }).expect(403);
  });

  it('admin apaga de vez; o contato some e um segundo pedido dá 404', async () => {
    const id = await umContato();
    const admin = await entrar('ADMIN');
    await admin.delete(`/api/v1/portal/interessados/${id}`).expect(403); // sem Origin
    await admin.delete(`/api/v1/portal/interessados/${id}`).set('Origin', ORIGEM).expect(204);
    expect(await banco.interessado.count()).toBe(0);
    await admin.delete(`/api/v1/portal/interessados/${id}`).set('Origin', ORIGEM).expect(404);
    await admin.get(`/api/v1/portal/interessados/${id}`).expect(404);
    await admin.get('/api/v1/portal/interessados/nao-e-uuid').expect(404);
  });

  it('a auditoria registra listar, abrir, alterar e apagar só com o id, sem dado pessoal', async () => {
    const id = await umContato();
    const admin = await entrar('ADMIN');
    await admin.get('/api/v1/portal/interessados').expect(200);
    await admin.get(`/api/v1/portal/interessados/${id}`).expect(200);
    await admin.patch(`/api/v1/portal/interessados/${id}`).set('Origin', ORIGEM).send({ status: 'RESPONDIDO' }).expect(204);
    await admin.delete(`/api/v1/portal/interessados/${id}`).set('Origin', ORIGEM).expect(204);

    const registros = await banco.auditLog.findMany({ where: { action: { startsWith: 'INTEREST_' } }, orderBy: { id: 'asc' } });
    expect(registros.map((r) => r.action)).toEqual(['INTEREST_LIST', 'INTEREST_VIEW', 'INTEREST_UPDATE', 'INTEREST_DELETE']);
    expect(registros.every((r) => r.entity === 'Interessado' && r.userId)).toBe(true);
    expect(registros.slice(1).every((r) => r.entityId === id)).toBe(true);
    const texto = JSON.stringify(registros, (_k, v) => (typeof v === 'bigint' ? String(v) : v));
    for (const pessoal of ['Maria', 'exemplo.com', 'Escola Técnica', 'demonstração']) expect(texto).not.toContain(pessoal);
  });
});

describe('retenção dos contatos', () => {
  it('apaga só os contatos com mais de 12 meses', async () => {
    const agora = new Date('2027-06-15T12:00:00Z');
    const base = { name: 'n', email: 'e@x.com', message: 'm', consentAt: agora, noticeVersion: 'v' };
    await banco.interessado.createMany({
      data: [
        { ...base, name: 'velho', createdAt: new Date('2026-06-14T12:00:00Z') },
        { ...base, name: 'quase', createdAt: new Date('2026-06-16T12:00:00Z') },
        { ...base, name: 'novo', createdAt: new Date('2027-06-01T12:00:00Z') },
      ],
    });
    expect(await apagarInteressadosVencidos(banco, agora)).toBe(1);
    expect((await banco.interessado.findMany({ orderBy: { createdAt: 'asc' } })).map((c) => c.name)).toEqual(['quase', 'novo']);
  });
});

describe('trava de produção', () => {
  const PROD_OK = {
    NODE_ENV: 'production', WEB_ORIGIN: 'https://confere.escola.example',
    DATABASE_URL: 'postgresql://sst:Outra-senha-forte@127.0.0.1:5432/sst_edge', POSTGRES_PASSWORD: 'Outra-senha-forte',
    SEED_ADMIN_PASSWORD: 'a1', SEED_TECNICO_PASSWORD: 'a2', SEED_OPERADOR_PASSWORD: 'a3', SEED_DEVICE_TOKEN: 'a4',
  };

  it('fora de produção não reclama de nada', () => {
    expect(problemasDeProducao({ NODE_ENV: 'development', ...VALORES_DE_EXEMPLO })).toEqual([]);
    expect(problemasDeProducao({ NODE_ENV: 'test' })).toEqual([]);
  });

  it('em produção, aceita valores próprios', () => {
    expect(problemasDeProducao(PROD_OK)).toEqual([]);
  });

  it('em produção, recusa cada senha ou token de exemplo e diz qual é', () => {
    for (const [nome, valor] of Object.entries(VALORES_DE_EXEMPLO)) {
      const p = problemasDeProducao({ ...PROD_OK, [nome]: valor });
      expect(p.some((m) => m.includes(nome))).toBe(true);
    }
    expect(problemasDeProducao({ ...PROD_OK, DATABASE_URL: 'postgresql://sst:dev-sst-edge@db:5432/x' })).toEqual(['DATABASE_URL usa a senha de exemplo do banco.']);
  });

  it('em produção, recusa WEB_ORIGIN ausente ou em localhost', () => {
    const { WEB_ORIGIN: _w, ...semOrigem } = PROD_OK;
    expect(problemasDeProducao(semOrigem)[0]).toMatch(/WEB_ORIGIN não foi definida/);
    for (const origem of ['http://localhost:5173', 'http://127.0.0.1:4000']) {
      expect(problemasDeProducao({ ...PROD_OK, WEB_ORIGIN: origem })[0]).toMatch(/localhost/);
    }
  });

  it('os valores de exemplo da trava são os mesmos do .env.example', () => {
    const exemplo = Object.fromEntries(
      readFileSync(path.resolve(import.meta.dirname, '../../../.env.example'), 'utf8')
        .split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
    );
    for (const [nome, valor] of Object.entries(VALORES_DE_EXEMPLO)) expect(exemplo[nome], nome).toBe(valor);
    expect(new URL(exemplo.DATABASE_URL!).password).toBe(VALORES_DE_EXEMPLO.POSTGRES_PASSWORD);
  });

  it('o começo da mensagem corta em palavra inteira', () => {
    expect(inicioMensagem('curta')).toBe('curta');
    const longa = 'palavra '.repeat(30);
    const r = inicioMensagem(longa);
    expect(r.endsWith('palavra…')).toBe(true);
    expect(r.length).toBeLessThanOrEqual(91);
  });
});
