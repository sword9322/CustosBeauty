import ExcelJS from "exceljs";
import { db } from "../db/index.js";

const MONTH_NAMES = [
  "janeiro",
  "fevereiro",
  "março",
  "marco",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

const METRIC_SKIP = new Set([
  "total",
  "diferença",
  "diferenca",
  "versus plano",
  "versus aa %",
  "versus plano %",
  "versus aa",
]);

export type ParsedMonthValue = {
  mes: number;
  valor: number;
};

export type ParsedCategory = {
  nome: string;
  valores: ParsedMonthValue[];
};

export type ParsedVendasMes = {
  mes: number;
  valor_vendas_net: number | null;
  valor_plano: number | null;
  margem_bruta: number | null;
};

export type ParsedMetrica = {
  nome_metrica: string;
  mes: number;
  valor: number;
};

export type ParsedYearBlock = {
  ano: number;
  sheetName: string;
  categorias: ParsedCategory[];
  vendas: ParsedVendasMes[];
  metricas: ParsedMetrica[];
};

export type ImportPreview = {
  anos: number[];
  totalCategoriasNovas: number;
  totalCategoriasExistentes: number;
  totalLancamentos: number;
  porAno: Array<{
    ano: number;
    sheetName: string;
    categorias: number;
    lancamentos: number;
    temVendas: boolean;
    temPlano: boolean;
    temMargemBruta: boolean;
  }>;
  categoriasNovas: string[];
  avisos: string[];
  conflitos: Array<{ ano: number; lancamentosExistentes: number }>;
};

export type ParsedWorkbook = {
  blocks: ParsedYearBlock[];
  preview: ImportPreview;
};

function cellText(value: ExcelJS.CellValue): string {
  if (value == null) return "";
  if (typeof value === "object") {
    if ("result" in value && value.result != null) return String(value.result).trim();
    if ("text" in value && value.text != null) return String(value.text).trim();
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((p) => p.text).join("").trim();
    }
    if ("error" in value) return "";
  }
  return String(value).trim();
}

function cellNumber(value: ExcelJS.CellValue): number | null {
  if (value == null || value === "") return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "object") {
    if ("error" in value) return null;
    if ("result" in value) return cellNumber(value.result as ExcelJS.CellValue);
  }
  const text = cellText(value).replace(/\s/g, "").replace(",", ".");
  if (!text || text === "#DIV/0!" || text === "#N/A" || text === "#VALUE!") return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

function normalizeName(name: string): string {
  return name.replace(/\s+/g, " ").trim();
}

function isMonthHeaderRow(row: ExcelJS.Row): boolean {
  const a = cellNumber(row.getCell(1).value);
  if (a == null || a < 2000 || a > 2100) return false;
  const b = cellText(row.getCell(2).value).toLowerCase();
  const c = cellText(row.getCell(3).value).toLowerCase();
  return MONTH_NAMES.includes(b) && MONTH_NAMES.includes(c);
}

function sheetYearHint(sheetName: string): number | null {
  const m = sheetName.trim().match(/^(20\d{2})$/);
  return m ? Number(m[1]) : null;
}

function extractMonthValues(row: ExcelJS.Row): ParsedMonthValue[] {
  const valores: ParsedMonthValue[] = [];
  for (let mes = 1; mes <= 12; mes++) {
    const valor = cellNumber(row.getCell(mes + 1).value);
    if (valor != null) valores.push({ mes, valor });
  }
  return valores;
}

function looksLikeMetricLabel(label: string): boolean {
  const l = label.toLowerCase();
  if (!l) return false;
  if (METRIC_SKIP.has(l)) return true;
  if (l.startsWith("mrg bruta")) return true;
  if (l.startsWith("vendas net")) return true;
  if (l.startsWith("plano")) return true;
  if (l.startsWith("%")) return true;
  if (l.startsWith("versus ")) return true;
  if (l.includes("depois de impostos")) return true;
  if (l.startsWith("inventario") || l.startsWith("inventário")) return true;
  if (l.startsWith("compras ")) return true;
  if (l.startsWith("inv ")) return true;
  if (l.startsWith("custos mensais")) return true;
  if (l.startsWith("custo total")) return true;
  if (l.startsWith("vendas liquidas") || l.startsWith("vendas líquidas")) return true;
  if (l.startsWith("resultado final")) return true;
  return false;
}

