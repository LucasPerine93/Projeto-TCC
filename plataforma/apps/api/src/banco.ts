import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './gerado/prisma/client.ts';

export function criarBanco(url: string) {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}
export type Banco = ReturnType<typeof criarBanco>;
