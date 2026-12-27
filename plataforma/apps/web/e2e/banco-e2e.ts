import '@sst/api/ambiente';

/**
 * Cada grupo do e2e tem portas e banco próprios, então dois arquivos de teste podem rodar ao mesmo tempo:
 *   E2E_GRUPO=1 npx playwright test portal     e     E2E_GRUPO=2 npx playwright test tres-d
 * Sem a variável, é o grupo 0, com as portas de sempre.
 */
export const GRUPO = Number(process.env.E2E_GRUPO ?? 0);
export const PORTAS = { api: 4010 + GRUPO, web: 5180 + GRUPO, sim: 4110 + GRUPO, torre: 4210 + GRUPO };

/**
 * Banco próprio do e2e, separado do banco dos testes da API: as duas suítes limpam o banco que usam, e
 * rodar uma enquanto a outra roda (por exemplo, a extensão do Vitest no editor) corromperia a outra.
 */
export function urlBancoE2e() {
  const base = new URL(process.env.TEST_DATABASE_URL!);
  base.pathname = `/sst_edge_e2e${GRUPO ? GRUPO : ''}_test`;
  return base.toString();
}
