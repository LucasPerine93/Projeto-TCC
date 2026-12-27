# Plano: novo portal do Confere (Fase F)

Vale junto com `C:\dev\CONTEXTO_CONFERE.md`. Em conflito sobre as telas do portal, este arquivo vence.
Substitui qualquer versão anterior deste plano.

- **Referência visual:** a pasta `telas/`. Siga layout, densidade, cores e textos. Todos os números são inventados.
- **Conferido com o código na F0 (26/12).** O texto já traz as decisões que saíram dela. Onde uma tela da pasta `telas/` discordar deste arquivo, vale este arquivo.

## 1. Objetivo

O portal mostra muito dado e pouca informação. Ele precisa funcionar como ferramenta de trabalho de quem cuida da segurança: filtrar, ver onde está o tempo em risco, abrir o caso, resolver e conferir se adiantou.

| Hoje | Passa a ser |
|---|---|
| O topo mostra Outbox, modelo e CPU | O topo mostra o tempo em risco e o que falta resolver |
| Cada registro é uma linha, quase todas iguais | Registros seguidos viram um caso |
| "91,6%" sem referência | "1 h 12 min em risco", com meta e comparação |
| Só texto | Cada caso tem um quadro reconstituído |
| Valores fixos no código | Metas, avisos e painel ajustáveis |

## 2. O que evitar

Não pode parecer página de propaganda nem modelo pronto:
- título grande com frase de efeito, texto de boas-vindas, pergunta como título de bloco;
- espaço vazio decorativo, cartão com sombra, canto arredondado, degradê, ícone enfeitando número;
- explicação embaixo de cada gráfico. Rótulo curto basta; o cuidado de leitura entra só onde muda a interpretação;
- nota de segurança de 0 a 100, pizza, velocímetro, dois eixos Y, gráfico em 3D.

Título de bloco é um nome: "Minutos em risco por hora", "Por zona", "Casos para revisar".

## 3. Definições

**Tempo em risco:** soma do tempo de cada rastro em situação de risco: presente em zona de risco, com ou sem EPI, ou sem algum EPI que a zona exige.
- Duas pessoas em risco por 1 minuto somam 2 minutos.
- Em zona de risco a presença já é risco, mesmo com o EPI sem verificação. O sistema não sabe quem tem permissão para entrar, então a tela não fala em permissão.
- Zona de risco sem EPI exigido também conta.
- O total tem cinco parcelas, que somam exatamente ele: **sem capacete**, **sem colete**, **sem os dois**, **EPI completo em zona de risco** e **EPI sem verificação em zona de risco**. Em zona de risco que não exige EPI, a presença entra em "EPI completo em zona de risco", porque não falta nenhum EPI exigido.
- Em zonas sobrepostas, a mesma pessoa no mesmo segundo conta uma vez só, na zona de pior estado (D-32).
- Vale a regra da versão da zona no momento do registro. Editar a zona não muda o passado.
- O tempo sem verificação sempre aparece à parte. Ele inclui o que aconteceu dentro de zona de risco, então não se soma com o tempo em risco.
- **Zero não é "sem dado".** Minuto com a placa ligada e ninguém no piso é zero. Minuto sem mensagem da placa é "sem dado".
- A taxa de conformidade (TC) da monografia continua no PDF e em "Como calculamos". É outra medida, não outro nome.

**Ocorrência:** EPI faltando ou presença em zona de risco. "Sem verificação" não conta como ocorrência nem vira caso: é um número próprio.

**Turnos:** manhã das 6h às 12h, tarde das 12h às 18h e "fora do turno" no resto. Fixos por enquanto, em um lugar só do código (`packages/contracts/src/turnos.ts`).

**Caso:** registros seguidos da mesma placa, na mesma zona e do mesmo tipo.
- Um registro entra no caso se vier até X minutos depois do anterior. X é o ajuste "Juntar registros próximos", padrão 5.
- Duração máxima de 60 minutos.
- Calcule na leitura, pelo horário em que o fato ocorreu, sem alterar evento.
- Mudar o ajuste **não pode** desfazer caso já resolvido. Os eventos de uma tratativa ficam presos a ela.
- O caso não diz que é a mesma pessoa. Isso precisa estar escrito na tela do caso.
- Registro sem fim aparece como "fim não registrado", sem duração inventada.
- O endereço da tela usa um registro do caso, não um número de caso: um registro atrasado pode juntar ou dividir casos ainda não resolvidos.

**Comparação:** mesmo horário de corte e mesmo dia da semana. Se um dos lados tiver menos de 80% do tempo observado do outro, mostre "sem comparação".

