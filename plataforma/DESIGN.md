---
name: Confere
description: Do pixel ao piso. Instrumento técnico sóbrio para observar, localizar e tratar.
colors:
  grafite: "#0E1011"
  superficie: "#16191B"
  elevada: "#1E2225"
  linha: "#2A2F32"
  borda-controle: "#6B7377"
  texto: "#ECEAE4"
  texto-secundario: "#9BA1A3"
  sinal: "#F2A900"
  estado-conforme: "#3FA66B"
  estado-parcial: "#E5A019"
  estado-risco: "#D9473F"
  estado-risco-texto: "#E5645C"
  estado-desconhecido: "#8E9599"
typography:
  display:
    fontFamily: "Hanken Grotesk, system-ui, sans-serif"
    fontSize: "clamp(2.25rem, 4.3vw, 3.75rem)"
    fontWeight: 600
    lineHeight: 1.06
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "Hanken Grotesk, system-ui, sans-serif"
    fontSize: "clamp(1.875rem, 3.4vw, 3rem)"
    fontWeight: 600
    lineHeight: 1.08
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Hanken Grotesk, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.35
  body:
    fontFamily: "Hanken Grotesk, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
  body-portal:
    fontFamily: "Hanken Grotesk, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  page-title-portal:
    fontFamily: "Hanken Grotesk, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.2
  title-portal:
    fontFamily: "Hanken Grotesk, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.4
  caption-portal:
    fontFamily: "Hanken Grotesk, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  none: "0px"
  sm: "2px"
  md: "4px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "48px"
components:
  botao-site:
    backgroundColor: "{colors.sinal}"
    textColor: "{colors.grafite}"
    rounded: "{rounded.sm}"
    padding: "14px 24px"
  botao-portal:
    backgroundColor: "{colors.texto}"
    textColor: "{colors.grafite}"
    rounded: "{rounded.sm}"
    padding: "8px 14px"
  botao-secundario:
    backgroundColor: "{colors.grafite}"
    textColor: "{colors.texto}"
    rounded: "{rounded.sm}"
    padding: "8px 14px"
  campo:
    backgroundColor: "{colors.grafite}"
    textColor: "{colors.texto}"
    rounded: "{rounded.sm}"
    height: "36px"
  painel:
    backgroundColor: "{colors.superficie}"
    textColor: "{colors.texto}"
    rounded: "{rounded.md}"
    padding: "16px"
---

# Design System: Confere

## Overview

**Norte criativo: "Do pixel ao piso".** A interface se comporta como uma planta técnica viva. O espaço é medido em metros, as linhas são finas e cada marca na tela tem função. O ornamento é a própria medida: coordenadas, grade, vértices, instantes.

O site persuade pela explicação. Na página inicial, uma única cena 3D mostra o sistema em seis etapas, rolando ou como filme de 50 s ("Assistir"). Depois a pessoa experimenta: leva alguém até a saída, puxa o cabo da internet, separa a imagem em folhas. O portal é uma ferramenta de trabalho: denso, calmo, previsível.

**Características**
- Quase monocromático: grafite e off-white, com muito espaço vazio no site. Da cena para baixo, o site é claro.
- Uma família só, a da marca: Hanken Grotesk em título (600) e texto (400); dado em IBM Plex Mono.
- Linha de 1 px no lugar de sombra.
- Cor viva significa sinal ou estado. Nunca decoração.

## Colors

### Neutros
- **Grafite** (`grafite`): fundo da página e da cena.
- **Superfície** e **Elevada**: painéis; menus e diálogos.
- **Linha**: divisórias e grade. Decorativa, contraste baixo de propósito.
- **Borda de controle**: contorno de campos e botões (3,3:1 ou mais em qualquer fundo).
- **Texto** (14,7:1 sobre superfície) e **Texto secundário** (6,7:1).

### Acento
- **Sinal** (`sinal`): âmbar de segurança. No site: botão principal sobre fundo escuro, pontos de calibração e logo. No portal: só no logo oficial (a cabeça do símbolo) e como estado.

