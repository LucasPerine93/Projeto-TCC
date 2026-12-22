# Decisões da plataforma

Registro para levar à monografia. "Impacto no texto" indica o que muda no TCC.

| ID | Decisão | Motivo | Impacto no texto |
|---|---|---|---|
| D-01 | API e PostgreSQL em notebook ou PC local | Já indicado em 3.6.1; não disputa CPU com a inferência | Fecha um item do P24 |
| D-02 | Tempo real do portal por SSE | O fluxo é só servidor → navegador; reconexão nativa; usa o cookie da sessão | 3.6.6: citar SSE |
| D-03 | Campos opcionais no evento: `relatedEventId`, `trackRef`, `evidenceSha256` | Ligar o RESOLVED ao original, permitir replay e registrar a evidência sem enviar a imagem | 3.6.3: atualizar o exemplo e incluir `modelVersion` |
| D-04 | Rotas novas: `/edge/observations` e `/edge/tracks` | O contrato original não transportava o denominador da conformidade nem as posições contínuas | 3.6.3: acrescentar as rotas |
| D-05 | O servidor recebe só hash e metadados da evidência | Coerência com o mini-RIPD, item 6 | Nenhum |
| D-06 | Amostra = um rastro, em uma zona, em um segundo. Conforme: todos os EPIs exigidos PRESENT. Indeterminada: nenhum NOT_DETECTED e algum UNKNOWN; sai do denominador | Unidade explícita e auditável | 3.6.6: definir a amostra |
| D-07 | Zona = lista de vértices `{x,z}` em metros, versão imutável; ponto sobre a borda está **dentro** | Determinístico e testado em vértices e arestas | 3.6.7: declarar a política de borda |
| D-08 | Entidades além da Tabela 13: `ZoneVersion`, `Calibration`, `TrackSample`, `EventReview`, `Session` | Histórico de zona e homografia, replay, "detecção incorreta" e login | Tabela 13: acrescentar |
| D-09 | `Zone.restricted` separado da severidade | A Figura 7 distingue "EPI em zona" de "zona de risco" | Tabela 13: acrescentar o campo |
| D-10 | Mesmo `eventId` vindo de outro dispositivo é `EVENT_ID_CONFLICT` | Não pode ser confirmado como duplicata, ou a borda descartaria um evento não salvo | 3.6.3: listar os motivos de rejeição |
| D-11 | Limite de 100 eventos e 256 KB por lote | Valor inicial de engenharia, **não** otimizado por ensaio | 3.6.2: tamanho do lote |
| D-13 | Observações são aceitas por lote inteiro (422 `ZONE_UNKNOWN` se alguma zona não existir) e regravadas pela chave dispositivo + zona + versão + janela | Aceitar parte de uma janela distorceria o denominador; o reenvio substitui em vez de somar | 3.6.3: descrever a rota |
| D-14 | Erro inesperado no servidor responde 503, nunca 200 parcial | A borda trata 5xx como falha transitória e mantém tudo pendente | 3.6.2: classificação de falhas |
| D-15 | Token da placa: Bearer, guardado como SHA-256, com limite de 600 requisições por minuto por token. A API escuta só em 127.0.0.1, salvo `API_HOST` | Credencial separada da senha do painel local (3.6.9). Sem TLS na rede local: limitação a declarar | 3.6.9 e 5.1.4 |
| D-12 | Homografia da plataforma resolvida com h33 = 1 por eliminação de Gauss | Com quatro pontos equivale à SVD da borda; um teste compara os dois resultados | Nenhum |
| D-16 | Na regra do simulador, "não foi possível verificar" nunca resolve um evento confirmado; só o EPI visto como presente ou a saída da zona resolvem | Resolver por incerteza esconderia uma ausência real; tratá-la como ausência violaria a regra ternária | Figura 6: deixar explícita a transição |
| D-17 | Zona restrita gera `ZONE_INTRUSION` na entrada confirmada, mesmo sem EPI exigido | A Figura 7 trata acesso indevido à zona de risco independente do EPI | 3.6.4 |
| D-18 | A Outbox do simulador fica fora do repositório (`%LOCALAPPDATA%`) e o controle do simulador só escuta em 127.0.0.1:4100 | O OneDrive sincronizaria o arquivo durante a escrita; o controle não tem autenticação | Nenhum |
| D-19 | Os ensaios F1 a F6 usam eventos sintéticos com UUID conhecido e espera curta (t0 = 0,1 s, tMax = 1 s) | Deixa os ensaios rápidos e repetíveis; a fórmula é a mesma da 3.6.2. T_rec medido aqui não vale para a placa | 4.1.5: citar como verificação de lógica, não como E4 |
| D-20 | Sessão do portal em cookie httpOnly, SameSite=Strict, `Path=/api`, 12 h; o banco guarda só o SHA-256 do token. Escritas exigem `Origin` permitido ou `Sec-Fetch-Site: same-origin`. Login com limite de 10 falhas por 15 min por IP + e-mail, mesma resposta para senha errada e usuário inexistente | Sem token em JavaScript; proteção contra CSRF sem estado extra; não revela quais e-mails existem | 3.6.9 |
| D-21 | Tempo real por SSE alimentado por um barramento em memória, publicado só depois do commit. Mensagens `evento`, `dispositivo` e `incidente`, nunca com hash de evidência | Uma única instância da API, como no TCC; mais de uma exigiria um barramento externo | 3.6.6 |
| D-22 | Placa "em linha" se o último contato tem menos de 20 s | O simulador manda telemetria a cada 5 s; 20 s tolera três perdas seguidas. Valor de engenharia | Nenhum |
| D-23 | Indicadores: **ocorrências** = `PPE_MISSING` + `ZONE_INTRUSION` + `INDETERMINATE` (o encerramento não conta); **horas observadas** = soma das janelas distintas por placa; **tempo de resposta** = mediana da captura do primeiro evento até a abertura e até o encerramento do incidente; série por hora até 72 h, depois por dia, no fuso de São Paulo | Denominadores explícitos; nenhuma taxa sem base. Sem base, a TC aparece como "sem base" e não como 0 % | 3.6.6 e 4.2 |
| D-24 | CSV com `;`, vírgula decimal, BOM UTF-8 e CRLF; célula que começa com `= + - @` ganha `'` na frente; até 100 mil linhas | Abre certo no Excel em pt-BR e não executa fórmula vinda de dado | Nenhum |
| D-25 | PDF gerado no servidor com pdfkit e as fontes do projeto em WOFF | A WOFF2 não é lida pelo pdfkit. O subconjunto latino não tem "≥", que o relatório evita | Nenhum |
| D-26 | Evidência consultada sob demanda, nunca na lista. Operador recebe 403 e a tentativa vai para a auditoria (`EVIDENCE_DENIED`) | Minimização do mini-RIPD; o acesso negado também é informação para o controlador | 3.6.9 |
| D-27 | Severidade do incidente = maior severidade entre as zonas dos eventos vinculados; um evento pertence a no máximo um incidente; o incidente só encerra sem ações pendentes | Severidade derivada do lugar, não de quem abre; evita fechar tratativa pela metade | 3.6.5 |
| D-28 | "Detecção incorreta" é uma revisão com motivo, removível, e não apaga nem altera o evento | Preserva o registro original para auditoria e para medir falsos positivos depois | 3.6.5 |
| D-29 | A visão geral lista só ocorrências; o encerramento fica no detalhe e na linha do tempo | Evita que o fim de uma condição pareça um alerta novo | Nenhum |
| D-30 | O histórico de demonstração (e2e e capturas) é gerado por `e2e/dados-demo.ts` a partir de um dispositivo `simulated = true` | Todas as telas derivadas mostram o selo "dados simulados" | Nenhum |
| D-31 | DESIGN.md ganhou três passos tipográficos do portal (título de página 1,75 rem serifado, título de painel 0,9375 rem, legenda 0,8125 rem) e a regra "números em Hanken tabular; mono só em instantes, coordenadas, IDs e fórmulas" | Consolida tamanhos que estavam soltos nas telas | Nenhum (aprovada em 21/12) |
| D-32 | No gêmeo, a cápsula só ganha cor de estado dentro de uma zona que exige algo; fora dela fica neutra. Zonas sobrepostas valem pelo pior estado. Zona de risco sem EPI exigido conta como risco | Cor fora de zona sugeriria uma exigência que não existe; o pior estado evita esconder um risco | 3.6.7 |
| D-33 | Posições a 2 Hz; a cápsula sai da cena 1,5 s depois da última posição e o rastro some em 10 s | Movimento legível sem encher o banco; 1,5 s tolera duas perdas seguidas. Valores de engenharia | Nenhum |
| D-34 | Edição de zona com versão otimista: o pedido traz `versaoBase` e, se outra pessoa salvou antes, a API responde `409 ZONE_VERSION_CONFLICT`. Desativar não apaga a zona nem as versões | Duas edições simultâneas não se sobrescrevem; eventos antigos continuam ligados à versão em que ocorreram | 3.6.7 |
| D-35 | Vértices arredondados ao centímetro, ajuste de 0,25 m no editor, polígono dentro do piso (tolerância de 1 cm, senão `422 ZONE_OUT_OF_FLOOR`) | A precisão da homografia não justifica milímetros; zona fora do piso nunca seria observada | 3.6.7 |
| D-36 | Mapa de calor em células de 0,5 m com duas bases: **ocorrências** (as mesmas da D-23, com posição, inclusive as marcadas como detecção incorreta, como nos indicadores) e **permanência** (segundos distintos com um rastro na célula). Permanência só em 1 h ou 24 h | Cada base diz o que conta; a permanência vem das posições, que só ficam 24 h | 3.6.6 |
| D-37 | Replay de no máximo 30 min, só para técnico e admin, registrado na auditoria (`REPLAY_VIEW`). A cor das cápsulas usa as zonas **atuais** | Posições são dado pessoal indireto; o replay mostra o caminho, e o estado de EPI vem gravado em cada amostra | 3.6.9 |
| D-38 | Rotina horária apaga posições com mais de 24 h | Aplica a retenção provisória da P22 | P22 |
| D-39 | A torre simulada (`signal-sim`) recebe o estado direto do simulador da placa por SSE local (`/sinal`) e mostra "Indisponível" após 5 s sem mensagem | Segue a regra de sinalização local, sem depender do servidor | P24 continua em aberto para a placa real |
| D-40 | A pose da câmera do seed (CAM-01) serve só para desenhar a câmera no gêmeo | A homografia continua vindo dos quatro pontos da calibração | Nenhum |
| D-41 | O e2e usa um banco próprio (`sst_edge_e2e_test`) | Os testes da API e os do navegador rodando ao mesmo tempo apagavam as zonas um do outro | Nenhum |
| D-42 | Rótulos da cena 3D são HTML projetado a cada quadro, e os controles de órbita vêm do próprio three | O `Html` do drei quebrava com o React 19 ao desmontar; sem o drei, o pacote ficou menor | Nenhum |
| D-43 | Escala do mapa de calor monocromática (do traço ao texto), sem vermelho ou verde | Vermelho, âmbar e verde são reservados ao estado de EPI (DESIGN.md) | Nenhum |
| D-44 | O site é uma página só em `/`, com uma cena R3F persistente atrás do texto. A rolagem vira um número contínuo `g` (soma do progresso de cada seção, medido por um ScrollTrigger por seção, com Lenis suavizando) que a cena lê a cada quadro, sem passar pelo React | Uma Canvas por página e nada de `setState` no `useFrame` (B.9); o texto só muda nas etapas discretas | Nenhum |
| D-45 | A CAM-01 do site é virtual: pose escolhida para que os quatro cantos do piso caiam nos pixels de calibração (208, 181), (432, 181), (620, 415) e (20, 415). A matriz H mostrada é calculada no navegador pelo mesmo `calcularHomografia` do servidor | A equação na tela é a de verdade, mas a câmera é ilustração e diz isso | Nenhum |
| D-46 | Sem WebGL, com movimento reduzido ou com `?estatico=1`, o site mostra ilustrações SVG desenhadas com os mesmos números da cena e o texto completo | B.9: a narrativa não pode depender da cena | Nenhum |
| D-47 | O site cita o resultado F1 a F6 do simulador (perda e duplicidade de 0,0%) com o selo "dados simulados" e a frase "Não substituem o ensaio E4 na placa"; E1 a E5 aparecem como "aguardando ensaios" | Nenhum número de IA sem medição (B.2, regra 3) | P05, P18, P27 |
| D-48 | GSAP, ScrollTrigger e Lenis carregam sob demanda, só quando a cena vai rodar; os rótulos de `@sst/contracts` ficam num arquivo sem zod | O pacote inicial caiu de 228 para 150 KB (gzip). Medições em `docs/ensaios/site-metas-B9.md` | Nenhum |
| D-49 | O `index.html` traz uma capa estática (cabeçalho, título, texto e chamadas) que o React substitui ao montar; um script curto a esconde fora de `/` | LCP no celular limitado caiu de 4,2 a 5,2 s para 1,1 s. O e2e confere que a capa diz o mesmo que o React | Nenhum |
| D-50 | "Ler o TCC" abre uma cópia local do PDF em `/tcc.pdf` (de `TCC_OFICIAL.pdf`) | O site funciona sem rede externa na apresentação | Nenhum |
| D-51 | Créditos ficam como [PREENCHER] em `CREDITOS`, no topo de `src/site/Site.tsx` | Nomes, curso e orientação são da dupla | Nenhum |
| D-52 | No R3F, todo `useFrame` do site usa prioridade 0 ou negativa | Prioridade positiva desliga a renderização automática e a tela fica vazia | Nenhum |
| D-53 | A sinalização no site é sempre "demonstrativa, em maquete de baixa tensão" e o escopo diz que o sistema não comanda máquinas | B.2, regra 2 | Nenhum |
| D-54 | O simulador tem um modo roteiro (`SIM_ROTEIRO=1`): nenhum trabalhador aleatório, uma única pessoa movida por HTTP em linha reta com EPI fixo e rastro `demo-<sessão>-<n>` | A demonstração precisa ser repetível e mostrar cada transição da Figura 6 na hora em que é narrada | Nenhum |
| D-55 | A perda proposital de resposta (`/rede/perder-respostas`) vale só para `POST /events/batch` | Na primeira versão a resposta perdida era a de posições ou telemetria, e o reenvio de eventos não aparecia como duplicata | Nenhum |
| D-56 | `npm run demo` usa as portas e o banco de desenvolvimento, e não um banco descartável | O incidente e os eventos ficam no portal para a banca abrir depois do roteiro | Nenhum |
| D-57 | Os passos 1 e 2 da 4.1.7 (câmera, modelo, calibração e posição) acontecem na SPA local da placa; a demonstração da plataforma mostra a configuração recebida e o gêmeo | A plataforma não tem câmera nem modelo; a borda continua sendo a do `mvp-v1` | Nenhum |

## Pendentes de validação pela dupla

- **P22, retenção:** posições 24 h, telemetria 30 dias, eventos 180 dias. Valores provisórios.
- **P24, canal placa → torre:** no simulador, o `signal-sim` recebe direto do `edge-sim`. O canal físico continua em aberto.
- **Confirmação temporal de 1,5 s:** valor de demonstração, não medido.
- **Versão da borda:** a `main` do GitHub mudou em 20/12, e o TCC descreve a versão da tag `mvp-v1` (09/12).
