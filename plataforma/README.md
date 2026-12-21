# Plataforma SST Edge

API, portal e site do TCC. Recebe eventos de uma placa de borda que observa capacete e colete e os organiza para a equipe de SST. É uma ferramenta de **apoio**, não um dispositivo de segurança funcional.

## Rodar

Requisitos: Node 22.13 ou mais novo e Docker Desktop aberto.

```bash
cd plataforma
npm install
npm run dev
```

O comando cria o `.env`, sobe o PostgreSQL (porta 5433), aplica migrações, carrega o seed e abre a API em `http://127.0.0.1:4000` e a web em `http://localhost:5173`, e liga o simulador da placa (dados simulados). Usuários e senhas de desenvolvimento estão em `.env.example`.

## Testar

```bash
npm test
npm run typecheck
npm run e2e -w @sst/web   # portal no navegador (Playwright)
```

Os testes da API precisam do Docker no ar e usam um banco separado. A comparação da homografia com o código da borda precisa de Python com numpy; sem ele, esse teste é pulado.

O `e2e` sobe sozinho a API na porta 4010 (banco `sst_edge_test`), a web na 5180 e o simulador com controle na 4110, carrega um histórico de 24 h **simulado** e grava as capturas em `docs/screenshots/fase-4/`. As portas de desenvolvimento ficam livres.

## Estado

| Fase | Situação |
|---|---|
| 1. Fundação | Concluída |
| 2. Ingestão | Concluída |
| 3. Simulador da borda | Concluída |
| 4. Portal núcleo | Pronta para revisão |
| 5. Portal 3D | Pendente |
| 6. Site | Pendente |
| 7. Demonstração | Pendente |

A página inicial em `/` é provisória; o site é a Fase 6.

## Portal

Em `http://localhost:5173/app`. Entre com um dos usuários de `.env.example`.

| Tela | Rota | Operador | Técnico SST | Admin |
|---|---|---|---|---|
| Visão geral | `/app` | sim | sim | sim |
| Linha do tempo e evento | `/app/eventos`, `/app/eventos/:id` | sim, sem evidência | sim | sim |
| Incidentes e ações corretivas | `/app/incidentes` | não | sim | sim |
| Indicadores | `/app/indicadores` | sim | sim | sim |
| Relatórios PDF e CSV | `/app/relatorios` | não | sim | sim |
| Auditoria | `/app/auditoria` | não | não | sim |

A permissão é decidida na API; o menu só esconde o que a API recusaria. A evidência (hash e metadados, nunca imagem) é consultada sob demanda, e toda consulta ou tentativa negada vai para a auditoria. A tela atualiza ao vivo por SSE (`/api/v1/portal/tempo-real`).

Na linha do tempo, marque eventos e use **Abrir incidente**. No incidente, registre ações corretivas; ele só encerra quando nenhuma ação está pendente. Um evento pode ser marcado como **detecção incorreta**, com motivo, sem ser apagado.

Indicadores (definições em [docs/DECISOES.md](docs/DECISOES.md), D-23):

- **TC** = amostras conformes ÷ (amostras − indeterminadas).
- **Ocorrências** = EPI exigido não detectado + entrada em zona de risco + não foi possível verificar.
- **Por hora observada** = ocorrências ÷ horas em que a placa enviou janelas de observação.

Tudo o que vem do simulador aparece com o selo **dados simulados**, inclusive no PDF.

## Simulador da borda

`apps/edge-sim` faz o papel da Arduino UNO Q. Trabalhadores abstratos andam no piso de 6 × 8 m, sem pessoas reais nem imagens. As regras seguem a Figura 6 do TCC (persistência de 1,5 s, estados de EPI com "não foi possível verificar") e cada evento entra numa Outbox SQLite antes de ser enviado. Tudo o que ele produz é **dado simulado**.

```bash
npm run sim                     # só o simulador (a API precisa estar no ar)
npm run sim:cenario -- todos    # ensaios F1 a F6
npm run sim:cenario -- F4 --m 500
```

