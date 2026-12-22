# Site: metas de qualidade e acessibilidade (B.9)

Medido em 21 e 22/12/2026 no build de produção (`vite build`), servido por `vite preview` (Lighthouse) ou pelo servidor estático do `/jury` (capturas com celular limitado). Máquina de desenvolvimento: Windows 11, GPU NVIDIA RTX 2060 SUPER. São medições de laboratório, não de usuários reais.

## Resultado

| Meta (B.9) | Medido | Situação |
|---|---|---|
| LCP < 2,5 s | Lighthouse celular, mediana de 3 rodadas: **2,2 s** com 3D (2,2; 2,2; 2,8) e **2,4 s** sem 3D (2,3; 2,4; 2,4). Desktop: 0,5 a 0,6 s. Celular limitado de verdade (4× CPU, 4G lento, `/jury`): **1,1 s** | Atingida na mediana; uma rodada com 3D passou de 2,5 s |
| Acessibilidade ≥ 90 (Lighthouse) | **100** nas 12 rodadas (celular e desktop, com e sem 3D) | Atingida |
| Boas práticas ≥ 90 (Lighthouse) | **100** nas 12 rodadas | Atingida |
| 60 fps | Rolando a página inteira em 20 s no Chrome com GPU (sem vsync): média **164 fps**, p95 de **6,2 ms** por quadro, a 1440 e a 390 px. Com a CPU limitada 4×: 138 fps, p95 de 12,2 ms. No celular limitado do `/jury` (GPU por software): 58 fps | Atingida nesta máquina; falta medir num celular real |
| Contraste AA | axe (WCAG 2.2 AA, inclui `color-contrast`): **0 violações** graves ou críticas, com e sem 3D (`e2e/site.spec.ts`) | Atingida |
| Movimento reduzido e sem WebGL | Mostram a versão estática, sem canvas e com o texto completo (teste no e2e) | Atingida |

## Lighthouse 12.8.2, todas as rodadas

Celular = perfil padrão do Lighthouse (4G lento simulado, CPU 4×). Ordem: desempenho, acessibilidade, boas práticas, SEO.

| Configuração | Desempenho | Acess. | Boas pr. | SEO | LCP | FCP | TBT | CLS |
|---|---|---|---|---|---|---|---|---|
| Celular, com 3D | 72 / 76 / 72 | 100 | 100 | 100 | 2,2 / 2,8 / 2,2 s | 2,2 / 2,5 / 1,7 s | 1.350 / 620 / 1.570 ms | 0 a 0,001 |
| Celular, sem 3D | 80 / 72 / 74 | 100 | 100 | 100 | 2,4 / 2,4 / 2,3 s | 2,4 / 2,3 / 2,3 s | 570 / 1.200 / 1.060 ms | 0 a 0,001 |
| Desktop, com 3D | 100 / 100 / 100 | 100 | 100 | 100 | 0,6 / 0,6 / 0,5 s | 0,5 s | 40 / 20 / 10 ms | 0 |
| Desktop, sem 3D | 95 / 100 / 96 | 100 | 100 | 100 | 0,5 / 0,6 / 0,5 s | 0,5 s | 180 / 30 / 180 ms | 0 a 0,001 |

**O ponto fraco é o TBT no celular** (0,6 a 1,6 s): o pacote inicial (145 KB com gzip) roda depois que a capa já apareceu. A nota de desempenho no celular fica entre 72 e 80, abaixo de 90. A B.9 não fixa meta para essa nota, mas ela fica anotada.

## O que mudou durante a medição

| Mudança | Efeito medido |
|---|---|
| GSAP, ScrollTrigger e Lenis carregados só quando a cena 3D vai rodar | Pacote inicial de 228 para 174 KB (gzip) |
| Rótulos de `@sst/contracts` num arquivo sem zod (`rotulos.ts`) | Pacote inicial de 174 para 150 KB (gzip); o zod saiu da primeira carga |
| Capa estática no `index.html` (título, texto e chamadas), substituída pelo React ao montar | LCP no celular limitado de 4,2 a 5,2 s para 1,1 s |
| Descrição, Open Graph, favicon, `robots.txt`, `404.html` | SEO de 82 para 100; boas práticas de 96 para 100 (o erro era o favicon ausente) |

## Como repetir

```bash
cd plataforma/apps/web
npx vite build && npx vite preview --port 4173
npx lighthouse@12 http://localhost:4173/ --only-categories=performance,accessibility,best-practices,seo
npx lighthouse@12 "http://localhost:4173/?estatico=1" --preset=desktop
```

O FPS foi medido com um script do Playwright que abre o Chrome instalado (`channel: 'chrome'`, `--use-angle=d3d11`), rola a página com `requestAnimationFrame` e registra o intervalo entre quadros.
