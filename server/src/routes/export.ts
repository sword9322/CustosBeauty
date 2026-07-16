import { Router } from "express";
import ExcelJS from "exceljs";
import { db } from "../db/index.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

function isValidDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
}

const MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

router.get("/excel", requireAuth, async (req, res) => {
  try {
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

    const lancamentos = db
      .prepare(
        `SELECT l.id, l.data, c.nome AS categoria, l.valor, l.descricao, l.origem,
                l.criado_em, l.atualizado_em
         FROM lancamentos_custo l
         JOIN categorias_custo c ON c.id = l.categoria_id
         ${where}
         ORDER BY l.data ASC, c.nome ASC, l.id ASC`
      )
      .all(...params) as Array<{
      id: number;
      data: string;
      categoria: string;
      valor: number;
      descricao: string | null;
      origem: string;
      criado_em: string;
      atualizado_em: string;
    }>;

    const porCategoria = db
      .prepare(
        `SELECT c.nome AS categoria, COUNT(l.id) AS n_lancamentos, COALESCE(SUM(l.valor), 0) AS total
         FROM lancamentos_custo l
         JOIN categorias_custo c ON c.id = l.categoria_id
         ${where}
         GROUP BY c.id
         ORDER BY total DESC`
      )
      .all(...params) as Array<{ categoria: string; n_lancamentos: number; total: number }>;

    // Monthly summary for years present in filtered lançamentos (or all vendas if no filter)
    let resumoMensal: Array<{
      ano: number;
      mes: number;
      total_custos: number;
      vendas_net: number | null;
      plano: number | null;
      margem_bruta: number | null;
    }>;

    if (from || to || categoriaId || q || origem) {
      resumoMensal = db
        .prepare(
          `SELECT CAST(substr(l.data, 1, 4) AS INTEGER) AS ano,
                  CAST(substr(l.data, 6, 2) AS INTEGER) AS mes,
                  COALESCE(SUM(l.valor), 0) AS total_custos
           FROM lancamentos_custo l
           JOIN categorias_custo c ON c.id = l.categoria_id
           ${where}
           GROUP BY ano, mes
           ORDER BY ano, mes`
        )
        .all(...params) as Array<{ ano: number; mes: number; total_custos: number }>;

      resumoMensal = resumoMensal.map((r) => {
        const v = db
          .prepare(
            `SELECT valor_vendas_net, valor_plano, margem_bruta
             FROM vendas_mensais WHERE ano = ? AND mes = ?`
          )
          .get(r.ano, r.mes) as
          | {
              valor_vendas_net: number | null;
              valor_plano: number | null;
              margem_bruta: number | null;
            }
          | undefined;
        return {
          ...r,
          vendas_net: v?.valor_vendas_net ?? null,
          plano: v?.valor_plano ?? null,
          margem_bruta: v?.margem_bruta ?? null,
        };
      });
    } else {
      const custos = db
        .prepare(
          `SELECT CAST(substr(data, 1, 4) AS INTEGER) AS ano,
                  CAST(substr(data, 6, 2) AS INTEGER) AS mes,
                  COALESCE(SUM(valor), 0) AS total_custos
           FROM lancamentos_custo
           GROUP BY ano, mes`
        )
        .all() as Array<{ ano: number; mes: number; total_custos: number }>;
      const custosMap = new Map(custos.map((c) => [`${c.ano}-${c.mes}`, c.total_custos]));
      const vendas = db
        .prepare(
          `SELECT ano, mes, valor_vendas_net, valor_plano, margem_bruta
           FROM vendas_mensais ORDER BY ano, mes`
        )
        .all() as Array<{
        ano: number;
        mes: number;
        valor_vendas_net: number | null;
        valor_plano: number | null;
        margem_bruta: number | null;
      }>;

      const keys = new Set<string>([
        ...custos.map((c) => `${c.ano}-${c.mes}`),
        ...vendas.map((v) => `${v.ano}-${v.mes}`),
      ]);
      const vendasMap = new Map(vendas.map((v) => [`${v.ano}-${v.mes}`, v]));

      resumoMensal = Array.from(keys)
        .map((k) => {
          const [ano, mes] = k.split("-").map(Number);
          const v = vendasMap.get(k);
          return {
            ano,
            mes,
            total_custos: custosMap.get(k) ?? 0,
            vendas_net: v?.valor_vendas_net ?? null,
            plano: v?.valor_plano ?? null,
            margem_bruta: v?.margem_bruta ?? null,
          };
        })
        .sort((a, b) => a.ano - b.ano || a.mes - b.mes);
    }

    const categorias = db
      .prepare(
        `SELECT id, nome, ativa, ordem_exibicao, criada_em
         FROM categorias_custo
         ORDER BY ordem_exibicao ASC, nome ASC`
      )
      .all() as Array<{
      id: number;
      nome: string;
      ativa: number;
      ordem_exibicao: number;
      criada_em: string;
    }>;

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "CosmoControl";
    workbook.created = new Date();

    const sheetLanc = workbook.addWorksheet("Lançamentos");
    sheetLanc.columns = [
      { header: "ID", key: "id", width: 8 },
      { header: "Data", key: "data", width: 12 },
      { header: "Categoria", key: "categoria", width: 45 },
      { header: "Valor (€)", key: "valor", width: 14 },
      { header: "Descrição", key: "descricao", width: 40 },
      { header: "Origem", key: "origem", width: 12 },
      { header: "Criado em", key: "criado_em", width: 20 },
      { header: "Atualizado em", key: "atualizado_em", width: 20 },
    ];
    styleHeader(sheetLanc);
    for (const row of lancamentos) {
      sheetLanc.addRow({
        id: row.id,
        data: row.data,
        categoria: row.categoria,
        valor: row.valor,
        descricao: row.descricao || "",
        origem: row.origem === "importado" ? "Importado" : "Manual",
        criado_em: row.criado_em,
        atualizado_em: row.atualizado_em,
      });
    }
    sheetLanc.getColumn("valor").numFmt = "#,##0.00";

    const sheetCat = workbook.addWorksheet("Por categoria");
    sheetCat.columns = [
      { header: "Categoria", key: "categoria", width: 45 },
      { header: "N.º lançamentos", key: "n", width: 16 },
      { header: "Total (€)", key: "total", width: 14 },
    ];
    styleHeader(sheetCat);
    for (const row of porCategoria) {
      sheetCat.addRow({
        categoria: row.categoria,
        n: row.n_lancamentos,
        total: row.total,
      });
    }
    sheetCat.getColumn("total").numFmt = "#,##0.00";

    const sheetMes = workbook.addWorksheet("Resumo mensal");
    sheetMes.columns = [
      { header: "Ano", key: "ano", width: 8 },
      { header: "Mês", key: "mesNome", width: 12 },
      { header: "Total custos (€)", key: "custos", width: 16 },
      { header: "Vendas Net (€)", key: "vendas", width: 16 },
      { header: "Plano (€)", key: "plano", width: 14 },
      { header: "Mrg Bruta (€)", key: "margem", width: 14 },
      { header: "Diferença (€)", key: "diferenca", width: 14 },
    ];
    styleHeader(sheetMes);
    for (const row of resumoMensal) {
      const diferenca =
        row.margem_bruta != null ? row.margem_bruta - row.total_custos : null;
      sheetMes.addRow({
        ano: row.ano,
        mesNome: MESES[row.mes - 1] || row.mes,
        custos: row.total_custos,
        vendas: row.vendas_net,
        plano: row.plano,
        margem: row.margem_bruta,
        diferenca,
      });
    }
    for (const col of ["custos", "vendas", "plano", "margem", "diferenca"]) {
      sheetMes.getColumn(col).numFmt = "#,##0.00";
    }

    const sheetLista = workbook.addWorksheet("Categorias");
    sheetLista.columns = [
      { header: "ID", key: "id", width: 8 },
      { header: "Nome", key: "nome", width: 45 },
      { header: "Ativa", key: "ativa", width: 10 },
      { header: "Ordem", key: "ordem", width: 10 },
      { header: "Criada em", key: "criada", width: 20 },
    ];
    styleHeader(sheetLista);
    for (const c of categorias) {
      sheetLista.addRow({
        id: c.id,
        nome: c.nome,
        ativa: c.ativa ? "Sim" : "Não",
        ordem: c.ordem_exibicao,
        criada: c.criada_em,
      });
    }

    const stamp = new Date().toISOString().slice(0, 10);
    const filename = `CosmoControl_export_${stamp}.xlsx`;
    const buffer = await workbook.xlsx.writeBuffer();

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(Buffer.from(buffer));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Não foi possível gerar o Excel." });
  }
});

function styleHeader(sheet: ExcelJS.Worksheet) {
  const row = sheet.getRow(1);
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF1F4D3A" },
  };
  row.alignment = { vertical: "middle" };
}

export default router;
