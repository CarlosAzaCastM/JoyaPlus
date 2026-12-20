import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, History } from "lucide-react";
import { Sheet } from "../ui/Sheet";
import { api } from "../../lib/api";
import { formatDateTime, formatMoney, toNumber } from "../../lib/format";
import type { HistorialPrecioProducto, Producto } from "../../types/crm";

interface HistorialPreciosSheetProps {
  producto: Producto | null;
  onClose: () => void;
}

export function HistorialPreciosSheet({
  producto,
  onClose,
}: HistorialPreciosSheetProps) {
  const [items, setItems] = useState<HistorialPrecioProducto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!producto) return;
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getHistorialPrecios(producto.id)
      .then((data) => {
        if (active) setItems(data);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "No se pudo cargar la bitácora."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [producto]);

  return (
    <Sheet.Root open={Boolean(producto)} onClose={onClose} maxWidthClass="max-w-lg">
      <Sheet.Header
        title="Bitácora de precios"
        subtitle={
          producto
            ? `${producto.nombre} · Precio vigente ${formatMoney(producto.precio_actual)}`
            : undefined
        }
      />
      <Sheet.Body>
        {loading ? (
          <p className="py-10 text-center text-sm text-foreground-muted">
            Consultando historial...
          </p>
        ) : error ? (
          <p className="rounded-xl border border-status-danger/25 bg-status-danger-bg px-4 py-3 text-sm text-status-danger">
            {error}
          </p>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center py-10 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-surface-blush text-primary">
              <History className="h-5 w-5" strokeWidth={1.65} />
            </div>
            <p className="font-medium text-foreground">Sin cambios registrados</p>
            <p className="mt-1 max-w-xs text-sm text-foreground-muted">
              Esta pieza mantiene su precio original. Cada ajuste futuro quedará documentado aquí automáticamente.
            </p>
          </div>
        ) : (
          <ol className="divide-y divide-border">
            {items.map((item) => {
              const prev = toNumber(item.precio_anterior);
              const next = toNumber(item.precio_nuevo);
              const diff = next - prev;
              const isIncrease = diff >= 0;

              return (
                <li key={item.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-full ${
                          isIncrease
                            ? "bg-surface-champagne text-champagne-ink"
                            : "bg-status-ok-bg text-status-ok"
                        }`}
                      >
                        {isIncrease ? (
                          <ArrowUpRight className="h-4 w-4" />
                        ) : (
                          <ArrowDownRight className="h-4 w-4" />
                        )}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-foreground tabular-nums">
                          <span className="text-foreground-muted line-through">
                            {formatMoney(item.precio_anterior)}
                          </span>{" "}
                          <span className="mx-1 text-foreground-subtle">→</span>{" "}
                          <span>{formatMoney(item.precio_nuevo)}</span>
                        </p>
                        <p className="mt-0.5 text-xs text-foreground-subtle tabular-nums">
                          {formatDateTime(item.created_at)}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium tabular-nums ${
                        isIncrease
                          ? "bg-surface-champagne text-champagne-ink"
                          : "bg-status-ok-bg text-status-ok"
                      }`}
                    >
                      {isIncrease ? "+" : ""}
                      {formatMoney(diff)}
                    </span>
                  </div>

                  {item.motivo ? (
                    <p className="mt-2 ml-9.5 text-sm text-foreground-muted">
                      {item.motivo}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </Sheet.Body>
    </Sheet.Root>
  );
}
