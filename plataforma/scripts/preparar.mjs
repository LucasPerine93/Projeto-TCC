// Deixa o ambiente pronto: .env, PostgreSQL no ar, migrações e seed. Pode rodar quantas vezes quiser.
import { copyFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const raiz = path.resolve(import.meta.dirname, '..');
const env = path.join(raiz, '.env');
if (!existsSync(env)) {
  copyFileSync(path.join(raiz, '.env.example'), env);
  console.log('Criado .env a partir de .env.example (valores de desenvolvimento).');
}

function rodar(comando, dica) {
  console.log(`> ${comando}`);
  const r = spawnSync(comando, { cwd: raiz, stdio: 'inherit', shell: true });
  if (r.status !== 0) {
    console.error(`\nFalhou: ${comando}\n${dica}`);
    process.exit(1);
  }
}
rodar('docker compose up -d --wait', 'O Docker Desktop está aberto e com "Engine running"?');
rodar('npm run gerar -w @sst/api', 'Falha ao gerar o cliente Prisma.');
rodar('npm run migrar -w @sst/api', 'Falha ao aplicar as migrações.');
rodar('npm run seed -w @sst/api', 'Falha ao carregar o seed.');
