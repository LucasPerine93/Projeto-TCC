// Trava de produção: com NODE_ENV=production, a API e o seed não sobem com os valores de exemplo do
// .env.example nem com o portal apontado para localhost. Os valores abaixo são públicos (estão no
// .env.example) e o teste producao.test.ts confere que continuam iguais aos de lá.

export const VALORES_DE_EXEMPLO = {
  POSTGRES_PASSWORD: 'dev-sst-edge',
  SEED_ADMIN_PASSWORD: 'Admin-demo-2026',
  SEED_TECNICO_PASSWORD: 'Tecnico-demo-2026',
  SEED_OPERADOR_PASSWORD: 'Operador-demo-2026',
  SEED_DEVICE_TOKEN: 'dev-token-uno-q-001-troque-em-producao',
} as const;

const LOCAIS = new Set(['localhost', '127.0.0.1', '[::1]', '0.0.0.0']);

/** Lista o que impede a subida em produção. Vazia quando está tudo certo ou fora de produção. */
export function problemasDeProducao(env: NodeJS.ProcessEnv = process.env): string[] {
  if (env.NODE_ENV !== 'production') return [];
  const problemas: string[] = [];

  for (const [nome, exemplo] of Object.entries(VALORES_DE_EXEMPLO)) {
    if (env[nome] === exemplo) problemas.push(`${nome} ainda tem o valor de exemplo do .env.example.`);
  }
  if (env.DATABASE_URL) {
    try {
      if (decodeURIComponent(new URL(env.DATABASE_URL).password) === VALORES_DE_EXEMPLO.POSTGRES_PASSWORD) {
        problemas.push('DATABASE_URL usa a senha de exemplo do banco.');
      }
    } catch {
      problemas.push('DATABASE_URL não é uma URL válida.');
    }
  }
  if (!env.WEB_ORIGIN) {
    problemas.push('WEB_ORIGIN não foi definida: informe o endereço público do site.');
  } else {
    try {
      if (LOCAIS.has(new URL(env.WEB_ORIGIN).hostname)) problemas.push('WEB_ORIGIN aponta para localhost: informe o endereço público do site.');
    } catch {
      problemas.push('WEB_ORIGIN não é uma URL válida.');
    }
  }
  return problemas;
}

/** Interrompe a subida em produção, dizendo o que falta trocar. */
export function exigirConfiguracaoDeProducao(quem: string, env: NodeJS.ProcessEnv = process.env) {
  const problemas = problemasDeProducao(env);
  if (problemas.length) {
    throw new Error(`${quem} recusou subir em produção:\n- ${problemas.join('\n- ')}\nTroque esses valores no .env do servidor.`);
  }
}
