import { useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Link } from "react-router-dom";
import { Download } from "lucide-react";
import { PageHeader, HelpTip } from "../components/Tooltip";
import { api, downloadExcelExport, formatEUR, formatPct, MESES } from "../lib/api";

type Kpis = {
  totalCustos: number;
  vendasNet: number | null;
  margemBruta: number | null;
  diferenca: number | null;
  plano: number | null;
  pctVsPlano: number | null;
  pctVsAA: number | null;
  custosAnoAnterior: number;
  pctCustosVsAA: number | null;
};

type MesRow = {
  mes: number;
  totalCustos: number;
  vendasNet: number | null;
  plano: number | null;
  margemBruta: number | null;
  diferenca: number | null;
};

type CatRow = { id: number; nome: string; total: number };
type AnoRow = {
  ano: number;
  totalCustos: number;
  vendasNet: number | null;
  margemBruta: number | null;
  diferenca: number | null;
};

function KpiCard({
  label,
  value,
  hint,
  tone = "neutral",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "neutral" | "good" | "bad";
}) {
  const toneClass =
    tone === "good"
      ? "text-[var(--color-good)]"
      : tone === "bad"
        ? "text-[var(--color-bad)]"
        : "text-[var(--color-ink)]";
  return (
    <div className="rounded-2xl border border-[var(--color-line)] bg-white/90 p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-[var(--color-muted)]">
        {label}
        {hint ? <HelpTip text={hint} /> : null}
      </p>
      <p className={`mt-2 font-display text-2xl font-semibold ${toneClass}`}>{value}</p>
    </div>
  );
}