Com o simulador ligado, `http://127.0.0.1:4100/estado` mostra a rede, a fila da Outbox e o sinal. `POST /rede/cair` e `POST /rede/voltar` simulam a queda do Wi-Fi. A Outbox fica em `%LOCALAPPDATA%\sst-edge-sim` (ou em `SIM_DATA_DIR`).

Os ensaios sobem a API real num banco separado (`sst_edge_test`) e gravam o relatório em [docs/ensaios/F1-F6-simulador.md](docs/ensaios/F1-F6-simulador.md). Validam a lógica de Outbox, ACK parcial e deduplicação. **Não substituem** o ensaio E4 na placa (P18).

| Falha | O que o ensaio faz |
|---|---|
| F1 | Gera eventos sem rede e sem pendrive; confere que todos ficaram na Outbox interna |
| F2 | Envia parte, fecha e reabre a Outbox; compara IDs e conteúdo antes e depois |
| F3 | Derruba a rede por 0,5, 1 e 2 s; mede o tempo de recuperação |
| F4 | O servidor grava, mas a resposta se perde; o reenvio volta como duplicata |
| F5 | Reenvia cada evento quatro vezes |
| F6 | Mistura 3 eventos malformados num lote válido; só eles ficam FAILED |

## API da borda

Todas as rotas exigem `Authorization: Bearer <token-do-dispositivo>`, e o `deviceId` do corpo precisa ser o do token.

| Rota | O que faz | Repetir a chamada |
|---|---|---|
| `POST /api/v1/edge/events/batch` | Até 100 eventos e 256 KB. Responde `acceptedEventIds`, `duplicateEventIds` e `rejectedEvents` | Não cria linha nova |
| `POST /api/v1/edge/telemetry` | CPU, temperatura, RAM, disco, FPS e fila da Outbox | Não duplica (chave: instante) |
| `POST /api/v1/edge/heartbeat` | Marca a placa como vista e devolve a hora do servidor | — |
| `GET /api/v1/edge/config` | Zonas vigentes, regras, piso e `configVersion` | — |
| `POST /api/v1/edge/observations` | Agregados por janela, denominador da conformidade | Substitui a janela |
| `POST /api/v1/edge/tracks` | Posições temporárias sem identidade | Não duplica |

Respostas de erro: `401 DEVICE_UNAUTHORIZED`, `403 DEVICE_MISMATCH`, `400 SCHEMA_INVALID` ou `INVALID_JSON`, `413 BATCH_TOO_LARGE` ou `PAYLOAD_TOO_LARGE`, `422 ZONE_UNKNOWN`, `429 RATE_LIMITED` e `503` em falha interna. Em qualquer erro, a borda deve manter os eventos pendentes.

Para receber a placa real pela rede local, defina `API_HOST=0.0.0.0` no `.env`. A comunicação é HTTP sem TLS; use só em rede local confiável.

## API do portal

Sessão em cookie `sst_sessao` (httpOnly, SameSite=Strict, 12 h). Rotas em `/api/v1/auth` (`login`, `logout`, `me`) e `/api/v1/portal` (`visao-geral`, `dispositivos`, `planta`, `eventos`, `incidentes`, `acoes`, `usuarios`, `indicadores`, `relatorios/eventos.csv`, `relatorios/periodo.pdf`, `auditoria`, `tempo-real`). Erros: `401 UNAUTHENTICATED` ou `INVALID_CREDENTIALS`, `403 FORBIDDEN` ou `ORIGIN_REJECTED`, `409 EVENT_ALREADY_LINKED`, `ACTIONS_PENDING` ou `INCIDENT_CLOSED`, `422 EVENT_UNKNOWN` ou `USER_UNKNOWN`, `429 RATE_LIMITED`.

## Documentos

[PRODUCT.md](PRODUCT.md), [DESIGN.md](DESIGN.md), [docs/DECISOES.md](docs/DECISOES.md), [CLAUDE.md](CLAUDE.md)
