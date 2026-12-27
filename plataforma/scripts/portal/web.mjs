// Servidor da web do portal aberto em um histórico. Roda na pasta apps/web da versão pedida e usa o Vite e a configuração dela,
// sem mudar nenhum arquivo: só acrescenta o relógio no começo da página.
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const { RELOGIO_INICIO: inicio, RELOGIO_PARTIDA: partida, PORTA_WEB: porta } = process.env;
// O texto da função é lido antes de o relógio deste processo existir: aqui o Vite continua na hora de verdade.
delete process.env.RELOGIO_INICIO;
const { trocarRelogio } = await import('./relogio.mjs');
const require = createRequire(path.join(process.cwd(), 'package.json'));
const { createServer } = await import(pathToFileURL(path.join(path.dirname(require.resolve('vite/package.json')), 'dist/node/index.js')).href);

const servidor = await createServer({
  root: process.cwd(), configFile: path.resolve('vite.config.ts'), clearScreen: false, logLevel: 'warn',
  cacheDir: path.resolve('node_modules/.vite-historico'), // separado do `npm run dev`, que pode estar aberto ao mesmo tempo
  server: { port: Number(porta), strictPort: true },
  plugins: [{
    name: 'confere:relogio-do-historico',
    transformIndexHtml: () => [{ tag: 'script', injectTo: 'head-prepend', children: `(${trocarRelogio})(${inicio}, ${partida});` }],
  }],
});
await servidor.listen();
