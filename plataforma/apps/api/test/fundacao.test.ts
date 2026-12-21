import { pino } from 'pino';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { semear } from '../prisma/seed.ts';
import { exigir } from '../src/ambiente.ts';
import { criarApp } from '../src/app.ts';
import { criarBanco } from '../src/banco.ts';
import { conferirSenha, hashToken } from '../src/cripto.ts';

const banco = criarBanco(exigir('TEST_DATABASE_URL'));
const app = criarApp({ banco, log: pino({ level: 'silent' }) });

beforeAll(async () => {
  await banco.$executeRaw`TRUNCATE "Site", "User", "EpiType" CASCADE`;
  await semear(banco);
});
afterAll(() => banco.$disconnect());

describe('seed', () => {
  it('cria um site, uma área, três zonas com regras e um usuário por papel', async () => {
    expect([await banco.site.count(), await banco.area.count(), await banco.zone.count()]).toEqual([1, 1, 3]);
    expect(await banco.zoneEpiRule.count()).toBe(5);
    const papeis = (await banco.user.findMany()).map((u) => u.role).sort();
    expect(papeis).toEqual(['ADMIN', 'OPERADOR', 'TECNICO_SST']);
  });

  it('guarda senha e token só como hash', async () => {
    const admin = await banco.user.findUniqueOrThrow({ where: { email: exigir('SEED_ADMIN_EMAIL') } });
    expect(admin.passwordHash).toMatch(/^\$argon2id\$/);
    expect(await conferirSenha(admin.passwordHash, exigir('SEED_ADMIN_PASSWORD'))).toBe(true);
    expect(await conferirSenha(admin.passwordHash, 'errada')).toBe(false);
    const placa = await banco.device.findUniqueOrThrow({ where: { id: exigir('SEED_DEVICE_ID') } });
    expect(placa.tokenHash).toBe(hashToken(exigir('SEED_DEVICE_TOKEN')));
    expect(placa.simulated).toBe(true);
  });

  it('rodar de novo não duplica nem desfaz edições', async () => {
    await banco.zone.update({ where: { id: 'Z01' }, data: { name: 'Editada no portal' } });
    await semear(banco);
    expect([await banco.zone.count(), await banco.user.count(), await banco.zoneVersion.count()]).toEqual([3, 3, 3]);
    expect((await banco.zone.findUniqueOrThrow({ where: { id: 'Z01' } })).name).toBe('Editada no portal');
  });
});

it('o banco impede duas linhas com o mesmo eventId', async () => {
  const data = { eventId: crypto.randomUUID(), deviceId: exigir('SEED_DEVICE_ID'), eventType: 'PPE_MISSING' as const, capturedAt: new Date() };
  await banco.detectionEvent.create({ data });
  await expect(banco.detectionEvent.create({ data })).rejects.toMatchObject({ code: 'P2002' });
  expect(await banco.detectionEvent.count({ where: { eventId: data.eventId } })).toBe(1);
});

describe('API', () => {
  it('informa saúde com o banco no ar', async () => {
    const r = await request(app).get('/api/v1/health');
    expect([r.status, r.body.database]).toEqual([200, 'ok']);
    expect(r.headers['x-powered-by']).toBeUndefined();
  });
  it('responde 503 quando o banco cai', async () => {
    const fora = criarBanco('postgresql://x:x@127.0.0.1:1/x');
    const r = await request(criarApp({ banco: fora, log: pino({ level: 'silent' }) })).get('/api/v1/health');
    expect(r.status).toBe(503);
  });
  it('rota inexistente devolve 404 em JSON', async () => {
    expect((await request(app).get('/api/v1/nada')).body).toEqual({ error: 'NOT_FOUND' });
  });
});
