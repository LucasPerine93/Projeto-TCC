# Plataforma Confere

Parte planejada do TCC (seção 3.6): API, portal, site e simulador da borda. Fontes de verdade, em ordem: `C:\dev\CONTEXTO_CONFERE.md` (decisões mais recentes; vence este arquivo, o prompt original e o `docs/DECISOES.md` em conflito), `../TCC_OFICIAL.md` (3.4, 3.6, 4.1, 5.2), o relatório em `../docs/`, `../LEVANTAMENTO_TECNICO_TCC.md`. Os documentos do TCC estão fora do Git por enquanto: só existem no PC do Victor (D-120). Nunca usar `git add -f` neles. O `AGENTS.md` da pasta externa descreve outra stack; não usar.

## Regras invioláveis
1. Não alterar `../python/`, `../assets/` nem `../app.yaml`: são do Lucas; se achar um problema, avise o Victor. `git diff origin/main -- python assets app.yaml` deve ficar vazio. Os documentos do TCC (`../TCC_OFICIAL.md` e afins) são do Victor e só mudam na Fase C, depois da aprovação dele.
7. Nenhum push sem o Victor pedir, de nenhuma branch. O pedido vale só para aquele envio. Nenhum commit na `main` local.
8. Nunca abrir, copiar ou mostrar `python/config.py` ou `.env`.
9. Encerrar só processos que você mesmo iniciou, pelo PID (guarde o PID ao iniciar). Nunca usar `taskkill` (nem `pkill`, `killall` ou `Stop-Process -Name`) por nome de programa: no PC do Victor rodam outros programas node.
2. O sistema é apoio complementar. Nunca escrever que evita acidentes, para máquinas ou é certificado.
3. Número não medido aparece como "aguardando ensaios". Dado do simulador aparece como "dados simulados".
4. Sem identidade ligada a eventos, sem reconhecimento facial, sem foto de pessoa. Imagem não vai ao servidor. Acesso a evidência gera `AuditLog`.
5. Autorização sempre no backend.
6. EPI é ternário. UNKNOWN nunca vira "sem EPI".

## Projeto Confere: decisões (resumo do `CONTEXTO_CONFERE.md`)
- **Quem faz o quê:** Lucas cuida de tudo que roda na placa (`python/`, `assets/`, `app.yaml`), do banco na placa e dos atuadores pelo MCU, e é quem coloca código na `main`. Victor cuida do site, do portal, da marca, da monografia e dos ensaios.
- **Branches:** o trabalho da plataforma está em `plataforma-confere` (merge da `main` sobre a `plataforma`). `feat/chat-llm` é do Lucas: um assistente de IA local, ainda em teste. Não mexer e não citar no site nem na monografia.
- **Fechadas com o Lucas:** sem servidor separado nem ESP32 na entrega (atuadores pelo MCU da UNO Q); banco na memória interna da placa, com pendrive de backup; área de risco marcada com 4 pontos na imagem e convertida para metros, decidida pelos pés da pessoa (quem implementa e quando ainda não foi definido); visual da placa grafite, com amarelo só no logo e em alerta.
- **Em aberto, não decidir:** que partes do portal vão para a placa e quando; tabelas do banco na placa.
- **Proposta do Victor, NÃO aprovada pelo Lucas:** portal no navegador, placa servindo os arquivos e uma API em Python com SQLite. Levar primeiro zonas em metros, taxa de conformidade, tratativa e mapa de calor; replay, auditoria, três papéis e PDF no servidor como extra. A API em Node, o PostgreSQL, a Outbox e a sincronização ficam como prova de conceito de escalabilidade para várias placas.
- **Textos:** "sem servidor" ou "sem nuvem" valem para o sistema da placa, nunca para o portal atual, que usa servidor separado.
- **Hospedagem (decidida em 23/12):** o site vai para um servidor da escola, separado da placa; a placa fica local e nunca fala com esse servidor; o portal hospedado mostra só dados simulados. Nada foi publicado ainda, e a hospedagem não entra no TCC.