### Estados de EPI

| Token | Significado | Ícone | Texto |
|---|---|---|---|
| `estado-conforme` | EPIs exigidos presentes | círculo com visto | Com o EPI exigido |
| `estado-parcial` | Falta um EPI exigido | triângulo | Sem capacete (ou sem colete) |
| `estado-risco` | Presença em zona de risco, com qualquer EPI (D-73) | octógono | Em zona de risco |
| `estado-desconhecido` | Não deu para ver o EPI | círculo tracejado | Sem verificação |

`estado-risco` preenche formas e a cena 3D. Em texto, use `estado-risco-texto` (5,3:1), porque o preenchimento fica abaixo de 4,5:1.

**Regra do âmbar.** No portal, âmbar é estado, com uma exceção: a cabeça do símbolo no logo oficial. A interação usa off-white. No site, âmbar é acento, e a cena de zonas mostra apenas verde, vermelho e cinza.

**Regra dos três sinais.** Todo estado aparece com cor, forma e palavra.

**Regra da origem.** Dado do simulador leva o selo "dados simulados" na mesma tela. Resultado não medido aparece como "aguardando ensaios".

## Portal: dois temas (D-85)

O claro é o padrão; o escuro é escolha da pessoa. São os mesmos nomes de token com outro valor, ligados por `data-tema` no `<html>`. O frontmatter acima vale para a parte escura do site.

O site usa os mesmos dois conjuntos, sem escolha da pessoa (D-108): escuro no cabeçalho, na cena, no trecho dos 39 segundos e no rodapé; claro no resto da página inicial e nas outras três páginas.

| Token | Claro | Escuro |
|---|---|---|
| `grafite` (fundo) | #F1F3F3 | #0E1011 |
| `superficie`, `campo` | #FFFFFF | #16191B |
| `elevada` | #E6EAEA | #22272A |
| `linha` | #D3D8D9 | #2F3538 |
| `borda-controle` | #7B8487 | #6B7377 |
| `texto` | #16191B | #ECEAE4 |
| `texto-secundario` | #555D60 | #A6ACAE |
| `risco` / `risco-texto` | #C0372E / #B02E26 | #D9473F / #EE7A72 |
| `parcial` / `parcial-texto` | #D08A00 / #805300 | #E5A019 / #F0B53C |
| `conforme` | #2C7D4F | #3FA66B |
| `barra` / `fraca` (gráfico) | #5E686C / #C3CACC | #A6ACAE / #3F474A |

- **Sempre escuros:** cabeçalho, barra de baixo do celular, cena 3D e quadro reconstituído. Um trecho escuro dentro da página repete `data-tema="escuro"`.
- **Vermelho** é risco e piora; **âmbar**, EPI faltando e verificação baixa; **verde**, EPI visto e melhora. O resto é cinza. A forma repete a cor: losango para zona de risco, círculo para EPI, seta para variação, listra para hora sem dado.

## Typography

Fontes locais, licença OFL, sem CDN: **Hanken Grotesk** (títulos, texto e interface; é a fonte da marca) e **IBM Plex Mono** (coordenadas, instantes, IDs). A Newsreader saiu em 23/12.

- **Tokens:** `--font-titulo`, `--font-weight-titulo` (600) e `--tracking-titulo` (-0,025em) em `src/estilo.css`, aplicados pelo utilitário `titulo`. O tamanho vem de quem usa.
- **Título e texto corrido** se separam por três coisas, nunca por cor nem caixa-alta: **tamanho** (o título tem pelo menos 1,75 vez o texto ao lado), **peso** (600 contra 400) e **espaço** (mais espaço acima do título que abaixo; texto a 24 px do título de seção no site).
- **Quebra de linha:** todo título usa `text-wrap: balance`, para não deixar palavra sozinha na última linha.
- **Fórmulas:** variáveis (λ, H, X, Z) em Hanken itálica; números da matriz em mono.

