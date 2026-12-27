import os from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { GRUPO, PORTAS, urlBancoE2e } from './e2e/banco-e2e.ts';

// Portas e banco próprios, para não colidir com "npm run dev" nem com os testes da API.
const { api: API, web: WEB, sim: SIM, torre: TORRE } = PORTAS;
const origem = `http://localhost:${WEB}`;
const banco = urlBancoE2e();

export default defineConfig({
  testDir: './e2e',
  outputDir: `./test-results/${GRUPO}`,
  globalSetup: './e2e/preparar.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [['list']],
  use: { baseURL: origem, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo', trace: 'retain-on-failure', colorScheme: 'dark' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--lang=pt-BR', '--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] } } }],
  webServer: [
    {
      // migrate deploy cria o banco do e2e se ele ainda não existir; o globalSetup roda depois dos servidores.
      command: 'npx prisma migrate deploy && node --import tsx src/servidor.ts',
      cwd: '../api',
      url: `http://127.0.0.1:${API}/api/v1/health`,
      env: { DATABASE_URL: banco, API_PORT: String(API), API_HOST: '127.0.0.1', WEB_ORIGIN: origem, LOG_LEVEL: 'warn' },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: `npx vite --port ${WEB} --strictPort`,
      url: origem,
      env: { API_PORT: String(API), VITE_CACHE: `.vite-e2e-${GRUPO}` },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      // A placa simulada ao vivo, contra a mesma API: o portal recebe eventos pelo canal SSE durante os testes.
      command: 'node --import tsx ../edge-sim/src/principal.ts',
      url: `http://127.0.0.1:${SIM}/estado`,
      env: { SIM_API: `http://127.0.0.1:${API}`, SIM_CONTROL_PORT: String(SIM), SIM_DATA_DIR: path.join(os.tmpdir(), `sst-e2e-sim-${GRUPO}-${Date.now()}`) },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      // Torre de sinalização simulada, assinando o canal local da placa simulada acima.
      command: 'node --import tsx ../signal-sim/src/servidor.ts',
      url: `http://127.0.0.1:${TORRE}/`,
      env: { SIGNAL_PORT: String(TORRE), SIM_CONTROL_URL: `http://127.0.0.1:${SIM}` },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
