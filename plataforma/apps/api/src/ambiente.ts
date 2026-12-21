import { existsSync } from 'node:fs';
import path from 'node:path';

// Carrega plataforma/.env. Variáveis já definidas no processo têm precedência.
const arquivo = path.resolve(import.meta.dirname, '../../../.env');
if (existsSync(arquivo)) process.loadEnvFile(arquivo);

export function exigir(nome: string): string {
  const valor = process.env[nome];
  if (!valor) throw new Error(`Variável de ambiente ausente: ${nome}. Rode "npm run preparar" em plataforma/.`);
  return valor;
}
