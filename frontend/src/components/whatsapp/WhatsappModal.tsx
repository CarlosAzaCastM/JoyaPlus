import { useEffect, useState } from "react";
import { MessageCircle, RotateCcw } from "lucide-react";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/Toast";
import { api } from "../../lib/api";
import { formatDate, formatMoney, formatPhoneDisplay } from "../../lib/format";
import {
  buildWhatsappReminderText,
  buildWhatsappUrl,
  type WhatsappMessageInput,
} from "../../lib/whatsapp";

interface WhatsappModalProps {
  open: boolean;
  onClose: () => void;
  clienteId: number;
  input: WhatsappMessageInput;
  onSent?: () => void;
}

export function WhatsappModal({
  open,
  onClose,
  clienteId,
  input,
  onSent,
}: WhatsappModalProps) {
  const { notify } = useToast();
  const atrasados = input.pagosAtrasados ?? 0;
  const [incluirAtraso, setIncluirAtraso] = useState(atrasados > 0);
  const [message, setMessage] = useState(() =>
    buildWhatsappReminderText(input, { incluirAtraso: atrasados > 0 })
  );
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (open) {
      const defaultInclude = (input.pagosAtrasados ?? 0) > 0;
      setIncluirAtraso(defaultInclude);
      setMessage(buildWhatsappReminderText(input, { incluirAtraso: defaultInclude }));
    }
  }, [
    open,
    input.nombre,
    input.telefono,
    input.saldoPendiente,
    input.montoAbonoPactado,
    input.proximaFechaPago,
    input.pagosAtrasados,
  ]);

  function handleToggleAtraso(checked: boolean) {
    setIncluirAtraso(checked);
    setMessage(buildWhatsappReminderText(input, { incluirAtraso: checked }));
  }

  async function handleSend() {
    setSending(true);
    try {
      await api.logWhatsappReminder(clienteId, "recordatorio_pago");
      const url = buildWhatsappUrl(input.telefono, message);
      window.open(url, "_blank", "noopener,noreferrer");
      notify("Recordatorio de WhatsApp registrado.");
      onSent?.();
      onClose();
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : "No se pudo registrar el envío de WhatsApp.",
        "error"
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <Sheet.Root open={open} onClose={onClose} maxWidthClass="max-w-lg">
      <Sheet.Header
        title="Recordatorio por WhatsApp"
        subtitle={`${input.nombre} · ${formatPhoneDisplay(input.telefono)}`}
      />
      <Sheet.Body>
        <div className="mb-4 grid grid-cols-2 gap-3 rounded-xl border border-border bg-surface-blush/40 p-3.5 text-sm">
          <div>
            <p className="text-xs text-foreground-muted">Saldo pendiente</p>
            <p className="mt-0.5 font-semibold text-foreground tabular-nums">
              {formatMoney(input.saldoPendiente)}
            </p>
          </div>
          <div>
            <p className="text-xs text-foreground-muted">Fecha de cobro</p>
            <p className="mt-0.5 font-semibold text-foreground tabular-nums">
              {formatDate(input.proximaFechaPago)}
            </p>
          </div>
        </div>

        {atrasados > 0 ? (
          <label className="mb-4 flex cursor-pointer items-center gap-2.5 rounded-xl border border-status-danger/20 bg-status-danger-bg/60 px-3.5 py-2.5 text-xs text-status-danger">
            <input
              type="checkbox"
              checked={incluirAtraso}
              onChange={(e) => handleToggleAtraso(e.target.checked)}
              className="h-4 w-4 rounded accent-primary"
            />
            <span className="font-medium">
              Mencionar en el mensaje los {atrasados}{" "}
              {atrasados === 1 ? "pago atrasado" : "pagos atrasados"}
            </span>
          </label>
        ) : null}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="wa-message"
              className="text-xs font-medium text-foreground-muted"
            >
              Mensaje personalizable
            </label>
            <button
              type="button"
              onClick={() =>
                setMessage(buildWhatsappReminderText(input, { incluirAtraso }))
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restablecer texto
            </button>
          </div>
          <textarea
            id="wa-message"
            rows={8}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full rounded-xl border border-border bg-background px-3.5 py-3 text-sm leading-relaxed text-foreground focus:border-primary focus:outline-none"
          />
          <p className="text-xs text-foreground-subtle">
            Al confirmar se guardará el registro del recordatorio para esta fecha de cobro y se abrirá WhatsApp.
          </p>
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
          type="button"
          disabled={sending || !message.trim()}
          onClick={handleSend}
          className="inline-flex items-center gap-2 rounded-xl bg-whatsapp px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-whatsapp-hover disabled:opacity-50"
        >
          <MessageCircle className="h-4 w-4" strokeWidth={1.8} />
          {sending ? "Registrando..." : "Abrir WhatsApp"}
        </button>
      </Sheet.Footer>
    </Sheet.Root>
  );
}
