import { useEffect, useState, type FormEvent } from "react";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/Toast";
import { api } from "../../lib/api";
import { formatMoney, toNumber } from "../../lib/format";
import type { Producto } from "../../types/crm";

interface ProductoFormSheetProps {
  open: boolean;
  onClose: () => void;
  producto?: Producto | null;
  onSaved: () => void;
}

export function ProductoFormSheet({
  open,
  onClose,
  producto,
  onSaved,
}: ProductoFormSheetProps) {
  const { notify } = useToast();
  const isEditing = Boolean(producto);

  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [precio, setPrecio] = useState("");
  const [imagenUrl, setImagenUrl] = useState("");
  const [stock, setStock] = useState("");
  const [motivoPrecio, setMotivoPrecio] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setMotivoPrecio("");
    if (producto) {
      setNombre(producto.nombre);
      setDescripcion(producto.descripcion ?? "");
      setPrecio(producto.precio_actual);
      setImagenUrl(producto.imagen_url ?? "");
      setStock(producto.stock !== null ? String(producto.stock) : "");
    } else {
      setNombre("");
      setDescripcion("");
      setPrecio("");
      setImagenUrl("");
      setStock("");
    }
  }, [open, producto]);

  const priceChanged =
    Boolean(producto) &&
    precio.trim() !== "" &&
    Math.abs(toNumber(precio) - toNumber(producto?.precio_actual)) > 0.001;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        nombre: nombre.trim(),
        descripcion: descripcion.trim() || null,
        precio_actual: Number(precio),
        imagen_url: imagenUrl.trim() || null,
        stock: stock.trim() === "" ? null : Number(stock),
        ...(priceChanged && motivoPrecio.trim()
          ? { motivo_cambio_precio: motivoPrecio.trim() }
          : {}),
      };

      if (producto) {
        await api.updateProducto(producto.id, payload);
        notify(
          priceChanged
            ? "Pieza actualizada y cambio de precio guardado en bitácora."
            : "Pieza actualizada."
        );
      } else {
        await api.createProducto(payload);
        notify("Pieza agregada al catálogo.");
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo guardar la pieza."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet.Root open={open} onClose={onClose} maxWidthClass="max-w-lg">
      <Sheet.Header
        title={isEditing ? "Editar pieza" : "Nueva pieza de joyería"}
        subtitle={
          isEditing
            ? "Si modificas el precio, se registrará automáticamente en la bitácora."
            : "Agrega una joya al catálogo con precio vigente y foto opcional."
        }
      />
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <Sheet.Body>
          <div className="space-y-4">
            {error ? (
              <div className="rounded-xl border border-status-danger/25 bg-status-danger-bg px-3.5 py-2.5 text-sm text-status-danger">
                {error}
              </div>
            ) : null}

            <div>
              <label htmlFor="prod-nombre" className="block text-xs font-medium text-foreground-muted">
                Nombre de la pieza *
              </label>
              <input
                id="prod-nombre"
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej. Collar Eslabón Oro Rosa 14k"
                className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prod-precio" className="block text-xs font-medium text-foreground-muted">
                  Precio actual (MXN) *
                </label>
                <div className="relative mt-1.5">
                  <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm text-foreground-subtle">
                    $
                  </span>
                  <input
                    id="prod-precio"
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={precio}
                    onChange={(e) => setPrecio(e.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-xl border border-border bg-background py-2.5 pr-3.5 pl-8 text-sm text-foreground tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="prod-stock" className="block text-xs font-medium text-foreground-muted">
                  Stock disponible (opcional)
                </label>
                <input
                  id="prod-stock"
                  type="number"
                  min="0"
                  step="1"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  placeholder="Sin límite"
                  className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground tabular-nums focus:border-primary focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-foreground-subtle">
                  Déjalo vacío para vender bajo pedido sin restricción.
                </p>
              </div>
            </div>

            {priceChanged && producto ? (
              <div className="rounded-xl border border-champagne/40 bg-surface-champagne/70 p-3.5 space-y-2.5 animate-[jp-fade-in_0.18s_ease-out]">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-champagne-ink">
                    Cambio de precio detectado
                  </span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {formatMoney(producto.precio_actual)} → {formatMoney(precio)}
                  </span>
                </div>
                <div>
                  <label htmlFor="prod-motivo" className="block text-xs text-foreground-muted">
                    Motivo del ajuste (opcional, se guarda en bitácora)
                  </label>
                  <input
                    id="prod-motivo"
                    type="text"
                    value={motivoPrecio}
                    onChange={(e) => setMotivoPrecio(e.target.value)}
                    placeholder="Ej. Ajuste por costo de oro / promoción de temporada"
                    className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
            ) : null}

            <div>
              <label htmlFor="prod-img" className="block text-xs font-medium text-foreground-muted">
                URL de imagen externa (opcional)
              </label>
              <input
                id="prod-img"
                type="url"
                value={imagenUrl}
                onChange={(e) => setImagenUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="prod-desc" className="block text-xs font-medium text-foreground-muted">
                Descripción
              </label>
              <textarea
                id="prod-desc"
                rows={3}
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                placeholder="Materiales, quilataje, medida o detalles de la pieza..."
                className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
              />
            </div>
          </div>
        </Sheet.Body>

        <Sheet.Footer>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-foreground-muted hover:bg-surface-subtle hover:text-foreground"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-50"
          >
            {saving
              ? "Guardando..."
              : isEditing
                ? "Guardar cambios"
                : "Agregar pieza"}
          </button>
        </Sheet.Footer>
      </form>
    </Sheet.Root>
  );
}
