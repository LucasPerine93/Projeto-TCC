# Decisões da plataforma

Registro para levar à monografia. "Impacto no texto" indica o que muda no TCC.

| ID | Decisão | Motivo | Impacto no texto |
|---|---|---|---|
| D-01 | API e PostgreSQL em notebook ou PC local | Já indicado em 3.6.1; não disputa CPU com a inferência | Fecha um item do P24 |
| D-02 | Tempo real do portal por SSE | O fluxo é só servidor → navegador; reconexão nativa; usa o cookie da sessão | 3.6.6: citar SSE |
| D-03 | Campos opcionais no evento: `relatedEventId`, `trackRef`, `evidenceSha256` | Ligar o RESOLVED ao original, permitir replay e registrar a evidência sem enviar a imagem | 3.6.3: atualizar o exemplo e incluir `modelVersion` |
| D-04 | Rotas novas: `/edge/observations` e `/edge/tracks` | O contrato original não transportava o denominador da conformidade nem as posições contínuas | 3.6.3: acrescentar as rotas |
| D-05 | O servidor recebe só hash e metadados da evidência | Coerência com o mini-RIPD, item 6 | Nenhum |
| D-06 | Amostra = um rastro, em uma zona, em um segundo. Conforme: todos os EPIs exigidos PRESENT. Indeterminada: nenhum NOT_DETECTED e algum UNKNOWN; sai do denominador | Unidade explícita e auditável | 3.6.6: definir a amostra |
| D-07 | Zona = lista de vértices `{x,z}` em metros, versão imutável; ponto sobre a borda está **dentro** | Determinístico e testado em vértices e arestas | 3.6.7: declarar a política de borda |
| D-08 | Entidades além da Tabela 13: `ZoneVersion`, `Calibration`, `TrackSample`, `EventReview`, `Session` | Histórico de zona e homografia, replay, "detecção incorreta" e login | Tabela 13: acrescentar |
| D-09 | `Zone.restricted` separado da severidade | A Figura 7 distingue "EPI em zona" de "zona de risco" | Tabela 13: acrescentar o campo |
| D-10 | Mesmo `eventId` vindo de outro dispositivo é `EVENT_ID_CONFLICT` | Não pode ser confirmado como duplicata, ou a borda descartaria um evento não salvo | 3.6.3: listar os motivos de rejeição |
| D-11 | Limite de 100 eventos e 256 KB por lote | Valor inicial de engenharia, **não** otimizado por ensaio | 3.6.2: tamanho do lote |
| D-13 | Observações são aceitas por lote inteiro (422 `ZONE_UNKNOWN` se alguma zona não existir) e regravadas pela chave dispositivo + zona + versão + janela | Aceitar parte de uma janela distorceria o denominador; o reenvio substitui em vez de somar | 3.6.3: descrever a rota |
| D-14 | Erro inesperado no servidor responde 503, nunca 200 parcial | A borda trata 5xx como falha transitória e mantém tudo pendente | 3.6.2: classificação de falhas |
| D-15 | Token da placa: Bearer, guardado como SHA-256, com limite de 600 requisições por minuto por token. A API escuta só em 127.0.0.1, salvo `API_HOST` | Credencial separada da senha do painel local (3.6.9). Sem TLS na rede local: limitação a declarar | 3.6.9 e 5.1.4 |
| D-12 | Homografia da plataforma resolvida com h33 = 1 por eliminação de Gauss | Com quatro pontos equivale à SVD da borda; um teste compara os dois resultados | Nenhum |

## Pendentes de validação pela dupla

- **P22, retenção:** posições 24 h, telemetria 30 dias, eventos 180 dias. Valores provisórios.
- **P24, canal placa → torre:** no simulador, o `signal-sim` recebe direto do `edge-sim`. O canal físico continua em aberto.
- **Confirmação temporal de 1,5 s:** valor de demonstração, não medido.
- **Versão da borda:** a `main` do GitHub mudou em 20/12, e o TCC descreve a versão da tag `mvp-v1` (09/12).
