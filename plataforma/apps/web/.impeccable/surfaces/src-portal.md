---
version: 1
slug: "src-portal"
primary_target: "src/portal"
related_targets: []
---

# Portal autenticado (/app), Fase 4

**Escopo:** login, visão geral, linha do tempo e detalhe do evento, incidentes e ações corretivas, indicadores, relatórios, auditoria. O gêmeo 3D, o editor de zonas, o mapa de calor e o replay ficam para a Fase 5.
**Modo:** Operate.
**Público:** técnico de SST (principal, desktop), operador (só acompanha, sem evidência), administração (auditoria).
**Tarefa central:** perceber um evento, entender onde e o quê, decidir se é real e tratá-lo até o encerramento, deixando rastro.
**Prova:** dados do edge-sim, sempre com o selo "dados simulados"; indicadores com a base (amostras, horas) ao lado.
**Restrições:** regras invioláveis do CLAUDE.md; estado ternário de EPI; autorização no servidor; pt-BR; WCAG 2.2 AA, teclado.

## Direction contract

**THESIS:** O portal é uma planilha de bordo de um instrumento de medição: cada linha é um evento com instante, lugar em metros e estado em três sinais. Recusa o painel padrão de SaaS com cartões de métricas gigantes e gráficos decorativos.

**OWN-WORLD:** Grafite com superfície e elevada em tom, linhas de 1 px no lugar de sombra, off-white para interação, âmbar só como estado e no logo oficial do Confere. Hanken Grotesk em toda a interface (título da página em 600, desde 23/12), Plex Mono só para instantes, coordenadas e IDs. Etiquetas de estado com ícone de traço, palavra e cor, sem fundo. Selo "dados simulados" com borda de controle.

**STORY:** O técnico abre a visão geral e vê se a placa está viva e o que acabou de acontecer. Vai à linha do tempo, filtra, abre o evento, confere zona e coordenada, marca detecção incorreta ou seleciona eventos e abre um incidente com responsável e prazo. Registra ações, conclui e encerra. O operador acompanha sem ver evidências. A administração lê a auditoria.

**FIRST VIEWPORT:** Navegação lateral de 220 px à esquerda (marca, seções, usuário). No topo do conteúdo, título em Hanken Grotesk 600 de 1,75rem à esquerda e, à direita, estado do canal ao vivo e selo de origem. Na visão geral: faixa de dispositivos em linha única, depois duas colunas: eventos ao vivo (lista densa) e medidas de 24 h em tabela de definição com a base ao lado. Ação principal da linha do tempo ("Abrir incidente") aparece na barra de seleção.

**FORM:** Tabela de bordo com navegação lateral, a estrutura que o DESIGN.md já fixa. seed: none (pinned) — "navegação lateral de 220 px, conteúdo fluido, múltiplos de 4 px, linhas de tabela de 36 px. Abaixo de 900 px a navegação vira menu; as tabelas viram listas."

**FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
