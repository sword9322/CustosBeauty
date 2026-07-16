import { Router } from "express";
import { db } from "../db/index.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";

const router = Router();

function isValidDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
}

router.get("/", requireAuth, (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 500);
  const offset = Math.max(Number(req.query.offset) || 0, 0);
  const from = typeof req.query.from === "string" ? req.query.from : undefined;
  const to = typeof req.query.to === "string" ? req.query.to : undefined;
  const categoriaId = req.query.categoriaId ? Number(req.query.categoriaId) : undefined;
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const origem = typeof req.query.origem === "string" ? req.query.origem : undefined;

  let where = " WHERE 1=1";
  const params: unknown[] = [];

  if (from && isValidDate(from)) {
    where += " AND l.data >= ?";
    params.push(from);
  }
  if (to && isValidDate(to)) {
    where += " AND l.data <= ?";
    params.push(to);
  }
  if (categoriaId) {
    where += " AND l.categoria_id = ?";
    params.push(categoriaId);
  }
  if (origem === "manual" || origem === "importado") {
    where += " AND l.origem = ?";
    params.push(origem);
  }
  if (q) {
    where += " AND (c.nome LIKE ? OR IFNULL(l.descricao, '') LIKE ?)";
    const like = `%${q}%`;
    params.push(like, like);
  }

  const total = (
    db
      .prepare(
        `SELECT COUNT(*) AS c
         FROM lancamentos_custo l
         JOIN categorias_custo c ON c.id = l.categoria_id
         ${where}`
      )
      .get(...params) as { c: number }
  ).c;

  const soma = (
    db
      .prepare(
        `SELECT COALESCE(SUM(l.valor), 0) AS t
         FROM lancamentos_custo l
         JOIN categorias_custo c ON c.id = l.categoria_id
         ${where}`
      )
      .get(...params) as { t: number }
  ).t;

  const lancamentos = db
    .prepare(
      `SELECT l.id, l.categoria_id, c.nome AS categoria_nome, l.data, l.valor,
              l.descricao, l.origem, l.criado_em, l.atualizado_em
       FROM lancamentos_custo l
       JOIN categorias_custo c ON c.id = l.categoria_id
       ${where}
       ORDER BY l.data DESC, l.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  res.json({ lancamentos, total, soma, limit, offset });
});

router.post("/", requireAuth, requireAdmin, (req, res) => {
  let categoriaId = req.body?.categoria_id != null ? Number(req.body.categoria_id) : null;
  const novaCategoria = String(req.body?.nova_categoria || "").replace(/\s+/g, " ").trim();
  const valor = Number(req.body?.valor);
  const data = String(req.body?.data || "").trim();
  const descricao = req.body?.descricao != null ? String(req.body.descricao).trim() : null;

  if (!isValidDate(data)) {
    return res.status(400).json({ error: "Data inválida. Use o formato AAAA-MM-DD." });
  }
  if (!Number.isFinite(valor) || valor === 0) {
    return res.status(400).json({ error: "Indique um valor diferente de zero." });
  }

  if (novaCategoria) {
    const existing = db
      .prepare("SELECT id FROM categorias_custo WHERE nome = ?")
      .get(novaCategoria) as { id: number } | undefined;
    if (existing) {
      categoriaId = existing.id;
    } else {
      const maxOrdem = (
        db.prepare("SELECT COALESCE(MAX(ordem_exibicao), 0) AS m FROM categorias_custo").get() as {
          m: number;
        }
      ).m;
      const info = db
        .prepare("INSERT INTO categorias_custo (nome, ativa, ordem_exibicao) VALUES (?, 1, ?)")
        .run(novaCategoria, maxOrdem + 1);
      categoriaId = Number(info.lastInsertRowid);
    }
  }

  if (!categoriaId) {
    return res.status(400).json({ error: "Escolha ou crie uma categoria." });
  }

  const cat = db.prepare("SELECT id, nome FROM categorias_custo WHERE id = ?").get(categoriaId);
  if (!cat) return res.status(400).json({ error: "Categoria inválida." });

  const info = db
    .prepare(
      `INSERT INTO lancamentos_custo
        (categoria_id, data, valor, descricao, origem, criado_por)
       VALUES (?, ?, ?, ?, 'manual', ?)`
    )
    .run(categoriaId, data, valor, descricao, req.session.user!.id);

  const lancamento = db
    .prepare(
      `SELECT l.id, l.categoria_id, c.nome AS categoria_nome, l.data, l.valor,
              l.descricao, l.origem, l.criado_em
       FROM lancamentos_custo l
       JOIN categorias_custo c ON c.id = l.categoria_id
       WHERE l.id = ?`
    )
    .get(info.lastInsertRowid);

  res.status(201).json({ lancamento });
});

router.patch("/:id", requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const current = db.prepare("SELECT * FROM lancamentos_custo WHERE id = ?").get(id) as
    | {
        id: number;
        categoria_id: number;
        data: string;
        valor: number;
        descricao: string | null;
      }
    | undefined;
  if (!current) return res.status(404).json({ error: "Lançamento não encontrado." });

  const categoria_id =
    req.body?.categoria_id != null ? Number(req.body.categoria_id) : current.categoria_id;
  const data = req.body?.data != null ? String(req.body.data) : current.data;
  const valor = req.body?.valor != null ? Number(req.body.valor) : current.valor;
  const descricao =
    req.body?.descricao !== undefined ? String(req.body.descricao || "").trim() || null : current.descricao;

  if (!isValidDate(data)) return res.status(400).json({ error: "Data inválida." });
  if (!Number.isFinite(valor)) return res.status(400).json({ error: "Valor inválido." });

  db.prepare(
    `UPDATE lancamentos_custo
     SET categoria_id = ?, data = ?, valor = ?, descricao = ?, atualizado_em = datetime('now')
     WHERE id = ?`
  ).run(categoria_id, data, valor, descricao, id);

  const lancamento = db
    .prepare(
      `SELECT l.id, l.categoria_id, c.nome AS categoria_nome, l.data, l.valor,
              l.descricao, l.origem, l.criado_em
       FROM lancamentos_custo l
       JOIN categorias_custo c ON c.id = l.categoria_id
       WHERE l.id = ?`
    )
    .get(id);

  res.json({ lancamento });
});

router.delete("/:id", requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare("DELETE FROM lancamentos_custo WHERE id = ?").run(id);
  if (info.changes === 0) return res.status(404).json({ error: "Lançamento não encontrado." });
  res.json({ ok: true });
});

export default router;
