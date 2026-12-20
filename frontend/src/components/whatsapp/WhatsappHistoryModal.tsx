import { useEffect, useMemo, useState } from "react";
import { Check, Copy, MessageCircle, RotateCcw } from "lucide-react";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/Toast";
import { api } from "../../lib/api";
import { formatMoney, formatPhoneDisplay } from "../../lib/format";
import {
  buildWhatsappHistoryText,
  buildWhatsappUrl,
  WHATSAPP_HISTORY_LIMIT,
  type WhatsappHistoryInput,
} from "../../lib/whatsapp";

interface WhatsappHistoryModalProps {
  open: boolean;
  onClose: () => void;
  clienteId: number;
  input: WhatsappHistoryInput;
  onSent?: () => void;
}

export function WhatsappHistoryModal({
  open,
  onClose,
  clienteId,
  input,
  onSent,
}: WhatsappHistoryModalProps) {
  const { notify } = useToast();

  const generated = useMemo(() => buildWhatsappHistoryText(input), [input]);
  const fullGenerated = useMemo(
    () => buildWhatsappHistoryText(input, { full: true }),
    [input]
  );

  const [message, setMessage] = useState(generated.text);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setMessage(generated.text);
      setCopied(false);
    }
  }, [open, generated.text]);

  async function handleCopyComplete() {
    const textToCopy =
      generated.truncatedCount > 0 ? fullGenerated.text : message;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      notify(
        generated.truncatedCount > 0
          ? "Historial completo copiado al portapapeles."
          : "Mensaje copiado al portapapeles."
      );
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      notify("No se pudo copiar al portapapeles.", "error");
    }
  }

  async function handleSendWhatsapp() {
    setSending(true);
    try {
      await api.logWhatsappReminder(clienteId, "historial_pagos");
      const url = buildWhatsappUrl(input.telefono, message);
      window.open(url, "_blank", "noopener,noreferrer");
      notify("Historial de pagos listo en WhatsApp.");
      onSent?.();
      onClose();
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : "No se pudo registrar el envío del historial.",
        "error"
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <Sheet.Root open={open} onClose={onClose} maxWidthClass="max-w-lg">
      <Sheet.Header
        title="Enviar historial de pagos"
        subtitle={`${input.nombre} · ${formatPhoneDisplay(input.telefono)}`}
      />
      <Sheet.Body>
        <div className="mb-4 grid grid-cols-3 gap-2.5 rounded-xl border border-border bg-surface-blush/40 p-3.5 text-xs">
          <div>
            <p className="text-foreground-muted">Comprado</p>
            <p className="mt-0.5 font-semibold text-foreground tabular-nums">
              {formatMoney(input.totalComprado)}
            </p>
          </div>
          <div>
            <p className="text-foreground-muted">Pagado</p>
            <p className="mt-0.5 font-semibold text-status-ok tabular-nums">
              {formatMoney(input.totalPagado)}
            </p>
          </div>
          <div>
            <p className="text-foreground-muted">Saldo</p>
            <p className="mt-0.5 font-semibold text-primary tabular-nums">
              {formatMoney(input.saldoPendiente)}
            </p>
          </div>
        </div>

        {generated.truncatedCount > 0 ? (
          <div className="mb-3 rounded-xl border border-champagne/35 bg-surface-champagne/70 px-3.5 py-2.5 text-xs text-champagne-ink">
            Para no exceder el límite de enlace de WhatsApp se muestran los últimos{" "}
            {WHATSAPP_HISTORY_LIMIT} abonos (+{generated.truncatedCount} anteriores resumidos). Si prefieres enviar el desglose completo, usa{" "}
            <strong>Copiar mensaje</strong>.
          </div>
        ) : null}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="wa-history-msg"
              className="text-xs font-medium text-foreground-muted"
            >
              Vista previa del historial
            </label>
            <button
              type="button"
              onClick={() => setMessage(generated.text)}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-primary-hover"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restablecer
            </button>
          </div>

          <textarea
            id="wa-history-msg"
            rows={10}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full rounded-xl border border-border bg-background px-3.5 py-3 text-sm leading-relaxed text-foreground focus:border-primary focus:outline-none"
          />
          <p className="text-xs text-foreground-subtle">
            Este envío se registra como historial de pagos y no afecta los recordatorios de cobro ni notificaciones push.
          </p>
        </div>
      </Sheet.Body>
      <Sheet.Footer>
        <button
          type="button"
          onClick={() => void handleCopyComplete()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm font-medium text-foreground hover:bg-surface-blush/50"
        >
          {copied ? (
            <Check className="h-4 w-4 text-status-ok" />
          ) : (
            <Copy className="h-4 w-4 text-foreground-muted" />
          )}
          {copied ? "Copiado" : "Copiar mensaje"}
        </button>

        <button
          type="button"
          disabled={sending || !message.trim()}
          onClick={() => void handleSendWhatsapp()}
          className="inline-flex items-center gap-2 rounded-xl bg-whatsapp px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-whatsapp-hover disabled:opacity-50"
        >
          <MessageCircle className="h-4 w-4" strokeWidth={1.8} />
          {sending ? "Abriendo..." : "Abrir WhatsApp"}
        </button>
      </Sheet.Footer>
    </Sheet.Root>
  );
}
