import { useEffect, useMemo, useState } from "react";
import { PageHeader, HelpTip } from "../components/Tooltip";
import { api, ApiError, formatEUR, MESES } from "../lib/api";

type MesRow = {
  ano: number;
  mes: number;
  valor_vendas_net: number | null;
  valor_plano: number | null;
  margem_bruta: number | null;
  atualizado_em: string | null;
};

type FormMes = {
  mes: number;
  valor_vendas_net: string;
  valor_plano: string;
  margem_bruta: string;
};

function moneyToInput(v: number | null | undefined): string {
  if (v == null || Number.isNaN(v)) return "";
  return String(v).replace(".", ",");
}

function inputToMoney(v: string): number | null {
  const t = v.trim();
  if (!t) return null;
  const n = Number(t.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export function VendasPage() {
  const now = new Date();
  const [ano, setAno] = useState(now.getFullYear());
  const [anos, setAnos] = useState<number[]>([now.getFullYear()]);
  const [rows, setRows] = useState<FormMes[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingMes, setSavingMes] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  // Atalho do mês atual (ou mês selecionado no atalho)
  const [atalhoMes, setAtalhoMes] = useState(now.getMonth() + 1);
  const [atalhoVendas, setAtalhoVendas] = useState("");
  const [atalhoMargem, setAtalhoMargem] = useState("");
  const [atalhoPlano, setAtalhoPlano] = useState("");

  async function load(anoAlvo = ano) {
    setLoading(true);
    setError("");
    try {
      const data = await api<{ ano: number; meses: MesRow[]; anos: number[] }>(
        `/api/vendas?ano=${anoAlvo}`
      );
      setAnos(data.anos.length ? data.anos : [anoAlvo]);
      setAno(data.ano);
      setRows(
        data.meses.map((m) => ({
          mes: m.mes,
          valor_vendas_net: moneyToInput(m.valor_vendas_net),
          valor_plano: moneyToInput(m.valor_plano),
          margem_bruta: moneyToInput(m.margem_bruta),
        }))
      );

      const atual = data.meses.find((m) => m.mes === atalhoMes) ?? data.meses[atalhoMes - 1];
      if (atual) {
        setAtalhoVendas(moneyToInput(atual.valor_vendas_net));
        setAtalhoMargem(moneyToInput(atual.margem_bruta));
        setAtalhoPlano(moneyToInput(atual.valor_plano));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erro ao carregar.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(ano);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ano]);

  useEffect(() => {
    const row = rows.find((r) => r.mes === atalhoMes);
    if (row) {
      setAtalhoVendas(row.valor_vendas_net);
      setAtalhoMargem(row.margem_bruta);
      setAtalhoPlano(row.valor_plano);
    }
  }, [atalhoMes, rows]);

  const totais = useMemo(() => {
    let vendas = 0;
    let margem = 0;
    let plano = 0;
    for (const r of rows) {
      vendas += inputToMoney(r.valor_vendas_net) ?? 0;
      margem += inputToMoney(r.margem_bruta) ?? 0;
      plano += inputToMoney(r.valor_plano) ?? 0;
    }
    return { vendas, margem, plano };
  }, [rows]);

  function updateRow(mes: number, field: keyof Omit<FormMes, "mes">, value: string) {
    setRows((prev) => prev.map((r) => (r.mes === mes ? { ...r, [field]: value } : r)));
  }

  async function gravarMesRapido() {
    setSavingMes(true);
    setError("");
    try {
      await api(`/api/vendas/${ano}/${atalhoMes}`, {
        method: "PUT",
        body: JSON.stringify({
          valor_vendas_net: atalhoVendas,
          margem_bruta: atalhoMargem,
          valor_plano: atalhoPlano,
        }),
      });
      setToast(`${MESES[atalhoMes - 1]} ${ano} atualizado.`);
      setTimeout(() => setToast(""), 3000);
      await load(ano);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Não foi possível gravar.");
    } finally {
      setSavingMes(false);
    }
  }

  async function gravarAno() {
    setSaving(true);
    setError("");
    try {
      await api(`/api/vendas/bulk`, {
        method: "PUT",
        body: JSON.stringify({
          ano,
          meses: rows.map((r) => ({
            mes: r.mes,
            valor_vendas_net: r.valor_vendas_net,
            valor_plano: r.valor_plano,
            margem_bruta: r.margem_bruta,
          })),
        }),
      });
      setToast(`Ano ${ano} gravado com sucesso.`);
      setTimeout(() => setToast(""), 3000);
      await load(ano);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Não foi possível gravar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Vendas e margem"
        subtitle="Como no Excel: atualize Vendas Net, Margem Bruta e Plano por mês. Use o atalho do mês corrente no dia a dia; o painel usa estes valores nos KPIs."
        action={
          <select
            className="rounded-lg border border-[var(--color-line)] bg-white px-3 py-2 text-sm"
            value={ano}
            onChange={(e) => setAno(Number(e.target.value))}
          >
            {anos.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
            {!anos.includes(now.getFullYear()) ? (
              <option value={now.getFullYear()}>{now.getFullYear()}</option>
            ) : null}
            {!anos.includes(now.getFullYear() + 1) ? (
              <option value={now.getFullYear() + 1}>{now.getFullYear() + 1}</option>
            ) : null}
          </select>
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

      <section className="rounded-2xl border border-[var(--color-accent)]/30 bg-white/95 p-5 shadow-sm">
        <h2 className="font-display text-xl font-semibold text-[var(--color-brand)]">
          Atualizar mês
        </h2>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Quando tiver os números do mês (vendas e margem), preencha aqui e grave — substitui a
          edição das linhas «Vendas Net» e «Mrg Bruta» no Excel.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-medium">
            Mês
            <select
              className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2"
              value={atalhoMes}
              onChange={(e) => setAtalhoMes(Number(e.target.value))}
            >
              {MESES.map((nome, i) => (
                <option key={nome} value={i + 1}>
                  {nome}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            Vendas Net (€)
            <HelpTip text="Vendas líquidas do mês. É o valor que no Excel estava na linha «Vendas Net»." />
            <input
              className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2"
              value={atalhoVendas}
              onChange={(e) => setAtalhoVendas(e.target.value)}
              inputMode="decimal"
              placeholder="0,00"
            />
          </label>
          <label className="text-sm font-medium">
            Margem Bruta (€)
            <HelpTip text="Margem bruta do mês (introduzida manualmente, como no Excel — não é calculada automaticamente)." />
            <input
              className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2"
              value={atalhoMargem}
              onChange={(e) => setAtalhoMargem(e.target.value)}
              inputMode="decimal"
              placeholder="0,00"
            />
          </label>
          <label className="text-sm font-medium">
            Plano (€)
            <HelpTip text="Objetivo/orçamento de vendas do mês. Opcional — serve para o % vs Plano no painel." />
            <input
              className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2"
              value={atalhoPlano}
              onChange={(e) => setAtalhoPlano(e.target.value)}
              inputMode="decimal"
              placeholder="0,00"
            />
          </label>
        </div>

        <button
          type="button"
          disabled={savingMes || loading}
          onClick={() => void gravarMesRapido()}
          className="mt-4 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {savingMes ? "A gravar…" : `Gravar ${MESES[atalhoMes - 1]} ${ano}`}
        </button>
      </section>

      <section className="mt-6 rounded-2xl border border-[var(--color-line)] bg-white/90 p-5 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-semibold">Ano {ano} completo</h2>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Totais: Vendas {formatEUR(totais.vendas)} · Mrg Bruta {formatEUR(totais.margem)} ·
              Plano {formatEUR(totais.plano)}
            </p>
          </div>
          <button
            type="button"
            disabled={saving || loading}
            onClick={() => void gravarAno()}
            className="rounded-lg bg-[var(--color-brand)] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? "A gravar…" : "Gravar ano inteiro"}
          </button>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-[var(--color-paper)] text-[var(--color-muted)]">
              <tr>
                <th className="px-3 py-2 font-medium">Mês</th>
                <th className="px-3 py-2 font-medium">Vendas Net (€)</th>
                <th className="px-3 py-2 font-medium">Margem Bruta (€)</th>
                <th className="px-3 py-2 font-medium">Plano (€)</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-3 py-6 text-[var(--color-muted)]">
                    A carregar…
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.mes} className="border-t border-[var(--color-line)]/70">
                    <td className="px-3 py-2 font-medium whitespace-nowrap">
                      {MESES[r.mes - 1]}
                    </td>
                    <td className="px-3 py-2">
                      <input
                        className="w-full min-w-[110px] rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-2 py-1.5"
                        value={r.valor_vendas_net}
                        onChange={(e) => updateRow(r.mes, "valor_vendas_net", e.target.value)}
                        inputMode="decimal"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        className="w-full min-w-[110px] rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-2 py-1.5"
                        value={r.margem_bruta}
                        onChange={(e) => updateRow(r.mes, "margem_bruta", e.target.value)}
                        inputMode="decimal"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        className="w-full min-w-[110px] rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-2 py-1.5"
                        value={r.valor_plano}
                        onChange={(e) => updateRow(r.mes, "valor_plano", e.target.value)}
                        inputMode="decimal"
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
