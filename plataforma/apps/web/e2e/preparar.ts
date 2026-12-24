import { execSync } from 'node:child_process';
import path from 'node:path';
import { criarBanco } from '@sst/api/banco';
import { semear } from '@sst/api/seed';
import { urlBancoE2e } from './banco-e2e.ts';
import { popularDemo } from './dados-demo.ts';

/** Banco de teste limpo, semeado e com 24 h de histórico simulado, antes dos testes de ponta a ponta. */
export default async function preparar() {
  const url = urlBancoE2e();
  // migrate deploy cria o banco se ele ainda não existir.
  execSync('npx prisma migrate deploy', { cwd: path.resolve(import.meta.dirname, '../../api'), env: { ...process.env, DATABASE_URL: url }, stdio: 'ignore' });
  const banco = criarBanco(url);
  await banco.$executeRaw`TRUNCATE "Site", "User", "EpiType", "AuditLog", "Interessado" CASCADE`;
  await semear(banco);
  const r = await popularDemo(banco);
  console.log(`Histórico simulado: ${r.eventos} eventos, ${r.agregados} janelas de amostras.`);
  await banco.$disconnect();
}
