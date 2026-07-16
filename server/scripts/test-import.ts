import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { initDb } from "../src/db/index.js";
import { parseWorkbook, confirmImport, storePendingImport } from "../src/services/excelImport.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "../..");
const candidates = [
  path.join(root, "Mapa Gestão COSMOBEAUTY Centro Custos Mensais.xlsx"),
  path.join(root, "sample/Mapa_Gestao_COSMOBEAUTY_Centro_Custos_Mensais.xlsx"),
];
const sample = candidates.find((p) => fs.existsSync(p));
if (!sample) {
  console.error("Excel não encontrado na root do projeto nem em sample/.");
  process.exit(1);
}
console.log("A usar:", sample);

initDb();
const buf = fs.readFileSync(sample);
const parsed = await parseWorkbook(buf);
console.log(JSON.stringify(parsed.preview, null, 2));

for (const b of parsed.blocks) {
  const janSalarios = b.categorias.find((c) => c.nome.toLowerCase().includes("salario"));
  console.log(
    `Ano ${b.ano}: ${b.categorias.length} cats, vendas=${b.vendas.length}, firstCat=${b.categorias[0]?.nome}`
  );
  if (janSalarios) {
    console.log("  sample salarios months:", janSalarios.valores.slice(0, 3));
  }
}

storePendingImport("test-token", parsed, path.basename(sample));
const preview = confirmImport("test-token", 1);
console.log("Import OK:", preview.totalLancamentos, "lançamentos");
