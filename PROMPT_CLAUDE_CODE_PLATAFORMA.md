# Prompt para o Claude Code (VS Code) — Plataforma SST Edge: portal, API e site com 3D

Este arquivo tem duas partes:

- **Parte A — para vocês:** o que preparar antes de colar o prompt (skills, ferramentas e arquivos).
- **Parte B — o prompt:** copie tudo a partir de "INÍCIO DO PROMPT" até "FIM DO PROMPT" e cole no Claude Code.

---

## PARTE A — Preparação (fazer uma vez)

### A.1 Ferramentas no computador

1. **Node.js 22 LTS ou mais novo** (`node -v`).
2. **Docker Desktop**, para subir o PostgreSQL sem instalar nada além dele.
3. **Git**, com o repositório do TCC versionado. Façam um commit e criem uma *tag* antes de começar, por exemplo `git tag mvp-v1` (Fase 0 do relatório).
4. **VS Code** com a extensão oficial do Claude Code.
5. **ffmpeg** no PATH e **Playwright com Chromium** (`npx playwright install chromium`). São usados pelos screenshots, pelo `/jury` e pela skill Animate.
6. *(Opcional, só para o pacote 3D da A.3)* **Blender 4.2 ou mais novo**, que é gratuito.

### A.2 Arquivos que o Claude Code precisa enxergar

Coloquem na raiz do repositório (a mesma pasta do `app.yaml`):

- `TCC_OFICIAL.md`, que já está lá;
- `LEVANTAMENTO_TECNICO_TCC.md`, que já está lá;
- uma cópia do `Relatorio_Tecnico_Analise_e_Expansao_TCC_Edge_EPI.pdf`, dentro de uma pasta `docs/`.

### A.3 Skills (as do vídeo + as técnicas de 3D e animação)

Comandos com `/` rodam dentro do Claude Code. Os que começam com `npx` ou `git` rodam no terminal, na raiz do repositório. Usem **um único método por skill** (plugin ou `npx`), porque instalar pelos dois faz a skill aparecer duplicada.

> **Regra de ouro:** Impeccable, Taste Skill, Hallmark, frontend-design e /awwwards são todas "skills de gosto" e cada uma tem suas próprias regras. Com várias ativas ao mesmo tempo, elas brigam e o resultado fica incoerente. Instalem **só o Impeccable** como skill de design principal.

**Pacote essencial (instalar antes da Fase 1)**

| Skill | Papel no projeto | Instalação |
|---|---|---|
| **Impeccable** (vídeo, item 1) | Skill de design principal: direção estética, `/impeccable critique`, `/impeccable audit`, `/impeccable polish` e o editor visual `/impeccable live` | `npx impeccable install` (depois rodar `/impeccable init` dentro do Claude Code) ou `/plugin marketplace add pbakaus/impeccable` |
| **/jury** (vídeo, item 2) | Banca crítica: dá ao site uma nota no critério do Awwwards a partir do que aparece no navegador. Vira o portão de qualidade da Fase 6 | `npx skills add juliobsz/skills --skill jury` |
| **GSAP skills** (oficiais) | ScrollTrigger, timelines e `prefers-reduced-motion` corretos | `/plugin marketplace add greensock/gsap-skills` e instalar pelo `/plugin` |
| **three-agent-skills** | Regras de desempenho e memória do React Three Fiber e do Three.js | `npx skills add https://github.com/emalorenzo/three-agent-skills` |
| **shadcn MCP + React Bits** (vídeo, item 4) | Componentes prontos do portal (tabelas, diálogos, formulários) e alguns efeitos animados do React Bits no site | dentro de `plataforma/apps/web`: `npx shadcn@latest mcp init --client claude` e o registro `"@react-bits": "https://reactbits.dev/r/{name}.json"` no `components.json` (o Claude Code faz isso na Fase 1) |

**Referência sem instalar nada**

