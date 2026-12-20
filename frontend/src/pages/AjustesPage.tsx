import { useEffect, useState, type FormEvent } from "react";
import {
  Bell,
  BellOff,
  CheckCircle2,
  KeyRound,
  Send,
  Server,
  ShieldAlert,
} from "lucide-react";
import { api, ApiError } from "../lib/api";
import { usePushNotifications } from "../hooks/usePushNotifications";
import { useToast } from "../components/ui/Toast";
import type { PushCheckDueResponse } from "../types/crm";

const SESSION_CRON_KEY = "joyaplus_cron_secret_session";

export default function AjustesPage() {
  const { notify } = useToast();
  const push = usePushNotifications();

  const [cronSecret, setCronSecret] = useState<string>(() => {
    try {
      return window.sessionStorage.getItem(SESSION_CRON_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [checkingDue, setCheckingDue] = useState(false);
  const [dueResult, setDueResult] = useState<PushCheckDueResponse | null>(null);
  const [dueError, setDueError] = useState<string | null>(null);

  const [health, setHealth] = useState<{
    status: string;
    database: string;
    service: string;
  } | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);

  useEffect(() => {
    api
      .health()
      .then((res) => setHealth(res))
      .catch((err) =>
        setHealthError(
          err instanceof Error ? err.message : "Servidor sin respuesta."
        )
      );
  }, []);

  function handleCronSecretChange(value: string) {
    setCronSecret(value);
    setDueError(null);
    try {
      if (value) {
        window.sessionStorage.setItem(SESSION_CRON_KEY, value);
      } else {
        window.sessionStorage.removeItem(SESSION_CRON_KEY);
      }
    } catch {
      // sessionStorage unavailable; keep in memory only
    }
  }

  async function handleTogglePush() {
    if (push.subscribed) {
      const ok = await push.disable();
      if (ok) notify("Notificaciones push desactivadas en este dispositivo.");
    } else {
      const ok = await push.enable();
      if (ok) notify("Notificaciones push activadas en este dispositivo.");
    }
  }

  async function handleCheckDuePayments(e: FormEvent) {
    e.preventDefault();
    setDueError(null);
    setDueResult(null);

    if (!cronSecret.trim()) {
      setDueError("Ingresa la llave X-Cron-Secret para autorizar la verificación.");
      return;
    }

    setCheckingDue(true);
    try {
      const res = await api.checkDuePaymentsPush(cronSecret);
      setDueResult(res);
      notify(
        res.notificaciones_enviadas > 0
          ? `Se enviaron ${res.notificaciones_enviadas} recordatorio(s) push.`
          : "Verificación completada sin envíos nuevos."
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        const msg =
          "Acceso denegado (401): la llave X-Cron-Secret es incorrecta o no coincide con la configurada en el servidor.";
        setDueError(msg);
        notify("Llave X-Cron-Secret inválida (401).", "error");
      } else {
        const msg =
          err instanceof Error
            ? err.message
            : "No se pudo ejecutar la verificación de cobros.";
        setDueError(msg);
        notify(msg, "error");
      }
    } finally {
      setCheckingDue(false);
    }
  }

  return (
    <div className="space-y-6 animate-[jp-fade-in_0.22s_ease-out]">
      <div>
        <h1 className="font-editorial text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Configuración y notificaciones
        </h1>
        <p className="mt-1 text-sm text-foreground-muted">
          Activa avisos Web Push en este dispositivo y realiza pruebas autorizadas del chequeo de pagos pendientes.
        </p>
      </div>

      {/* Web Push Subscription Card */}
      <section className="rounded-2xl border border-border bg-surface p-6 shadow-[var(--shadow-atelier)]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              {push.subscribed ? (
                <Bell className="h-5 w-5 text-primary" strokeWidth={1.7} />
              ) : (
                <BellOff className="h-5 w-5 text-foreground-subtle" strokeWidth={1.7} />
              )}
              <h2 className="font-editorial text-2xl font-semibold text-foreground">
                Notificaciones Push de la PWA
              </h2>
            </div>
            <p className="max-w-xl text-sm text-foreground-muted">
              Recibe un aviso en tu celular o navegador cuando un cliente tenga saldo pendiente y su fecha de pago sea hoy o esté vencida. Al tocar la notificación abrirás su expediente directamente.
            </p>
          </div>

          <button
            type="button"
            disabled={!push.supported || push.loading}
            onClick={() => void handleTogglePush()}
            className={`shrink-0 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 ${
              push.subscribed
                ? "border border-border bg-background text-foreground hover:bg-surface-blush/50"
                : "bg-primary text-primary-foreground hover:bg-primary-hover"
            }`}
          >
            {push.loading
              ? "Procesando..."
              : push.subscribed
                ? "Desactivar en este dispositivo"
                : "Activar notificaciones"}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border pt-4 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium ${
              push.subscribed
                ? "bg-status-ok-bg text-status-ok"
                : "bg-surface-subtle text-foreground-muted"
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {push.subscribed
              ? "Suscripción activa"
              : push.supported
                ? "No suscrito"
                : "No soportado en este navegador"}
          </span>
          <span className="text-foreground-subtle">
            Permiso del navegador: <strong className="text-foreground">{push.permission}</strong>
          </span>
        </div>

        {push.error ? (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-status-danger/25 bg-status-danger-bg px-3.5 py-2.5 text-xs text-status-danger">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{push.error}</span>
          </div>
        ) : null}
      </section>

      {/* Protected Manual Trigger for POST /api/push/check-due-payments */}
      <section className="rounded-2xl border border-border bg-surface p-6">
        <div className="space-y-1.5">
          <h2 className="font-editorial text-2xl font-semibold text-foreground">
            Probar chequeo de pagos pendientes
          </h2>
          <p className="max-w-xl text-sm text-foreground-muted">
            Este proceso se ejecuta automáticamente cada mañana vía GitHub Actions y está protegido con{" "}
            <code className="rounded bg-surface-subtle px-1.5 py-0.5 text-xs text-foreground">
              X-Cron-Secret
            </code>
            . Ingresa la llave solo para pruebas manuales (se conserva únicamente durante esta sesión).
          </p>
        </div>

        <form onSubmit={handleCheckDuePayments} className="mt-4 space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label
                htmlFor="cron-secret-input"
                className="flex items-center gap-1.5 text-xs font-medium text-foreground-muted"
              >
                <KeyRound className="h-3.5 w-3.5 text-champagne" />
                X-Cron-Secret
              </label>
              <input
                id="cron-secret-input"
                type="password"
                autoComplete="off"
                value={cronSecret}
                onChange={(e) => handleCronSecretChange(e.target.value)}
                placeholder="Ingresa tu llave secreta de cron..."
                className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={checkingDue}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-primary/30 bg-surface-blush/70 px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground disabled:opacity-50"
            >
              <Send className="h-4 w-4" strokeWidth={1.75} />
              {checkingDue ? "Verificando..." : "Probar chequeo de pagos pendientes"}
            </button>
          </div>

          {dueError ? (
            <div className="flex items-start gap-2 rounded-xl border border-status-danger/25 bg-status-danger-bg px-3.5 py-2.5 text-xs text-status-danger">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{dueError}</span>
            </div>
          ) : null}
        </form>

        {dueResult ? (
          <div className="mt-5 rounded-xl border border-border bg-background p-4 text-sm">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 tabular-nums">
              <div>
                <p className="text-xs text-foreground-muted">Clientes vencidos / hoy</p>
                <p className="mt-0.5 font-semibold text-foreground">
                  {dueResult.clientes_vencidos}
                </p>
              </div>
              <div>
                <p className="text-xs text-foreground-muted">Notificaciones enviadas</p>
                <p className="mt-0.5 font-semibold text-primary">
                  {dueResult.notificaciones_enviadas}
                </p>
              </div>
              <div>
                <p className="text-xs text-foreground-muted">Omitidos (duplicado)</p>
                <p className="mt-0.5 font-semibold text-foreground">
                  {dueResult.omitidos_por_duplicado}
                </p>
              </div>
              <div>
                <p className="text-xs text-foreground-muted">Errores</p>
                <p
                  className={`mt-0.5 font-semibold ${
                    dueResult.errores > 0 ? "text-status-danger" : "text-status-ok"
                  }`}
                >
                  {dueResult.errores}
                </p>
              </div>
              <div>
                <p className="text-xs text-foreground-muted">Dispositivos activos</p>
                <p className="mt-0.5 font-semibold text-foreground">
                  {dueResult.suscripciones_activas}
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      {/* Backend Health Status */}
      <section className="rounded-2xl border border-border bg-surface p-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Server className="h-4 w-4 text-champagne" />
            <div>
              <p className="text-sm font-semibold text-foreground">
                Estado del servidor y base de datos
              </p>
              <p className="text-xs text-foreground-muted">
                {health
                  ? `${health.service} · Base de datos ${health.database}`
                  : healthError ?? "Verificando conexión..."}
              </p>
            </div>
          </div>

          {health ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-status-ok-bg px-3 py-1 text-xs font-medium text-status-ok">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Conectado
            </span>
          ) : null}
        </div>
      </section>
    </div>
  );
}
