import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./lib/auth";
import { Layout } from "./components/Layout";
import { LoginPage } from "./pages/LoginPage";
import { DashboardPage } from "./pages/DashboardPage";
import { LancarPage } from "./pages/LancarPage";
import { ImportPage } from "./pages/ImportPage";
import { CategoriasPage } from "./pages/CategoriasPage";
import { HistoricoPage } from "./pages/HistoricoPage";
import { VendasPage } from "./pages/VendasPage";
import type { ReactNode } from "react";

function Protected({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-[var(--color-muted)]">
        A carregar…
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            element={
              <Protected>
                <Layout />
              </Protected>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="lancar" element={<LancarPage />} />
            <Route path="vendas" element={<VendasPage />} />
            <Route path="historico" element={<HistoricoPage />} />
            <Route path="importar" element={<ImportPage />} />
            <Route path="categorias" element={<CategoriasPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
