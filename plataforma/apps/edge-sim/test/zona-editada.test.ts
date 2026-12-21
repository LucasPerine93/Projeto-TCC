import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { exigir } from '@sst/api/ambiente';
import type { EventoBorda } from '@sst/contracts';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { BordaSimulada } from '../src/borda.ts';
import { subirServidorDeEnsaio, type ServidorDeEnsaio } from '../src/ensaio/servidor.ts';
import { Outbox } from '../src/outbox/outbox.ts';
import { RedeSimulada } from '../src/sync/rede.ts';

// Aceite da Fase 5: a zona editada no portal chega ao simulador pelo /edge/config e muda o comportamento dele.
let s: ServidorDeEnsaio;
const pastas: string[] = [];
const abertas: Outbox[] = [];
beforeAll(async () => {
  s = await subirServidorDeEnsaio();
});
afterAll(async () => {
  abertas.forEach((o) => o.fechar());
  pastas.forEach((p) => rmSync(p, { recursive: true, force: true }));
  await s.fechar();
});

function novaBorda() {
  const p = mkdtempSync(path.join(os.tmpdir(), 'sst-zona-'));
  pastas.push(p);
  const outbox = new Outbox(path.join(p, 'o.db'));
  abertas.push(outbox);
  return new BordaSimulada({ api: s.url, deviceId: s.deviceId, token: s.token, modelVersion: 'm', outbox, rede: new RedeSimulada(), semente: 7 });
}

/** Mesmos quadros sintéticos (5 Hz, 3 s) e mesma semente: a única diferença entre as rodadas é a configuração. */
function rodar(borda: BordaSimulada) {
  const eventos: EventoBorda[] = [];
  for (let t = 0; t <= 3000; t += 200) eventos.push(...borda.quadro(1_000_000 + t, 200));
  return eventos;
}

async function entrarComoTecnico() {
  const origem = process.env.WEB_ORIGIN ?? 'http://localhost:5173';
  const r = await fetch(`${s.url}/api/v1/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origem },
    body: JSON.stringify({ email: exigir('SEED_TECNICO_EMAIL'), senha: exigir('SEED_TECNICO_PASSWORD') }),
  });
  expect(r.status).toBe(200);
  const cookie = r.headers.get('set-cookie')!.split(';')[0]!;
  return (caminho: string, init: RequestInit) => fetch(`${s.url}/api/v1/portal${caminho}`, { ...init, headers: { 'Content-Type': 'application/json', Origin: origem, Cookie: cookie } });
}

it('zona Z03 ampliada para o piso todo, como zona de risco, passa a gerar ZONE_INTRUSION para todos os rastros', async () => {
  const antes = novaBorda();
  expect(await antes.atualizarConfig()).toBe(true);
  const versaoAntes = antes.config!.configVersion;
  const eventosAntes = rodar(antes).filter((e) => e.zoneId === 'Z03' && e.eventType === 'ZONE_INTRUSION');

  const portal = await entrarComoTecnico();
  const r = await portal('/zonas/Z03', {
    method: 'PUT',
    body: JSON.stringify({
      name: 'Entorno da máquina', severity: 'HIGH', restricted: true, requiredEpi: [], versaoBase: 1,
      polygonXZ: [{ x: 0, z: 0 }, { x: 6, z: 0 }, { x: 6, z: 8 }, { x: 0, z: 8 }],
    }),
  });
  expect(r.status).toBe(200);

  // A placa já rodando percebe a mudança no próximo ciclo de configuração.
  expect(await antes.atualizarConfig()).toBe(true);
  expect(antes.config!.configVersion).not.toBe(versaoAntes);
  expect(antes.config!.zones.find((z) => z.zoneId === 'Z03')).toMatchObject({ version: 2, requiredEpi: [] });

  const depois = novaBorda();
  expect(await depois.atualizarConfig()).toBe(true);
  const eventosDepois = rodar(depois).filter((e) => e.zoneId === 'Z03' && e.eventType === 'ZONE_INTRUSION');

  // 4 trabalhadores no piso: todos dentro da zona, todos confirmados depois de 1,5 s, com a versão nova.
  expect(new Set(eventosDepois.map((e) => e.trackRef)).size).toBe(4);
  expect(eventosDepois.every((e) => e.zoneVersion === 2)).toBe(true);
  expect(eventosAntes.length).toBeLessThan(eventosDepois.length);
  expect(eventosAntes.every((e) => e.zoneVersion === 1)).toBe(true);
});
