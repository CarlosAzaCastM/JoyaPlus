import { formatDate, formatMoney, toNumber } from "./format";

export interface WhatsappMessageInput {
  nombre: string;
  telefono: string;
  saldoPendiente: string | number;
  montoAbonoPactado?: string | number | null;
  proximaFechaPago: string;
}

export function buildWhatsappReminderText(input: WhatsappMessageInput): string {
  const primerNombre = input.nombre.trim().split(/\s+/)[0] || input.nombre;
  const saldoFmt = formatMoney(input.saldoPendiente);
  const fechaFmt = formatDate(input.proximaFechaPago);
  const tieneAbono = toNumber(input.montoAbonoPactado) > 0;
  const abonoLinea = tieneAbono
    ? `• Abono acordado: ${formatMoney(input.montoAbonoPactado)}\n`
    : "";

  return (
    `Hola ${primerNombre}, te saludamos con gusto desde JoyaPlus+.\n\n` +
    `Te compartimos el recordatorio amable de tu próximo abono:\n` +
    `${abonoLinea}` +
    `• Saldo pendiente total: ${saldoFmt}\n` +
    `• Fecha de pago: ${fechaFmt}\n\n` +
    `Quedamos a tus órdenes para cualquier duda o comprobante. ¡Gracias por tu preferencia!`
  );
}

export function buildWhatsappUrl(telefono: string, message: string): string {
  const digits = telefono.replace(/\D/g, "");
  const cleanPhone = digits.length === 10 ? `52${digits}` : digits;
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}
