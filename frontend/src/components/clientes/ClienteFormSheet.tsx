import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Calendar } from "lucide-react";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/Toast";
import { api } from "../../lib/api";
import { formatDate, todayIsoDate } from "../../lib/format";
import { siguienteFechaPago } from "../../lib/paymentSchedule";
import type { Cliente, FrecuenciaPago } from "../../types/crm";

interface ClienteFormSheetProps {
  open: boolean;
  onClose: () => void;
  cliente?: Cliente | null;
  onSaved: () => void;
}

const DAY_OPTIONS = Array.from({ length: 31 }, (_, idx) => idx + 1);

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
  const [quincenalModo, setQuincenalModo] = useState<"estandar" | "custom">("estandar");
  const [diaPago1, setDiaPago1] = useState(1);
  const [diaPago2, setDiaPago2] = useState(16);
  const [fechaModo, setFechaModo] = useState<"siguiente_corte" | "manual">("siguiente_corte");
  const [proximaFechaManual, setProximaFechaManual] = useState(todayIsoDate());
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
      const d1 = cliente.dia_pago_1 ?? 1;
      const d2 = cliente.dia_pago_2 ?? 16;
      const isCustom =
        cliente.frecuencia_pago === "quincenal" && !(d1 === 1 && d2 === 16);
      setQuincenalModo(isCustom ? "custom" : "estandar");
      setDiaPago1(d1);
      setDiaPago2(d2);
      setFechaModo("manual");
      setProximaFechaManual(cliente.proxima_fecha_pago);
      setMontoAbono(cliente.monto_abono_pactado ?? "");
      setNotas(cliente.notas ?? "");
    } else {
      setNombre("");
      setLugar("");
      setTelefono("");
      setFrecuencia("quincenal");
      setQuincenalModo("estandar");
      setDiaPago1(1);
      setDiaPago2(16);
      setFechaModo("siguiente_corte");
      setProximaFechaManual(todayIsoDate());
      setMontoAbono("");
      setNotas("");
    }
  }, [open, cliente]);

  const effectiveDia1 =
    frecuencia === "quincenal" ? (quincenalModo === "estandar" ? 1 : diaPago1) : null;
  const effectiveDia2 =
    frecuencia === "quincenal" ? (quincenalModo === "estandar" ? 16 : diaPago2) : null;

  const daysInvalid =
    frecuencia === "quincenal" && quincenalModo === "custom" && diaPago1 === diaPago2;

  const calculatedNextDate = useMemo(() => {
    if (daysInvalid) return proximaFechaManual;
    return siguienteFechaPago(todayIsoDate(), frecuencia, effectiveDia1, effectiveDia2);
  }, [daysInvalid, proximaFechaManual, frecuencia, effectiveDia1, effectiveDia2]);

  const resolvedProximaFecha =
    fechaModo === "siguiente_corte" ? calculatedNextDate : proximaFechaManual;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (daysInvalid) {
      setError("Los dos días de pago quincenal deben ser distintos.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const payload = {
        nombre: nombre.trim(),
        lugar: lugar.trim() || null,
        telefono: telefono.trim(),
        frecuencia_pago: frecuencia,
        dia_pago_1: effectiveDia1,
        dia_pago_2: effectiveDia2,
        proxima_fecha_pago: resolvedProximaFecha,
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

            {/* Payment Frequency & Biweekly Days Selector */}
            <div className="space-y-3 rounded-xl border border-border bg-surface-blush/35 p-3.5">
              <div>
                <label htmlFor="cli-frecuencia" className="block text-xs font-medium text-foreground-muted">
                  Frecuencia de pago *
                </label>
                <select
                  id="cli-frecuencia"
                  value={frecuencia}
                  onChange={(e) => setFrecuencia(e.target.value as FrecuenciaPago)}
                  className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="quincenal">Quincenal (días fijos del mes)</option>
                  <option value="mensual">Mensual (mismo día cada mes)</option>
                </select>
              </div>

              {frecuencia === "quincenal" ? (
                <div className="space-y-2.5">
                  <p className="text-xs font-medium text-foreground-muted">
                    Días de corte quincenal
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => {
                        setQuincenalModo("estandar");
                        setDiaPago1(1);
                        setDiaPago2(16);
                      }}
                      className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                        quincenalModo === "estandar"
                          ? "border-primary bg-surface text-primary"
                          : "border-border bg-background/70 text-foreground-muted hover:text-foreground"
                      }`}
                    >
                      Días 1 y 16 (por defecto)
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuincenalModo("custom")}
                      className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                        quincenalModo === "custom"
                          ? "border-primary bg-surface text-primary"
                          : "border-border bg-background/70 text-foreground-muted hover:text-foreground"
                      }`}
                    >
                      Personalizado (2 días del mes)
                    </button>
                  </div>

                  {quincenalModo === "custom" ? (
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <label htmlFor="cli-dia1" className="block text-[11px] font-medium text-foreground-muted">
                          Primer día del mes
                        </label>
                        <select
                          id="cli-dia1"
                          value={diaPago1}
                          onChange={(e) => setDiaPago1(Number(e.target.value))}
                          className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground tabular-nums focus:border-primary focus:outline-none"
                        >
                          {DAY_OPTIONS.map((d) => (
                            <option key={d} value={d}>
                              Día {d}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="cli-dia2" className="block text-[11px] font-medium text-foreground-muted">
                          Segundo día del mes
                        </label>
                        <select
                          id="cli-dia2"
                          value={diaPago2}
                          onChange={(e) => setDiaPago2(Number(e.target.value))}
                          className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-foreground tabular-nums focus:border-primary focus:outline-none"
                        >
                          {DAY_OPTIONS.map((d) => (
                            <option key={d} value={d}>
                              Día {d}
                            </option>
                          ))}
                        </select>
                      </div>
                      {daysInvalid ? (
                        <p className="col-span-2 text-xs text-status-danger">
                          Selecciona dos días distintos del mes.
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* First/Next Payment Date Mode */}
              <div className="space-y-2 border-t border-border/80 pt-3">
                <p className="text-xs font-medium text-foreground-muted">
                  Próxima fecha de pago
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setFechaModo("siguiente_corte")}
                    className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                      fechaModo === "siguiente_corte"
                        ? "border-primary bg-surface text-primary"
                        : "border-border bg-background/70 text-foreground-muted hover:text-foreground"
                    }`}
                  >
                    Siguiente quincena / corte
                  </button>
                  <button
                    type="button"
                    onClick={() => setFechaModo("manual")}
                    className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                      fechaModo === "manual"
                        ? "border-primary bg-surface text-primary"
                        : "border-border bg-background/70 text-foreground-muted hover:text-foreground"
                    }`}
                  >
                    Elegir fecha manualmente
                  </button>
                </div>

                {fechaModo === "manual" ? (
                  <input
                    id="cli-fecha"
                    type="date"
                    required
                    value={proximaFechaManual}
                    onChange={(e) => setProximaFechaManual(e.target.value)}
                    className="w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-foreground tabular-nums focus:border-primary focus:outline-none"
                  />
                ) : null}

                <div className="flex items-center gap-2 rounded-lg bg-surface px-3 py-2 text-xs">
                  <Calendar className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span className="text-foreground-muted">Próximo cobro programado:</span>
                  <strong className="font-semibold text-foreground tabular-nums">
                    {formatDate(resolvedProximaFecha)}
                  </strong>
                </div>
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
            disabled={saving || daysInvalid}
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
