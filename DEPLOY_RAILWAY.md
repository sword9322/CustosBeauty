# Deploy CosmoControl no Railway

## No ecrã «New Project»

Escolhe **GitHub Repository** (não Template, não Empty Project).

Se o GitHub ainda não estiver ligado ao Railway: **Configure GitHub App** → autoriza o acesso ao repositório.

---

## 1. Pôr o código no GitHub

Na pasta do projeto:

```bash
git init
git add .
git commit -m "CosmoControl: gestão de custos Cosmo Beauty"
```

Cria um repositório privado no GitHub (ex: `cosmocontrol`) e:

```bash
git remote add origin https://github.com/TEU_USER/cosmocontrol.git
git branch -M main
git push -u origin main
```

---

## 2. Criar o serviço no Railway

1. **GitHub Repository** → escolhe `cosmocontrol`
2. Railway deteta o `Dockerfile` e faz o build

---

## 3. Volume (obrigatório — senão perdes os dados)

1. No serviço → **Settings** → **Volumes** (ou **+ Volume**)
2. Mount path: `/data`
3. Confirma

A base SQLite fica em `/data/cosmocontrol.sqlite`.

---

## 4. Variáveis de ambiente

Em **Variables**, adiciona:

| Variável | Valor |
|----------|--------|
| `NODE_ENV` | `production` |
| `DATABASE_PATH` | `/data/cosmocontrol.sqlite` |
| `SESSION_SECRET` | uma frase longa e aleatória |
| `ADMIN_USER` | `admin` (ou outro) |
| `ADMIN_PASSWORD` | palavra-passe forte |

> O utilizador admin só é criado na **primeira** arranque com a base vazia. Se mudares a password depois, não atualiza sozinho — apaga o volume/ficheiro ou altera na base.

O Railway define `PORT` automaticamente — não precisas de o pôr.

---

## 5. Domínio público

1. **Settings** → **Networking** → **Generate Domain**
2. Abre o URL HTTPS gerado
3. Login → **Importar Excel** com o mapa da Cosmo Beauty

---

## 6. Depois do deploy

1. Entra com `ADMIN_USER` / `ADMIN_PASSWORD`
2. Importa o Excel
3. Faz um backup periódico: exporta Excel na app, ou descarrega o volume/SQLite

---

## Problemas comuns

- **Login não grava sessão** — confirma que o site é HTTPS e que `NODE_ENV=production`.
- **Dados desapareceram** — falta o Volume em `/data`.
- **Build falha no better-sqlite3** — o `Dockerfile` já inclui `python3`, `make`, `g++`.
