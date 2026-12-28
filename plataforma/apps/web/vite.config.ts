import { readFileSync } from 'node:fs';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

const raiz = path.resolve(import.meta.dirname, '../..');
const TESTE = 'teste';

/**
 * O build de produção não sai com o e-mail do projeto em branco: ele aparece no aviso de privacidade
 * do formulário de interesse, como o canal para pedir exclusão dos dados. Só em `vite build`.
 * A única saída é `vite build --mode teste`, usado pelo e2e: ele grava em node_modules/.build-teste, nunca em dist.
 */
function exigirEmailDoProjeto(): Plugin {
  const arquivo = path.resolve(import.meta.dirname, 'src/site/contato.ts');
  return {
    name: 'confere:email-do-projeto',
    apply: 'build',
    buildStart() {
      if (readFileSync(arquivo, 'utf8').includes("EMAIL_PROJETO = '[PREENCHER")) {
        this.error(
          'Build de produção interrompido: falta o e-mail do projeto.\n' +
            '  Preencha EMAIL_PROJETO em apps/web/src/site/contato.ts (hoje ainda diz "[PREENCHER: e-mail do projeto]").\n' +
            '  Ele aparece no aviso de privacidade do formulário de interesse, como o endereço para pedir a exclusão dos dados.',
        );
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, raiz, '');
  return {
    plugins: [mode !== TESTE && exigirEmailDoProjeto(), react(), tailwindcss()],
    ...(mode === TESTE && { build: { outDir: 'node_modules/.build-teste', emptyOutDir: true } }),
    // O Vite aceita um servidor por pasta de cache. Cada grupo do e2e tem a sua, para rodarem ao mesmo tempo sem se atrapalhar.
    ...(process.env.VITE_CACHE && { cacheDir: path.resolve(import.meta.dirname, 'node_modules', process.env.VITE_CACHE) }),
    resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
    server: { port: 5173, strictPort: true, proxy: { '/api': `http://127.0.0.1:${env.API_PORT ?? 4000}` } },
  };
});
