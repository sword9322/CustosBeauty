import { Router } from "express";
import { db } from "../db/index.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

function monthBounds(ano: number, mes: number) {
  const from = `${ano}-${String(mes).padStart(2, "0")}-01`;
  const lastDay = new Date(ano, mes, 0).getDate();
  const to = `${ano}-${String(mes).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return { from, to };
}

function sumCosts(from: string, to: string, categoriaId?: number): number {
  let sql = `SELECT COALESCE(SUM(valor), 0) AS total FROM lancamentos_custo WHERE data >= ? AND data <= ?`;
  const params: unknown[] = [from, to];
  if (categoriaId) {
    sql += " AND categoria_id = ?";
    params.push(categoriaId);
  }
  return (db.prepare(sql).get(...params) as { total: number }).total;
}

router.get("/resumo", requireAuth, (req, res) => {
  const now = new Date();
  const ano = Number(req.query.ano) || now.getFullYear();
  const mes = Number(req.query.mes) || now.getMonth() + 1;
  const categoriaId = req.query.categoriaId ? Number(req.query.categoriaId) : undefined;

  const { from, to } = monthBounds(ano, mes);
  const totalCustos = sumCosts(from, to, categoriaId);

  const vendas = db
    .prepare("SELECT * FROM vendas_mensais WHERE ano = ? AND mes = ?")
    .get(ano, mes) as
    | {
        valor_vendas_net: number | null;
        valor_plano: number | null;
        margem_bruta: number | null;
      }
    | undefined;

  const prev = db
    .prepare("SELECT * FROM vendas_mensais WHERE ano = ? AND mes = ?")
    .get(ano - 1, mes) as { valor_vendas_net: number | null } | undefined;

  const { from: fromPrev, to: toPrev } = monthBounds(ano - 1, mes);
  const custosAA = sumCosts(fromPrev, toPrev, categoriaId);

  const margemBruta = vendas?.margem_bruta ?? null;
  const vendasNet = vendas?.valor_vendas_net ?? null;
  const plano = vendas?.valor_plano ?? null;
  const diferenca = margemBruta != null ? margemBruta - totalCustos : null;

  const pctVsPlano =
    plano != null && plano !== 0 && vendasNet != null ? ((vendasNet - plano) / plano) * 100 : null;
  const pctVsAA =
    prev?.valor_vendas_net != null && prev.valor_vendas_net !== 0 && vendasNet != null
      ? ((vendasNet - prev.valor_vendas_net) / prev.valor_vendas_net) * 100
      : null;
  const pctCustosVsAA =
    custosAA !== 0 ? ((totalCustos - custosAA) / custosAA) * 100 : null;

  res.json({
    ano,
    mes,
    kpis: {
      totalCustos,
      vendasNet,
      margemBruta,
      diferenca,
      plano,
      pctVsPlano,
      pctVsAA,
      custosAnoAnterior: custosAA,
      pctCustosVsAA,
    },
  });
});

router.get("/evolucao", requireAuth, (req, res) => {
  const ano = Number(req.query.ano) || new Date().getFullYear();
  const categoriaId = req.query.categoriaId ? Number(req.query.categoriaId) : undefined;

  const meses = Array.from({ length: 12 }, (_, i) => i + 1).map((mes) => {
    const { from, to } = monthBounds(ano, mes);
    const totalCustos = sumCosts(from, to, categoriaId);
    const vendas = db
      .prepare("SELECT valor_vendas_net, valor_plano, margem_bruta FROM vendas_mensais WHERE ano = ? AND mes = ?")
      .get(ano, mes) as
      | { valor_vendas_net: number | null; valor_plano: number | null; margem_bruta: number | null }
      | undefined;
    return {
      mes,
      totalCustos,
      vendasNet: vendas?.valor_vendas_net ?? null,
      plano: vendas?.valor_plano ?? null,
      margemBruta: vendas?.margem_bruta ?? null,
      diferenca:
        vendas?.margem_bruta != null ? vendas.margem_bruta - totalCustos : null,
    };
  });

  res.json({ ano, meses });
});

router.get("/por-categoria", requireAuth, (req, res) => {
  const now = new Date();
  const ano = Number(req.query.ano) || now.getFullYear();
  const mes = req.query.mes != null ? Number(req.query.mes) : null;

  let from: string;
  let to: string;
  if (mes) {
    ({ from, to } = monthBounds(ano, mes));
  } else {
    from = `${ano}-01-01`;
    to = `${ano}-12-31`;
  }

  const rows = db
    .prepare(
      `SELECT c.id, c.nome, COALESCE(SUM(l.valor), 0) AS total
       FROM categorias_custo c
       JOIN lancamentos_custo l ON l.categoria_id = c.id
       WHERE l.data >= ? AND l.data <= ?
       GROUP BY c.id
       HAVING total != 0
       ORDER BY total DESC`
    )
    .all(from, to);

  res.json({ ano, mes, categorias: rows });
});

router.get("/comparacao-anos", requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT CAST(substr(data, 1, 4) AS INTEGER) AS ano,
              COALESCE(SUM(valor), 0) AS total_custos
       FROM lancamentos_custo
       GROUP BY ano
       ORDER BY ano`
    )
    .all() as Array<{ ano: number; total_custos: number }>;

  const vendas = db
    .prepare(
      `SELECT ano,
              COALESCE(SUM(valor_vendas_net), 0) AS vendas_net,
              COALESCE(SUM(margem_bruta), 0) AS margem_bruta,
              COALESCE(SUM(valor_plano), 0) AS plano
       FROM vendas_mensais
       GROUP BY ano
       ORDER BY ano`
    )
    .all() as Array<{
    ano: number;
    vendas_net: number;
    margem_bruta: number;
    plano: number;
  }>;

  const vendasByAno = new Map(vendas.map((v) => [v.ano, v]));
  const anos = Array.from(
    new Set([...rows.map((r) => r.ano), ...vendas.map((v) => v.ano)])
  ).sort();

  res.json({
    anos: anos.map((ano) => {
      const custos = rows.find((r) => r.ano === ano)?.total_custos ?? 0;
      const v = vendasByAno.get(ano);
      return {
        ano,
        totalCustos: custos,
        vendasNet: v?.vendas_net ?? null,
        margemBruta: v?.margem_bruta ?? null,
        plano: v?.plano ?? null,
        diferenca: v?.margem_bruta != null ? v.margem_bruta - custos : null,
      };
    }),
  });
});

router.get("/anos-disponiveis", requireAuth, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT DISTINCT CAST(substr(data, 1, 4) AS INTEGER) AS ano
       FROM lancamentos_custo
       UNION
       SELECT DISTINCT ano FROM vendas_mensais
       ORDER BY ano`
    )
    .all() as Array<{ ano: number }>;
  res.json({ anos: rows.map((r) => r.ano) });
});

export default router;
