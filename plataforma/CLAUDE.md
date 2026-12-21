# Plataforma SST Edge

Parte planejada do TCC (seção 3.6): API, portal, site e simulador da borda. Fontes de verdade, em ordem: `../TCC_OFICIAL.md` (3.4, 3.6, 4.1, 5.2), o relatório em `../docs/`, `../LEVANTAMENTO_TECNICO_TCC.md`. O `AGENTS.md` da pasta externa descreve outra stack; não usar.

## Regras invioláveis
1. Não alterar `../python/`, `../assets/`, `../app.yaml` nem os documentos do TCC. `git diff mvp-v1 -- python assets app.yaml` deve ficar vazio.
2. O sistema é apoio complementar. Nunca escrever que evita acidentes, para máquinas ou é certificado.
3. Número não medido aparece como "aguardando ensaios". Dado do simulador aparece como "dados simulados".
4. Sem identidade ligada a eventos, sem reconhecimento facial, sem foto de pessoa. Imagem não vai ao servidor. Acesso a evidência gera `AuditLog`.
5. Autorização sempre no backend.
6. EPI é ternário. UNKNOWN nunca vira "sem EPI".

## Comandos (em `plataforma/`)
- `npm run dev`: `.env`, PostgreSQL, migrações, seed, API (4000) e web (5173)
- `npm test`, `npm run typecheck`
- `npm run db:up`, `db:down`, `db:migrar`, `db:seed`

## Convenções
- Contratos zod em `packages/contracts` são a única definição do que trafega. Campos em inglês, como no TCC; código, telas e commits em português.
- Imports relativos com extensão `.ts`. O pacote de contratos é consumido direto do fonte, sem build.
- Prisma fixado em 7.10.1. Migração nova: `npx prisma migrate dev --name <nome>` em `apps/api`. Nunca editar uma migração aplicada.
- Testes da API usam o PostgreSQL real, no banco `sst_edge_test`.
- Telas e cenas seguem `DESIGN.md`. Impeccable é a única skill de estética.
- Three.js: uma Canvas por página, nada de setState em `useFrame`, `dispose` do que for criado à mão.
- Decisão que afete a monografia vai para `docs/DECISOES.md`.
- Trabalhar uma fase por vez: testes, screenshots em `docs/screenshots/<fase>/`, README, commit local e parada para revisão. Sem push sem pedido.
