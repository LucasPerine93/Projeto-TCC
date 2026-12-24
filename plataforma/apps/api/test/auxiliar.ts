import { pino } from 'pino';
import { semear } from '../prisma/seed.ts';
import { exigir } from '../src/ambiente.ts';
import { criarApp, type OpcoesApp } from '../src/app.ts';
import { criarBanco } from '../src/banco.ts';

export const banco = criarBanco(exigir('TEST_DATABASE_URL'));
export const criarAppTeste = (extra: Partial<OpcoesApp> = {}) => criarApp({ banco, log: pino({ level: 'silent' }), ...extra });

/** Banco limpo e semeado. Os arquivos de teste rodam em sequência (vitest.config.ts). */
export async function bancoLimpo() {
  await banco.$executeRaw`TRUNCATE "Site", "User", "EpiType", "AuditLog", "Interessado" CASCADE`;
  await semear(banco);
}
