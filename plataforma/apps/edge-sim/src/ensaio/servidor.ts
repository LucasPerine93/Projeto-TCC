import { spawnSync } from 'node:child_process';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { exigir } from '@sst/api/ambiente';
import { criarApp } from '@sst/api/app';
import { criarBanco } from '@sst/api/banco';
import { semear } from '@sst/api/seed';
import { pino } from 'pino';

/**
 * API real (mesmo código de produção), em processo, sobre o banco de ensaio separado.
 * Assim os ensaios não sujam o banco de desenvolvimento e não dependem de "npm run dev".
 */
export async function subirServidorDeEnsaio() {
  const url = exigir('TEST_DATABASE_URL');
  const api = path.resolve(import.meta.dirname, '../../../api');
  const m = spawnSync('npx prisma migrate deploy', { cwd: api, shell: true, encoding: 'utf8', env: { ...process.env, DATABASE_URL: url } });
  if (m.status !== 0) throw new Error(`Banco de ensaio indisponível. O Docker está no ar?\n${m.stdout}${m.stderr}`);
  const banco = criarBanco(url);
  await banco.$executeRaw`TRUNCATE "Site", "User", "EpiType", "AuditLog" CASCADE`;
  await semear(banco);
  const servidor = criarApp({ banco, log: pino({ level: 'silent' }), borda: { limitePorMinuto: 100_000 } }).listen(0, '127.0.0.1');
  await new Promise((ok) => servidor.once('listening', ok));
  return {
    url: `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`,
    deviceId: exigir('SEED_DEVICE_ID'),
    token: exigir('SEED_DEVICE_TOKEN'),
    /** Linhas e UUIDs distintos no PostgreSQL para os eventos do ensaio. */
    async contar(ids: readonly string[]) {
      const [r] = await banco.$queryRaw<{ linhas: number; distintos: number }[]>`
        SELECT count(*)::int AS linhas, count(DISTINCT "eventId")::int AS distintos FROM "DetectionEvent" WHERE "eventId" = ANY(${[...ids]}::uuid[])`;
      return r!;
    },
    async fechar() {
      await new Promise((ok) => servidor.close(ok));
      await banco.$disconnect();
    },
  };
}
export type ServidorDeEnsaio = Awaited<ReturnType<typeof subirServidorDeEnsaio>>;
