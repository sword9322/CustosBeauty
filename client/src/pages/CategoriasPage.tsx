import { useEffect, useState, type FormEvent } from "react";
import { PageHeader, HelpTip } from "../components/Tooltip";
import { api, ApiError } from "../lib/api";

type Categoria = {
  id: number;
  nome: string;
  ativa: number;
  ordem_exibicao: number;
  usos: number;
};

export function CategoriasPage() {
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [nome, setNome] = useState("");
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editNome, setEditNome] = useState("");

  async function load() {
    const data = await api<{ categorias: Categoria[] }>("/api/categorias");
    setCategorias(data.categorias);
  }

  useEffect(() => {
    void load().catch((e) => setError(e.message));
  }, []);

  async function criar(e: FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await api("/api/categorias", {
        method: "POST",
        body: JSON.stringify({ nome }),
      });
      setNome("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erro ao criar.");
    }
  }

  async function guardarNome(id: number) {
    try {
      await api(`/api/categorias/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ nome: editNome }),
      });
      setEditingId(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erro ao renomear.");
    }
  }

  async function toggleAtiva(c: Categoria) {
    if (c.ativa && c.usos > 0) {
      if (
        !confirm(
          "Desativar esta categoria? O histórico mantém-se; deixa apenas de aparecer nas listas de lançamento."
        )
      ) {
        return;
      }
    }
    await api(`/api/categorias/${c.id}`, {
      method: "PATCH",
      body: JSON.stringify({ ativa: !c.ativa }),
    });
    await load();
  }

  async function mover(index: number, dir: -1 | 1) {
    const next = index + dir;
    if (next < 0 || next >= categorias.length) return;
    const ids = categorias.map((c) => c.id);
    const tmp = ids[index];
    ids[index] = ids[next];
    ids[next] = tmp;
    await api("/api/categorias/ordem", {
      method: "PUT",
      body: JSON.stringify({ ids }),
    });
    await load();
  }

  return (
    <div>
      <PageHeader
        title="Categorias"
        subtitle="As categorias são livres — como no Excel. Pode renomear, desativar (sem apagar histórico) e reordenar."
      />

      <form
        onSubmit={criar}
        className="mb-6 flex flex-wrap items-end gap-3 rounded-2xl border border-[var(--color-line)] bg-white/90 p-4 shadow-sm"
      >
        <label className="min-w-[220px] flex-1 text-sm font-medium">
          Nova categoria
          <HelpTip text="Use o mesmo nome que costuma escrever no Excel, para manter o hábito." />
          <input
            className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            required
          />
        </label>
        <button
          type="submit"
          className="rounded-lg bg-[var(--color-brand)] px-4 py-2.5 text-sm font-semibold text-white"
        >
          Criar
        </button>
      </form>

      {error ? (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-[var(--color-bad)]">
          {error}
        </p>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-[var(--color-line)] bg-white/90 shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-[var(--color-paper)] text-[var(--color-muted)]">
            <tr>
              <th className="px-4 py-3 font-medium">Ordem</th>
              <th className="px-4 py-3 font-medium">Nome</th>
              <th className="px-4 py-3 font-medium">Lançamentos</th>
              <th className="px-4 py-3 font-medium">Estado</th>
              <th className="px-4 py-3 font-medium">Ações</th>
            </tr>
          </thead>
          <tbody>
            {categorias.map((c, index) => (
              <tr key={c.id} className="border-t border-[var(--color-line)]/70">
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      className="rounded border border-[var(--color-line)] px-2 py-0.5 text-xs"
                      onClick={() => void mover(index, -1)}
                      title="Subir"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="rounded border border-[var(--color-line)] px-2 py-0.5 text-xs"
                      onClick={() => void mover(index, 1)}
                      title="Descer"
                    >
                      ↓
                    </button>
                  </div>
                </td>
                <td className="px-4 py-3">
                  {editingId === c.id ? (
                    <div className="flex gap-2">
                      <input
                        className="w-full rounded border border-[var(--color-line)] px-2 py-1"
                        value={editNome}
                        onChange={(e) => setEditNome(e.target.value)}
                      />
                      <button
                        type="button"
                        className="text-xs font-semibold text-[var(--color-brand)]"
                        onClick={() => void guardarNome(c.id)}
                      >
                        Guardar
                      </button>
                    </div>
                  ) : (
                    <span className={c.ativa ? "" : "text-[var(--color-muted)] line-through"}>
                      {c.nome}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">{c.usos}</td>
                <td className="px-4 py-3">{c.ativa ? "Ativa" : "Inativa"}</td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="text-xs text-[var(--color-brand)] hover:underline"
                      onClick={() => {
                        setEditingId(c.id);
                        setEditNome(c.nome);
                      }}
                    >
                      Renomear
                    </button>
                    <button
                      type="button"
                      className="text-xs text-[var(--color-muted)] hover:underline"
                      onClick={() => void toggleAtiva(c)}
                    >
                      {c.ativa ? "Desativar" : "Reativar"}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
