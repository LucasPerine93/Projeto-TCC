# Plataforma SST Edge

API, portal e site do TCC. Recebe eventos de uma placa de borda que observa capacete e colete e os organiza para a equipe de SST. É uma ferramenta de **apoio**, não um dispositivo de segurança funcional.

## Rodar

Requisitos: Node 22.13 ou mais novo e Docker Desktop aberto.

```bash
cd plataforma
npm install
npm run dev
```

O comando cria o `.env`, sobe o PostgreSQL (porta 5433), aplica migrações, carrega o seed e abre a API em `http://127.0.0.1:4000` e a web em `http://localhost:5173`. Usuários e senhas de desenvolvimento estão em `.env.example`.

## Testar

```bash
npm test
npm run typecheck
```

Os testes da API precisam do Docker no ar e usam um banco separado. A comparação da homografia com o código da borda precisa de Python com numpy; sem ele, esse teste é pulado.

## Estado

| Fase | Situação |
|---|---|
| 1. Fundação | Pronta para revisão |
| 2. Ingestão | Pendente |
| 3. Simulador da borda | Pendente |
| 4. Portal núcleo | Pendente |
| 5. Portal 3D | Pendente |
| 6. Site | Pendente |
| 7. Demonstração | Pendente |

A página atual da web é técnica e provisória: nenhuma tela é desenhada antes da aprovação do [DESIGN.md](DESIGN.md).

## Documentos

[PRODUCT.md](PRODUCT.md), [DESIGN.md](DESIGN.md), [docs/DECISOES.md](docs/DECISOES.md), [CLAUDE.md](CLAUDE.md)