export function DashboardPage() {
  const now = new Date();
  const [anos, setAnos] = useState<number[]>([]);
  const [ano, setAno] = useState(now.getFullYear());
  const [mes, setMes] = useState(now.getMonth() + 1);
  const [kpis, setKpis] = useState<Kpis | null>(null);
  const [evolucao, setEvolucao] = useState<MesRow[]>([]);
  const [categorias, setCategorias] = useState<CatRow[]>([]);
  const [anosCmp, setAnosCmp] = useState<AnoRow[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    void api<{ anos: number[] }>("/api/dashboard/anos-disponiveis")
      .then((d) => {
        setAnos(d.anos);
        if (d.anos.length && !d.anos.includes(ano)) {
          setAno(d.anos[d.anos.length - 1]);
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    Promise.all([
      api<{ kpis: Kpis }>(`/api/dashboard/resumo?ano=${ano}&mes=${mes}`),
      api<{ meses: MesRow[] }>(`/api/dashboard/evolucao?ano=${ano}`),
      api<{ categorias: CatRow[] }>(`/api/dashboard/por-categoria?ano=${ano}&mes=${mes}`),
      api<{ anos: AnoRow[] }>("/api/dashboard/comparacao-anos"),
    ])
      .then(([r, e, c, a]) => {
        if (cancelled) return;
        setKpis(r.kpis);
        setEvolucao(e.meses);
        setCategorias(c.categorias.slice(0, 12));
        setAnosCmp(a.anos);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || "Erro ao carregar o painel.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ano, mes]);

  const chartEvolucao = useMemo(
    () =>
      evolucao.map((m) => ({
        name: MESES[m.mes - 1].slice(0, 3),
        Custos: Math.round(m.totalCustos),
        "Vendas Net": m.vendasNet != null ? Math.round(m.vendasNet) : null,
        "Mrg Bruta": m.margemBruta != null ? Math.round(m.margemBruta) : null,
      })),
    [evolucao]
  );

  const empty = !loading && anos.length === 0;

  return (
    <div>
      <PageHeader
        title="Painel"
        subtitle="Visão mensal e anual dos custos, vendas e margem. Comece por importar o Excel histórico se ainda não o fez."
        action={
          <div className="flex flex-wrap gap-2">
            <select
              className="rounded-lg border border-[var(--color-line)] bg-white px-3 py-2 text-sm"
              value={ano}
              onChange={(e) => setAno(Number(e.target.value))}
            >
              {(anos.length ? anos : [ano]).map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            <select
              className="rounded-lg border border-[var(--color-line)] bg-white px-3 py-2 text-sm"
              value={mes}
              onChange={(e) => setMes(Number(e.target.value))}
            >
              {MESES.map((nome, i) => (
                <option key={nome} value={i + 1}>
                  {nome}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={exporting || empty}
              onClick={() => {
                setExporting(true);
                void downloadExcelExport({})
                  .catch((e) => setError(e.message || "Falha na exportação."))
                  .finally(() => setExporting(false));
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-line)] bg-white px-3 py-2 text-sm font-medium disabled:opacity-50"
              title="Descarrega um Excel com todos os custos e resumos"
            >
              <Download size={16} />
              {exporting ? "A exportar…" : "Exportar Excel"}
            </button>
          </div>
        }
      />

      {empty ? (
        <div className="rounded-2xl border border-dashed border-[var(--color-brand)]/40 bg-white/70 p-8 text-center">
          <p className="font-display text-xl text-[var(--color-brand)]">Ainda sem dados</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--color-muted)]">
            Importe o ficheiro «Mapa Gestão — Centro de Custos Mensais» para ver o histórico
            2021–2026 de imediato.
          </p>
          <Link
            to="/importar"
            className="mt-5 inline-flex rounded-lg bg-[var(--color-brand)] px-4 py-2.5 text-sm font-semibold text-white"
          >
            Importar Excel
          </Link>
        </div>
      ) : null}

      {error ? (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-[var(--color-bad)]">
          {error}
        </p>
      ) : null}

      {kpis ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <KpiCard
            label={`Custos · ${MESES[mes - 1]}`}
            value={formatEUR(kpis.totalCustos)}
            hint="Soma de todos os lançamentos de custo neste mês."
          />
          <KpiCard
            label="Vendas Net"
            value={formatEUR(kpis.vendasNet)}
            hint="Vendas líquidas do mês (valor registado no mapa)."
          />
          <KpiCard
            label="Margem Bruta"
            value={formatEUR(kpis.margemBruta)}
            hint="Margem bruta do mês. No Excel era introduzida manualmente — aqui também."
          />
          <KpiCard
            label="Diferença"
            value={formatEUR(kpis.diferenca)}
            hint="Margem Bruta − Total de Custos. Positivo = sobra; negativo = buraco."
            tone={
              kpis.diferenca == null ? "neutral" : kpis.diferenca >= 0 ? "good" : "bad"
            }
          />
          <KpiCard
            label="% vs Plano"
            value={formatPct(kpis.pctVsPlano)}
            hint="Desvio das vendas face ao plano do mês."
            tone={
              kpis.pctVsPlano == null ? "neutral" : kpis.pctVsPlano >= 0 ? "good" : "bad"
            }
          />
          <KpiCard
            label="% Custos vs Ano Anterior"
            value={formatPct(kpis.pctCustosVsAA)}
            hint="Variação dos custos deste mês face ao mesmo mês do ano anterior."
          />
        </div>
      ) : null}

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-[var(--color-line)] bg-white/90 p-4 shadow-sm">
          <h2 className="font-semibold">Evolução {ano}</h2>
          <p className="mb-3 text-xs text-[var(--color-muted)]">
            Custos, vendas net e margem bruta mês a mês
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartEvolucao}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5ebe7" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} width={70} />
                <Tooltip
                  formatter={(v) => formatEUR(Number(v))}
                  contentStyle={{ borderRadius: 12, borderColor: "#d8e0da" }}
                />
                <Legend />
                <Line type="monotone" dataKey="Custos" stroke="#1f4d3a" strokeWidth={2} dot={false} />
                <Line
                  type="monotone"
                  dataKey="Vendas Net"
                  stroke="#c45c26"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="Mrg Bruta"
                  stroke="#2f6b52"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--color-line)] bg-white/90 p-4 shadow-sm">
          <h2 className="font-semibold">
            Top categorias · {MESES[mes - 1]} {ano}
          </h2>
          <p className="mb-3 text-xs text-[var(--color-muted)]">
            Onde está o peso dos custos neste mês
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categorias.map((c) => ({
                  nome: c.nome.length > 28 ? `${c.nome.slice(0, 28)}…` : c.nome,
                  total: Math.round(c.total),
                }))}
                layout="vertical"
                margin={{ left: 8, right: 16 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e5ebe7" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="nome" width={140} tick={{ fontSize: 10 }} />
                <Tooltip formatter={(v) => formatEUR(Number(v))} />
                <Bar dataKey="total" fill="#1f4d3a" radius={[0, 6, 6, 0]} name="Custo" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      <section className="mt-4 rounded-2xl border border-[var(--color-line)] bg-white/90 p-4 shadow-sm">
        <h2 className="font-semibold">Comparação ano a ano</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--color-line)] text-[var(--color-muted)]">
                <th className="py-2 pr-3 font-medium">Ano</th>
                <th className="py-2 pr-3 font-medium">Custos</th>
                <th className="py-2 pr-3 font-medium">Vendas Net</th>
                <th className="py-2 pr-3 font-medium">Mrg Bruta</th>
                <th className="py-2 font-medium">Diferença</th>
              </tr>
            </thead>
            <tbody>
              {anosCmp.map((a) => (
                <tr key={a.ano} className="border-b border-[var(--color-line)]/60">
                  <td className="py-2.5 pr-3 font-semibold">{a.ano}</td>
                  <td className="py-2.5 pr-3">{formatEUR(a.totalCustos)}</td>
                  <td className="py-2.5 pr-3">{formatEUR(a.vendasNet)}</td>
                  <td className="py-2.5 pr-3">{formatEUR(a.margemBruta)}</td>
                  <td
                    className={`py-2.5 ${
                      a.diferenca != null && a.diferenca < 0
                        ? "text-[var(--color-bad)]"
                        : "text-[var(--color-good)]"
                    }`}
                  >
                    {formatEUR(a.diferenca)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
