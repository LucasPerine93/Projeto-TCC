# Plataforma Confere

API, portal e site do TCC. Recebe eventos de uma placa de borda que observa capacete e colete e os organiza para a equipe de SST. É uma ferramenta de **apoio**, não um dispositivo de segurança funcional.

A API em Node e o PostgreSQL, que juntam os eventos de várias placas, são uma **prova de conceito para várias placas**. Na entrega do TCC não há servidor separado: a placa é uma só.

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
npm run e2e -w @sst/web   # site e portal no navegador (Playwright)
```

Os testes da API precisam do Docker no ar e usam um banco separado. A comparação da homografia com o código da borda precisa de Python com numpy; sem ele, esse teste é pulado.

Para o `e2e` acabar antes, rode os arquivos em grupos, cada um com portas e banco próprios: `E2E_GRUPO=1 npx playwright test portal` junto com `E2E_GRUPO=2 npx playwright test interesse`, em `apps/web`. O `estados` (vazio, carregando, erro e sem permissão) também pode ser dividido, com `-g "claro"` e `-g "escuro"`. Deixe o `site` por último, sozinho: ele desenha 3D por software e disputa a CPU com os outros. Ele também se divide, com `-g "1440 px"` e `-g "390 px"`. O `build` confere as travas de produção (e-mail e TCC), os endereços do site e o TCC ligado e desligado, em builds de teste. O limite de cada teste é 60 s.

O `e2e` sobe sozinho a API na porta 4010 (banco próprio `sst_edge_e2e_test`), a web na 5180, o simulador com controle na 4110 e a torre na 4210, carrega um histórico de 24 h **simulado** e grava as capturas em `docs/screenshots/fase-f/` (portal); as telas da F5 nos dois temas estão em `docs/screenshots/fase-f/f5/index.html`, feitas à parte, `fase-5/`, `site-novo/` (site e formulário) e `faseE/` (painel Interessados). As de `fase-6/` são do site antigo. As portas de desenvolvimento ficam livres.

## Estado

| Fase | Situação |
|---|---|
| 1. Fundação | Concluída |
| 2. Ingestão | Concluída |
| 3. Simulador da borda | Concluída |
| 4. Portal núcleo | Concluída |
| 5. Portal 3D | Concluída |
| 6. Site | Concluída |
| 7. Demonstração | Pronta para revisão |
| E. Formulário e painel de interessados | Pronta para revisão |
| Site novo | Pronto para revisão |

## Site

| Endereço | O que tem |
|---|---|
| `/` | A cena 3D em seis etapas, "Assistir" (50 s), a travessia, os 39 segundos, a montagem de hoje, quem fez e o contato |
| `/como-funciona` | A imagem em cinco folhas, o cabo da internet e o que o técnico vê |
| `/privacidade` | O que é guardado, o que ele não faz e o que ainda não foi medido |
| `/contato` | O formulário |

- `/?estatico=1` mostra a versão sem 3D, a mesma que aparece sem WebGL ou com movimento reduzido. O Three.js só carrega em `/`.
- **Voz do "Assistir":** `apps/web/public/voz/1.mp3` a `7.mp3`, um por legenda. É provisória, feita no ElevenLabs (plano grátis: uso não comercial e crédito obrigatório). Para trocar pela gravação, substitua os sete arquivos e mude `NARRACAO_IA` para `false` em `apps/web/src/site/narracao.ts` (D-119).
- **TCC no site:** desligado até ficar pronto. O PDF não vem com o projeto: os documentos do TCC estão fora do Git por enquanto (D-120), e os testes que leem o PDF são pulados sem ele. Quando o `TCC_OFICIAL.pdf` da raiz for a versão final, ligue `TCC_PRONTO` em `apps/web/src/site/contato.ts`: os links voltam (rodapé e Como funciona), e o build copia o PDF para `/tcc.pdf`. Se ele ainda tiver "PENDÊNCIA DA DUPLA", o build de produção falha e diz as páginas.
- **Créditos:** em `apps/web/src/site/Quem.tsx` e no rodapé (`Estrutura.tsx`). A foto da dupla entra em `Quem.tsx`, onde há um comentário.
- **Capa estática:** o `index.html` traz o cabeçalho e a abertura para aparecerem antes do JavaScript, só em `/`. Se mudar o texto da abertura em `Filme.tsx` ou o menu em `Estrutura.tsx`, mude lá também. O e2e avisa se divergirem.
- **Hospedagem:** o servidor precisa devolver o `index.html` para `/como-funciona`, `/privacidade`, `/contato` e as rotas do portal (`/app/...`), como faz o `vite preview`. A API não serve o site. A `public/404.html` é só para endereços que não existem. Com um domínio definido, acrescente `canonical`, `sitemap.xml` e a URL absoluta do `og:image`.
- **Formulário** ("Fale com a gente", no fim da página inicial e em `/contato`): mensagem, com três começos prontos, nome, e-mail e autorização desmarcada, com o aviso "Como usamos seus dados". Envia para `POST /api/v1/interesse`; se a API falhar, o texto fica no formulário. Limite de 30 envios por IP em 1 hora (`INTERESSE_LIMITE_HORA`).
- **E-mail do projeto:** fica em `apps/web/src/site/contato.ts` e ainda é [PREENCHER]. `npm run build -w @sst/web` falha até ele ser preenchido, de propósito. Para testar o build sem publicar: `npx vite build --mode teste` em `apps/web`, que grava em `node_modules/.build-teste`.
- **Medições** do site antigo nas metas B.9 (LCP, Lighthouse, FPS, contraste): [docs/ensaios/site-metas-B9.md](docs/ensaios/site-metas-B9.md).
- **Portão do júri:** [docs/JURY.md](docs/JURY.md).

## Portal

Em `http://localhost:5173/app`. Entre com um dos usuários de `.env.example`.

