---
version: 1
slug: "src-site"
primary_target: "src/site"
related_targets: []
---

# Site institucional (/)

- **Escopo:** página pública `/` com as dez seções do roteiro B.8, uma cena R3F persistente ao fundo, versão estática em SVG (sem WebGL ou com movimento reduzido) e o PDF do TCC em `/tcc.pdf`.
- **Modo:** Persuade.
- **Público:** banca avaliadora e visitantes. Leem no notebook da apresentação, em sala com projetor, ou no celular depois.
- **Tarefa:** entender em poucos minutos como uma câmera comum vira posição em metros, decisão local e tratativa, e então abrir a demonstração (login do portal) ou o TCC.
- **Prova:** a série do MTE de 2016 a 2025 (Tabela 1 do TCC, com a fonte), a matemática da homografia, o ciclo de vida da Figura 6, os estados da torre da Figura 7, o mini-RIPD e as limitações. Métricas de IA, FPS e erro aparecem como "aguardando ensaios".
- **Restrições:** B.2 do prompt. Âmbar só como acento, e a cena de zonas só em verde, vermelho e cinza. Nenhuma foto de pessoa. Créditos iguais à capa do TCC. Nada de número inventado.
- **Decisões em aberto:** nenhuma.

## Direction contract

**THESIS:** A página é a própria homografia: a cena de fundo começa como pixels de uma câmera e termina como metros no piso, e cada seção avança um passo desse caminho. Ela recusa o padrão de landing de IA para segurança: herói com vídeo de canteiro, cartões de recursos com ícones e contadores animados.

**OWN-WORLD:** Grafite quase preto, off-white, linhas de 1 px, grade métrica, coordenadas em mono com unidade, cantos marcados de quadro de câmera e um âmbar de segurança só nos pontos de calibração, no botão principal e no logo oficial do Confere. Sem a interface, ainda se reconhece por uma planta técnica em wireframe com cápsulas e rótulos `x 2,45 m`.

**STORY:** O visitante entende que existe uma lacuna entre entregar o EPI e usá-lo (dados oficiais). Vê a câmera, o pixel virar metro, a zona confirmar um estado, a placa seguir sem rede e o portal registrar. Acredita que o projeto é honesto sobre o que mede e o que não faz. Clica em "Ver a demonstração" ou "Ler o TCC".

**FIRST VIEWPORT:** Cena de fundo em tela cheia: o piso de 6 × 8 m em wireframe fino, visto de cima e levemente inclinado à direita, com quatro cápsulas andando e rótulos de coordenada. À esquerda, em 5 colunas, o título display serifado "Do pixel ao piso." (no máximo 12 palavras), uma frase de apoio de duas linhas e os dois botões: "Ver a demonstração" em âmbar e "Ler o TCC" com contorno. Cabeçalho fino com a marca e o link do portal. No pé, o instante UTC e "CAM-01 · simulação".

**FORM:** Narrativa de rolagem com cena fixa ao fundo e texto em coluna à esquerda, dez paradas na ordem do roteiro B.8. seed: none (pinned) — "Hero: piso industrial em wireframe fino, visto de cima, com cápsulas andando. Título curto e forte. CTA 'Ver a demonstração' e 'Ler o TCC'." e "Roteiro de seções, todas ligadas ao scroll com GSAP ScrollTrigger + Lenis e uma única cena R3F persistente ao fundo".

**FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
