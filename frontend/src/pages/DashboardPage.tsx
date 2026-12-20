import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarClock,
  ChevronRight,
  Gem,
  MessageCircle,
  Plus,
  RefreshCw,
} from "lucide-react";
import { api } from "../lib/api";
import { formatDate, formatMoney, toNumber } from "../lib/format";
import type { ClienteConSaldo, DashboardData } from "../types/crm";
import {
  OverdueBadge,
  StatusBadge,
  WhatsappStatusPill,
} from "../components/ui/StatusBadge";
import { ProductThumb } from "../components/ui/ProductThumb";
import { WhatsappModal } from "../components/whatsapp/WhatsappModal";
import { ClienteFormSheet } from "../components/clientes/ClienteFormSheet";

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [waCliente, setWaCliente] = useState<ClienteConSaldo | null>(null);
  const [newClienteOpen, setNewClienteOpen] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getDashboard();
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo cargar el resumen de JoyaPlus+."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const urgentesCount = data
    ? data.pagos_vencidos_count + data.pagos_hoy_count + data.pagos_proximos_count
    : 0;

  return (
    <div className="space-y-8 animate-[jp-fade-in_0.22s_ease-out]">
      {/* Page Title Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Panel de cobranza
          </h1>
          <p className="mt-1 text-sm text-foreground-muted">
            Estado actual de tu cartera, cobros cercanos y piezas más vendidas.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadDashboard()}
            disabled={loading}
            aria-label="Actualizar panel"
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm font-medium text-foreground-muted transition-colors hover:bg-surface-blush/50 hover:text-foreground disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} strokeWidth={1.65} />
            <span className="hidden sm:inline">Actualizar</span>
          </button>
          <button
            type="button"
            onClick={() => setNewClienteOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            Nuevo cliente
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl border border-status-danger/25 bg-status-danger-bg px-5 py-4 text-sm text-status-danger">
          <p className="font-medium">No fue posible conectar con el servidor.</p>
          <p className="mt-0.5 opacity-90">{error}</p>
        </div>
      ) : null}

      {/* Signature Focal Element: Editorial Balance Ledger */}
      <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--shadow-atelier)]">
        <div className="bg-surface-blush/55 px-6 py-6 sm:px-8 sm:py-8">
          <p className="text-sm font-medium text-foreground-muted">
            Total por cobrar en cartera activa
          </p>
          <p className="mt-2 font-editorial text-4xl font-semibold tracking-tight text-foreground tabular-nums sm:text-5xl">
            {loading && !data ? "—" : formatMoney(data?.total_por_cobrar)}
          </p>
          {data && data.clientes_con_atraso_count > 0 ? (
            <p className="mt-2 text-sm text-status-danger">
              {data.clientes_con_atraso_count}{" "}
              {data.clientes_con_atraso_count === 1
                ? "cliente presenta atraso"
                : "clientes presentan atraso"}{" "}
              ({data.total_pagos_atrasados}{" "}
              {data.total_pagos_atrasados === 1
                ? "pago atrasado"
                : "pagos atrasados"}
              )
              {data.pagos_hoy_count > 0
                ? ` y ${data.pagos_hoy_count} tienen cobro hoy.`
                : "."}
            </p>
          ) : data && data.pagos_hoy_count > 0 ? (
            <p className="mt-2 text-sm text-primary">
              Tienes {data.pagos_hoy_count}{" "}
              {data.pagos_hoy_count === 1 ? "cobro programado" : "cobros programados"} para hoy.
            </p>
          ) : (
            <p className="mt-2 text-sm text-foreground-muted">
              Cartera al día. Revisa los abonos próximos en la lista inferior.
            </p>
          )}
        </div>

        {/* Hairline-separated quiet KPIs */}
        <div className="grid grid-cols-1 divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="px-6 py-4 sm:px-7">
            <p className="text-xs font-medium text-foreground-muted">Cobrado este mes</p>
            <p className="mt-1 text-xl font-semibold text-status-ok tabular-nums">
              {loading && !data ? "—" : formatMoney(data?.total_cobrado_mes)}
            </p>
          </div>

          <div className="px-6 py-4 sm:px-7">
            <p className="text-xs font-medium text-foreground-muted">
              Pagos próximos y vencidos
            </p>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="text-xl font-semibold text-foreground tabular-nums">
                {loading && !data ? "—" : urgentesCount}
              </span>
              {data ? (
                <span className="text-xs text-foreground-subtle tabular-nums">
                  {data.clientes_con_atraso_count} con atraso, {data.pagos_hoy_count} hoy,{" "}
                  {data.pagos_proximos_count} próximos
                </span>
              ) : null}
            </div>
          </div>

          <div className="px-6 py-4 sm:px-7">
            <p className="text-xs font-medium text-foreground-muted">Clientes activos</p>
            <p className="mt-1 text-xl font-semibold text-foreground tabular-nums">
              {loading && !data ? "—" : data?.clientes_activos ?? 0}
            </p>
          </div>
        </div>
      </section>

      {/* Main Content Split: Due Payments + Top Products */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Priority Cobranza */}
        <section className="lg:col-span-7">
          <div className="mb-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-5 w-5 text-primary" strokeWidth={1.65} />
              <h2 className="font-editorial text-2xl font-semibold text-foreground">
                Cobros de hoy, próximos y vencidos
              </h2>
            </div>
            <Link
              to="/clientes"
              className="text-xs font-semibold text-primary hover:text-primary-hover"
            >
              Ver cartera completa
            </Link>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border bg-surface">
            {loading && !data ? (
              <div className="p-8 text-center text-sm text-foreground-muted">
                Cargando agenda de cobros...
              </div>
            ) : !data || data.clientes_por_cobrar.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="font-medium text-foreground">
                  Sin cobros pendientes en los próximos 7 días
                </p>
                <p className="mt-1 text-sm text-foreground-muted">
                  Cuando registres clientes con compras y fechas de abono, aparecerán aquí para seguimiento rápido.
                </p>
                <Link
                  to="/clientes"
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-surface-blush/50"
                >
                  Ir a clientes
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {data.clientes_por_cobrar.map((cliente) => (
                  <li
                    key={cliente.id}
                    className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-background/60 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/clientes/${cliente.id}`}
                          className="truncate text-base font-semibold text-foreground hover:text-primary"
                        >
                          {cliente.nombre}
                        </Link>
                        {cliente.pagos_atrasados > 0 ? (
                          <OverdueBadge
                            count={cliente.pagos_atrasados}
                            fechas={cliente.fechas_atrasadas}
                          />
                        ) : (
                          <StatusBadge
                            estado={cliente.estado_pago}
                            esHoy={cliente.es_pago_hoy}
                          />
                        )}
                        <WhatsappStatusPill sent={cliente.whatsapp_enviado_actual} />
                      </div>
                      <p className="text-xs text-foreground-muted tabular-nums">
                        Fecha de pago: {formatDate(cliente.proxima_fecha_pago)}
                        {cliente.lugar ? ` — ${cliente.lugar}` : ""}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
                        <span className="font-semibold text-foreground">
                          Saldo: {formatMoney(cliente.saldo_pendiente)}
                        </span>
                        {toNumber(cliente.monto_abono_pactado) > 0 ? (
                          <span className="text-champagne-ink">
                            Abono pactado: {formatMoney(cliente.monto_abono_pactado)}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setWaCliente(cliente)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-whatsapp/25 bg-whatsapp-bg px-3 py-2 text-xs font-semibold text-whatsapp transition-colors hover:bg-whatsapp hover:text-white"
                      >
                        <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.9} />
                        WhatsApp
                      </button>
                      <Link
                        to={`/clientes/${cliente.id}`}
                        aria-label={`Abrir detalle de ${cliente.nombre}`}
                        className="inline-flex items-center justify-center rounded-xl border border-border p-2 text-foreground-muted transition-colors hover:bg-surface-blush hover:text-foreground"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Top Sold Products */}
        <section className="lg:col-span-5">
          <div className="mb-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Gem className="h-5 w-5 text-champagne" strokeWidth={1.65} />
              <h2 className="font-editorial text-2xl font-semibold text-foreground">
                Piezas más vendidas
              </h2>
            </div>
            <Link
              to="/catalogo"
              className="text-xs font-semibold text-primary hover:text-primary-hover"
            >
              Ver catálogo
            </Link>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border bg-surface">
            {loading && !data ? (
              <div className="p-8 text-center text-sm text-foreground-muted">
                Cargando ventas...
              </div>
            ) : !data || data.productos_mas_vendidos.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="font-medium text-foreground">Aún no hay ventas registradas</p>
                <p className="mt-1 text-sm text-foreground-muted">
                  Las piezas que registres en las compras de tus clientes aparecerán aquí ordenadas por demanda.
                </p>
                <Link
                  to="/catalogo"
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-surface-blush/50"
                >
                  Explorar catálogo
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {data.productos_mas_vendidos.map((prod) => (
                  <li
                    key={prod.producto_id}
                    className="flex items-center gap-3.5 px-5 py-3.5"
                  >
                    <ProductThumb
                      src={prod.imagen_url}
                      alt={prod.nombre}
                      className="h-12 w-12"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {prod.nombre}
                      </p>
                      <p className="mt-0.5 text-xs text-foreground-muted tabular-nums">
                        {prod.unidades_vendidas}{" "}
                        {prod.unidades_vendidas === 1 ? "pieza" : "piezas"} vendidas
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="text-sm font-semibold text-foreground">
                        {formatMoney(prod.total_vendido)}
                      </p>
                      <p className="text-[11px] text-foreground-subtle">
                        Hoy {formatMoney(prod.precio_actual)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {waCliente ? (
        <WhatsappModal
          open={Boolean(waCliente)}
          onClose={() => setWaCliente(null)}
          clienteId={waCliente.id}
          input={{
            nombre: waCliente.nombre,
            telefono: waCliente.telefono,
            saldoPendiente: waCliente.saldo_pendiente,
            montoAbonoPactado: waCliente.monto_abono_pactado,
            proximaFechaPago: waCliente.proxima_fecha_pago,
            pagosAtrasados: waCliente.pagos_atrasados,
          }}
          onSent={() => void loadDashboard()}
        />
      ) : null}

      <ClienteFormSheet
        open={newClienteOpen}
        onClose={() => setNewClienteOpen(false)}
        onSaved={() => void loadDashboard()}
      />
    </div>
  );
}