**Quadro reconstituído:** desenho da cena feito com a calibração da câmera, a posição em metros e o estado de cada EPI.
- Pessoa sempre como cápsula neutra de 1,70 m, sem rosto, roupa ou gênero.
- Caixa vermelha no capacete faltando, âmbar no colete faltando, verde no que foi visto, cinza tracejada no que não deu para ver.
- Sempre com a palavra "reconstituição" no quadro grande. Nunca apresentar como foto.
- SVG leve, sem WebGL nas miniaturas.
- Sem posição no registro, mostre "sem posição", nunca um lugar inventado.
- Não existe bloco "máquina" no quadro nem no mapa: o banco não tem esse objeto. No lugar, desenhe o contorno real da zona.

## 4. Telas

### 4.1 Painel (`telas/Painel.dc.html`, `telas/PainelEscuro.dc.html`, `telas/CelularNovo.dc.html`)

1. **Filtros:** período, turno, zona e comparação. Valem para a tela toda e ficam no endereço.
2. **Números do dia:** tempo em risco, ocorrências, sem verificação, casos para revisar e tratativas abertas.
3. **Casos para revisar:** tabela com quadro, tipo, zona, início, duração, registros, capacete e colete. Zona de risco primeiro, depois quantidade, depois o mais recente.
4. **Tempo em risco no piso:** mapa de calor em metros, com o total por zona.
5. **Minutos em risco por hora:** barra de hoje e traço do dia comparado, com o corte entre turnos.
6. **Por zona** e **Tratativas**.

As posições só ficam 24 h (D-33 e D-38). Em "Ontem" e em período maior, o mapa usa a posição das ocorrências e o título muda para "Ocorrências no piso". O total por zona vem sempre do agregado, não das posições.

A meta vale para o dia inteiro e todas as zonas. Com filtro de zona ou de turno, ela some.

No celular: período, filtros, quatro números e a lista de casos. O resto vem depois, na mesma ordem.

### 4.2 Caso aberto (`telas/Caso.dc.html`)

- Lista de casos à esquerda, com o atual marcado.
- Quadro grande no meio e uma aba por registro. Setas trocam de registro.
- Ficha: capacete, colete, regra da zona, tempo somado, pessoas e foto original. Com a placa simulada, a foto diz "sem foto (dados simulados)".
- Planta com os registros numerados.
- **Resolver:** até duas ações sugeridas e "Outra ação", responsável, prazo e três botões: abrir tratativa, só registrar, detecção errada.
- Histórico da zona nos últimos 14 dias úteis, com as ações encerradas marcadas.

As sugestões vêm de uma tabela fixa por tipo e zona, não de IA. "Detecção errada" usa a revisão que já existe e pede o motivo; a tela avisa que marcar não muda o tempo em risco. O responsável é sempre um usuário cadastrado; o setor vai escrito na ação. Abrir a tratativa com a primeira ação é uma chamada só, tudo ou nada. Toda ação dá para desfazer e vai para a auditoria. Resolvido um caso, abre o próximo.

### 4.3 Análise (`telas/Tendencia.dc.html`)

- Os mesmos filtros, mais "Medir por": tempo em risco ou ocorrências.
- Números do período.
- **Minutos em risco por dia útil**, com a meta e as ações encerradas marcadas.
- **Dia da semana e hora.**
- **EPI faltando.**
- **O que mudou depois de cada ação:** média diária na zona, nos 7 dias úteis antes e depois. Com menos de 3 dias depois, ou com a placa parada, escreva que não dá para comparar e o motivo.

Dia com menos de 70% do tempo normal observado aparece listrado e fica fora das médias. A tela diz "depois de", nunca "por causa de".

### 4.4 Ajustes (`telas/Ajustes.dc.html`)

| Ajuste | Padrão | Limites | Quem muda | Vale para |
|---|---|---|---|---|
| Tempo em risco por dia (meta) | sem meta | 1 a 480 min | técnico e admin | todos |
| Aviso de verificação baixa | 10% | 1 a 50% | técnico e admin | todos |
| Prazo das tratativas | 5 dias | 1 a 60 dias | técnico e admin | todos |
| Juntar registros próximos | 5 min | 1 a 30 min | admin | todos |
| Blocos do painel e ordem | os cinco da tela | | cada um | só para a pessoa |
| Tema claro ou escuro | claro | | cada um | só para a pessoa |

