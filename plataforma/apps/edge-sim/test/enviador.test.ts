import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { Outbox } from '../src/outbox/outbox.ts';
import { Enviador } from '../src/sync/enviador.ts';

const pastas: string[] = [];
const abertas: Outbox[] = [];
afterEach(() => {
  abertas.splice(0).forEach((o) => o.fechar());
  pastas.splice(0).forEach((p) => rmSync(p, { recursive: true, force: true }));
});

function montar(resposta: (corpo: { events: { eventId: string }[] }) => Response | Promise<Response>, n = 4, tamanhoLote = 50) {
  const p = mkdtempSync(path.join(os.tmpdir(), 'sst-env-'));
  pastas.push(p);
  const outbox = new Outbox(path.join(p, 'o.db'));
  abertas.push(outbox);
  const ids = Array.from({ length: n }, () => randomUUID());
  ids.forEach((eventId) => outbox.registrar('d', { eventId, eventType: 'PPE_MISSING', capturedAt: new Date().toISOString() }));
  let agora = 1_000_000;
  const enviador = new Enviador({
    outbox, api: 'http://x', deviceId: 'd', token: 't', tamanhoLote, aleatorio: () => 0.5, t0: 1000, agora: () => agora,
    transporte: async (_u, init) => resposta(JSON.parse(String(init.body))),
  });
  return { outbox, ids, enviador, avancar: (ms: number) => (agora += ms) };
}
const ack = (corpo: object) => Response.json({ requestId: randomUUID(), acceptedEventIds: [], duplicateEventIds: [], rejectedEvents: [], ...corpo });

describe('Enviador', () => {
  it('aceitos e duplicados viram SYNCED; rejeição definitiva vira FAILED; o que não veio no ACK continua pendente', async () => {
    let ids: string[] = [];
    const m = montar(() => ack({
      acceptedEventIds: [ids[0]], duplicateEventIds: [ids[1]],
      rejectedEvents: [{ eventId: ids[2], reason: 'SCHEMA_INVALID', retryable: false }],
    }));
    ids = m.ids;
    const r = await m.enviador.ciclo();
    expect(r).toMatchObject({ tipo: 'CONFIRMADO', aceitos: 1, duplicados: 1, rejeitados: 1, semResposta: 1 });
    expect(m.outbox.contagem()).toEqual({ PENDING: 1, SYNCED: 2, FAILED: 1 });
  });

  it('rejeição retentável não vira FAILED', async () => {
    let ids: string[] = [];
    const m = montar(() => ack({ rejectedEvents: [{ eventId: ids[0], reason: 'INTERNAL_ERROR', retryable: true }] }), 1);
    ids = m.ids;
    await m.enviador.ciclo();
    expect(m.outbox.contagem().PENDING).toBe(1);
  });

  it('ACK com eventId que não foi enviado é ignorado', async () => {
    const m = montar(() => ack({ acceptedEventIds: [randomUUID()] }), 1);
    await m.enviador.ciclo();
    expect(m.outbox.contagem()).toEqual({ PENDING: 1, SYNCED: 0, FAILED: 0 });
  });

  it.each([
    ['erro de rede', () => { throw new Error('NETWORK_DOWN'); }],
    ['HTTP 503', () => Response.json({ error: 'INTERNAL_ERROR' }, { status: 503 })],
    ['HTTP 401', () => Response.json({ error: 'DEVICE_UNAUTHORIZED' }, { status: 401 })],
    ['ACK malformado', () => Response.json({ ok: true })],
  ])('%s: mantém tudo pendente e espera antes de tentar de novo', async (_n, falha) => {
    const m = montar(falha as () => Response);
    expect((await m.enviador.ciclo()).tipo).toBe('FALHA');
    expect(m.outbox.contagem().PENDING).toBe(4);
    expect((await m.enviador.ciclo()).tipo).toBe('VAZIO'); // ainda dentro da espera
    m.avancar(1001);
    expect((await m.enviador.ciclo()).tipo).toBe('FALHA');
  });

  it('413: reduz o lote pela metade e tenta de novo na hora', async () => {
    const tamanhos: number[] = [];
    const m = montar((c) => {
      tamanhos.push(c.events.length);
      return c.events.length > 2 ? Response.json({ error: 'PAYLOAD_TOO_LARGE' }, { status: 413 }) : ack({ acceptedEventIds: c.events.map((e) => e.eventId) });
    }, 4, 4);
    for (let i = 0; i < 4; i++) await m.enviador.ciclo();
    expect(tamanhos).toEqual([4, 2, 2]);
    expect(m.outbox.contagem().SYNCED).toBe(4);
  });
});
