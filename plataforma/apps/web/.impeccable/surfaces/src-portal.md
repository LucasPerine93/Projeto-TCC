---
version: 1
slug: "src-portal"
primary_target: "src/portal"
related_targets: []
---

# Portal autenticado (/app), Fase F

**Escopo:** Painel, Ocorrências, caso aberto, Análise, Piso 3D, Tratativas, Relatórios, Ajustes (gerais, cálculos, placa, zonas, auditoria, interessados) e Entrar.
**Modo:** Operate.
**Público:** técnico de segurança do trabalho (principal, desktop e celular), operador (acompanha, sem evidência), administração (auditoria e interessados).
**Tarefa central:** ver onde está o risco hoje, abrir o caso, decidir em poucos cliques e acompanhar se a ação mudou alguma coisa.
**Prova:** dados do edge-sim, sempre com o selo "dados simulados"; cenário de demonstração também com "dados montados".
**Restrições:** regras invioláveis do CLAUDE.md; EPI com, sem ou sem verificação; autorização na API; pt-BR; WCAG 2.2 AA nos dois temas; teclado; alvos de 44 px no celular.

## Direction contract

**THESIS:** Uma ferramenta de trabalho que qualquer pessoa lê: uma palavra por ideia, um número com sua unidade e nenhuma frase de boas-vindas. A palavra e a forma vêm antes da cor.

**OWN-WORLD:** Tema claro por padrão, escuro por escolha. Cabeçalho, cena 3D e quadro reconstituído sempre escuros. Hanken Grotesk em 14 e 13 px, linhas de 1 px, cantos retos, 12 px entre blocos, sem sombra. Vermelho é risco e piora, âmbar é EPI faltando, verde é EPI visto e melhora; o resto é cinza. Âmbar da marca só no logo.

**STORY:** O técnico abre o Painel, vê o tempo em risco, os casos para revisar e as tratativas vencidas. Abre um caso, olha o quadro reconstituído, abre a tratativa com ação, responsável e prazo, ou só registra, ou marca detecção errada. Na Análise, vê onde e quando se concentra o risco e o que mudou depois de cada ação.

**FIRST VIEWPORT:** Menu no topo, com cinco telas, Relatórios, Ajustes, tema e o selo. No celular, barra embaixo com três telas e "Mais".

**FORM:** Blocos com nome curto e tabela ou desenho dentro. Decisões da D-85 à D-102 em `docs/DECISOES.md`; medidas e componentes no `DESIGN.md`.

**FINISH:** axe sem violação nos dois temas, em cada tela e em cada estado, e nenhuma palavra antiga (`e2e/estados.spec.ts`).
