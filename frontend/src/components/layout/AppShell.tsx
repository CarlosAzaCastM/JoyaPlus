import { useEffect, useState, type ReactNode } from "react";
import { NavLink } from "react-router-dom";
import {
  Bell,
  Download,
  Gem,
  LayoutDashboard,
  Users,
  WifiOff,
} from "lucide-react";
import logoHorizontalUrl from "../../assets/joyaplus-logo-horizontal.svg";
import { useOnlineStatus } from "../../hooks/useOnlineStatus";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const NAV_ITEMS = [
  { to: "/", label: "Resumen", icon: LayoutDashboard, end: true },
  { to: "/clientes", label: "Clientes", icon: Users, end: false },
  { to: "/catalogo", label: "Catálogo", icon: Gem, end: false },
  { to: "/ajustes", label: "Ajustes", icon: Bell, end: false },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const isOnline = useOnlineStatus();
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setInstallPrompt(null);

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function handleInstall() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  return (
    <div className="min-h-dvh bg-background text-foreground lg:flex">
      {/* Desktop quiet atelier navigation rail */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-border lg:bg-surface-blush/45 lg:px-5 lg:py-7">
        <NavLink to="/" className="mb-9 block focus:outline-none">
          <img
            src={logoHorizontalUrl}
            alt="JoyaPlus+"
            className="h-11 w-auto"
          />
        </NavLink>

        <nav className="flex flex-1 flex-col gap-1.5" aria-label="Navegación principal">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-surface text-primary shadow-[var(--shadow-atelier)]"
                    : "text-foreground-muted hover:bg-surface/65 hover:text-foreground"
                }`
              }
            >
              <Icon className="h-[18px] w-[18px]" strokeWidth={1.65} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="mt-6 space-y-3 border-t border-border pt-5">
          {installPrompt ? (
            <button
              type="button"
              onClick={handleInstall}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-primary/25 bg-surface px-3.5 py-2.5 text-xs font-semibold text-primary transition-colors hover:bg-primary-soft/60"
            >
              <Download className="h-4 w-4" strokeWidth={1.7} />
              Instalar JoyaPlus+
            </button>
          ) : null}

          <p className="text-xs leading-relaxed text-foreground-subtle">
            Cuaderno de cobranza y catálogo de joyería.
          </p>
        </div>
      </aside>

      {/* Main workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile header */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background/90 px-4 py-3 backdrop-blur-md lg:hidden">
          <NavLink to="/" className="flex items-center">
            <img
              src={logoHorizontalUrl}
              alt="JoyaPlus+"
              className="h-9 w-auto"
            />
          </NavLink>

          {installPrompt ? (
            <button
              type="button"
              onClick={handleInstall}
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-surface px-3 py-1.5 text-xs font-medium text-primary"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
              Instalar
            </button>
          ) : null}
        </header>

        {/* Offline banner */}
        {!isOnline ? (
          <div className="flex items-center justify-center gap-2 border-b border-status-warn/20 bg-status-warn-bg px-4 py-2 text-xs font-medium text-status-warn">
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            <span>Sin conexión. Mostrando datos guardados en caché local.</span>
          </div>
        ) : null}

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-24 sm:px-6 lg:px-10 lg:py-9">
          {children}
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Navegación móvil"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur-md shadow-[var(--shadow-nav)] pb-safe lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 px-2 pt-1.5">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-medium transition-colors ${
                  isActive ? "text-primary" : "text-foreground-muted"
                }`
              }
            >
              <Icon className="h-5 w-5" strokeWidth={1.7} />
              <span>{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
