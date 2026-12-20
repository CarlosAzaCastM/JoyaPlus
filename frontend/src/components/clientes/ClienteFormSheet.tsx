import { useEffect, useState, type FormEvent } from "react";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/Toast";
import { api } from "../../lib/api";
import { todayIsoDate } from "../../lib/format";
import type { Cliente, FrecuenciaPago } from "../../types/crm";

interface ClienteFormSheetProps {
  open: boolean;
  onClose: () => void;
  cliente?: Cliente | null;
  onSaved: () => void;
}

export function ClienteFormSheet({
  open,
  onClose,
  cliente,
  onSaved,
}: ClienteFormSheetProps) {
  const { notify } = useToast();
  const isEditing = Boolean(cliente);

  const [nombre, setNombre] = useState("");
  const [lugar, setLugar] = useState("");
  const [telefono, setTelefono] = useState("");
  const [frecuencia, setFrecuencia] = useState<FrecuenciaPago>("quincenal");
  const [proximaFecha, setProximaFecha] = useState(todayIsoDate());
  const [montoAbono, setMontoAbono] = useState("");
  const [notas, setNotas] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (cliente) {
      setNombre(cliente.nombre);
      setLugar(cliente.lugar ?? "");
      setTelefono(cliente.telefono);
      setFrecuencia(cliente.frecuencia_pago);
      setProximaFecha(cliente.proxima_fecha_pago);
      setMontoAbono(cliente.monto_abono_pactado ?? "");
      setNotas(cliente.notas ?? "");
    } else {
      setNombre("");
      setLugar("");
      setTelefono("");
      setFrecuencia("quincenal");
      setProximaFecha(todayIsoDate());
      setMontoAbono("");
      setNotas("");
    }
  }, [open, cliente]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        nombre: nombre.trim(),
        lugar: lugar.trim() || null,
        telefono: telefono.trim(),
        frecuencia_pago: frecuencia,
        proxima_fecha_pago: proximaFecha,
        monto_abono_pactado: montoAbono.trim() ? Number(montoAbono) : null,
        notas: notas.trim() || null,
      };

      if (cliente) {
        await api.updateCliente(cliente.id, payload);
        notify("Datos del cliente actualizados.");
      } else {
        await api.createCliente(payload);
        notify("Cliente registrado en tu cartera.");
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo guardar el cliente."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet.Root open={open} onClose={onClose} maxWidthClass="max-w-lg">
      <Sheet.Header
        title={isEditing ? "Editar cliente" : "Nuevo cliente"}
        subtitle={
          isEditing
            ? "Actualiza los datos de contacto o calendario de cobro."
            : "Registra un nuevo contacto para controlar sus compras y abonos."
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
              <label htmlFor="cli-nombre" className="block text-xs font-medium text-foreground-muted">
                Nombre completo *
              </label>
              <input
                id="cli-nombre"
                type="text"
                required
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej. Sofía Hernández"
                className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cli-telefono" className="block text-xs font-medium text-foreground-muted">
                  Teléfono (WhatsApp) *
                </label>
                <input
                  id="cli-telefono"
                  type="tel"
                  required
                  value={telefono}
                  onChange={(e) => setTelefono(e.target.value)}
                  placeholder="449 123 4567"
                  className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground tabular-nums focus:border-primary focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-foreground-subtle">
                  Si escribes 10 dígitos se guardará con prefijo 52 automáticamente.
                </p>
              </div>

              <div>
                <label htmlFor="cli-lugar" className="block text-xs font-medium text-foreground-muted">
                  Lugar o referencia
                </label>
                <input
                  id="cli-lugar"
                  type="text"
                  value={lugar}
                  onChange={(e) => setLugar(e.target.value)}
                  placeholder="Ej. Aguascalientes Centro"
                  className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cli-frecuencia" className="block text-xs font-medium text-foreground-muted">
                  Frecuencia de pago *
                </label>
                <select
                  id="cli-frecuencia"
                  value={frecuencia}
                  onChange={(e) => setFrecuencia(e.target.value as FrecuenciaPago)}
                  className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="quincenal">Quincenal (+15 días)</option>
                  <option value="mensual">Mensual (+1 mes)</option>
                </select>
              </div>

              <div>
                <label htmlFor="cli-fecha" className="block text-xs font-medium text-foreground-muted">
                  Próxima fecha de pago *
                </label>
                <input
                  id="cli-fecha"
                  type="date"
                  required
                  value={proximaFecha}
                  onChange={(e) => setProximaFecha(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground tabular-nums focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cli-abono" className="block text-xs font-medium text-foreground-muted">
                Monto de abono pactado (opcional)
              </label>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm text-foreground-subtle">
                  $
                </span>
                <input
                  id="cli-abono"
                  type="number"
                  min="0"
                  step="0.01"
                  value={montoAbono}
                  onChange={(e) => setMontoAbono(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-xl border border-border bg-background py-2.5 pr-3.5 pl-8 text-sm text-foreground tabular-nums focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cli-notas" className="block text-xs font-medium text-foreground-muted">
                Notas
              </label>
              <textarea
                id="cli-notas"
                rows={3}
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                placeholder="Preferencias de entrega, horario de contacto o comentarios..."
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
                : "Guardar cliente"}
          </button>
        </Sheet.Footer>
      </form>
    </Sheet.Root>
  );
}
