import type { EstadoPagoCliente } from "../../types/crm";
import { ESTADO_LABEL } from "../../lib/format";

const STATUS_STYLE: Record<EstadoPagoCliente, string> = {
  al_corriente: "bg-status-ok-bg text-status-ok border-status-ok/15",
  liquidado: "bg-status-ok-bg text-status-ok border-status-ok/15",
  proximo: "bg-status-warn-bg text-status-warn border-status-warn/20",
  vencido: "bg-status-danger-bg text-status-danger border-status-danger/20",
};

interface StatusBadgeProps {
  estado: EstadoPagoCliente;
  esHoy?: boolean;
}

export function StatusBadge({ estado, esHoy = false }: StatusBadgeProps) {
  const label = esHoy ? "Pago hoy" : ESTADO_LABEL[estado];
  const style = esHoy
    ? "bg-primary-soft text-primary border-primary/25"
    : STATUS_STYLE[estado];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${style}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      {label}
    </span>
  );
}

interface ReminderPillProps {
  sent: boolean;
  label?: string;
}

export function WhatsappStatusPill({ sent, label }: ReminderPillProps) {
  if (!sent) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-whatsapp/20 bg-whatsapp-bg px-2.5 py-0.5 text-xs font-medium text-whatsapp whitespace-nowrap">
      <span className="h-1.5 w-1.5 rounded-full bg-whatsapp" aria-hidden="true" />
      {label ?? "WhatsApp enviado"}
    </span>
  );
}
