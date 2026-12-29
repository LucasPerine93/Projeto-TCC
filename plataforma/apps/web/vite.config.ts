import { readFileSync } from 'node:fs';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { paginasPendentes } from './build/pendencias-tcc.ts';
import { emailPreenchido, TCC_PRONTO } from './src/site/contato.ts';

const raiz = path.resolve(import.meta.dirname, '../..');
const TESTE = 'teste';

/** Só para o e2e ver o site com o TCC ligado, sem mexer em contato.ts. Com isto, o build de produção sempre falha. */
const TCC_FORCADO = process.env.CONFERE_TESTE_TCC === 'ligado';
const TCC_LIGADO = TCC_PRONTO || TCC_FORCADO;
const TCC_PDF = path.resolve(raiz, '../TCC_OFICIAL.pdf');

/**
 * O que impede o build de produção: o e-mail do projeto em branco (é o canal do aviso de privacidade para pedir
 * exclusão dos dados) e o TCC ligado com pendência no PDF. Só em `vite build`.
 * A única saída é `vite build --mode teste`, usado pelo e2e: ele grava em node_modules/.build-teste, nunca em dist.
 */
function travasDeProducao(): Plugin {
  return {
    name: 'confere:travas',
    apply: 'build',
    buildStart() {
      const falta: string[] = [];
      if (!emailPreenchido()) {
        falta.push(
          'falta o e-mail do projeto.\n' +
            '  Preencha EMAIL_PROJETO em apps/web/src/site/contato.ts (hoje ainda diz "[PREENCHER: e-mail do projeto]").\n' +
            '  Ele aparece no aviso de privacidade do formulário de interesse, como o endereço para pedir a exclusão dos dados.',
        );
      }
      if (TCC_FORCADO) falta.push('CONFERE_TESTE_TCC é só para teste. Para mostrar o TCC no site, ligue TCC_PRONTO em contato.ts.');
      if (TCC_LIGADO) {
        const conserto = '\n  Troque o PDF pela versão final ou desligue TCC_PRONTO em apps/web/src/site/contato.ts.';
        try {
          const p = paginasPendentes(readFileSync(TCC_PDF));
          if (p.length) falta.push(`TCC_OFICIAL.pdf ainda tem "PENDÊNCIA DA DUPLA" em ${p.length} ${p.length === 1 ? 'página' : 'páginas'}: ${p.join(', ')}.${conserto}`);
        } catch (e) {
          falta.push(`não deu para conferir o TCC_OFICIAL.pdf: ${(e as Error).message}.${conserto}`);
        }
      }
      if (falta.length) this.error(`Build de produção interrompido: ${falta.join('\n\nTambém: ')}`);
    },
  };
}

/** Com o TCC ligado, entrega o PDF em /tcc.pdf. Ele não fica em public/ para não sair por engano com a chave desligada. */
function tccNoSite(): Plugin {
  return {
    name: 'confere:tcc',
    transform(codigo, id) {
      if (!TCC_FORCADO || !id.endsWith('/src/site/contato.ts')) return;
      const novo = codigo.replace(/(TCC_PRONTO[^=\n]*=\s*)false/, '$1true');
      if (novo === codigo && !TCC_PRONTO) this.error('não achei TCC_PRONTO em contato.ts');
      return { code: novo, map: null };
    },
    generateBundle() {
      if (TCC_LIGADO) this.emitFile({ type: 'asset', fileName: 'tcc.pdf', source: readFileSync(TCC_PDF) });
    },
    configureServer(servidor) {
      if (TCC_LIGADO) servidor.middlewares.use('/tcc.pdf', (_, res) => void res.setHeader('Content-Type', 'application/pdf').end(readFileSync(TCC_PDF)));
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, raiz, '');
  return {
    plugins: [mode !== TESTE && travasDeProducao(), tccNoSite(), react(), tailwindcss()],
    ...(mode === TESTE && { build: { outDir: 'node_modules/.build-teste', emptyOutDir: true } }),
    // O Vite aceita um servidor por pasta de cache. Cada grupo do e2e tem a sua, para rodarem ao mesmo tempo sem se atrapalhar.
    ...(process.env.VITE_CACHE && { cacheDir: path.resolve(import.meta.dirname, 'node_modules', process.env.VITE_CACHE) }),
    resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
    server: { port: 5173, strictPort: true, proxy: { '/api': `http://127.0.0.1:${env.API_PORT ?? 4000}` } },
  };
});
