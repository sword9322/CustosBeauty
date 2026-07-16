import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcrypt";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "../../../data");
const dbPath = process.env.DATABASE_PATH || path.join(dataDir, "cosmocontrol.sqlite");

const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

export const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

export function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS empresa (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      nome TEXT NOT NULL,
      moeda TEXT NOT NULL DEFAULT 'EUR',
      ano_fiscal_inicio INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS utilizadores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      papel TEXT NOT NULL DEFAULT 'admin' CHECK (papel IN ('admin', 'visualizador')),
      ultimo_login TEXT,
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS categorias_custo (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL UNIQUE,
      ativa INTEGER NOT NULL DEFAULT 1,
      ordem_exibicao INTEGER NOT NULL DEFAULT 0,
      criada_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS lancamentos_custo (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      categoria_id INTEGER NOT NULL REFERENCES categorias_custo(id),
      data TEXT NOT NULL,
      valor REAL NOT NULL,
      descricao TEXT,
      origem TEXT NOT NULL DEFAULT 'manual' CHECK (origem IN ('manual', 'importado')),
      criado_por INTEGER REFERENCES utilizadores(id),
      criado_em TEXT NOT NULL DEFAULT (datetime('now')),
      atualizado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_lancamentos_data ON lancamentos_custo(data);
    CREATE INDEX IF NOT EXISTS idx_lancamentos_categoria ON lancamentos_custo(categoria_id);
    CREATE INDEX IF NOT EXISTS idx_lancamentos_origem ON lancamentos_custo(origem);

    CREATE TABLE IF NOT EXISTS vendas_mensais (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ano INTEGER NOT NULL,
      mes INTEGER NOT NULL CHECK (mes BETWEEN 1 AND 12),
      valor_vendas_net REAL,
      valor_plano REAL,
      margem_bruta REAL,
      criado_em TEXT NOT NULL DEFAULT (datetime('now')),
      atualizado_em TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(ano, mes)
    );

    CREATE TABLE IF NOT EXISTS metricas_manuais (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ano INTEGER NOT NULL,
      mes INTEGER NOT NULL CHECK (mes BETWEEN 1 AND 12),
      nome_metrica TEXT NOT NULL,
      valor REAL,
      UNIQUE(ano, mes, nome_metrica)
    );

    CREATE TABLE IF NOT EXISTS sessoes (
      sid TEXT PRIMARY KEY,
      sess TEXT NOT NULL,
      expired INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS importacoes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ficheiro_nome TEXT NOT NULL,
      resumo_json TEXT NOT NULL,
      confirmada INTEGER NOT NULL DEFAULT 0,
      criada_em TEXT NOT NULL DEFAULT (datetime('now')),
      confirmada_em TEXT
    );
  `);

  const empresa = db.prepare("SELECT id FROM empresa WHERE id = 1").get();
  if (!empresa) {
    db.prepare(
      "INSERT INTO empresa (id, nome, moeda, ano_fiscal_inicio) VALUES (1, ?, 'EUR', 1)"
    ).run("Cosmo Beauty");
  }

  const userCount = db.prepare("SELECT COUNT(*) AS c FROM utilizadores").get() as { c: number };
  if (userCount.c === 0) {
    const username = process.env.ADMIN_USER || "admin";
    const password = process.env.ADMIN_PASSWORD || "Cosmo2026!";
    const hash = bcrypt.hashSync(password, 12);
    db.prepare(
      "INSERT INTO utilizadores (username, password_hash, papel) VALUES (?, ?, 'admin')"
    ).run(username, hash);
    console.log(`Utilizador inicial criado: ${username}`);
  }
}
