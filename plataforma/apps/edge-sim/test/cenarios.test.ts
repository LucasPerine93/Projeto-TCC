import { afterAll, beforeAll, expect, it } from 'vitest';
import { CENARIOS } from '../src/ensaio/cenarios.ts';
import { subirServidorDeEnsaio, type ServidorDeEnsaio } from '../src/ensaio/servidor.ts';

// Os mesmos cenários do comando "npm run sim:cenario", com carga menor, contra a API e o PostgreSQL reais.
let s: ServidorDeEnsaio;
beforeAll(async () => {
  s = await subirServidorDeEnsaio();
});
afterAll(() => s.fechar());

it.each(Object.keys(CENARIOS))('%s: perda 0 e duplicidade 0', async (id) => {
  const r = await CENARIOS[id]!.rodar(s, 40);
  expect(r, r.observacao).toMatchObject({ perda: 0, duplicidade: 0, ok: true });
});
