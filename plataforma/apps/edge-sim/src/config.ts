import os from 'node:os';
import path from 'node:path';

export type ConfigSim = {
  api: string;
  deviceId: string;
  token: string;
  pastaDados: string;
  portaControle: number;
  modelVersion: string;
};

/** Lê plataforma/.env. O banco local fica no armazenamento interno (LOCALAPPDATA), fora do OneDrive e do pendrive. */
export function lerConfig(): ConfigSim {
  const env = path.resolve(import.meta.dirname, '../../../.env');
  try {
    process.loadEnvFile(env);
  } catch {
    /* sem .env: usa o ambiente do processo */
  }
  const base = process.env.LOCALAPPDATA ?? path.join(os.homedir(), '.local', 'share');
  return {
    api: process.env.SIM_API ?? `http://127.0.0.1:${process.env.API_PORT ?? 4000}`,
    deviceId: process.env.SEED_DEVICE_ID ?? 'uno-q-001',
    token: process.env.SEED_DEVICE_TOKEN ?? '',
    pastaDados: process.env.SIM_DATA_DIR ?? path.join(base, 'sst-edge-sim'),
    portaControle: Number(process.env.SIM_CONTROL_PORT ?? 4100),
    modelVersion: 'ei-model-1127250-2',
  };
}
