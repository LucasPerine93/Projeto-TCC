# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
Express 5, Prisma 7 e PostgreSQL 16 na API; Vite, React 19, Tailwind 4, shadcn/ui, React Three Fiber e GSAP na web. Definida pela dupla no prompt do projeto.

## Users
- **Técnico de SST:** revisa eventos, trata incidentes e mantém as zonas. É o usuário principal do portal, em desktop.
- **Operador:** acompanha a situação ao vivo, sem acesso a evidências.
- **Administração:** usuários, dispositivos e auditoria.
- **Banca avaliadora e visitantes:** conhecem o projeto pelo site e pela demonstração.

## Product Purpose
Receber eventos de uma placa de borda que observa capacete e colete por visão computacional, organizá-los no espaço em metros e apoiar a tratativa pela equipe de SST. Sucesso é o ciclo completo: perceber, localizar, sinalizar, registrar, tratar e analisar.

## Positioning
A posição do trabalhador sai de uma câmera comum por homografia, em metros, e a decisão acontece na placa mesmo sem rede.

## Operating Context
Servidor em notebook ou PC na rede local. Enquanto a placa não está integrada, os dados vêm do simulador `edge-sim` e são rotulados como "dados simulados".

## Capabilities and Constraints
- Ferramenta **complementar** de apoio. Não é dispositivo de segurança funcional, não para máquinas e não comprova prevenção de acidentes.
- Estados de EPI são ternários; "não foi possível verificar" nunca vira "sem EPI".
- Sem reconhecimento facial e sem identidade ligada a eventos. Imagens não saem da borda.
- Precisão, FPS da placa, erro da homografia e latência **ainda não foram medidos**: exibir "aguardando ensaios".

## Evidence on Hand
- `TCC_OFICIAL.md` e o relatório em `docs/` do repositório.
- Série oficial do MTE 2016–2025 (TCC, Tabela 1), sempre com a fonte visível.
- Não existem clientes, depoimentos, logotipos nem resultados de campo. Não criar.
- Instituição: UNASP, campus Engenheiro Coelho. Curso: Ensino Médio com Habilitação Profissional de Técnico em Informática. Autores: Lucas Helou Perine e Victor Rodrigues Ferreira. Orientador: Prof. Henrique Fernandes Costa. Engenheiro Coelho, SP, 2027.

## Product Principles
1. A borda decide; o servidor organiza.
2. Incerteza é informação, não acusação.
3. Todo número mostra de onde veio.
4. Privacidade é parte do desenho, não um aviso no rodapé.

## Accessibility & Inclusion
WCAG 2.2 AA, teclado no portal inteiro, `prefers-reduced-motion`, alternativa sem WebGL, pt-BR. Estado nunca é comunicado só por cor.
