import { useCallback, useDeferredValue, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, MapPin, Plus, Search, Users } from "lucide-react";
import { api } from "../lib/api";
import { formatDate, formatMoney, formatPhoneDisplay } from "../lib/format";
import { describeSchedule } from "../lib/paymentSchedule";
import type { ClienteConSaldo, EstadoPagoCliente } from "../types/crm";
import {
  OverdueBadge,
  StatusBadge,
  WhatsappStatusPill,
} from "../components/ui/StatusBadge";
import { ClienteFormSheet } from "../components/clientes/ClienteFormSheet";

const FILTER_OPTIONS: Array<{ value: EstadoPagoCliente | ""; label: string }> = [
  { value: "", label: "Todos" },
  { value: "vencido", label: "Vencidos" },
  { value: "proximo", label: "Próximos" },
  { value: "al_corriente", label: "Al corriente" },
  { value: "liquidado", label: "Liquidados" },
];

export default function ClientesPage() {
  const [clientes, setClientes] = useState<ClienteConSaldo[]>([]);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [estado, setEstado] = useState<EstadoPagoCliente | "">("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const loadClientes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.listClientes({
        search: deferredSearch,
        estado,
      });
      setClientes(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo cargar la lista de clientes."
      );
    } finally {
      setLoading(false);
    }
  }, [deferredSearch, estado]);

  useEffect(() => {
    void loadClientes();
  }, [loadClientes]);

  return (
    <div className="space-y-6 animate-[jp-fade-in_0.22s_ease-out]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Clientes
          </h1>
          <p className="mt-1 text-sm text-foreground-muted">
            Consulta saldos, fechas de pago y registra compras o abonos por cliente.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setFormOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          <Plus className="h-4 w-4" strokeWidth={2} />
          Nuevo cliente
        </button>
      </div>

      {/* Search & Status Filters */}
      <div className="space-y-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-foreground-subtle"
            strokeWidth={1.7}
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre o lugar..."
            aria-label="Buscar clientes por nombre o lugar"
            className="w-full rounded-xl border border-border bg-surface py-2.5 pr-4 pl-10 text-sm text-foreground placeholder:text-foreground-subtle focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {FILTER_OPTIONS.map((opt) => {
            const active = estado === opt.value;
            return (
              <button
                key={opt.value || "all"}
                type="button"
                onClick={() => setEstado(opt.value)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-surface text-foreground-muted hover:border-border-strong hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-status-danger/25 bg-status-danger-bg px-4 py-3 text-sm text-status-danger">
          {error}
        </div>
      ) : null}

      {/* Client Ledger List */}
      <div className="overflow-hidden rounded-2xl border border-border bg-surface">
        {loading && clientes.length === 0 ? (
          <div className="p-10 text-center text-sm text-foreground-muted">
            Cargando cartera de clientes...
          </div>
        ) : clientes.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-surface-blush text-primary">
              <Users className="h-5 w-5" strokeWidth={1.65} />
            </div>
            <p className="font-medium text-foreground">No se encontraron clientes</p>
            <p className="mt-1 max-w-sm text-sm text-foreground-muted">
              {search || estado
                ? "Prueba ajustando el texto de búsqueda o cambiando el filtro de estado."
                : "Registra a tu primer cliente para comenzar a llevar su estado de cuenta y recordatorios."}
            </p>
            {!search && !estado ? (
              <button
                type="button"
                onClick={() => setFormOpen(true)}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
              >
                <Plus className="h-4 w-4" />
                Agregar primer cliente
              </button>
            ) : null}
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {clientes.map((c) => (
              <li key={c.id}>
                <Link
                  to={`/clientes/${c.id}`}
                  className="flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-background/70 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-base font-semibold text-foreground">
                        {c.nombre}
                      </span>
                      <StatusBadge estado={c.estado_pago} esHoy={c.es_pago_hoy} />
                      <OverdueBadge
                        count={c.pagos_atrasados}
                        fechas={c.fechas_atrasadas}
                      />
                      <WhatsappStatusPill sent={c.whatsapp_enviado_actual} />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-foreground-muted">
                      {c.lugar ? (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-foreground-subtle" />
                          {c.lugar}
                        </span>
                      ) : null}
                      <span className="tabular-nums">{formatPhoneDisplay(c.telefono)}</span>
                      <span>
                        {describeSchedule(c.frecuencia_pago, c.dia_pago_1, c.dia_pago_2)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <div className="text-left sm:text-right tabular-nums">
                      <p className="text-base font-semibold text-foreground">
                        {formatMoney(c.saldo_pendiente)}
                      </p>
                      <p className="text-xs text-foreground-subtle">
                        Próx. pago: {formatDate(c.proxima_fecha_pago)}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-foreground-subtle" />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ClienteFormSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={() => void loadClientes()}
      />
    </div>
  );
}
