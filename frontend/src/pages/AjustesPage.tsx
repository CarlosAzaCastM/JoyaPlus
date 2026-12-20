import { useEffect, useState } from "react";
import {
  Bell,
  BellOff,
  CheckCircle2,
  Send,
  Server,
  ShieldAlert,
} from "lucide-react";
import { api } from "../lib/api";
import { usePushNotifications } from "../hooks/usePushNotifications";
import { useToast } from "../components/ui/Toast";
import type { PushCheckDueResponse } from "../types/crm";

export default function AjustesPage() {
  const { notify } = useToast();
  const push = usePushNotifications();

  const [checkingDue, setCheckingDue] = useState(false);
  const [dueResult, setDueResult] = useState<PushCheckDueResponse | null>(null);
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

  async function handleTogglePush() {
    if (push.subscribed) {
      const ok = await push.disable();
      if (ok) notify("Notificaciones push desactivadas en este dispositivo.");
    } else {
      const ok = await push.enable();
      if (ok) notify("Notificaciones push activadas en este dispositivo.");
    }
  }

  async function handleCheckDuePayments() {
    setCheckingDue(true);
    try {
      const res = await api.checkDuePaymentsPush();
      setDueResult(res);
      notify(
        res.clientes_notificados > 0
          ? `Se enviaron ${res.clientes_notificados} recordatorio(s) push.`
          : "Verificación completada sin envíos nuevos."
      );
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : "No se pudo ejecutar la verificación de cobros.",
        "error"
      );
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
          Activa avisos Web Push en este dispositivo y dispara revisiones manuales de pagos vencidos o de hoy.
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

      {/* Manual Trigger for POST /api/push/check-due-payments */}
      <section className="rounded-2xl border border-border bg-surface p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <h2 className="font-editorial text-2xl font-semibold text-foreground">
              Revisar cobros vencidos y enviar avisos
            </h2>
            <p className="max-w-xl text-sm text-foreground-muted">
              Busca clientes activos con saldo mayor a cero cuya fecha de pago sea hoy o anterior y envía una notificación Push por única vez para esa fecha (con control antiduplicados).
            </p>
          </div>

          <button
            type="button"
            disabled={checkingDue}
            onClick={() => void handleCheckDuePayments()}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-primary/30 bg-surface-blush/70 px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground disabled:opacity-50"
          >
            <Send className="h-4 w-4" strokeWidth={1.75} />
            {checkingDue ? "Verificando..." : "Ejecutar verificación ahora"}
          </button>
        </div>

        {dueResult ? (
          <div className="mt-5 rounded-xl border border-border bg-background p-4 text-sm">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 tabular-nums">
              <div>
                <p className="text-xs text-foreground-muted">Cobros hoy/vencidos</p>
                <p className="mt-0.5 font-semibold text-foreground">
                  {dueResult.clientes_vencidos_o_hoy}
                </p>
              </div>
              <div>
                <p className="text-xs text-foreground-muted">Recordatorios enviados</p>
                <p className="mt-0.5 font-semibold text-primary">
                  {dueResult.clientes_notificados}
                </p>
              </div>
              <div>
                <p className="text-xs text-foreground-muted">Omitidos (ya enviados)</p>
                <p className="mt-0.5 font-semibold text-foreground">
                  {dueResult.omitidos_por_duplicado}
                </p>
              </div>
              <div>
                <p className="text-xs text-foreground-muted">Dispositivos activos</p>
                <p className="mt-0.5 font-semibold text-foreground">
                  {dueResult.suscripciones_activas}
                </p>
              </div>
            </div>

            {dueResult.detalle.length > 0 ? (
              <ul className="mt-3 space-y-1 border-t border-border pt-3 text-xs text-foreground-muted">
                {dueResult.detalle.map((line, idx) => (
                  <li key={`${idx}-${line}`}>• {line}</li>
                ))}
              </ul>
            ) : null}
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
