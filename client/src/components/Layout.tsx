import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../lib/auth";
import {
  LayoutDashboard,
  PlusCircle,
  Upload,
  Tags,
  LogOut,
  List,
  TrendingUp,
} from "lucide-react";

const links = [
  { to: "/", label: "Painel", icon: LayoutDashboard, end: true },
  { to: "/lancar", label: "Lançar custo", icon: PlusCircle },
  { to: "/vendas", label: "Vendas e margem", icon: TrendingUp },
  { to: "/historico", label: "Histórico", icon: List },
  { to: "/importar", label: "Importar Excel", icon: Upload },
  { to: "/categorias", label: "Categorias", icon: Tags },
];

export function Layout() {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-[var(--color-line)]/80 bg-[var(--color-paper)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 md:px-6">
          <div className="min-w-0">
            <p className="font-display text-xl font-semibold tracking-tight text-[var(--color-brand)] md:text-2xl">
              CosmoControl
            </p>
            <p className="truncate text-xs text-[var(--color-muted)]">
              Gestão de custos · Cosmo Beauty
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-[var(--color-muted)] sm:inline">
              {user?.username}
            </span>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-line)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]"
              title="Terminar sessão"
            >
              <LogOut size={16} />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-3 md:px-6">
          {links.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                [
                  "inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm transition",
                  isActive
                    ? "bg-[var(--color-brand)] text-white"
                    : "text-[var(--color-muted)] hover:bg-white hover:text-[var(--color-ink)]",
                ].join(" ")
              }
            >
              <Icon size={16} />
              {label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-8">
        <Outlet />
      </main>
    </div>
  );
}
