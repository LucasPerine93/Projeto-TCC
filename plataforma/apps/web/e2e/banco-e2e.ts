import '@sst/api/ambiente';

/**
 * Banco próprio do e2e, separado do banco dos testes da API: as duas suítes limpam o banco que usam, e
 * rodar uma enquanto a outra roda (por exemplo, a extensão do Vitest no editor) corromperia a outra.
 */
export function urlBancoE2e() {
  const base = new URL(process.env.TEST_DATABASE_URL!);
  base.pathname = '/sst_edge_e2e_test';
  return base.toString();
}
