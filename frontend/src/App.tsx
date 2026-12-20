import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { ToastProvider } from "./components/ui/Toast";
import DashboardPage from "./pages/DashboardPage";

const ClientesPage = lazy(() => import("./pages/ClientesPage"));
const ClienteDetailPage = lazy(() => import("./pages/ClienteDetailPage"));
const CatalogoPage = lazy(() => import("./pages/CatalogoPage"));
const AjustesPage = lazy(() => import("./pages/AjustesPage"));

function PageFallback() {
  return (
    <div className="py-16 text-center text-sm text-foreground-muted">
      Cargando vista...
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AppShell>
          <Suspense fallback={<PageFallback />}>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/clientes" element={<ClientesPage />} />
              <Route path="/clientes/:id" element={<ClienteDetailPage />} />
              <Route path="/catalogo" element={<CatalogoPage />} />
              <Route path="/ajustes" element={<AjustesPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </AppShell>
      </ToastProvider>
    </BrowserRouter>
  );
}
