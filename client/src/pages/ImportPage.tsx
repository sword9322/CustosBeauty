import { useState } from "react";
import { PageHeader, HelpTip } from "../components/Tooltip";
import { api, ApiError } from "../lib/api";

type Preview = {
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

export function ImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [token, setToken] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function analisar() {
    if (!file) {
      setError("Escolha primeiro o ficheiro Excel.");
      return;
    }
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append("ficheiro", file);
      const data = await api<{ token: string; preview: Preview }>("/api/import/analisar", {
        method: "POST",
        formData: fd,
      });
      setToken(data.token);
      setPreview(data.preview);
    } catch (err) {
      setPreview(null);
      setToken("");
      setError(err instanceof ApiError ? err.message : "Falha ao analisar o ficheiro.");
    } finally {
      setLoading(false);
    }
  }

  async function confirmar() {
    if (!token) return;
    if (
      preview?.conflitos.length &&
      !confirm(
        "Já existem dados importados para alguns anos. Ao confirmar, esses lançamentos importados serão substituídos. Lançamentos manuais diários mantêm-se. Continuar?"
      )
    ) {
      return;
    }
    setConfirming(true);
    setError("");
    try {
      await api("/api/import/confirmar", {
        method: "POST",
        body: JSON.stringify({ token }),
      });
      setSuccess("Importação concluída. O painel já mostra o histórico.");
      setPreview(null);
      setToken("");
      setFile(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Falha ao confirmar.");
    } finally {
      setConfirming(false);
    }
  }

  async function cancelar() {
    if (token) {
      await api("/api/import/cancelar", {
        method: "POST",
        body: JSON.stringify({ token }),
      }).catch(() => undefined);
    }
    setPreview(null);
    setToken("");
  }

  return (
    <div>
      <PageHeader
        title="Importar Excel"
        subtitle="Carregue o «Mapa Gestão — Centro de Custos Mensais». A aplicação lê cada ano, cria as categorias e prepara uma pré-visualização antes de gravar — nada é alterado sem a sua confirmação."
      />

      <div className="rounded-2xl border border-[var(--color-line)] bg-white/90 p-5 shadow-sm">
        <label className="block text-sm font-medium">
          Ficheiro .xlsx
          <HelpTip text="Use o ficheiro original da Cosmo Beauty. A aplicação ignora o bloco residual no topo de cada folha e importa o bloco principal do ano." />
          <input
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="mt-2 block w-full text-sm"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setPreview(null);
              setToken("");
              setSuccess("");
              setError("");
            }}
          />
        </label>

        <button
          type="button"
          onClick={() => void analisar()}
          disabled={!file || loading}
          className="mt-4 rounded-lg bg-[var(--color-brand)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {loading ? "A analisar…" : "Analisar ficheiro"}
        </button>

        {error ? (
          <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-[var(--color-bad)]">
            {error}
          </p>
        ) : null}
        {success ? (
          <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-[var(--color-good)]">
            {success}
          </p>
        ) : null}
      </div>

      {preview ? (
        <div className="mt-6 rounded-2xl border border-[var(--color-brand)]/30 bg-white p-5 shadow-sm">
          <h2 className="font-display text-xl font-semibold text-[var(--color-brand)]">
            Pré-visualização
          </h2>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Confirme os números abaixo. Só depois de clicar em «Confirmar importação» é que os
            dados são gravados.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-[var(--color-paper)] p-3">
              <p className="text-xs text-[var(--color-muted)]">Anos detetados</p>
              <p className="font-display text-2xl font-semibold">{preview.anos.join(", ")}</p>
            </div>
            <div className="rounded-xl bg-[var(--color-paper)] p-3">
              <p className="text-xs text-[var(--color-muted)]">Novas categorias</p>
              <p className="font-display text-2xl font-semibold">
                {preview.totalCategoriasNovas}
              </p>
            </div>
            <div className="rounded-xl bg-[var(--color-paper)] p-3">
              <p className="text-xs text-[var(--color-muted)]">Lançamentos a criar</p>
              <p className="font-display text-2xl font-semibold">{preview.totalLancamentos}</p>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--color-line)] text-[var(--color-muted)]">
                  <th className="py-2 pr-3 font-medium">Ano</th>
                  <th className="py-2 pr-3 font-medium">Categorias</th>
                  <th className="py-2 pr-3 font-medium">Lançamentos</th>
                  <th className="py-2 font-medium">Dados de negócio</th>
                </tr>
              </thead>
              <tbody>
                {preview.porAno.map((y) => (
                  <tr key={y.ano} className="border-b border-[var(--color-line)]/60">
                    <td className="py-2 pr-3 font-semibold">{y.ano}</td>
                    <td className="py-2 pr-3">{y.categorias}</td>
                    <td className="py-2 pr-3">{y.lancamentos}</td>
                    <td className="py-2 text-xs text-[var(--color-muted)]">
                      {[
                        y.temVendas ? "Vendas Net" : null,
                        y.temPlano ? "Plano" : null,
                        y.temMargemBruta ? "Mrg Bruta" : null,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {preview.avisos.length > 0 ? (
            <div className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <p className="font-medium">Avisos</p>
              <ul className="mt-1 list-disc pl-5">
                {preview.avisos.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {preview.categoriasNovas.length > 0 ? (
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer font-medium text-[var(--color-brand)]">
                Ver categorias novas ({preview.categoriasNovas.length}
                {preview.totalCategoriasNovas > preview.categoriasNovas.length
                  ? ` de ${preview.totalCategoriasNovas}`
                  : ""}
                )
              </summary>
              <ul className="mt-2 columns-1 gap-x-6 text-[var(--color-muted)] sm:columns-2">
                {preview.categoriasNovas.map((n) => (
                  <li key={n} className="break-inside-avoid py-0.5">
                    {n}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void confirmar()}
              disabled={confirming}
              className="rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {confirming ? "A importar…" : "Confirmar importação"}
            </button>
            <button
              type="button"
              onClick={() => void cancelar()}
              className="rounded-lg border border-[var(--color-line)] bg-white px-4 py-2.5 text-sm"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