- O sistema funciona inteiro com os padrões. Sem meta, nenhum número fica vermelho por meta.
- **Efeito antes de salvar:** ao mudar o agrupamento, mostre quantos casos os registros de hoje virariam.
- **Meta tem histórico.** Cada dia é comparado com a meta que valia nele. Nunca recalcular o passado.
- Mostre quem mudou e quando. Toda mudança geral vai para a auditoria com o valor antigo e o novo.
- "Voltar ao padrão" pede confirmação.
- **Ninguém esconde:** números do dia, tempo sem verificação, falha da placa e o selo de dados simulados.
- A permissão é conferida na API.

### 4.5 Demais telas

- **Menu no topo:** Painel, Ocorrências, Análise, Piso 3D, Tratativas, Relatórios e Ajustes. Zonas, Placa e câmera, Auditoria e Interessados entram em Ajustes, com as permissões de hoje.
- **Placa e câmera** recebe Outbox, modelo, CPU e temperatura.
- **Relatórios:** o PDF usa os mesmos números, gráficos e palavras da Análise, em fundo branco.
- As rotas antigas redirecionam.
- **Piso 3D:** a cena fica escura nos dois temas.

## 5. Palavras

| Não usar | Usar |
|---|---|
| Conformidade observada (TC) | Tempo em risco (a TC fica só no PDF e em "Como calculamos") |
| Amostras | Tempo observado |
| Não foi possível verificar | Sem verificação |
| EPI exigido não detectado | EPI faltando, com o nome do EPI |
| Fila da Outbox | Registros esperando a rede |
| Incidente | Tratativa |
| Detecção incorreta | Detecção errada |
| Z03 Entorno da máquina | Nome da zona; o código só em Ajustes |
| SST | Segurança do trabalho |

A definição exata fica em "Como calculamos", dentro de Ajustes.

## 6. Visual

- **Tema claro é o padrão do portal.** O escuro é opção da pessoa. A tela da placa e o site não mudam.
- Os valores de cor dos dois temas estão no `<style>` das telas, em `data-tema`. Leve para os tokens do projeto.
- **Vermelho:** risco e piora. **Âmbar:** EPI faltando e verificação baixa. **Verde:** EPI visto e melhora. O resto é cinza.
- A cor nunca vem sozinha: losango para zona de risco, círculo para EPI, seta para variação, listra para dado incompleto.
- O amarelo da marca só aparece no logo.
- Hanken Grotesk, 14 px no texto, 13 px no apoio, 25 px nos números do dia. Algarismos alinhados em tabela.
- Blocos com linha de 1 px, sem sombra, canto de até 2 px. Espaço entre blocos de 12 px.
- Tabela de verdade para dado tabular. No celular vira lista.
- Contraste AA nos dois temas, tudo por teclado, alvo de 44 px no celular.
- Gráficos em SVG com o que o projeto já tem. Nenhuma biblioteca nova sem me perguntar.
- Cada gráfico tem descrição para leitor de tela e "Ver em tabela".

## 7. Estados

Carregando, vazio, poucos dados, sem comparação, placa sem contato (com o último horário), erro com "Tentar de novo" e sem permissão. Nenhum deles mostra zero quando o certo é "sem dado".

## 8. Etapas

Pare no fim de cada uma e espere minha aprovação.

| Etapa | Entrega | Aceite |
|---|---|---|
| **F0** | Conferir este plano com o código. Tag local `portal-antes`. Nada muda ainda | Lista do que não bate, do que falta na API e das migrações |
| **F1a** | Contadores do tempo em risco, minutos vazios, `GET /portal/tempo-em-risco` e histórico simulado de 60 dias | Parcelas somam o total, zonas sobrepostas, versão da zona, zero e sem dado, fuso, turnos, histórico repetível |
| **F1b** (pronta) | API: casos, resolver e desfazer, comparação, ajustes com histórico, mapa do tempo em risco | Testes de agrupamento, evento atrasado, dia incompleto, meta antiga, permissão dos três papéis e auditoria |
| **F2** (pronta) | Quadro reconstituído, menu novo, os dois temas e Painel | Capturas claro e escuro em 1440 e 390 px |
| **F3** (pronta) | Caso aberto | e2e: resolver um caso, desfazer e conferir na auditoria |
| **F4** (pronta) | Análise e Ajustes | Soma de cada gráfico igual ao total. Mudar meta não altera dia passado |
| **F5** (pronta) | Demais telas, estados, PDF, `DESIGN.md` e `DECISOES.md` | axe sem violação nos dois temas e nenhuma palavra proibida da seção 5 |

Em todas: `npm test`, typecheck, e2e, commit local e backup novo. Nenhum push. Nada muda em `python/`, `assets/` e `app.yaml`. A monografia não muda nesta fase.