| Tela | Rota | Operador | Técnico | Admin |
|---|---|---|---|---|
| Painel | `/app` | sim, sem tratativas | sim | sim |
| Piso 3D ao vivo e mapa de calor | `/app/piso`, `/app/piso/calor` | sim | sim | sim |
| Replay (até 30 min) | `/app/piso/replay` | não | sim | sim |
| Ajustes gerais (meta, aviso, prazo, agrupamento) | `/app/ajustes` | só ver | muda, menos o agrupamento | muda |
| Como calculamos (definições, TC e outras medidas) | `/app/ajustes/calculos` | sim | sim | sim |
| Placa e câmera | `/app/ajustes/placa` | sim | sim | sim |
| Zonas | `/app/ajustes/zonas` | não | sim | sim |
| Ocorrências (casos do dia) e um caso | `/app/ocorrencias`, `/app/ocorrencias/:id` | sim, sem resolver | sim | sim |
| Registros da placa e um registro | `/app/ocorrencias/registros`, `/app/ocorrencias/:id/registro` | sim, sem evidência | sim | sim |
| Tratativas e ações corretivas | `/app/tratativas` | não | sim | sim |
| Análise | `/app/analise` | sim, sem as ações | sim | sim |
| Relatórios PDF e CSV | `/app/relatorios` | não | sim | sim |
| Auditoria | `/app/ajustes/auditoria` | não | não | sim |
| Interessados (contatos do site) | `/app/ajustes/interessados` | não | não | sim |

A permissão é decidida na API; o menu só esconde o que a API recusaria. A evidência (hash e metadados, nunca imagem) é consultada sob demanda, e toda consulta ou tentativa negada vai para a auditoria. A tela atualiza ao vivo por SSE (`/api/v1/portal/tempo-real`).

Os endereços antigos (`/app/eventos`, `/app/gemeo` e os outros) redirecionam. O portal abre no tema claro; a escolha do tema e dos blocos do Painel fica gravada na conta de cada pessoa.

No Painel ou em Ocorrências, abra um caso e use **Abrir tratativa**, **Só registrar** ou **Detecção errada**, com motivo. Também dá para marcar registros em **Ver por registro** e abrir a tratativa com eles. A tratativa só encerra quando nenhuma ação está pendente. Nada é apagado.

Em **Interessados**, o admin vê os contatos enviados pelo site, abre a mensagem, marca como respondido (ou volta para novo) e apaga de vez, com confirmação. Abrir, alterar e apagar vão para a auditoria só com o id do contato. Cada contato é apagado sozinho 12 meses depois de recebido.

