import { mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { Outbox } from '../src/outbox/outbox.ts';
import { espera } from '../src/sync/espera.ts';

const pastas: string[] = [];
function nova() {
  const p = mkdtempSync(path.join(os.tmpdir(), 'sst-outbox-'));
  pastas.push(p);
  return { outbox: new Outbox(path.join(p, 'o.db')), arquivo: path.join(p, 'o.db') };
}
afterEach(() => pastas.splice(0).forEach((p) => rmSync(p, { recursive: true, force: true })));
const ev = () => ({ eventId: randomUUID(), eventType: 'PPE_MISSING', capturedAt: new Date().toISOString(), zoneId: 'Z02', zoneVersion: 1 });

describe('Outbox', () => {
  it('evento e linha de saída entram juntos, ou nenhum entra', () => {
    const { outbox, arquivo } = nova();
    outbox.registrar('d', ev());
    const outra = new DatabaseSync(arquivo);
    outra.exec(`CREATE TRIGGER falha BEFORE INSERT ON outbox BEGIN SELECT RAISE(ABORT, 'falha simulada'); END`);
    expect(() => outbox.registrar('d', ev())).toThrow(/falha simulada/);
    const n = outra.prepare('SELECT (SELECT count(*) FROM detection_event) e, (SELECT count(*) FROM outbox) o').get();
    expect(n).toEqual({ e: 1, o: 1 });
    outra.close();
    outbox.fechar();
  });

  it('só marca SYNCED o que foi confirmado e respeita o agendamento', () => {
    const { outbox } = nova();
    const [a, b] = [ev(), ev()];
    outbox.registrar('d', a);
    outbox.registrar('d', b);
    outbox.marcarSincronizados([a.eventId]);
    outbox.adiar([b.eventId], 'X', () => Date.now() + 60_000);
    expect(outbox.contagem()).toEqual({ PENDING: 1, SYNCED: 1, FAILED: 0 });
    expect(outbox.pendentes(10)).toEqual([]);
    expect(outbox.pendentes(10, Date.now() + 61_000).map((p) => p.eventId)).toEqual([b.eventId]);
    outbox.fechar();
  });

  it('sobrevive a fechar e reabrir com o mesmo conteúdo', () => {
    const { outbox, arquivo } = nova();
    outbox.registrar('d', ev());
    const antes = outbox.instantaneo();
    outbox.fechar();
    const de_novo = new Outbox(arquivo);
    expect(de_novo.instantaneo()).toEqual(antes);
    de_novo.fechar();
  });
});

describe('espera exponencial com jitter', () => {
  it('segue min(tMax, t0·2^k)·(1+δ), com δ em ±20%', () => {
    expect(espera(0, { t0: 1000, aleatorio: () => 0.5 })).toBe(1000);
    expect(espera(3, { t0: 1000, aleatorio: () => 0.5 })).toBe(8000);
    expect(espera(20, { t0: 1000, tMax: 60_000, aleatorio: () => 0.5 })).toBe(60_000);
    expect(espera(2, { t0: 1000, aleatorio: () => 0 })).toBeCloseTo(3200);
    expect(espera(2, { t0: 1000, aleatorio: () => 1 })).toBeCloseTo(4800);
  });
});
