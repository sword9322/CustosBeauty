import { Router } from "express";
import { db } from "../db/index.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";

const router = Router();

router.get("/", requireAuth, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT c.id, c.nome, c.ativa, c.ordem_exibicao, c.criada_em,
              (SELECT COUNT(*) FROM lancamentos_custo l WHERE l.categoria_id = c.id) AS usos
       FROM categorias_custo c
       ORDER BY c.ativa DESC, c.ordem_exibicao ASC, c.nome ASC`
    )
    .all();
  res.json({ categorias: rows });
});

router.get("/frequentes", requireAuth, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT c.id, c.nome, COUNT(l.id) AS usos
       FROM categorias_custo c
       JOIN lancamentos_custo l ON l.categoria_id = c.id
       WHERE c.ativa = 1
         AND l.data >= date('now', '-180 days')
       GROUP BY c.id
       ORDER BY usos DESC, c.nome ASC
       LIMIT 8`
    )
    .all();
  res.json({ categorias: rows });
});

router.post("/", requireAuth, requireAdmin, (req, res) => {
  const nome = String(req.body?.nome || "").replace(/\s+/g, " ").trim();
  if (!nome) return res.status(400).json({ error: "Indique o nome da categoria." });

  const exists = db.prepare("SELECT id FROM categorias_custo WHERE nome = ?").get(nome);
  if (exists) return res.status(409).json({ error: "Já existe uma categoria com este nome." });

  const maxOrdem = (
    db.prepare("SELECT COALESCE(MAX(ordem_exibicao), 0) AS m FROM categorias_custo").get() as {
      m: number;
    }
  ).m;

  const info = db
    .prepare("INSERT INTO categorias_custo (nome, ativa, ordem_exibicao) VALUES (?, 1, ?)")
    .run(nome, maxOrdem + 1);

  res.status(201).json({
    categoria: {
      id: Number(info.lastInsertRowid),
      nome,
      ativa: 1,
      ordem_exibicao: maxOrdem + 1,
    },
  });
});

router.patch("/:id", requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const current = db.prepare("SELECT * FROM categorias_custo WHERE id = ?").get(id) as
    | { id: number; nome: string; ativa: number; ordem_exibicao: number }
    | undefined;
  if (!current) return res.status(404).json({ error: "Categoria não encontrada." });

  const nome =
    req.body?.nome != null ? String(req.body.nome).replace(/\s+/g, " ").trim() : current.nome;
  const ativa = req.body?.ativa != null ? (req.body.ativa ? 1 : 0) : current.ativa;

  if (!nome) return res.status(400).json({ error: "O nome não pode ficar vazio." });

  try {
    db.prepare("UPDATE categorias_custo SET nome = ?, ativa = ? WHERE id = ?").run(nome, ativa, id);
  } catch {
    return res.status(409).json({ error: "Já existe uma categoria com este nome." });
  }

  res.json({ categoria: { ...current, nome, ativa } });
});

router.put("/ordem", requireAuth, requireAdmin, (req, res) => {
  const ids = req.body?.ids as number[] | undefined;
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({ error: "Lista de IDs inválida." });
  }

  const update = db.prepare("UPDATE categorias_custo SET ordem_exibicao = ? WHERE id = ?");
  const tx = db.transaction((list: number[]) => {
    list.forEach((id, index) => update.run(index + 1, id));
  });
  tx(ids.map(Number));
  res.json({ ok: true });
});

export default router;
