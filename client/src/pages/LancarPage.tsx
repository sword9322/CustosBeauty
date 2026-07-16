import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { PageHeader, HelpTip } from "../components/Tooltip";
import { api, ApiError, formatEUR } from "../lib/api";

type Categoria = { id: number; nome: string; ativa?: number; usos?: number };
type Lancamento = {
  id: number;
  categoria_id: number;
  categoria_nome: string;
  data: string;
  valor: number;
  descricao: string | null;
  origem: string;
};

function todayISO() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

export function LancarPage() {
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [frequentes, setFrequentes] = useState<Categoria[]>([]);
  const [recentes, setRecentes] = useState<Lancamento[]>([]);
  const [categoriaId, setCategoriaId] = useState<number | "">("");
  const [novaCategoria, setNovaCategoria] = useState("");
  const [valor, setValor] = useState("");
  const [data, setData] = useState(todayISO());
  const [descricao, setDescricao] = useState("");
  const [filtroCat, setFiltroCat] = useState("");
  const [toast, setToast] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    const [cats, freq, lanc] = await Promise.all([
      api<{ categorias: Categoria[] }>("/api/categorias"),
      api<{ categorias: Categoria[] }>("/api/categorias/frequentes"),
      api<{ lancamentos: Lancamento[] }>("/api/lancamentos?limit=20"),
    ]);
    setCategorias(cats.categorias.filter((c) => c.ativa !== 0));
    setFrequentes(freq.categorias);
    setRecentes(lanc.lancamentos);
  }

  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, []);

  const categoriasFiltradas = useMemo(() => {
    const q = filtroCat.toLowerCase().trim();
    if (!q) return categorias;
    return categorias.filter((c) => c.nome.toLowerCase().includes(q));
  }, [categorias, filtroCat]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      await api("/api/lancamentos", {
        method: "POST",
        body: JSON.stringify({
          categoria_id: categoriaId || null,
          nova_categoria: novaCategoria || null,
          valor: Number(String(valor).replace(",", ".")),
          data,
          descricao: descricao || null,
        }),
      });
      setToast("Custo lançado com sucesso.");
      setValor("");
      setDescricao("");
      setNovaCategoria("");
      await load();
      setTimeout(() => setToast(""), 3000);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Não foi possível gravar.");
    } finally {
      setSaving(false);
    }
  }

  async function apagar(id: number) {
    if (!confirm("Tem a certeza que quer apagar este lançamento?")) return;
    await api(`/api/lancamentos/${id}`, { method: "DELETE" });
    await load();
  }

  return (
    <div>
      <PageHeader
        title="Lançar custo"
        subtitle="Substituto da edição diária de células no Excel. Escolha a categoria, o valor e a data — e está feito."
      />

      {toast ? (
        <div className="mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-[var(--color-good)]">
          {toast} Pode lançar outro de seguida.
        </div>
      ) : null}
      {error ? (
        <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-[var(--color-bad)]">
          {error}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <form
          onSubmit={onSubmit}
          className="rounded-2xl border border-[var(--color-line)] bg-white/90 p-5 shadow-sm"
        >
          {frequentes.length > 0 ? (
            <div className="mb-4">
              <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-muted)]">
                Mais usadas
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {frequentes.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCategoriaId(c.id);
                      setNovaCategoria("");
                      setFiltroCat("");
                    }}
                    className={`rounded-lg border px-3 py-1.5 text-xs ${
                      categoriaId === c.id
                        ? "border-[var(--color-brand)] bg-[var(--color-brand)] text-white"
                        : "border-[var(--color-line)] bg-[var(--color-paper)] hover:border-[var(--color-brand)]"
                    }`}
                  >
                    {c.nome}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <label className="block text-sm font-medium">
            Pesquisar categoria
            <HelpTip text="Comece a escrever para filtrar a lista. Se a categoria ainda não existir, use o campo «Nova categoria» abaixo." />
            <input
              className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2"
              value={filtroCat}
              onChange={(e) => setFiltroCat(e.target.value)}
              placeholder="Ex: combustível, torrestir, renda…"
            />
          </label>

          <label className="mt-4 block text-sm font-medium">
            Categoria
            <select
              className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2"
              value={categoriaId}
              onChange={(e) => {
                setCategoriaId(e.target.value ? Number(e.target.value) : "");
                setNovaCategoria("");
              }}
            >
              <option value="">— escolher —</option>
              {categoriasFiltradas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>

          <label className="mt-4 block text-sm font-medium">
            Ou criar nova categoria
            <input
              className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2"
              value={novaCategoria}
              onChange={(e) => {
                setNovaCategoria(e.target.value);
                if (e.target.value) setCategoriaId("");
              }}
              placeholder="Nome exacto como quer ver no relatório"
            />
          </label>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium">
              Valor (€)
              <input
                className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2"
                value={valor}
                onChange={(e) => setValor(e.target.value)}
                inputMode="decimal"
                placeholder="0,00"
                required
              />
            </label>
            <label className="block text-sm font-medium">
              Data
              <input
                type="date"
                className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2"
                value={data}
                onChange={(e) => setData(e.target.value)}
                required
              />
            </label>
          </div>

          <label className="mt-4 block text-sm font-medium">
            Descrição (opcional)
            <input
              className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Nota rápida sobre a despesa"
            />
          </label>

          <button
            type="submit"
            disabled={saving}
            className="mt-5 w-full rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:opacity-95 disabled:opacity-60 sm:w-auto"
          >
            {saving ? "A gravar…" : "Gravar lançamento"}
          </button>
        </form>

        <section className="rounded-2xl border border-[var(--color-line)] bg-white/90 p-5 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-semibold">Lançamentos recentes</h2>
              <p className="mt-1 text-xs text-[var(--color-muted)]">
                Para alterar um custo antigo, abra o Histórico completo.
              </p>
            </div>
            <Link
              to="/historico"
              className="shrink-0 text-xs font-semibold text-[var(--color-brand)] hover:underline"
            >
              Ver todos →
            </Link>
          </div>
          <ul className="mt-4 space-y-3">
            {recentes.length === 0 ? (
              <li className="text-sm text-[var(--color-muted)]">Ainda não há lançamentos.</li>
            ) : (
              recentes.map((l) => (
                <li
                  key={l.id}
                  className="flex items-start justify-between gap-3 border-b border-[var(--color-line)]/70 pb-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{l.categoria_nome}</p>
                    <p className="text-xs text-[var(--color-muted)]">
                      {l.data}
                      {l.origem === "importado" ? " · importado" : ""}
                      {l.descricao ? ` · ${l.descricao}` : ""}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold">{formatEUR(l.valor)}</p>
                    <button
                      type="button"
                      onClick={() => void apagar(l.id)}
                      className="mt-1 text-xs text-[var(--color-bad)] hover:underline"
                    >
                      Apagar
                    </button>
                  </div>
                </li>
              ))
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