function parseYearBlock(
  sheet: ExcelJS.Worksheet,
  headerRowNumber: number,
  sheetName: string,
  avisos: string[]
): ParsedYearBlock {
  const headerRow = sheet.getRow(headerRowNumber);
  let ano = Math.round(cellNumber(headerRow.getCell(1).value) || 0);
  const hint = sheetYearHint(sheetName);
  if (hint && hint !== ano) {
    avisos.push(
      `Folha "${sheetName}": cabeçalho indica ${ano}, mas o nome da folha sugere ${hint}. A usar ${hint}.`
    );
    ano = hint;
  }

  const categorias: ParsedCategory[] = [];
  const vendasMap = new Map<number, ParsedVendasMes>();
  const metricas: ParsedMetrica[] = [];

  const ensureVenda = (mes: number): ParsedVendasMes => {
    if (!vendasMap.has(mes)) {
      vendasMap.set(mes, {
        mes,
        valor_vendas_net: null,
        valor_plano: null,
        margem_bruta: null,
      });
    }
    return vendasMap.get(mes)!;
  };

  let rowNum = headerRowNumber + 1;
  let inCategories = true;

  while (rowNum <= sheet.rowCount) {
    const row = sheet.getRow(rowNum);
    const labelRaw = cellText(row.getCell(1).value);
    const labelNum = cellNumber(row.getCell(1).value);

    // Stop if we hit another year header
    if (isMonthHeaderRow(row)) break;

    // Year comparison row (previous year sales) — skip
    if (labelNum != null && labelNum >= 2000 && labelNum <= 2100 && !labelRaw) {
      rowNum++;
      continue;
    }

    const label = normalizeName(labelRaw);
    if (!label) {
      rowNum++;
      continue;
    }

    const labelLower = label.toLowerCase();

    if (inCategories) {
      if (labelLower === "total") {
        inCategories = false;
        rowNum++;
        continue;
      }
      if (looksLikeMetricLabel(label)) {
        // Unexpected metric before Total — treat as end of categories
        inCategories = false;
      } else {
        const valores = extractMonthValues(row);
        categorias.push({ nome: label, valores });
        rowNum++;
        continue;
      }
    }

    // Metrics section
    if (labelLower === "mrg bruta") {
      for (const { mes, valor } of extractMonthValues(row)) {
        ensureVenda(mes).margem_bruta = valor;
      }
    } else if (labelLower.startsWith("vendas net")) {
      for (const { mes, valor } of extractMonthValues(row)) {
        ensureVenda(mes).valor_vendas_net = valor;
      }
    } else if (labelLower.startsWith("plano")) {
      for (const { mes, valor } of extractMonthValues(row)) {
        ensureVenda(mes).valor_plano = valor;
      }
    } else if (
      labelLower.startsWith("% sobre custo") ||
      labelLower.startsWith("% sobre juros") ||
      labelLower.includes("depois de impostos")
    ) {
      for (const { mes, valor } of extractMonthValues(row)) {
        metricas.push({ nome_metrica: label, mes, valor });
      }
    }
    // Diferença, versus*, inventory blocks — ignored (calculated or out of scope)

    // Stop after trailing inventory block starts (2021-specific residue after metrics)
    if (
      labelLower.startsWith("inventario") ||
      labelLower.startsWith("inventário") ||
      labelLower.startsWith("compras ")
    ) {
      break;
    }

    rowNum++;
  }

  return {
    ano,
    sheetName,
    categorias,
    vendas: Array.from(vendasMap.values()).sort((a, b) => a.mes - b.mes),
    metricas,
  };
}

