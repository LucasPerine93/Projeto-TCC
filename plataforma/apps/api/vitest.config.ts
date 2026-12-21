import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { globalSetup: './test/preparar-banco.ts', fileParallelism: false, testTimeout: 15000 } });
