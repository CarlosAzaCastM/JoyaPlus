import type { PagoCliente } from "../types/crm";
import { formatDate, formatMoney, METODO_LABEL, toNumber } from "./format";

export interface WhatsappMessageInput {
  nombre: string;
  telefono: string;
  saldoPendiente: string | number;
  montoAbonoPactado?: string | number | null;
  proximaFechaPago: string;
  pagosAtrasados?: number;
}

export function buildWhatsappReminderText(
  input: WhatsappMessageInput,
  options?: { incluirAtraso?: boolean }
): string {
  const primerNombre = input.nombre.trim().split(/\s+/)[0] || input.nombre;
  const saldoFmt = formatMoney(input.saldoPendiente);
  const fechaFmt = formatDate(input.proximaFechaPago);
  const tieneAbono = toNumber(input.montoAbonoPactado) > 0;
  const atrasados = input.pagosAtrasados ?? 0;
  const incluirAtraso = (options?.incluirAtraso ?? true) && atrasados > 0;

  const abonoLinea = tieneAbono
    ? `• Abono acordado: ${formatMoney(input.montoAbonoPactado)}\n`
    : "";
  const atrasoLinea = incluirAtraso
    ? `• Estatus: tienes ${atrasados} ${
        atrasados === 1 ? "pago pendiente de fecha" : "pagos pendientes de fecha"
      }\n`
    : "";

  return (
    `Hola ${primerNombre}, te saludamos con gusto desde JoyaPlus+.\n\n` +
    `Te compartimos el recordatorio amable de tu próximo abono:\n` +
    `${atrasoLinea}` +
    `${abonoLinea}` +
    `• Saldo pendiente total: ${saldoFmt}\n` +
    `• Fecha de pago: ${fechaFmt}\n\n` +
    `Quedamos a tus órdenes para cualquier duda o comprobante. ¡Gracias por tu preferencia!`
  );
}

export interface WhatsappHistoryInput {
  nombre: string;
  telefono: string;
  pagos: PagoCliente[];
  totalComprado: string | number;
  totalPagado: string | number;
  saldoPendiente: string | number;
  proximaFechaPago: string;
}

export const WHATSAPP_HISTORY_LIMIT = 15;

export function buildWhatsappHistoryText(
  input: WhatsappHistoryInput,
  options?: { full?: boolean }
): { text: string; truncatedCount: number } {
  const primerNombre = input.nombre.trim().split(/\s+/)[0] || input.nombre;
  const saldoNum = toNumber(input.saldoPendiente);

  // Sort chronologically (oldest -> newest) for clear client reading
  const ordered = [...input.pagos].sort((a, b) => {
    if (a.fecha_pago !== b.fecha_pago) {
      return a.fecha_pago.localeCompare(b.fecha_pago);
    }
    return a.id - b.id;
  });

  const full = options?.full ?? false;
  const truncatedCount =
    !full && ordered.length > WHATSAPP_HISTORY_LIMIT
      ? ordered.length - WHATSAPP_HISTORY_LIMIT
      : 0;

  const visiblePagos =
    truncatedCount > 0 ? ordered.slice(ordered.length - WHATSAPP_HISTORY_LIMIT) : ordered;

  const lines: string[] = [];
  if (truncatedCount > 0) {
    lines.push(
      `• ... y ${truncatedCount} ${
        truncatedCount === 1 ? "pago anterior" : "pagos anteriores"
      } (incluidos en el total histórico)`
    );
  }
  for (const pago of visiblePagos) {
    lines.push(
      `• ${formatDate(pago.fecha_pago)} — ${formatMoney(pago.monto)} — ${
        METODO_LABEL[pago.metodo]
      }`
    );
  }

  const pagosSection =
    ordered.length === 0
      ? "Aún no se registran abonos en tu cuenta."
      : `Detalle de abonos realizados:\n${lines.join("\n")}`;

  const proximaLinea =
    saldoNum > 0
      ? `\n• Próxima fecha de pago: ${formatDate(input.proximaFechaPago)}`
      : "\n• Estado de cuenta: Liquidado";

  const text =
    `Hola ${primerNombre}, te compartimos tu historial de pagos actualizado de JoyaPlus+:\n\n` +
    `${pagosSection}\n\n` +
    `Resumen de tu cuenta:\n` +
    `• Total comprado: ${formatMoney(input.totalComprado)}\n` +
    `• Total pagado: ${formatMoney(input.totalPagado)}\n` +
    `• Saldo pendiente: ${formatMoney(input.saldoPendiente)}` +
    `${proximaLinea}\n\n` +
    `¡Gracias por tu confianza! — JoyaPlus+`;

  return { text, truncatedCount };
}

export function buildWhatsappUrl(telefono: string, message: string): string {
  const digits = telefono.replace(/\D/g, "");
  const cleanPhone = digits.length === 10 ? `52${digits}` : digits;
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}
