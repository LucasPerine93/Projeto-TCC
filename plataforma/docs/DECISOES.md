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
| D-31 | DESIGN.md ganhou três passos tipográficos do portal (título de página 1,75 rem serifado, título de painel 0,9375 rem, legenda 0,8125 rem) e a regra "números em Hanken tabular; mono só em instantes, coordenadas, IDs e fórmulas" | Consolida tamanhos que estavam soltos nas telas | Nenhum (aguarda OK da dupla) |

## Pendentes de validação pela dupla

- **P22, retenção:** posições 24 h, telemetria 30 dias, eventos 180 dias. Valores provisórios.
- **P24, canal placa → torre:** no simulador, o `signal-sim` recebe direto do `edge-sim`. O canal físico continua em aberto.
- **Confirmação temporal de 1,5 s:** valor de demonstração, não medido.
- **Versão da borda:** a `main` do GitHub mudou em 20/12, e o TCC descreve a versão da tag `mvp-v1` (09/12).
