# CosmoControl — Gestão de Custos Cosmo Beauty

Aplicação web para substituir o Excel «Mapa Gestão — Centro de Custos Mensais»: importação do histórico, lançamento diário de custos e painel com KPIs.

## Requisitos

- Node.js 20+ (testado com 25)
- npm

## Arranque rápido (desenvolvimento)

```bash
cd cosmocontrol
npm install
cd client && npm install && cd ..
npm run dev
```

- Frontend: http://localhost:5173  
- API: http://localhost:3001  

### Credenciais iniciais

| Campo | Valor |
|--------|--------|
| Utilizador | `admin` |
| Palavra-passe | `Cosmo2026!` |

Altere em produção com variáveis de ambiente:

```bash
export ADMIN_USER=admin
export ADMIN_PASSWORD='palavra-passe-forte'
export SESSION_SECRET='segredo-longo-e-aleatorio'
```

> O utilizador só é criado na **primeira** arranque (base de dados vazia). Para recriar, apague `data/cosmocontrol.sqlite` (faz backup antes).

## Produção (um só processo)

```bash
npm --prefix client run build
NODE_ENV=production PORT=3001 SESSION_SECRET='...' npm start
```

Coloque atrás de HTTPS (nginx / Caddy + Let's Encrypt), por exemplo em `custos.cosmobeauty.pt`. Não exponha a ferramenta no site institucional público.

## Primeiros passos na aplicação

1. Entrar com o utilizador admin  
2. **Importar Excel** → escolher o ficheiro `.xlsx` → rever pré-visualização → confirmar  
3. **Lançar custo** para o dia-a-dia  
4. Consultar o **Painel**

Coloque (ou use) o Excel na root do projeto:

```text
Mapa Gestão COSMOBEAUTY Centro Custos Mensais.xlsx
```

## Backup da base de dados

A base é um ficheiro SQLite:

```text
data/cosmocontrol.sqlite
```

Com a aplicação parada (ou após checkpoint WAL):

```bash
cp data/cosmocontrol.sqlite "backups/cosmocontrol-$(date +%Y%m%d).sqlite"
```

Se existirem `data/cosmocontrol.sqlite-wal` e `-shm`, copie-os também, ou execute antes:

```bash
sqlite3 data/cosmocontrol.sqlite "PRAGMA wal_checkpoint(FULL);"
```

Guarde as cópias fora do servidor (disco externo / nuvem).

## O que o importador faz

- Percorre todas as folhas (2021–2026)
- Ignora o bloco residual 2020 no topo
- Lê categorias até à linha `Total`
- Importa `Vendas Net`, `Plano` e `Mrg Bruta`
- Cria um lançamento por (categoria, mês) com data = dia 1 do mês e `origem = importado`
- Mostra pré-visualização e só grava após confirmação
- Em reimportação, substitui apenas lançamentos `importado` do(s) ano(s) — **não apaga** lançamentos manuais

## Stack

- React + Tailwind (UI)
- Node.js + Express (API)
- SQLite (`better-sqlite3`)
- Sessão em cookie HttpOnly + bcrypt

## Exportação para Excel

No **Painel** ou no **Histórico**, use «Exportar Excel» / «Exportar tudo». O ficheiro inclui:

1. **Lançamentos** — todos os custos (ou só os filtrados)
2. **Por categoria** — totais agregados
3. **Resumo mensal** — custos, vendas, plano, margem e diferença
4. **Categorias** — lista de categorias

Útil para enviar ao contabilista/TOC.

## Scripts úteis

```bash
npm run import:test   # testa o parser com o Excel de sample
npm run build         # compila o frontend
npm start             # serve API + frontend compilado
```
