# Ensaios F1 a F6 no simulador

Gerado por `npm run sim:cenario -- todos` em 2026-12-21T21:24:41.290Z (UTC), com M = 200 eventos por falha.

> **Resultado do simulador, não da placa.** Valida a lógica de Outbox, ACK parcial e deduplicação com a API e o PostgreSQL reais.
> Não substitui o ensaio E4 na Arduino UNO Q (TCC 4.1.5, pendência P18). T_rec depende da espera configurada para o ensaio (t0 = 0,1 s, tMax = 1 s).

| Falha aplicada | Gerados | No servidor | Perda | Duplicidade | T_rec (s) | Aceitos/dup./rej. | Critério | Observação |
|---|---|---|---|---|---|---|---|---|
| F1 — Operação sem pendrive | 200 | 200 | 0,0% | 0,0% | — | 200/0/0 | OK | 200/200 gravados localmente antes de qualquer rede |
| F2 — Reinício com pendências | 200 | 200 | 0,0% | 0,0% | — | 200/0/0 | OK | IDs e conteúdo idênticos após reabrir (200 eventos) |
| F3 — Desconexão por intervalos crescentes | 201 | 201 | 0,0% | 0,0% | 1,14 | 201/0/0 | OK | quedas de 0,5; 1; 2 s; 93 tentativas falharam sem perda |
| F4 — Queda após o envio, antes da confirmação | 200 | 200 | 0,0% | 0,0% | — | 100/100/0 | OK | 200 continuaram pendentes sem ACK; o reenvio voltou como duplicata |
| F5 — Reenvio deliberado do mesmo eventId | 200 | 200 | 0,0% | 0,0% | — | 200/600/0 | OK | cada evento enviado 4 vezes |
| F6 — Lote parcialmente rejeitado | 200 | 200 | 0,0% | 0,0% | — | 200/0/3 | OK | 200 válidos + 3 inválidos no mesmo lote: 3 marcados FAILED na borda, 0 no servidor |

Perda = (M − M_servidor) / M. Duplicidade = (linhas − UUIDs distintos) / UUIDs distintos. Critério: perda = 0, duplicidade = 0, Outbox sem pendências e a condição específica de cada falha.