Medidas (definições na tela **Como calculamos** e em [docs/DECISOES.md](docs/DECISOES.md), D-23, D-72 e D-77):

- **TC** = tempo com todo o EPI exigido ÷ tempo em que deu para ver.
- **Ocorrências** = EPI faltando + entrada em zona de risco. "Sem verificação" não conta e tem número próprio.
- **Por hora observada** = ocorrências ÷ horas em que a placa enviou janelas de observação, com ou sem gente no piso.
- **Tempo em risco** (D-72) = tempo somado das pessoas em zona de risco ou sem um EPI exigido. `GET /api/v1/portal/tempo-em-risco?de&ate&zona&turno` devolve total, parcelas, zonas, turnos, dias e horas em segundos; `null` é "sem dado" e zero é zero.

Tudo o que vem do simulador aparece com o selo **dados simulados**, inclusive no PDF. No cenário de demonstração, o PDF e a Análise dizem também **dados montados para demonstração**.

### Piso 3D (gêmeo digital)

Piso de 6 × 8 m em metros (x = largura, z = comprimento). As cápsulas são posições sem identidade, a 2 Hz. A cor diz o estado dos EPIs exigidos pela zona onde a cápsula está: vermelho (presença em zona de risco, com qualquer EPI), âmbar (EPI faltando), cinza (sem verificação), verde (com o EPI exigido) e neutro fora de zona com exigência. Arraste para girar; **De cima** e **Recentralizar** também funcionam pelo teclado. Sem WebGL, a tela mostra uma planta em SVG.

- **Mapa de calor:** células de 0,5 m. A base **Ocorrências** conta eventos com posição; **Permanência** conta segundos com alguém na célula (só 1 h ou 24 h, porque as posições ficam 24 h).
- **Replay:** até 30 min, com tocar, pausar, velocidade e barra de tempo. Cada abertura vai para a auditoria.
- **Zonas:** desenhe no piso ou digite os vértices (ajuste de 0,25 m), escolha severidade, se é zona de risco e os EPIs exigidos. Cada gravação cria uma versão nova; a placa recebe a mudança em até 5 s pelo `/edge/config`.

### Torre de sinalização simulada

```bash
npm run torre    # http://127.0.0.1:4200 (também sobe com npm run dev)
```

Mostra a torre Andon e um LED por zona, com o estado que o simulador da placa publica em `http://127.0.0.1:4100/sinal`, sem passar pela API. Sem mensagem por 5 s, mostra **Indisponível**. É sinalização demonstrativa: não aciona máquinas nem interrompe processos.

## Produção

Nada está publicado. Com `NODE_ENV=production`, a API e o seed recusam subir se alguma senha ou token ainda tiver o valor do `.env.example`, ou se `WEB_ORIGIN` faltar ou apontar para localhost. Atrás de um proxy, ajuste `trust proxy` em `apps/api/src/app.ts` antes de confiar no limite por IP do formulário (D-69).

## Demonstração

`npm run demo` percorre o roteiro da seção 4.1.7 do TCC contra a API e o PostgreSQL reais, com a placa simulada:

1. Configuração da câmera e do piso que a placa recebe do servidor.
2. Uma pessoa caminhando no Piso 3D, com a posição (X, Z) em metros.
3. Duas zonas com EPIs exigidos diferentes.
4. Falha curta do colete, que o filtro temporal ignora, e incerteza sustentada, que vira "sem verificação".
5. Entrada sem capacete na zona de risco e torre vermelha, decidida na placa.
6. O registro da ocorrência, com UUID, posição, zona e versão.
7. Tratativa com responsável e ação.
8. Queda de rede: a placa continua detectando e sinalizando, e os registros esperam a rede.
9. Volta da rede com uma resposta perdida de propósito: o reenvio volta como duplicata, sem linha repetida.
10. Limitações.

```bash
npm run demo                        # interativo: Enter entre os passos; no fim, os serviços ficam no ar até o próximo Enter
npm run demo -- --auto              # sem pausas; grava docs/ensaios/demo-roteiro.md
npm run demo -- --auto --capturas   # também grava docs/screenshots/fase-f/demo/
```

