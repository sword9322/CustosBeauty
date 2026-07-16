import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { PageHeader, HelpTip } from "../components/Tooltip";
import { api, ApiError, downloadExcelExport, formatEUR } from "../lib/api";

type Categoria = { id: number; nome: string; ativa?: number };
type Lancamento = {
  id: number;
  categoria_id: number;
  categoria_nome: string;
  data: string;
  valor: number;
  descricao: string | null;
  origem: string;
};

type EditState = {
  id: number;
  categoria_id: number;
  data: string;
  valor: string;
  descricao: string;
};

export function HistoricoPage() {
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [lancamentos, setLancamentos] = useState<Lancamento[]>([]);
  const [total, setTotal] = useState(0);
  const [soma, setSoma] = useState(0);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [categoriaId, setCategoriaId] = useState<number | "">("");
  const [q, setQ] = useState("");
  const [origem, setOrigem] = useState<"" | "manual" | "importado">("");
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState<EditState | null>(null);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  const limit = 50;

  useEffect(() => {
    void api<{ categorias: Categoria[] }>("/api/categorias")
      .then((d) => setCategorias(d.categorias))
      .catch(() => undefined);
  }, []);

  async function load(
    nextOffset = offset,
    filters?: {
      from: string;
      to: string;
      categoriaId: number | "";
      q: string;
      origem: "" | "manual" | "importado";
    }
  ) {
    const f = filters ?? { from, to, categoriaId, q, origem };
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        limit: String(limit),
        offset: String(nextOffset),
      });
      if (f.from) params.set("from", f.from);
      if (f.to) params.set("to", f.to);
      if (f.categoriaId) params.set("categoriaId", String(f.categoriaId));
      if (f.q.trim()) params.set("q", f.q.trim());
      if (f.origem) params.set("origem", f.origem);

      const data = await api<{
        lancamentos: Lancamento[];
        total: number;
        soma: number;
      }>(`/api/lancamentos?${params}`);
      setLancamentos(data.lancamentos);
      setTotal(data.total);
      setSoma(data.soma);
      setOffset(nextOffset);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erro ao carregar.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initial load only
  }, []);

  function aplicarFiltros() {
    void load(0);
  }

  function limparFiltros() {
    setFrom("");
    setTo("");
    setCategoriaId("");
    setQ("");
    setOrigem("");
    void load(0, { from: "", to: "", categoriaId: "", q: "", origem: "" });
  }

  function abrirEdicao(l: Lancamento) {
    setEdit({
      id: l.id,
      categoria_id: l.categoria_id,
      data: l.data,
      valor: String(l.valor).replace(".", ","),
      descricao: l.descricao || "",
    });
  }

  async function guardarEdicao() {
    if (!edit) return;
    setSaving(true);
    setError("");
    try {
      await api(`/api/lancamentos/${edit.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          categoria_id: edit.categoria_id,
          data: edit.data,
          valor: Number(edit.valor.replace(",", ".")),
          descricao: edit.descricao || null,
        }),
      });
      setEdit(null);
      setToast("Lançamento atualizado.");
      setTimeout(() => setToast(""), 2500);
      await load(offset);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Não foi possível guardar.");
    } finally {
      setSaving(false);
    }
  }

  async function apagar(id: number) {
    if (!confirm("Tem a certeza que quer apagar este lançamento?")) return;
    await api(`/api/lancamentos/${id}`, { method: "DELETE" });
    setToast("Lançamento apagado.");
    setTimeout(() => setToast(""), 2500);
    await load(offset);
  }

  async function exportar(tudo = false) {
    setExporting(true);
    setError("");
    try {
      await downloadExcelExport(
        tudo
          ? {}
          : {
              from: from || undefined,
              to: to || undefined,
              categoriaId: categoriaId || undefined,
              q: q.trim() || undefined,
              origem: origem || undefined,
            }
      );
      setToast(
        tudo
          ? "Excel completo descarregado."
          : "Excel exportado com os filtros atuais."
      );
      setTimeout(() => setToast(""), 3000);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Falha na exportação.");
    } finally {
      setExporting(false);
    }
  }

  const pageEnd = Math.min(offset + lancamentos.length, total);
  const temFiltros = Boolean(from || to || categoriaId || q.trim() || origem);

  return (
    <div>
      <PageHeader
        title="Histórico de custos"
        subtitle="Consulte, altere ou apague qualquer lançamento — incluindo os importados do Excel. Use os filtros para encontrar um custo antigo."
        action={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={exporting}
              onClick={() => void exportar(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-brand)] px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
              title="Exporta todos os dados, sem filtros"
            >
              <Download size={16} />
              {exporting ? "A exportar…" : "Exportar tudo"}
            </button>
            {temFiltros ? (
              <button
                type="button"
                disabled={exporting}
                onClick={() => void exportar(false)}
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-line)] bg-white px-3 py-2 text-sm font-medium disabled:opacity-60"
                title="Exporta só o que está filtrado neste ecrã"
              >
                <Download size={16} />
                Exportar filtrado
              </button>
            ) : null}
          </div>
        }
      />

      {toast ? (
        <div className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-[var(--color-good)]">
          {toast}
        </div>
      ) : null}
      {error ? (
        <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-[var(--color-bad)]">
          {error}
        </div>
      ) : null}

      <section className="rounded-2xl border border-[var(--color-line)] bg-white/90 p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm font-medium">
            De
            <input
              type="date"
              className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label className="text-sm font-medium">
            Até
            <input
              type="date"
              className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
          <label className="text-sm font-medium">
            Categoria
            <select
              className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2"
              value={categoriaId}
              onChange={(e) => setCategoriaId(e.target.value ? Number(e.target.value) : "")}
            >
              <option value="">Todas</option>
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium sm:col-span-2">
            Pesquisar
            <HelpTip text="Procura no nome da categoria ou na descrição (ex: Torrestir, combustível)." />
            <input
              className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") aplicarFiltros();
              }}
              placeholder="Texto livre…"
            />
          </label>
          <label className="text-sm font-medium">
            Origem
            <select
              className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2"
              value={origem}
              onChange={(e) => setOrigem(e.target.value as "" | "manual" | "importado")}
            >
              <option value="">Todas</option>
              <option value="manual">Manuais</option>
              <option value="importado">Importados do Excel</option>
            </select>
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={aplicarFiltros}
            className="rounded-lg bg-[var(--color-brand)] px-4 py-2 text-sm font-semibold text-white"
          >
            Aplicar filtros
          </button>
          <button
            type="button"
            onClick={limparFiltros}
            className="rounded-lg border border-[var(--color-line)] bg-white px-4 py-2 text-sm"
          >
            Limpar
          </button>
        </div>
      </section>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-2 text-sm">
        <p className="text-[var(--color-muted)]">
          {loading
            ? "A carregar…"
            : total === 0
              ? "Nenhum lançamento encontrado."
              : `A mostrar ${offset + 1}–${pageEnd} de ${total} · Soma: ${formatEUR(soma)}`}
        </p>
      </div>

      <div className="mt-3 overflow-x-auto rounded-2xl border border-[var(--color-line)] bg-white/90 shadow-sm">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-[var(--color-paper)] text-[var(--color-muted)]">
            <tr>
              <th className="px-4 py-3 font-medium">Data</th>
              <th className="px-4 py-3 font-medium">Categoria</th>
              <th className="px-4 py-3 font-medium">Valor</th>
              <th className="px-4 py-3 font-medium">Descrição</th>
              <th className="px-4 py-3 font-medium">Origem</th>
              <th className="px-4 py-3 font-medium">Ações</th>
            </tr>
          </thead>
          <tbody>
            {lancamentos.map((l) => (
              <tr key={l.id} className="border-t border-[var(--color-line)]/70">
                <td className="px-4 py-3 whitespace-nowrap">{l.data}</td>
                <td className="px-4 py-3">{l.categoria_nome}</td>
                <td className="px-4 py-3 font-semibold whitespace-nowrap">
                  {formatEUR(l.valor)}
                </td>
                <td className="px-4 py-3 text-[var(--color-muted)]">
                  {l.descricao || "—"}
                </td>
                <td className="px-4 py-3 text-xs text-[var(--color-muted)]">
                  {l.origem === "importado" ? "Importado" : "Manual"}
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="text-xs font-medium text-[var(--color-brand)] hover:underline"
                      onClick={() => abrirEdicao(l)}
                    >
                      Alterar
                    </button>
                    <button
                      type="button"
                      className="text-xs text-[var(--color-bad)] hover:underline"
                      onClick={() => void apagar(l.id)}
                    >
                      Apagar
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {total > limit ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={offset === 0 || loading}
            onClick={() => void load(Math.max(0, offset - limit))}
            className="rounded-lg border border-[var(--color-line)] bg-white px-3 py-2 text-sm disabled:opacity-40"
          >
            ← Anterior
          </button>
          <button
            type="button"
            disabled={offset + limit >= total || loading}
            onClick={() => void load(offset + limit)}
            className="rounded-lg border border-[var(--color-line)] bg-white px-3 py-2 text-sm disabled:opacity-40"
          >
            Seguinte →
          </button>
        </div>
      ) : null}

      {edit ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/35 p-4">
          <div
            role="dialog"
            aria-labelledby="edit-title"
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
          >
            <h2 id="edit-title" className="font-display text-xl font-semibold">
              Alterar lançamento
            </h2>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              Corrija os campos e grave. O painel atualiza-se de imediato.
            </p>

            <label className="mt-4 block text-sm font-medium">
              Categoria
              <select
                className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2"
                value={edit.categoria_id}
                onChange={(e) =>
                  setEdit({ ...edit, categoria_id: Number(e.target.value) })
                }
              >
                {categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="block text-sm font-medium">
                Data
                <input
                  type="date"
                  className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2"
                  value={edit.data}
                  onChange={(e) => setEdit({ ...edit, data: e.target.value })}
                />
              </label>
              <label className="block text-sm font-medium">
                Valor (€)
                <input
                  className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2"
                  value={edit.valor}
                  onChange={(e) => setEdit({ ...edit, valor: e.target.value })}
                  inputMode="decimal"
                />
              </label>
            </div>

            <label className="mt-3 block text-sm font-medium">
              Descrição
              <input
                className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2"
                value={edit.descricao}
                onChange={(e) => setEdit({ ...edit, descricao: e.target.value })}
              />
            </label>

            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void guardarEdicao()}
                className="rounded-lg bg-[var(--color-brand)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
              >
                {saving ? "A guardar…" : "Guardar"}
              </button>
              <button
                type="button"
                onClick={() => setEdit(null)}
                className="rounded-lg border border-[var(--color-line)] px-4 py-2.5 text-sm"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
