import { useState, type FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { ApiError } from "../lib/api";

export function LoginPage() {
  const { user, loading, login } = useAuth();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) return <Navigate to="/" replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(username, password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Não foi possível entrar.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <p className="font-display text-4xl font-semibold text-[var(--color-brand)]">
            CosmoControl
          </p>
          <p className="mt-2 text-[var(--color-muted)]">
            Gestão de custos da Cosmo Beauty
          </p>
        </div>

        <form
          onSubmit={onSubmit}
          className="rounded-2xl border border-[var(--color-line)] bg-white/90 p-6 shadow-sm"
        >
          <h1 className="text-lg font-semibold">Entrar</h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            A aplicação está protegida por palavra-passe. Use as credenciais que lhe foram
            fornecidas.
          </p>

          <label className="mt-5 block text-sm font-medium">
            Utilizador
            <input
              className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2 outline-none focus:border-[var(--color-brand)]"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              required
            />
          </label>

          <label className="mt-4 block text-sm font-medium">
            Palavra-passe
            <input
              type="password"
              className="mt-1 w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2 outline-none focus:border-[var(--color-brand)]"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </label>

          {error ? (
            <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-[var(--color-bad)]">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="mt-5 w-full rounded-lg bg-[var(--color-brand)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-brand-soft)] disabled:opacity-60"
          >
            {submitting ? "A entrar…" : "Entrar"}
          </button>
        </form>
      </div>
    </div>
  );
}