- **Display:** só na abertura da página inicial, no máximo 12 palavras. As outras páginas do site usam `clamp(2rem, 3.4vw, 2.875rem)` no título.
- **Texto do site:** 17 px (1,0625rem), com apoio de título em 18 a 19 px. Dentro de cena desenhada, 12 px, e 19 px no celular, porque o desenho encolhe.
- **Headline:** abre seção no site. No portal, só no título da página, em 1,25rem, peso 600; o Painel não mostra título.
- **Title / Body / Body-portal:** medida de texto de 60 a 70 caracteres.
- **Label:** só para dado técnico. Nunca como sobretítulo decorativo.
- **Portal, escala densa:** `page-title-portal` no título da página (e no título de painéis laterais), `title-portal` no título de painel, `caption-portal` em cabeçalho de tabela, rótulo de filtro e texto de apoio. Valores, contagens e porcentagens usam Hanken com `tabular-nums`; a mono fica para coordenadas, IDs e fórmulas. No portal, datas e horas também usam Hanken com `tabular-nums`.
- Caixa normal. Nada de título em caixa-alta espaçada.
- Números em tabela usam `font-variant-numeric: tabular-nums`. Coordenadas com duas casas e unidade: `x 2,45 m`.

## Marca

- Nome **Confere**, sem ® nem ™. Frase da marca: "Capacete? Confere. Colete? Confere."
- **Logo:** só os arquivos oficiais de `C:\dev\marca-confere`, copiados sem mudança. Os cabeçalhos usam o horizontal para fundo escuro (`public/marca/confere-horizontal-cor-fundo-escuro.svg`), com 24 px de altura no site, 22 px no login e 27 px no portal, pelo componente `Marca`. O login no tema claro usa o arquivo para fundo claro. O favicon é o `confere-icone-app.svg`.
- Nunca redesenhar, recolorir, trocar o nome em curvas por texto vivo ou mudar a cabeça e o visto de forma, cor ou posição.
- O trabalhador de corpo inteiro não aparece no portal, em documentos nem em ícones. No site, só na abertura do "Assistir" e no ponto final do rodapé (D-113).
- "Do pixel ao piso" continua como tema do projeto, sem aparecer escrito no site; "Confere" é o nome do produto.

## Layout

- **Site:** largura máxima de 1280 px, com 24 px de margem. Nas partes claras, o fundo é papel com a malha de 1 metro do piso (`.papel`), e o espaço entre seções é medido nela (`--m`, em `malha.ts`). O conteúdo fica em salas: superfície branca, contorno de 1,5 px e uma porta onde a pessoa passa. Uma pessoa vista de cima desce a página pelo corredor até virar a cabeça do símbolo.
- **Portal:** menu no topo, conteúdo na largura toda com 20 px de margem, 12 px entre blocos. Bloco (`Bloco`) com linha de 1 px, sem canto e sem sombra; o título é um nome, em 14 px, peso 600. Números do período em 25 px (22 px no celular). Abaixo de 900 px, barra embaixo com três telas e "Mais"; alvos de 44 px; a tabela de casos vira lista.
- **Gráficos do Painel:** SVG desenhado na largura real, para a letra não encolher. Cada um tem descrição para leitor de tela e "Ver em tabela".
- **Piso 3D:** a cena ocupa a área toda, com painel de 320 px à direita e barra de estado embaixo. Sem a cena (carregando ou erro), o mesmo espaço diz o que houve e traz "Tentar de novo" (`SemCena`).
- Alinhamento à esquerda. Sem grade de cartões iguais como solução padrão: preferir tabela, lista ou medida.

## Elevation & Depth

Sem sombra e sem desfoque. A profundidade vem do tom (grafite, superfície, elevada) e de linhas de 1 px. Diálogos usam fundo escurecido a 70%.