export async function parseWorkbook(buffer: Buffer): Promise<ParsedWorkbook> {
  const workbook = new ExcelJS.Workbook();
  // exceljs typings expect a specific Buffer shape
  await workbook.xlsx.load(buffer as unknown as ExcelJS.Buffer);

  const avisos: string[] = [];
  const blocks: ParsedYearBlock[] = [];

  for (const sheet of workbook.worksheets) {
    const headers: number[] = [];
    sheet.eachRow((row, rowNumber) => {
      if (isMonthHeaderRow(row)) headers.push(rowNumber);
    });

    if (headers.length === 0) {
      avisos.push(`Folha "${sheet.name}": nenhum cabeçalho de meses encontrado — ignorada.`);
      continue;
    }

    // Residual template at top is typically year 2020; main block is the last header
    // Prefer header matching sheet year when available
    const hint = sheetYearHint(sheet.name);
    let chosen = headers[headers.length - 1];
    if (hint) {
      const match = headers.find((rn) => {
        const y = Math.round(cellNumber(sheet.getRow(rn).getCell(1).value) || 0);
        return y === hint;
      });
      if (match) chosen = match;
      else if (headers.length > 1) {
        // e.g. sheet 2026 with header 2025 — use last non-residual (skip first if it's 2020)
        const nonResidual = headers.filter((rn) => {
          const y = Math.round(cellNumber(sheet.getRow(rn).getCell(1).value) || 0);
          return y !== 2020;
        });
        chosen = nonResidual[nonResidual.length - 1] ?? chosen;
      }
    } else if (headers.length > 1) {
      chosen = headers[headers.length - 1];
    }

    const block = parseYearBlock(sheet, chosen, sheet.name, avisos);
    if (block.categorias.length === 0) {
      avisos.push(`Folha "${sheet.name}": bloco ${block.ano} sem categorias — ignorado.`);
      continue;
    }
    blocks.push(block);
  }

  blocks.sort((a, b) => a.ano - b.ano);

  const existingCats = new Set(
    (db.prepare("SELECT nome FROM categorias_custo").all() as Array<{ nome: string }>).map(
      (r) => r.nome
    )
  );

  const seenNew = new Set<string>();
  const categoriasNovas: string[] = [];
  let totalLancamentos = 0;
  let totalCategoriasExistentes = 0;

  const porAno = blocks.map((b) => {
    let lancamentos = 0;
    for (const cat of b.categorias) {
      if (existingCats.has(cat.nome) || seenNew.has(cat.nome)) {
        if (existingCats.has(cat.nome)) totalCategoriasExistentes++;
      } else {
        seenNew.add(cat.nome);
        categoriasNovas.push(cat.nome);
      }
      lancamentos += cat.valores.length;
    }
    totalLancamentos += lancamentos;
    return {
      ano: b.ano,
      sheetName: b.sheetName,
      categorias: b.categorias.length,
      lancamentos,
      temVendas: b.vendas.some((v) => v.valor_vendas_net != null),
      temPlano: b.vendas.some((v) => v.valor_plano != null),
      temMargemBruta: b.vendas.some((v) => v.margem_bruta != null),
    };
  });

  const conflitos: ImportPreview["conflitos"] = [];
  for (const b of blocks) {
    const row = db
      .prepare(
        `SELECT COUNT(*) AS c FROM lancamentos_custo
         WHERE origem = 'importado'
           AND substr(data, 1, 4) = ?`
      )
      .get(String(b.ano)) as { c: number };
    if (row.c > 0) {
      conflitos.push({ ano: b.ano, lancamentosExistentes: row.c });
    }
  }

  if (conflitos.length > 0) {
    avisos.push(
      "Já existem lançamentos importados para alguns anos. Se confirmar, esses lançamentos importados serão substituídos (lançamentos manuais diários não serão apagados)."
    );
  }

  return {
    blocks,
    preview: {
      anos: blocks.map((b) => b.ano),
      totalCategoriasNovas: categoriasNovas.length,
      totalCategoriasExistentes,
      totalLancamentos,
      porAno,
      categoriasNovas: categoriasNovas.slice(0, 80),
      avisos,
      conflitos,
    },
  };
}

// Temporary in-memory store for pending imports (single-user app)
const pendingImports = new Map<
  string,
  { parsed: ParsedWorkbook; ficheiroNome: string; createdAt: number }
>();

