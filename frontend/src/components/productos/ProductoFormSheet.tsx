import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from "react";
import { ImagePlus, Link2, Loader2, Trash2, Upload } from "lucide-react";
import { Sheet } from "../ui/Sheet";
import { ProductThumb } from "../ui/ProductThumb";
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

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function ProductoFormSheet({
  open,
  onClose,
  producto,
  onSaved,
}: ProductoFormSheetProps) {
  const { notify } = useToast();
  const isEditing = Boolean(producto);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [nombre, setNombre] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [precio, setPrecio] = useState("");
  const [imagenMode, setImagenMode] = useState<"upload" | "url">("upload");
  const [imagenUrl, setImagenUrl] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const [stock, setStock] = useState("");
  const [motivoPrecio, setMotivoPrecio] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setUploadError(null);
    setMotivoPrecio("");
    if (producto) {
      setNombre(producto.nombre);
      setDescripcion(producto.descripcion ?? "");
      setPrecio(producto.precio_actual);
      const existingUrl = producto.imagen_url ?? "";
      setImagenUrl(existingUrl);
      setImagenMode(
        existingUrl && !existingUrl.startsWith("/api/media/") ? "url" : "upload"
      );
      setStock(producto.stock !== null ? String(producto.stock) : "");
    } else {
      setNombre("");
      setDescripcion("");
      setPrecio("");
      setImagenUrl("");
      setImagenMode("upload");
      setStock("");
    }
  }, [open, producto]);

  const priceChanged =
    Boolean(producto) &&
    precio.trim() !== "" &&
    Math.abs(toNumber(precio) - toNumber(producto?.precio_actual)) > 0.001;

  async function processFile(file: File | undefined) {
    if (!file) return;
    setUploadError(null);

    if (!ALLOWED_TYPES.has(file.type)) {
      setUploadError("Formato no compatible. Selecciona una imagen JPG, PNG o WebP.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setUploadError("La imagen supera el máximo de 5 MB.");
      return;
    }

    setUploadingImage(true);
    try {
      const res = await api.uploadProductoImagen(file);
      setImagenUrl(res.imagen_url);
      notify("Imagen subida correctamente.");
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "No se pudo subir la imagen."
      );
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragOver(false);
    const file = event.dataTransfer.files?.[0];
    void processFile(file);
  }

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

            {/* Dual Image Selector: Upload to Railway S3 Bucket OR Paste External URL */}
            <div className="space-y-3 rounded-xl border border-border bg-surface-blush/30 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-foreground-muted">
                  Imagen de la pieza (opcional)
                </span>
                <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setImagenMode("upload");
                      setUploadError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      imagenMode === "upload"
                        ? "bg-surface text-primary shadow-xs"
                        : "text-foreground-muted hover:text-foreground"
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Subir imagen
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setImagenMode("url");
                      setUploadError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      imagenMode === "url"
                        ? "bg-surface text-primary shadow-xs"
                        : "text-foreground-muted hover:text-foreground"
                    }`}
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    Pegar URL
                  </button>
                </div>
              </div>

              {imagenMode === "upload" ? (
                <div className="space-y-2.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void processFile(e.target.files?.[0])}
                    className="hidden"
                  />

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOver(true);
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={handleDrop}
                    onClick={() => {
                      if (!uploadingImage) fileInputRef.current?.click();
                    }}
                    className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-5 text-center transition-colors ${
                      dragOver
                        ? "border-primary bg-primary-soft/50"
                        : "border-border-strong bg-surface hover:border-primary/60"
                    }`}
                  >
                    {uploadingImage ? (
                      <div className="flex items-center gap-2 text-xs font-medium text-primary">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Subiendo imagen...
                      </div>
                    ) : (
                      <>
                        <ImagePlus className="h-5 w-5 text-primary" strokeWidth={1.65} />
                        <p className="mt-1.5 text-xs font-medium text-foreground">
                          Toca para elegir de galería/cámara o arrastra aquí
                        </p>
                        <p className="mt-0.5 text-[11px] text-foreground-subtle">
                          JPG, PNG o WebP · Máximo 5 MB
                        </p>
                      </>
                    )}
                  </div>

                  {uploadError ? (
                    <p className="text-xs text-status-danger">{uploadError}</p>
                  ) : null}
                </div>
              ) : (
                <div>
                  <input
                    id="prod-img"
                    type="url"
                    value={imagenUrl}
                    onChange={(e) => setImagenUrl(e.target.value)}
                    placeholder="https://ejemplo.com/foto-joya.jpg"
                    className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
                  />
                </div>
              )}

              {imagenUrl.trim() ? (
                <div className="flex items-center gap-3 rounded-xl border border-border bg-surface p-2.5">
                  <ProductThumb
                    src={imagenUrl}
                    alt={nombre || "Vista previa"}
                    className="h-16 w-16"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-foreground">
                      Vista previa lista
                    </p>
                    <p className="truncate text-[11px] text-foreground-subtle">
                      {imagenUrl.startsWith("/api/media/")
                        ? "Almacenada en JoyaPlus+ Bucket"
                        : imagenUrl}
                    </p>
                    <div className="mt-1.5 flex items-center gap-3">
                      {imagenMode === "upload" ? (
                        <button
                          type="button"
                          disabled={uploadingImage}
                          onClick={() => fileInputRef.current?.click()}
                          className="text-xs font-medium text-primary hover:underline"
                        >
                          Cambiar foto
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setImagenUrl("")}
                        className="inline-flex items-center gap-1 text-xs font-medium text-status-danger hover:underline"
                      >
                        <Trash2 className="h-3 w-3" />
                        Quitar
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}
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
            disabled={saving || uploadingImage}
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
