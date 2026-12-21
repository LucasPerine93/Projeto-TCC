import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const raiz = path.resolve(import.meta.dirname, '../..');
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, raiz, '');
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
    server: { port: 5173, strictPort: true, proxy: { '/api': `http://127.0.0.1:${env.API_PORT ?? 4000}` } },
  };
});