## 9. Teste com pessoas

- **Folha de quem aplica:** [FOLHA_DO_TESTE.pdf](FOLHA_DO_TESTE.pdf), uma página, uma por pessoa. O texto fica em [FOLHA_DO_TESTE.html](FOLHA_DO_TESTE.html).
- **Quem:** 5 a 8 pessoas que não conhecem o portal.
- **Como:** metade começa pela versão antiga (`portal-antes`), metade pela nova, com o mesmo cenário: `npm run portal:demonstracao -- --zerar` e `npm run portal:demonstracao -- --antes --zerar`. Entrar como técnico. Zerar as cópias antes de cada pessoa, porque a tarefa 4 grava.
- **Dois navegadores diferentes:** as duas versões rodam em `localhost` e dividem o cookie de sessão. No mesmo navegador, entrar em uma derruba a outra.
- **Ordem:** perguntas 1 a 4 em uma versão, as mesmas na outra e, por último, sempre, a pergunta da fita (9.2).
- **Anotar:** acerto, tempo e onde travou. Sem nome nem gravação.
- **Pedir para apontar na tela.** A resposta é a mesma nas duas versões, então a segunda já é conhecida. Só vale como acerto se a pessoa mostrar onde leu.
- **No TCC:** amostra pequena, serve para melhorar a tela, não para generalizar.

### 9.1 Perguntas de comparação

Conferidas nas duas versões em 27/12/2026, no cenário de demonstração, com o relógio em 23/12/2026, 17h40. O cenário não foi alterado para as respostas baterem.

| # | Pergunta | Resposta na antiga | Onde, na antiga | Resposta na nova | Onde, na nova |
|---|---|---|---|---|---|
| 1 | Qual providência está com o prazo vencido e quem é o responsável? | "Aviso na entrada da máquina", Bruno (demo) | Incidentes: primeira linha, marca "Atrasado" | "Aviso na entrada da máquina", Bruno (demo) | Painel, bloco Tratativas: "venceu 22/12" |
| 2 | A que horas foi a última entrada em zona de risco de hoje, e a pessoa estava com capacete e colete? | 17h32, com os dois | Visão geral, Ocorrências recentes: "17:32:21, Entrada em zona de risco" | 17h32, com os dois | Painel, Casos para revisar: linha das 17:32 |
| 3 | Qual providência já foi concluída em dezembro, e em que dia? | "Fita no piso", 10/12 | Incidentes, aba Encerrados, abrir "Fita no piso": "Concluída em 10/12, 11:30" | "Fita no piso", 10/12 | Tratativas, aba Encerradas, coluna "Encerrada em". Também em Análise, "O que mudou depois de cada ação" |
| 4 | Registre uma providência para a entrada na máquina das 17h32, com Ana (demo) como responsável e prazo em 30/12/2026. | Tratativa aberta, com 1 registro, Ana (demo), 30/12 | Linha do tempo: marcar o evento e "Abrir incidente" | Tratativa aberta, com 1 registro, Ana (demo), 30/12 | Painel: abrir o caso das 17:32 e "Abrir tratativa" |

Cuidados:

- **Pergunta 3, só vale o dia 10.** Na lista antiga aparecem 08/12 (abertura) e 11/12 (prazo), e o dia da conclusão só está dentro do incidente. É a única providência concluída no cenário. Trocada em 27/12/2026: a pergunta anterior, sobre a zona em que mais faltou verificar o EPI, comparava quantidade na antiga com parte do tempo na nova.
- **Pergunta 1, dizer "providência".** A versão antiga chama de incidente, e a nova, de tratativa. Uma palavra neutra não favorece nenhuma.
- **Fora da comparação:** tempo em risco, porque a antiga não mostra; total de ocorrências, porque a antiga soma "não foi possível verificar"; EPI que mais falta, porque a antiga só mostra o tipo de ocorrência.

### 9.2 Pergunta só da versão nova, sempre por último

| Pergunta | Resposta | Onde |
|---|---|---|
| O que aconteceu na zona da máquina depois da fita no piso? | O tempo em risco por dia caiu de 58 para 24 minutos. A tela não diz que foi por causa da fita, e avisa que os dados foram montados | Análise, "O que mudou depois de cada ação", e a linha de 10/12 no gráfico |

Vem depois das duas versões, mesmo quando a pessoa começa pela nova: o enunciado entrega a resposta da pergunta 3. Não entra na comparação de acerto nem de tempo. Anotar também se a pessoa concluiu que a fita **causou** a queda: se concluir, o aviso da tela não está funcionando.
