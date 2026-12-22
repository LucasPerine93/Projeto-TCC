# Portão /jury do site (Fase 6)

**Estimativa, sem relação com a Awwwards.** Os critérios e pesos são os públicos da Awwwards (awwwards.com/about-evaluation). As notas são uma estimativa.

**Autoavaliação, não independente.** A skill pede um crítico isolado, que só veja capturas e medições. Esta sessão não abre subagentes sem pedido seu. Por isso, quem pontuou foi o mesmo agente que construiu o site, a partir das evidências do `/jury`. Trate as notas com essa ressalva. Para uma nota cega, rode `/jury` numa sessão nova, sem este contexto.

- **Portão combinado:** estimativa do júri ≥ 7,2, em no máximo 3 ciclos.
- **Resultado:** atingido no ciclo 1 (cerca de 8,2). O ciclo 2 mediu as correções (cerca de 8,5).
- A nota não aparece no site.

## Evidências

Para cada ciclo:

- **Build:** build de produção servido por `.claude/skills/jury/scripts/serve.mjs` na porta 4400.
- **Capturas:** `shoot.mjs --crawl --nav`, com desktop a 1440 px, celular a 390 px (CPU 4× e 4G lento), movimento reduzido, foco por teclado e pares de hover.
- **Auditoria:** `audit.mjs`.

As evidências ficaram fora do repositório.

## Ciclo 1 (21/12/2026)

**A ideia, como o crítico leu:** uma câmera comum vira coordenadas em metros. O site conta isso como uma cena só, que passa do quadro da câmera ao piso, às zonas e à fila offline.

| Critério | Nota | Evidência |
|---|---|---|
| Design (40%) | 7,0 | **Pró:** `d-01-hero` tem título serifado grande, um único acento âmbar e piso em grade com coordenadas mono. `d-04-scroll` (zonas com torre) é uma composição memorável. **Contra:** hovers só trocam cor (`colorOnly` 6), e a página 404 era a do servidor, sem desenho. |
| Usabilidade (30%) | 6,5 | **Contra:** LCP de 4,2 s no celular limitado (`mobile.vitals`). Em `m-01-hero`, fica uma faixa vazia enquanto a cena 3D carrega, e há 4 alvos pequenos (`smallTargets`). **Pró:** o movimento reduzido mostra a versão completa (`r-02-mid`). |
| Criatividade (20%) | 7,5 | O conceito conduz a cena: o quadro CAM-01, a grade de pixels deformando até o piso pela H real, as zonas e a Outbox. É específico do assunto. |
| Conteúdo (10%) | 8,0 | Texto específico, dados do MTE com fonte, escopo honesto e "aguardando ensaios" onde nada foi medido. |

**Crítico: 7,05** (0,4 × 7,0 + 0,3 × 6,5 + 0,2 × 7,5 + 0,1 × 8,0).

**Estimativa do júri: cerca de 8,2.** É a nota do crítico mais 1,1, diferença medida em dois Sites of the Day.

**Faixa:** Site of the Day (7,2 ou mais).

| Desenvolvimento | Nota | Evidência |
|---|---|---|
| Semântica/SEO | 6 | Auditoria: o HTML do servidor não tem `<h1>` nem `<main>` (o React monta depois). Faltam canonical e sitemap. |
| Animações/transições | 7 | Rolagem suave e cena guiada pela rolagem. Os hovers são só troca de cor. |
| Acessibilidade | 8 | axe sem violação grave, link para pular primeiro, todo foco visível, movimento reduzido completo. |
| WPO | 6 | LCP de 4,2 s no celular limitado, 145 KB de JS com gzip, CLS 0. |
| Responsivo | 7 | Sem rolagem lateral, mas com 4 alvos menores que 24 px. |
| Markup/metadados | 8 | Open Graph com imagem, favicon, viewport e nomes acessíveis. |

## Ciclo 2 (22/12/2026), depois das correções

**Correções:**

- capa estática no `index.html`;
- imagem provisória no palco do celular;
- alvos de toque com 44 px de altura;
- `404.html` desenhado.

| Critério | Ciclo 1 | Ciclo 2 | Evidência |
|---|---|---|---|
| Design | 7,0 | 7,0 | A 404 agora tem título e caminho de volta (`404/d-01-hero`). Os hovers continuam só trocando cor. |
| Usabilidade | 6,5 | 7,5 | LCP de 1,1 s no celular limitado. `m-01-hero` mostra o piso provisório no lugar da faixa vazia. Resta 1 alvo pequeno, o link para pular, invisível até receber foco. |
| Criatividade | 7,5 | 7,5 | Sem mudança. |
| Conteúdo | 8,0 | 8,0 | Sem mudança. |
| **Crítico** | **7,05** | **7,35** | |
| **Estimativa do júri** | **cerca de 8,2** | **cerca de 8,5** | |

| Desenvolvimento | Ciclo 1 | Ciclo 2 | Evidência |
|---|---|---|---|
| Semântica/SEO | 6 | 7 | `<h1>` e `<main>` agora estão no HTML do servidor. Os 2 FAIL restantes são `/app` com 404 no servidor estático, que não devolve o `index.html` para rotas do SPA (veja o README). |
| Animações/transições | 7 | 7 | Sem mudança. |
| Acessibilidade | 8 | 8 | Sem mudança. |
| WPO | 6 | 8 | LCP de 1,1 s, CLS 0, JS de 145 KB com gzip, página de 159 KB. |
| Responsivo | 7 | 8 | Sem rolagem lateral; alvos com pelo menos 44 px. |
| Markup/metadados | 8 | 8 | Sem mudança. |

## Correções que mais subiriam a nota

1. **[Design/Animações]** Os hovers das chamadas e dos links só trocam cor (`colorOnly` 6). Uma resposta no movimento do próprio site resolveria, como o sublinhado crescendo ou a seta deslizando.
2. **[Semântica/SEO]** Faltam canonical, sitemap e `og:image` com URL absoluta. Dependem do domínio final.
3. **[WPO]** O TBT no celular segundo o Lighthouse fica entre 0,6 e 1,6 s. Dividir o pacote inicial entre site e portal reduziria o JavaScript que roda depois da capa.

Fora da nota: o que uma imagem parada não mostra, como a sensação do movimento.

## Crítica Impeccable da Fase 6 (antes do júri)

⚠️ DEGRADED: single-context (sem subagentes sem pedido do usuário).

- **Detector:** `impeccable detect --json` em `src/site`, `index.html` e `e2e/site.spec.ts`. Achou 1 item, a fonte "Newsreader Variable" fora do DESIGN.md no SVG; foi corrigido para `var(--font-serif)`. A nova rodada saiu limpa.
- **Heurísticas** (modo Persuade; 5, 7, 9 e 10 não se aplicam): situação 3, mundo real 4, controle 3, consistência 3, reconhecimento 3, estética 3. Total **19/24**, "Bom".

**Achados corrigidos no polimento:**

- legenda do palco de rede repetia "Outbox";
- espaçamento excessivo entre seções na versão estática;
- rótulos das ilustrações ilegíveis no celular, que agora rolam para o lado;
- regiões roláveis com o mesmo nome acessível;
- rótulos da cena que saíam da tela no celular, agora presos à borda;
- caixas de EPI com rótulos curtos no celular.