## Interessados (Fase E)
- Formulário do site (em `/` e em `/contato`, sem o campo empresa, que segue opcional na API: D-112) → `POST /api/v1/interesse` (público, sem sessão) → tabela `Interessado`. Painel em `/app/ajustes/interessados`, só ADMIN, com a permissão conferida na API.
- Nunca guardar IP junto do contato nem no log. O IP só vira chave do limite (SHA-256, em memória, 1 hora). Limite: `INTERESSE_LIMITE_HORA` (padrão 30).
- A auditoria dos contatos leva só o id; nunca nome, e-mail, empresa ou mensagem.
- Retenção: 12 meses (provisório; o texto público não diz "provisório"). Mudar o texto do aviso exige subir `VERSAO_AVISO_INTERESSE` em `packages/contracts/src/interesse.ts`.
- O e-mail do projeto fica em `apps/web/src/site/contato.ts`. Enquanto for [PREENCHER], `vite build` falha de propósito. Só `vite build --mode teste` passa, e grava em `node_modules/.build-teste` (D-114).
- Com `NODE_ENV=production`, a API e o seed recusam os valores do `.env.example` e `WEB_ORIGIN` em localhost (`apps/api/src/producao.ts`). Ao mudar um valor de exemplo, mudar os dois arquivos; um teste confere.
- Atrás de proxy, ajustar `trust proxy` (hoje `loopback`) antes de confiar no limite por IP (D-69).

## Marca Confere
- Nome **Confere**; frase "Capacete? Confere. Colete? Confere." Sem ® nem ™ (o nome não foi consultado no INPI).
- Símbolo: um visto que também é um trabalhador de braço erguido; o ponto amarelo é a cabeça. Usar só os SVG de `C:\dev\marca-confere`, sem mudar forma, cor ou posição.
- Cores: grafite `#0E1011`, superfície `#16191B`, linha `#2A2F32`, aço `#6B7377`, texto `#ECEAE4`, sinal `#F2A900`, conforme `#3FA66B`, risco `#D9473F`.
- Fonte da marca: Hanken Grotesk, com IBM Plex Mono nas medidas.
- O trabalhador de corpo inteiro só aparece em abertura de vídeo, cartaz, campanha e capa de apresentação; nunca no portal, na placa, em documentos ou em ícone. No site, só na abertura do "Assistir" e no ponto final do rodapé (D-113).

## Comandos (em `plataforma/`)
- `npm run dev`: `.env`, PostgreSQL, migrações, seed, API (4000) e web (5173)
- `npm test`, `npm run typecheck`
- `npm run db:up`, `db:down`, `db:migrar`, `db:seed`
- `npm run historico`: 60 dias de histórico simulado (`-- --banco=<nome>` usa um banco separado; `-- --demonstracao` gera o cenário montado da D-83, que nunca pode ser citado como resultado)
- `npm run portal:historico` e `npm run portal:demonstracao`: abrem o portal em uma cópia do histórico, sem simulador e sem o banco de desenvolvimento. `-- --antes` abre a versão `portal-antes`; `-- --zerar` refaz a cópia

## Convenções
- Contratos zod em `packages/contracts` são a única definição do que trafega. Campos em inglês, como no TCC; código, telas e commits em português.
- Imports relativos com extensão `.ts`. O pacote de contratos é consumido direto do fonte, sem build.
- Prisma fixado em 7.10.1. Migração nova: `npx prisma migrate dev --name <nome>` em `apps/api`. Nunca editar uma migração aplicada.
- Testes da API usam o PostgreSQL real, no banco `sst_edge_test`.
- Telas e cenas seguem `DESIGN.md`. Impeccable é a única skill de estética.
- Three.js: uma Canvas por página, nada de setState em `useFrame`, `dispose` do que for criado à mão.
- Zero e "sem dado" são coisas diferentes: contador nulo ou minuto sem janela nunca vira zero (D-74).
- Turnos e fuso só em `packages/contracts/src/turnos.ts`; a regra de risco só em `packages/contracts/src/risco.ts`.
- Decisão que afete a monografia vai para `docs/DECISOES.md`.
- Trabalhar uma fase por vez: testes, screenshots em `docs/screenshots/<fase>/`, README, commit local e parada para revisão. Push só quando o Victor pedir (regra 7).
- Mensagem de commit sem a linha "Co-Authored-By: Claude". A configuração está em `.claude/settings.json`, na raiz do repositório.