| Recurso | Como usar |
|---|---|
| **Awesome DESIGN.md** (vídeo, item 5): `github.com/VoltAgent/awesome-design-md` (o React Bits do item 4 é `github.com/DavidHDev/react-bits`, usado pelo registro do shadcn) | Não tem um DESIGN.md da Palantir nem da Intenseye. O valor está no **formato**: o prompt manda o Claude Code escrever o `plataforma/DESIGN.md` do projeto nesse padrão antes de qualquer tela. Vale abrir dois ou três DESIGN.md de sites escuros e técnicos para comparar |

**Pacote 3D opcional (Fase 6b, só se sobrar tempo)**

| Skill | Ideia de uso no TCC | Instalação |
|---|---|---|
| **Blueprint** (vídeo, item 10) | Transformar a planta da sala ou do laboratório da demonstração em ambiente 3D, como cenário do gêmeo digital | `npx skills add Nyxera0x/blueprint -g -a claude-code` (precisa do Blender) |
| **AnyMachine** (vídeo, item 8): `github.com/apekshik/anymachine` | Gerar uma máquina articulada (prensa, braço robótico) como a "máquina de risco" dentro da zona | Peçam ao Claude Code: *"leia o README de https://github.com/apekshik/anymachine e instale a skill do jeito que ele indica"*. Se o repositório tiver pasta de skills, `npx skills add apekshik/anymachine` também funciona (precisa do Blender) |
| **Blender to Web** (vídeo, item 9): repositório `cth9191/blender-to-...` | Levar o modelo do Blender para o React Three Fiber comprimido em GLB | O link da descrição veio cortado. Abram o link original do vídeo para ver o nome completo (provavelmente `cth9191/blender-to-web`) e peçam ao Claude Code para instalar pelo README. Alternativa já confirmada: `npx skills add freshtechbro/claudedesignskills --skill blender-web-pipeline` |
| **Oil Motion** (vídeo, item 6) | Hero com a placa UNO Q se "desmontando" conforme o scroll | `git clone https://github.com/oil-oil/oil-motion` para dentro de `.claude/skills/`. **Atenção:** ele gera vídeo por IA com uma API paga (ZenMux) e precisa de fotos da placa |

**Para a apresentação (Fase 8, opcional)**

| Skill | Uso | Instalação |
|---|---|---|
| **Animate** (vídeo, item 7) | Vídeo explicativo de 45 a 60 s, "do pixel ao piso", para abrir a apresentação à banca | `/plugin marketplace add cth9191/animate` e depois `/plugin install animate@animate` |

**O que eu NÃO recomendo para este projeto**
- **Site Clone** (item 3): reconstruir o site da Palantir ou da Intenseye copiaria marca, textos e imagens de terceiros, e a banca pode ver isso como plágio. Para estudar a estrutura deles bastam o DESIGN.md e o `/impeccable critique` sobre o site de vocês.
- **Taste Skill e Hallmark** (item 1): são boas, mas fazem o mesmo papel do Impeccable. Se quiserem testar, troquem o Impeccable por uma delas em vez de somar. O Hallmark se instala com `npx skills add https://github.com/nutlope/hallmark --skill hallmark`; o Taste Skill com `npx skills add https://github.com/Leonxlnx/taste-skill`.
- **/awwwards** (item 2): o Impeccable já cumpre esse papel. Do par do vídeo, fiquem só com o `/jury`.

Skills de terceiros rodam scripts na máquina de vocês, então deem uma olhada no `SKILL.md` antes de instalar. Depois de instalar, rodem `/reload-plugins` (ou reiniciem o Claude Code) e confiram com `/plugin` e `/mcp`.

### A.4 Como rodar

