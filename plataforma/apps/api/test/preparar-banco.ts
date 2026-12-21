import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { exigir } from '../src/ambiente.ts';

/** Aplica as migrações reais em um banco separado: a idempotência depende das restrições do PostgreSQL. */
export default function preparar() {
  const url = exigir('TEST_DATABASE_URL');
  if (!new URL(url).pathname.endsWith('_test')) throw new Error('TEST_DATABASE_URL precisa apontar para um banco terminado em _test.');
  const r = spawnSync('npx prisma migrate deploy', {
    cwd: path.resolve(import.meta.dirname, '..'), shell: true, encoding: 'utf8', env: { ...process.env, DATABASE_URL: url },
  });
  if (r.status !== 0) throw new Error(`Banco de teste indisponível. O Docker está no ar?\n${r.stdout}${r.stderr}`);
}