Pare o `npm run dev` antes: o roteiro usa as portas 4000, 5173, 4100 e 4200. O banco é só dele (`sst_edge_roteiro`), refeito no início de cada execução com as zonas originais: o de desenvolvimento não é lido nem alterado. Os registros e a tratativa do roteiro ficam ali até a próxima execução. A Outbox da placa vai para uma pasta temporária nova a cada execução, e o log dos serviços fica em `%TEMP%\sst-demo-*.log`. Cada passo confere o resultado pela API; o comando só termina com código 0 se todas as conferências passarem. Último relatório: [docs/ensaios/demo-roteiro.md](docs/ensaios/demo-roteiro.md). Os passos 1 e 2 na placa real (câmera, modelo e calibração) acontecem na SPA local da UNO Q; aqui aparece o que chega à plataforma.

## Simulador da borda

`apps/edge-sim` faz o papel da Arduino UNO Q. Trabalhadores abstratos andam no piso de 6 × 8 m, sem pessoas reais nem imagens. As regras seguem a Figura 6 do TCC (persistência de 1,5 s, estados de EPI com "não foi possível verificar") e cada evento entra numa Outbox SQLite antes de ser enviado. Tudo o que ele produz é **dado simulado**.

```bash
npm run sim                     # só o simulador (a API precisa estar no ar)
npm run sim:cenario -- todos    # ensaios F1 a F6
npm run sim:cenario -- F4 --m 500
npm run historico               # 60 dias de histórico simulado, até ontem (cerca de 1 min)
npm run historico -- --banco=sst_edge_historico   # o mesmo, em um banco separado
npm run historico -- --demonstracao               # CENÁRIO MONTADO, em sst_edge_demonstracao (DECISOES, D-83)

npm run portal:historico                    # abre o portal no histórico normal
npm run portal:demonstracao                 # abre o portal no cenário montado
npm run portal:demonstracao -- --antes      # a versão antiga (tag portal-antes), com os mesmos dados
npm run portal:demonstracao -- --zerar      # começa a cópia de novo, entre um participante e outro
```

Com o simulador ligado, `http://127.0.0.1:4100/estado` mostra a rede, a fila da Outbox e o sinal. `POST /rede/cair` e `POST /rede/voltar` simulam a queda do Wi-Fi. Com `SIM_RITMO=turno` o piso segue o ritmo do histórico, sem ninguém fora do turno; o padrão é movimento sem parar. Com `SIM_ROTEIRO=1` não há trabalhadores aleatórios: `POST /roteiro/pessoa` (`{x, z, helmet, vest, velocidade?, teleporte?}`) põe ou move uma pessoa e `DELETE /roteiro/pessoa` a retira. `POST /rede/perder-respostas` (`{n}`) descarta as próximas n respostas de lote de eventos depois de o servidor gravar, e `GET /outbox/ids` lista os IDs e o estado de cada evento na Outbox. A Outbox fica em `%LOCALAPPDATA%\sst-edge-sim` (ou em `SIM_DATA_DIR`).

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

Sessão em cookie `sst_sessao` (httpOnly, SameSite=Strict, 12 h). Rotas em `/api/v1/auth` (`login`, `logout`, `me`) e `/api/v1/portal` (`painel`, `dispositivos`, `planta`, `eventos`, `incidentes`, `acoes`, `usuarios`, `indicadores`, `tempo-em-risco`, `relatorios/eventos.csv`, `relatorios/periodo.pdf`, `auditoria`, `tempo-real`, `gemeo`, `calor`, `replay`, `zonas`, `interessados`). O formulário do site usa `POST /api/v1/interesse`, sem sessão. `tempo-real` também envia as mensagens `rastro` e `zona`. Erros: `401 UNAUTHENTICATED` ou `INVALID_CREDENTIALS`, `403 FORBIDDEN` ou `ORIGIN_REJECTED`, `409 EVENT_ALREADY_LINKED`, `ACTIONS_PENDING`, `INCIDENT_CLOSED` ou `ZONE_VERSION_CONFLICT`, `422 EVENT_UNKNOWN`, `USER_UNKNOWN` ou `ZONE_OUT_OF_FLOOR`, `400 PERIOD_INVALID`, `429 RATE_LIMITED`.

## Documentos

[PRODUCT.md](PRODUCT.md), [DESIGN.md](DESIGN.md), [docs/DECISOES.md](docs/DECISOES.md), [CLAUDE.md](CLAUDE.md)