1. Abram o VS Code na raiz do repositório e iniciem o Claude Code.
2. Ativem o **modo de planejamento** (Shift+Tab até aparecer *plan mode*).
3. Colem a Parte B inteira.
4. Revisem o plano que ele devolver e só então aprovem a execução.
5. Trabalhem **uma fase por vez**. No fim de cada fase, peçam: "rode os testes, tire os screenshots e me mostre o que ficou pronto".
6. Façam um commit ao fim de cada fase aprovada.

---

## PARTE B — O PROMPT

```text
===================== INÍCIO DO PROMPT =====================

Você é um engenheiro full-stack sênior e designer de interfaces com experiência em WebGL/Three.js, React Three Fiber, GSAP e sistemas industriais de Segurança e Saúde no Trabalho (SST). Vamos construir a PARTE PLANEJADA de um TCC de engenharia: a plataforma de gestão que recebe eventos de um dispositivo de borda (Arduino UNO Q) que detecta EPI (capacete e colete) por visão computacional e projeta a posição dos trabalhadores no piso em metros por homografia.

## B.1 Fontes de verdade (leia antes de planejar)

Leia nesta ordem e trate como contrato:
1. `TCC_OFICIAL.md` — principalmente a seção 3.6 (arquitetura de expansão), 3.4 (homografia e cena 3D atual), 4.1 (testes) e 5.2 (mini-RIPD/LGPD).
2. `docs/Relatorio_Tecnico_Analise_e_Expansao_TCC_Edge_EPI.pdf` — contrato de eventos, entidades, portal, automação, testes e roteiro de demonstração.
3. `LEVANTAMENTO_TECNICO_TCC.md` — o que já existe na borda (Python + SPA local em `assets/`).
Se houver conflito, o relatório e a seção 3.6 do TCC prevalecem para a parte nova. Se algo não estiver definido, pergunte antes de inventar.

## B.2 Regras invioláveis

1. NÃO altere nada em `python/`, `assets/`, `app.yaml` ou nos documentos do TCC. Todo o código novo vai em uma pasta nova: `plataforma/`.
2. O sistema é ferramenta COMPLEMENTAR de apoio ao monitoramento de SST. Nenhum texto, tela ou animação pode sugerir que ele é dispositivo de segurança funcional certificado, que para máquinas, aciona disjuntores ou que "evita acidentes". Use "apoio", "sinalização demonstrativa", "eventos observados".
3. Nenhum número inventado apresentado como real. Toda métrica de demonstração deve vir do simulador e ser rotulada na interface como "dados simulados". O site institucional não pode exibir resultados de precisão, FPS ou ROI que não foram medidos; use placeholders explícitos ("aguardando ensaios").
4. Privacidade: nenhuma identidade nominal ligada a eventos, nenhum reconhecimento facial, nenhuma foto de pessoa real no site. Trabalhadores aparecem como formas abstratas (cápsulas/silhuetas) e rastros temporários. Evidências no portal são acessíveis só a papéis autorizados e todo acesso vai para o AuditLog.
5. A autorização é sempre aplicada no backend, nunca só no frontend.
6. Estados de EPI são ternários: PRESENT, NOT_DETECTED, UNKNOWN. "Não foi possível verificar" nunca vira "sem EPI".

## B.3 Escopo — o que construir

Monorepo em `plataforma/` com npm workspaces:

1. `apps/api` — serviço de ingestão e API do portal.
2. `apps/web` — uma única aplicação React com duas áreas:
   a) site institucional público ("/"), com experiência 3D de scroll;
   b) portal autenticado ("/app/..."), com gestão e 3D operacional.
3. `apps/edge-sim` — simulador da borda: gera trabalhadores andando no piso, estados de EPI, entradas em zona, telemetria e eventos com UUID, grava em uma Outbox local (SQLite) e sincroniza em lotes com a API, exatamente como a UNO Q fará. Deve permitir simular queda de rede, reenvio, lote parcialmente rejeitado e reinício.
4. `apps/signal-sim` (opcional, Fase 5) — painel web que imita a torre Andon e os LEDs de zona, assinando o mesmo canal de alertas. Serve para a demonstração antes do ESP32 existir.
5. `packages/contracts` — schemas zod compartilhados (eventos, lotes, respostas) e tipos TypeScript.

## B.4 Stack (fixa, não troque sem perguntar)

- Node.js 22+, TypeScript em tudo, npm workspaces.
- API: Express 5, zod para validação, Prisma + PostgreSQL 16 (via `docker-compose.yml`), pino para logs, helmet, rate limit nas rotas de login e ingestão, argon2 ou bcrypt para senhas, tokens de dispositivo armazenados só como hash.
- Tempo real do portal: Server-Sent Events ou Socket.IO (escolha um e justifique no plano).
- Web: Vite + React + TypeScript, React Router, TanStack Query, Zustand, Tailwind CSS v4 + shadcn/ui (base dos componentes do portal, com o tema do DESIGN.md aplicado; nada de visual shadcn padrão). Efeitos do registro @react-bits via shadcn MCP só onde explicam algo, no máximo 3 no site inteiro.
- 3D: three, @react-three/fiber, @react-three/drei, @react-three/postprocessing. Base em geometria procedural, para o site funcionar sem nenhum modelo externo. Modelos do Blender (Fase 6b) entram só como camada extra, em GLB comprimido com gltf-transform (meshopt/draco), menos de 2 MB cada, carregados sob demanda e sempre com o fallback procedural.
- Animação: GSAP + ScrollTrigger e Lenis para scroll suave no site institucional.
- Gráficos do portal: uma biblioteca leve (por exemplo visx ou ECharts); justifique a escolha.
- Testes: Vitest + Supertest na API, Vitest no simulador, Playwright para fluxos do portal e screenshots do site.

## B.5 Contrato de ingestão (implementar exatamente)

POST /api/v1/edge/events/batch
Authorization: Bearer <token-do-dispositivo>

Corpo:
{
  "deviceId": "uno-q-001",
  "batchId": "uuid",
  "events": [{
    "eventId": "uuid",
    "eventType": "PPE_MISSING" | "ZONE_INTRUSION" | "EVENT_RESOLVED" | "INDETERMINATE",
    "capturedAt": "ISO-8601 UTC",
    "zoneId": "Z03",
    "zoneVersion": 4,
    "homographyVersion": 2,
    "modelVersion": "ei-model-1127250-2",
    "position": { "x": 2.45, "z": 3.18 },
    "ppe": { "helmet": "PRESENT|NOT_DETECTED|UNKNOWN", "vest": "PRESENT|NOT_DETECTED|UNKNOWN" },
    "confidence": { "person": 0.94, "helmet": 0.91, "vest": null }
  }]
}

Resposta 200:
{ "requestId": "uuid", "acceptedEventIds": [], "duplicateEventIds": [], "rejectedEvents": [{ "eventId": "uuid", "reason": "SCHEMA_INVALID", "retryable": false }] }

Regras: validar cada evento individualmente; idempotência por restrição UNIQUE em eventId no PostgreSQL (duplicata nunca cria linha); limite de tamanho do lote; a borda só marca SYNCED o que vier em accepted ou duplicate. Também criar:
- POST /api/v1/edge/telemetry (CPU, temperatura, RAM, disco, FPS, outboxPending)
- GET /api/v1/edge/config (zonas e regras vigentes com versão, para a borda baixar)
- POST /api/v1/edge/heartbeat

## B.6 Modelo de dados (Prisma)

Implementar as entidades da Tabela 13 do TCC: Device, Site, Zone (polygonXZ como JSON de vértices em metros + version), ZoneEpiRule (epiType, required, effectiveFrom, version), EpiType, DetectionEvent (eventId @id @db.Uuid, capturedAt Timestamptz, estados com enum EpiAssessment, confianças, versões, xMeters, zMeters), Incident, CorrectiveAction, ObservationAggregate (periodStart, zoneId, totalSamples, compliantSamples, unknownSamples), DeviceMetric, User, Role, AuditLog e EpiDelivery (opcional, separado da detecção). Índices em (deviceId, capturedAt) e (zoneId, capturedAt). Seed com um site, uma área, três zonas, regras, usuários de cada papel (admin, técnico SST, operador) e senhas de desenvolvimento lidas de `.env.example`.

## B.7 Portal autenticado ("/app") — telas

1. Login (papéis: admin, técnico SST, operador).
2. Visão geral: saúde dos dispositivos (online/offline pelo heartbeat, temperatura, FPS, fila da Outbox), eventos recentes ao vivo, indicadores do período.
3. Gêmeo digital 3D ao vivo: piso calibrado em metros, zonas extrudadas com cor de severidade, trabalhadores como cápsulas com cor de estado (verde = conforme, âmbar = um EPI não detectado, vermelho = zona de risco sem EPI exigido, cinza = UNKNOWN), rastro curto, frustum da câmera desenhado no espaço, suavização de movimento e limites de câmera (OrbitControls com min/max distance e maxPolarAngle).
4. Editor de zonas: desenhar polígonos clicando sobre o piso 3D (vértices em metros, snap opcional a grade de 0,25 m), editar vértices, definir EPIs exigidos e severidade, salvar como nova versão. Validar polígono (mínimo 3 vértices, sem autointerseção).
5. Linha do tempo de eventos com filtros (data, zona, tipo, dispositivo, estado).
6. Incidentes: agrupar eventos, responsável, prazo, status; ações corretivas com conclusão; marcação de "detecção incorreta" com motivo (oclusão, associação errada, reflexo, roupa semelhante).
7. Indicadores: distribuição por tipo (nome correto: "distribuição percentual por tipo de ocorrência registrada"), taxa de conformidade observada TC = compliant / (total − unknown), taxa de indeterminação, tempo de resposta, eventos por hora de observação. Nunca "acidentes evitados".
8. Mapa de calor 3D no piso (InstancedMesh em células de 0,5 m), deixando explícito o que é contado (eventos, observações ou permanência).
9. Replay 3D: escolher um intervalo e reproduzir trilhas com controle de tempo (play, pausa, velocidade, scrubber).
10. Relatórios PDF/CSV gerados no servidor e auditoria (quem viu, exportou ou excluiu evidência).

## B.8 Site institucional ("/") — experiência 3D de scroll

Referências de linguagem visual: Palantir (sobriedade quase monocromática, tipografia editorial grande e precisa, muito espaço negativo, tom institucional e técnico, nada de "fofura") e Intenseye (quadros de câmera com rótulos técnicos e carimbo de data/hora, chips "LIVE", métricas em tipografia grande, privacidade como tema de primeira linha). Não copie layout, textos, marcas ou imagens desses sites: use só como referência de nível.

Conceito central (assinatura visual do projeto): "DO PIXEL AO PISO". A homografia é o diferencial técnico do TCC e deve ser o fio condutor da narrativa 3D. Roteiro de seções, todas ligadas ao scroll com GSAP ScrollTrigger + Lenis e uma única cena R3F persistente ao fundo:

1. Hero: piso industrial em wireframe fino, visto de cima, com cápsulas andando. Título curto e forte. CTA "Ver a demonstração" e "Ler o TCC".
2. O problema: a lacuna entre entregar o EPI (registro da NR-6) e usá-lo. Use os dados oficiais do MTE já citados no TCC (série 2016–2025), com a fonte visível. Nenhum outro número.
3. A câmera: a câmera virtual desce até o ponto de vista da câmera física; aparece o "plano da imagem" com caixas de detecção estilizadas e rótulos tipo "CAM-01 · LIVE".
4. Do pixel ao piso: os 4 pontos de calibração acendem, uma grade de pixels se projeta e se deforma até assentar no piso em metros (animação da homografia), com a equação H mostrada de forma elegante.
5. Zonas e regras: polígonos sobem do piso, uma cápsula entra numa zona sem capacete, o estado passa por SUSPEITO → CONFIRMADO, a torre Andon na cena acende.
6. Offline-first: a conexão "cai" (linha some), eventos se empilham na Outbox da placa, a rede volta e os pacotes sobem sem duplicar.
7. Gestão: o evento vira incidente e ação corretiva no portal (mockup do portal real, não imagem genérica).
8. Privacidade por padrão: sem reconhecimento facial, processamento local, minimização; texto alinhado ao mini-RIPD.
9. Escopo honesto: "ferramenta de apoio, não dispositivo de segurança funcional"; limitações principais.
10. Rodapé com créditos do TCC (campos [PREENCHER] para instituição, autores e orientador).

Direção de arte (defina os tokens no plano e mantenha consistência):
- Base escura em grafite quase preto, texto em off-white, UMA cor de acento de sinalização (âmbar de segurança). Verde/âmbar/vermelho/cinza ficam reservados aos estados de EPI e nunca são usados como decoração.
- Tipografia: uma serifada editorial para títulos grandes, uma grotesca neutra para texto e uma monoespaçada para rótulos técnicos (coordenadas, timestamps, IDs). Fontes locais (self-hosted), sem CDN.
- Linhas finas de 1 px, grades técnicas, coordenadas em metros como ornamento funcional.
- Movimento com propósito: cada animação explica um passo do sistema. Easing suave, nada de quique.
Proibido: gradiente roxo, glow neon genérico, glassmorphism em tudo, texto com gradiente, emojis como ícone, badges "Novo ✨", blobs, partículas sem significado, títulos em caixa-alta espaçada em todo lugar, depoimentos falsos, logos de clientes falsos.

## B.9 Qualidade técnica do 3D e acessibilidade

- Uma única <Canvas> por página; dpr limitado a [1, 2]; frameloop "demand" no portal quando não houver animação; InstancedMesh para trabalhadores e células de calor; dispose de geometrias e materiais; nada de setState dentro de useFrame.
- Carregar a cena depois do conteúdo principal (lazy + Suspense) com placeholder estático.
- Fallback sem WebGL e com prefers-reduced-motion: versão estática/ilustrada da mesma narrativa, com o texto completo.
- Metas: 60 fps em notebook comum, LCP < 2,5 s, Lighthouse ≥ 90 em acessibilidade e boas práticas no site institucional; contraste AA; navegação por teclado no portal; textos em pt-BR.

## B.10 Fases e critérios de aceite

Trabalhe em fases. Ao fim de cada uma: rode os testes, gere screenshots com Playwright (desktop 1440 px e mobile 390 px) em `plataforma/docs/screenshots/<fase>/`, atualize `plataforma/README.md` e pare para eu revisar.

- Fase 1 — Fundação: monorepo, docker-compose do PostgreSQL, Prisma schema + migração + seed, `packages/contracts`. Aceite: `npm run dev` sobe tudo; seed carrega.
- Fase 2 — Ingestão: rotas da borda, autenticação de dispositivo, idempotência e ACK parcial. Aceite: testes cobrindo lote válido, duplicata (não cria linha), lote parcialmente rejeitado, token inválido e lote grande demais.
- Fase 3 — Simulador da borda: Outbox SQLite, envio em lotes com backoff e jitter, cenários de falha (rede cai, resposta perdida, reinício, reenvio). Aceite: os casos F1–F6 do Capítulo 4 do TCC reproduzíveis por comando e com relatório de perda = 0 e duplicidade = 0.
- Fase 4 — Portal núcleo: login/RBAC, visão geral, linha do tempo, incidentes e ações corretivas, auditoria. Aceite: técnico trata um evento de ponta a ponta; operador não vê evidências.
- Fase 5 — Portal 3D: gêmeo digital ao vivo, editor de zonas versionado, mapa de calor, replay, signal-sim. Aceite: zona editada no portal chega ao simulador via /edge/config e muda o comportamento dele.
- Fase 6 — Site institucional 3D: roteiro B.8 completo, fallback e reduced-motion. Aceite: screenshots de cada seção; metas de B.9 medidas e anotadas; `/impeccable audit` sem anti-padrões pendentes; e o portão de qualidade do `/jury` (abaixo).
  Portão /jury: rode `/jury` no site local. Se a nota estimada for menor que 8,0, leia o scorecard, corrija os 3 pontos de maior peso e rode de novo. No máximo 3 ciclos; se não chegar a 8,0, pare e me mostre o scorecard com o que falta. Registre as notas em `plataforma/docs/JURY.md`. A nota é estimativa do próprio agente e nunca aparece no site.
- Fase 6b (opcional, só com minha autorização) — Assets 3D: cenário a partir da planta do laboratório (Blueprint) e uma máquina articulada (AnyMachine) no Blender, exportados para web (Blender to Web / blender-web-pipeline). Aceite: GLB < 2 MB cada, FPS e LCP da Fase 6 mantidos, fallback procedural funcionando com o GLB desligado.
- Fase 7 — Demonstração: script `npm run demo` que executa o roteiro da seção 4.1.7 do TCC (zonas → evento → torre → incidente → queda de rede → ressincronização sem duplicar).
- Fase 8 (opcional) — Vídeo da apresentação: com a skill Animate, um vídeo de 45 a 60 s "do pixel ao piso" (1920×1080, MP4) com a mesma direção de arte do DESIGN.md, sem locução inventada e sem números não medidos. Salvar em `plataforma/docs/video/`.

## B.11 Como trabalhar comigo

- Comece em modo de planejamento: leia as fontes, liste decisões em aberto (as da seção 3.6.10 do TCC), proponha a estrutura de pastas e a direção de arte (paleta, fontes, 3 telas-chave descritas) e espere minha aprovação.
- Antes de qualquer tela, escreva `plataforma/DESIGN.md` no formato do awesome-design-md (tema visual e atmosfera, paleta com papéis, tipografia, espaçamento, componentes, movimento, profundidade/3D, o que fazer e o que não fazer), seguindo B.8. Todo componente e toda cena 3D leem desse arquivo. Mostre-o para minha aprovação.
- Crie `plataforma/CLAUDE.md` com as regras invioláveis, comandos e convenções, para manter consistência entre sessões.
- Commits pequenos por fase, mensagens em português.
- Se uma decisão afetar o texto do TCC (ex.: escolha entre SSE e Socket.IO, formato do polígono), registre em `plataforma/docs/DECISOES.md` para eu levar à monografia.
- Antes de dizer que algo está pronto, rode, teste e olhe os screenshots.

## B.12 Skills

Use as skills instaladas assim:
- Impeccable: única skill de direção estética. Use-a para escrever o DESIGN.md, rode `/impeccable critique` ao fim de cada tela importante e `/impeccable polish` antes de fechar as Fases 4, 5 e 6. Não carregue outra skill de gosto ao mesmo tempo.
- /jury: só como portão da Fase 6 (e, se eu pedir, no portal). Nunca para construir.
- GSAP skills: toda animação de scroll e timeline.
- r3f-best-practices e three-best-practices: toda cena 3D, no site e no portal.
- shadcn MCP: para buscar e instalar componentes do shadcn e do @react-bits. Sempre adapte ao DESIGN.md depois de instalar.
- Blueprint, AnyMachine, Blender to Web, Oil Motion e Animate: só nas fases opcionais 6b e 8, e só quando eu pedir.
Se alguma regra de skill conflitar com B.2, B.2 prevalece. Se conflitar com o DESIGN.md aprovado, o DESIGN.md prevalece.

===================== FIM DO PROMPT =====================
```
