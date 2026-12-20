import { useCallback, useDeferredValue, useEffect, useState } from "react";
import { Archive, Gem, History, Pencil, Plus, Search } from "lucide-react";
import { api } from "../lib/api";
import { formatMoney } from "../lib/format";
import type { Producto } from "../types/crm";
import { ProductThumb } from "../components/ui/ProductThumb";
import { useToast } from "../components/ui/Toast";
import { ProductoFormSheet } from "../components/productos/ProductoFormSheet";
import { HistorialPreciosSheet } from "../components/productos/HistorialPreciosSheet";

export default function CatalogoPage() {
  const { notify } = useToast();
  const [productos, setProductos] = useState<Producto[]>([]);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingProducto, setEditingProducto] = useState<Producto | null>(null);
  const [historyProducto, setHistoryProducto] = useState<Producto | null>(null);

  const loadProductos = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.listProductos(deferredSearch);
      setProductos(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo cargar el catálogo."
      );
    } finally {
      setLoading(false);
    }
  }, [deferredSearch]);

  useEffect(() => {
    void loadProductos();
  }, [loadProductos]);

  function openNew() {
    setEditingProducto(null);
    setFormOpen(true);
  }

  function openEdit(producto: Producto) {
    setEditingProducto(producto);
    setFormOpen(true);
  }

  async function handleArchive(producto: Producto) {
    const confirmed = window.confirm(
      `¿Archivar "${producto.nombre}"? Las compras anteriores mantendrán el precio histórico sin cambios.`
    );
    if (!confirmed) return;
    try {
      await api.deleteProducto(producto.id);
      notify("Pieza archivada del catálogo activo.");
      await loadProductos();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "No se pudo archivar la pieza.",
        "error"
      );
    }
  }

  return (
    <div className="space-y-6 animate-[jp-fade-in_0.22s_ease-out]">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Catálogo de joyas
          </h1>
          <p className="mt-1 text-sm text-foreground-muted">
            Administra tus piezas, actualiza precios con bitácora automática y controla stock opcional.
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          <Plus className="h-4 w-4" strokeWidth={2} />
          Nueva pieza
        </button>
      </div>

      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-foreground-subtle"
          strokeWidth={1.7}
        />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar pieza por nombre o descripción..."
          aria-label="Buscar joyas en el catálogo"
          className="w-full rounded-xl border border-border bg-surface py-2.5 pr-4 pl-10 text-sm text-foreground placeholder:text-foreground-subtle focus:border-primary focus:outline-none"
        />
      </div>

      {error ? (
        <div className="rounded-xl border border-status-danger/25 bg-status-danger-bg px-4 py-3 text-sm text-status-danger">
          {error}
        </div>
      ) : null}

      {loading && productos.length === 0 ? (
        <div className="rounded-2xl border border-border bg-surface p-10 text-center text-sm text-foreground-muted">
          Cargando catálogo...
        </div>
      ) : productos.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-border bg-surface px-6 py-12 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-surface-blush text-primary">
            <Gem className="h-5 w-5" strokeWidth={1.65} />
          </div>
          <p className="font-medium text-foreground">Tu catálogo está vacío</p>
          <p className="mt-1 max-w-sm text-sm text-foreground-muted">
            {search
              ? "Ninguna pieza coincide con tu búsqueda."
              : "Agrega tus primeras piezas de joyería para asignarlas rápidamente a las compras de tus clientes."}
          </p>
          {!search ? (
            <button
              type="button"
              onClick={openNew}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
            >
              <Plus className="h-4 w-4" />
              Agregar primera pieza
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {productos.map((prod) => (
            <article
              key={prod.id}
              className="flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--shadow-atelier)]"
            >
              <div className="relative aspect-[4/3] w-full bg-surface-blush/40">
                <ProductThumb
                  src={prod.imagen_url}
                  alt={prod.nombre}
                  className="h-full w-full rounded-none border-0"
                />
                <span className="absolute top-3 right-3 rounded-full border border-border bg-surface/92 px-2.5 py-0.5 text-[11px] font-medium text-foreground-muted backdrop-blur-sm tabular-nums">
                  {prod.stock !== null ? `Stock: ${prod.stock}` : "Bajo pedido"}
                </span>
              </div>

              <div className="flex flex-1 flex-col p-4">
                <h2 className="font-editorial text-xl font-semibold text-foreground leading-snug">
                  {prod.nombre}
                </h2>
                {prod.descripcion ? (
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-foreground-muted">
                    {prod.descripcion}
                  </p>
                ) : null}

                <div className="mt-auto pt-4">
                  <p className="text-lg font-semibold text-primary tabular-nums">
                    {formatMoney(prod.precio_actual)}
                  </p>

                  <div className="mt-3 flex items-center gap-2 border-t border-border pt-3">
                    <button
                      type="button"
                      onClick={() => openEdit(prod)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-surface-blush/60"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar / Precio
                    </button>
                    <button
                      type="button"
                      onClick={() => setHistoryProducto(prod)}
                      aria-label={`Ver bitácora de precios de ${prod.nombre}`}
                      title="Bitácora de precios"
                      className="inline-flex items-center justify-center rounded-xl border border-border bg-background p-2 text-champagne-ink transition-colors hover:bg-surface-champagne"
                    >
                      <History className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleArchive(prod)}
                      aria-label={`Archivar ${prod.nombre}`}
                      title="Archivar pieza"
                      className="inline-flex items-center justify-center rounded-xl border border-border bg-background p-2 text-foreground-subtle transition-colors hover:border-status-danger/30 hover:text-status-danger"
                    >
                      <Archive className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <ProductoFormSheet
        open={formOpen}
        onClose={() => setFormOpen(false)}
        producto={editingProducto}
        onSaved={() => void loadProductos()}
      />

      <HistorialPreciosSheet
        producto={historyProducto}
        onClose={() => setHistoryProducto(null)}
      />
    </div>
  );
}