### Cena 3D
- Unidade = metro. Origem no primeiro ponto de calibração; X = largura, Z = comprimento.
- **Piso:** plano grafite com grade de 1 m em `linha` e subdivisão de 0,25 m só no editor.
- **Trabalhador:** cápsula abstrata, raio de 0,25 m e altura de 1,70 m, com anel no ponto dos pés. Sem rosto, sem roupa, sem nome.
- **Rastro:** linha que some em até 10 s.
- **Zona:** contorno de 1 px e volume extrudado a 12% de opacidade. Neutra em repouso; ganha cor de estado só durante um evento. A severidade aparece no rótulo e na altura do volume.
- **Câmera física:** frustum em linhas finas.
- **Luz:** uma ambiente e uma direcional, materiais foscos. Sem bloom; pós-processamento só para antisserrilhado.
- **Limites:** ângulo polar máximo de 85°, distância entre 2 m e 2,5 vezes o maior lado do piso.
- **Orçamento:** até 100 chamadas de desenho, dpr de 1 a 2, geometria instanciada para cápsulas e células de calor.

## Shapes

Cantos retos nos blocos do portal, 2 px em controles. Nada em pílula. Ícones de traço com 1,5 px, em uma família só.

## Motion

Cada animação explica um passo. Se tirar o movimento não muda o entendimento, ele sai.

- **Interface:** 120 a 180 ms, `cubic-bezier(0.2, 0, 0, 1)`.
- **Narrativa:** ligada ao scroll, sem quique e sem elástico. O texto está sempre legível, mesmo no meio da transição.
- **Posição ao vivo:** suavização exponencial independente da taxa de quadros. Sem dado há mais de 1,5 s, a cápsula sai de cena.
- **Movimento reduzido ou sem WebGL:** a mesma narrativa em ilustrações SVG, com o texto completo.

## Components

- **Botões:** principal preenchido, secundário com `borda-controle`. Um principal por tela.
- **Foco:** contorno de 2 px em off-white, afastado 2 px. Nunca removido.
- **Campos:** rótulo sempre visível acima; erro em texto, ligado ao campo.
- **Tabela:** `.grade` para número e `.tabela` para lista. Linhas de 1 px, cabeçalho em texto secundário. Abaixo de 900 px a `.tabela` vira lista: `.principal` é o título do item, `data-rotulo` dá o nome de cada valor.
- **Escolha de poucas opções:** `SEGMENTOS` (abas e modos). Lista longa usa o `<select>` do navegador.
- **Etiqueta de estado:** ícone, palavra e cor, sem fundo colorido.
- **Quadro de câmera (assinatura):** cantos marcados, `CAM-01`, instante em UTC e caixas estilizadas. No site, a página diz que as cenas são ilustrações com dados simulados.
- **Selo de origem (assinatura):** "dados simulados", fixo, com `borda-controle`.
- **Quatro estados (D-98):** carregando reserva o lugar, sem frase; vazio diz o que falta em uma linha; erro diz o que não abriu e traz "Tentar de novo"; sem permissão diz isso e não mostra o que a API recusaria.

## Do's and Don'ts

### Do:
- **Do** mostrar unidade, instante e origem junto do número.
- **Do** escrever "ocorrência", "registro", "tratativa", "sem verificação", "apoio" e "sinalização demonstrativa". **Don't** voltar a "incidente", "evento", "não detectado" ou "Outbox" na tela.
- **Do** adaptar todo componente do shadcn ou do React Bits a estes tokens; no máximo três efeitos do React Bits no site inteiro.

### Don't:
- **Don't** usar gradiente roxo, texto em gradiente, brilho neon, vidro fosco, blobs ou partículas.
- **Don't** usar emoji como ícone, selo "Novo", depoimento ou logotipo de cliente.
- **Don't** usar foto de pessoa nem silhueta identificável. A única exceção prevista é a foto dos dois autores em `Quem.tsx`, que ainda não existe.
- **Don't** dizer ou sugerir que o sistema evita acidentes, para máquinas ou é certificado.
- **Don't** exibir a nota do `/jury` nem resultado não medido.
