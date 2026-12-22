# Roteiro de demonstração (TCC 4.1.7)

Gerado por `npm run demo -- --auto` em 2026-12-22T00:42:33.043Z (UTC), início do roteiro em 2026-12-22T00:41:34.256Z.

> **Dados simulados.** A placa é o `edge-sim` em modo roteiro, com uma única pessoa movida pelo script. Valida o fluxo de ponta a ponta com a API e o PostgreSQL reais; não substitui os ensaios na Arduino UNO Q.

| Passo | Conferência | Resultado | Detalhe |
|---|---|---|---|
| 1 | a placa simulada tem a configuração do servidor | OK | 399dfe251c4748d6 |
| 2 | o gêmeo do portal recebe a posição do rastro do roteiro | OK |  |
| 3 | as duas zonas exigem EPIs diferentes | OK | Z01: colete · Z03: capacete e colete |
| 4 | a falha curta passou por SUSPEITO e voltou a NORMAL sem gerar evento | OK | eventos na Outbox: 0 → 0 |
| 4 | incerteza sustentada virou INDETERMINATE ("não foi possível verificar"), nunca "sem colete" | OK |  |
| 4 | a torre continua verde: incerteza não aciona a sinalização | OK | torre VERDE |
| 5 | a condição só confirmou depois da persistência e a torre ficou vermelha | OK | torre VERMELHO · zona VERMELHO |
| 6 | o evento tem UUID, posição dentro da zona, zona e versão | OK |  |
| 7 | o incidente está em tratativa com uma ação pendente | OK |  |
| 8 | sem rede, a placa continua detectando e sinalizando | OK |  |
| 8 | os eventos ficam pendentes na placa e não chegam ao servidor | OK | 2 pendentes · 0 no servidor |
| 9 | a Outbox esvaziou depois do reenvio | OK |  |
| 9 | todo evento gravado na placa está no servidor (perda = 0) | OK | 5 na placa · 0 faltando |
| 9 | nenhuma linha repetida no servidor (duplicidade = 0) | OK | 5 linhas · 5 UUIDs distintos |

Eventos do roteiro no servidor: 5 (EVENT_RESOLVED: 2 · ZONE_INTRUSION: 2 · INDETERMINATE: 1); gravados na placa: 5.
Envio depois da volta da rede: 0 aceitos, 2 reconhecidos como duplicata, 1 resposta(s) perdida(s) de propósito.