export function storePendingImport(token: string, parsed: ParsedWorkbook, ficheiroNome: string) {
  // Cleanup old pending (>1h)
  const cutoff = Date.now() - 60 * 60 * 1000;
  for (const [k, v] of pendingImports) {
    if (v.createdAt < cutoff) pendingImports.delete(k);
  }
  pendingImports.set(token, { parsed, ficheiroNome, createdAt: Date.now() });
}

export function getPendingImport(token: string) {
  return pendingImports.get(token);
}

export function clearPendingImport(token: string) {
  pendingImports.delete(token);
}

export function confirmImport(token: string, userId: number) {
  const pending = pendingImports.get(token);
  if (!pending) {
    throw new Error("Pré-visualização expirada ou inválida. Volte a carregar o ficheiro.");
  }

  const { parsed, ficheiroNome } = pending;

  const run = db.transaction(() => {
    const maxOrdem = (
      db.prepare("SELECT COALESCE(MAX(ordem_exibicao), 0) AS m FROM categorias_custo").get() as {
        m: number;
      }
    ).m;
    let nextOrdem = maxOrdem + 1;

    const getCat = db.prepare("SELECT id FROM categorias_custo WHERE nome = ?");
    const insertCat = db.prepare(
      "INSERT INTO categorias_custo (nome, ativa, ordem_exibicao) VALUES (?, 1, ?)"
    );

    const categoryIds = new Map<string, number>();
    const resolveCategory = (nome: string): number => {
      if (categoryIds.has(nome)) return categoryIds.get(nome)!;
      const existing = getCat.get(nome) as { id: number } | undefined;
      if (existing) {
        categoryIds.set(nome, existing.id);
        return existing.id;
      }
      const info = insertCat.run(nome, nextOrdem++);
      const id = Number(info.lastInsertRowid);
      categoryIds.set(nome, id);
      return id;
    };

    const deleteImportedYear = db.prepare(
      `DELETE FROM lancamentos_custo
       WHERE origem = 'importado' AND substr(data, 1, 4) = ?`
    );
    const insertLanc = db.prepare(
      `INSERT INTO lancamentos_custo
        (categoria_id, data, valor, descricao, origem, criado_por)
       VALUES (?, ?, ?, ?, 'importado', ?)`
    );
    const upsertVenda = db.prepare(
      `INSERT INTO vendas_mensais (ano, mes, valor_vendas_net, valor_plano, margem_bruta, atualizado_em)
       VALUES (?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(ano, mes) DO UPDATE SET
         valor_vendas_net = COALESCE(excluded.valor_vendas_net, vendas_mensais.valor_vendas_net),
         valor_plano = COALESCE(excluded.valor_plano, vendas_mensais.valor_plano),
         margem_bruta = COALESCE(excluded.margem_bruta, vendas_mensais.margem_bruta),
         atualizado_em = datetime('now')`
    );
    const upsertMetrica = db.prepare(
      `INSERT INTO metricas_manuais (ano, mes, nome_metrica, valor)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(ano, mes, nome_metrica) DO UPDATE SET valor = excluded.valor`
    );

    for (const block of parsed.blocks) {
      deleteImportedYear.run(String(block.ano));

      for (const cat of block.categorias) {
        const catId = resolveCategory(cat.nome);
        for (const { mes, valor } of cat.valores) {
          const data = `${block.ano}-${String(mes).padStart(2, "0")}-01`;
          insertLanc.run(catId, data, valor, `Importado de ${ficheiroNome}`, userId);
        }
      }

      for (const v of block.vendas) {
        upsertVenda.run(
          block.ano,
          v.mes,
          v.valor_vendas_net,
          v.valor_plano,
          v.margem_bruta
        );
      }

      for (const m of block.metricas) {
        upsertMetrica.run(block.ano, m.mes, m.nome_metrica, m.valor);
      }
    }

    db.prepare(
      `INSERT INTO importacoes (ficheiro_nome, resumo_json, confirmada, confirmada_em)
       VALUES (?, ?, 1, datetime('now'))`
    ).run(ficheiroNome, JSON.stringify(parsed.preview));
  });

  run();
  pendingImports.delete(token);
  return parsed.preview;
}
