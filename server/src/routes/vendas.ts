import { Router } from "express";
import { db } from "../db/index.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";

const router = Router();

function parseMoney(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(/\s/g, "").replace(",", "."));
  if (!Number.isFinite(n)) return null;
  return n;
}

router.get("/", requireAuth, (req, res) => {
  const now = new Date();
  const ano = Number(req.query.ano) || now.getFullYear();

  const rows = db
    .prepare(
      `SELECT ano, mes, valor_vendas_net, valor_plano, margem_bruta, atualizado_em
       FROM vendas_mensais
       WHERE ano = ?
       ORDER BY mes`
    )
    .all(ano) as Array<{
    ano: number;
    mes: number;
    valor_vendas_net: number | null;
    valor_plano: number | null;
    margem_bruta: number | null;
    atualizado_em: string;
  }>;

  const byMes = new Map(rows.map((r) => [r.mes, r]));
  const meses = Array.from({ length: 12 }, (_, i) => {
    const mes = i + 1;
    const row = byMes.get(mes);
    return {
      ano,
      mes,
      valor_vendas_net: row?.valor_vendas_net ?? null,
      valor_plano: row?.valor_plano ?? null,
      margem_bruta: row?.margem_bruta ?? null,
      atualizado_em: row?.atualizado_em ?? null,
    };
  });

  const anos = (
    db
      .prepare(
        `SELECT DISTINCT ano FROM vendas_mensais
         UNION
         SELECT DISTINCT CAST(substr(data, 1, 4) AS INTEGER) FROM lancamentos_custo
         ORDER BY ano`
      )
      .all() as Array<{ ano: number }>
  ).map((r) => r.ano);

  if (!anos.includes(ano)) anos.push(ano);
  anos.sort((a, b) => a - b);

  res.json({ ano, meses, anos });
});

router.put("/bulk", requireAuth, requireAdmin, (req, res) => {
  const ano = Number(req.body?.ano);
  if (!Number.isInteger(ano) || ano < 2000 || ano > 2100) {
    return res.status(400).json({ error: "Ano inválido." });
  }

  const meses = req.body?.meses;
  if (!Array.isArray(meses) || meses.length === 0) {
    return res.status(400).json({ error: "Envie a lista de meses a gravar." });
  }

  const upsert = db.prepare(
    `INSERT INTO vendas_mensais (ano, mes, valor_vendas_net, valor_plano, margem_bruta, atualizado_em)
     VALUES (?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(ano, mes) DO UPDATE SET
       valor_vendas_net = excluded.valor_vendas_net,
       valor_plano = excluded.valor_plano,
       margem_bruta = excluded.margem_bruta,
       atualizado_em = datetime('now')`
  );

  const tx = db.transaction((list: unknown[]) => {
    for (const item of list) {
      const row = item as {
        mes?: unknown;
        valor_vendas_net?: unknown;
        valor_plano?: unknown;
        margem_bruta?: unknown;
      };
      const mes = Number(row.mes);
      if (!Number.isInteger(mes) || mes < 1 || mes > 12) {
        throw new Error(`Mês inválido: ${row.mes}`);
      }
      upsert.run(
        ano,
        mes,
        parseMoney(row.valor_vendas_net),
        parseMoney(row.valor_plano),
        parseMoney(row.margem_bruta)
      );
    }
  });

  try {
    tx(meses);
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : "Dados inválidos.",
    });
  }

  const atualizados = db
    .prepare(
      `SELECT ano, mes, valor_vendas_net, valor_plano, margem_bruta, atualizado_em
       FROM vendas_mensais WHERE ano = ? ORDER BY mes`
    )
    .all(ano);

  res.json({ ok: true, meses: atualizados });
});

router.put("/:ano/:mes", requireAuth, requireAdmin, (req, res) => {
  const ano = Number(req.params.ano);
  const mes = Number(req.params.mes);

  if (!Number.isInteger(ano) || ano < 2000 || ano > 2100) {
    return res.status(400).json({ error: "Ano inválido." });
  }
  if (!Number.isInteger(mes) || mes < 1 || mes > 12) {
    return res.status(400).json({ error: "Mês inválido." });
  }

  const hasVendas = Object.prototype.hasOwnProperty.call(req.body ?? {}, "valor_vendas_net");
  const hasPlano = Object.prototype.hasOwnProperty.call(req.body ?? {}, "valor_plano");
  const hasMargem = Object.prototype.hasOwnProperty.call(req.body ?? {}, "margem_bruta");

  if (!hasVendas && !hasPlano && !hasMargem) {
    return res.status(400).json({ error: "Indique pelo menos um valor a atualizar." });
  }

  const valor_vendas_net = hasVendas ? parseMoney(req.body.valor_vendas_net) : undefined;
  const valor_plano = hasPlano ? parseMoney(req.body.valor_plano) : undefined;
  const margem_bruta = hasMargem ? parseMoney(req.body.margem_bruta) : undefined;

  if (hasVendas && req.body.valor_vendas_net !== "" && req.body.valor_vendas_net != null && valor_vendas_net == null) {
    return res.status(400).json({ error: "Vendas Net inválidas." });
  }
  if (hasPlano && req.body.valor_plano !== "" && req.body.valor_plano != null && valor_plano == null) {
    return res.status(400).json({ error: "Plano inválido." });
  }
  if (hasMargem && req.body.margem_bruta !== "" && req.body.margem_bruta != null && margem_bruta == null) {
    return res.status(400).json({ error: "Margem Bruta inválida." });
  }

  const existing = db
    .prepare("SELECT * FROM vendas_mensais WHERE ano = ? AND mes = ?")
    .get(ano, mes) as
    | {
        valor_vendas_net: number | null;
        valor_plano: number | null;
        margem_bruta: number | null;
      }
    | undefined;

  const next = {
    valor_vendas_net: hasVendas ? valor_vendas_net : (existing?.valor_vendas_net ?? null),
    valor_plano: hasPlano ? valor_plano : (existing?.valor_plano ?? null),
    margem_bruta: hasMargem ? margem_bruta : (existing?.margem_bruta ?? null),
  };

  db.prepare(
    `INSERT INTO vendas_mensais (ano, mes, valor_vendas_net, valor_plano, margem_bruta, atualizado_em)
     VALUES (?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(ano, mes) DO UPDATE SET
       valor_vendas_net = excluded.valor_vendas_net,
       valor_plano = excluded.valor_plano,
       margem_bruta = excluded.margem_bruta,
       atualizado_em = datetime('now')`
  ).run(ano, mes, next.valor_vendas_net, next.valor_plano, next.margem_bruta);

  const row = db
    .prepare(
      `SELECT ano, mes, valor_vendas_net, valor_plano, margem_bruta, atualizado_em
       FROM vendas_mensais WHERE ano = ? AND mes = ?`
    )
    .get(ano, mes);

  res.json({ mes: row });
});

export default router;
