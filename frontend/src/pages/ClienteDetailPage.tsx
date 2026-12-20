import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Bell,
  Calendar,
  FileText,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import { api } from "../lib/api";
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatPhoneDisplay,
  METODO_LABEL,
  todayIsoDate,
  toNumber,
} from "../lib/format";
import { describeSchedule, siguienteFechaPago } from "../lib/paymentSchedule";
import type {
  ClienteResumen,
  MetodoPago,
  PrimerPagoModo,
  Producto,
} from "../types/crm";
import {
  OverdueBadge,
  StatusBadge,
  WhatsappStatusPill,
} from "../components/ui/StatusBadge";
import { Tabs } from "../components/ui/Tabs";
import { ProductThumb } from "../components/ui/ProductThumb";
import { useToast } from "../components/ui/Toast";
import { ClienteFormSheet } from "../components/clientes/ClienteFormSheet";
import { WhatsappModal } from "../components/whatsapp/WhatsappModal";
import { WhatsappHistoryModal } from "../components/whatsapp/WhatsappHistoryModal";

export default function ClienteDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();
  const clienteId = Number(id);

  const [resumen, setResumen] = useState<ClienteResumen | null>(null);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [activeTab, setActiveTab] = useState("resumen");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [waOpen, setWaOpen] = useState(false);
  const [waHistoryOpen, setWaHistoryOpen] = useState(false);

  // Nueva compra form
  const [productoId, setProductoId] = useState("");
  const [cantidad, setCantidad] = useState("1");
  const [plazoMeses, setPlazoMeses] = useState("");
  const [fechaCompra, setFechaCompra] = useState(todayIsoDate());
  const [notasCompra, setNotasCompra] = useState("");
  const [primerPagoModo, setPrimerPagoModo] = useState<PrimerPagoModo>("siguiente_corte");
  const [primerPagoManual, setPrimerPagoManual] = useState(todayIsoDate());
  const [forzarCambioVencida, setForzarCambioVencida] = useState(false);
  const [savingCompra, setSavingCompra] = useState(false);

  // Nuevo pago form
  const [montoPago, setMontoPago] = useState("");
  const [fechaPago, setFechaPago] = useState(todayIsoDate());
  const [metodoPago, setMetodoPago] = useState<MetodoPago>("efectivo");
  const [notasPago, setNotasPago] = useState("");
  const [avanzarFecha, setAvanzarFecha] = useState(true);
  const [savingPago, setSavingPago] = useState(false);
  const [pagoError, setPagoError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!Number.isFinite(clienteId) || clienteId <= 0) {
      setError("Identificador de cliente no válido.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [resData, prodData] = await Promise.all([
        api.getClienteResumen(clienteId),
        api.listProductos(),
      ]);
      setResumen(resData);
      setProductos(prodData);

      const saldoActual = toNumber(resData.saldo_pendiente);
      // If client already has active balance, default purchase mode to keeping current date
      setPrimerPagoModo(saldoActual > 0 ? "mantener" : "siguiente_corte");
      setForzarCambioVencida(false);

      if (resData.cliente.monto_abono_pactado && saldoActual > 0) {
        const sugerido = Math.min(
          toNumber(resData.cliente.monto_abono_pactado),
          saldoActual
        );
        setMontoPago((prev) => (prev ? prev : sugerido.toFixed(2)));
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo cargar el expediente del cliente."
      );
    } finally {
      setLoading(false);
    }
  }, [clienteId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedProduct = productos.find((p) => String(p.id) === productoId) ?? null;
  const previewCompraTotal = selectedProduct
    ? toNumber(selectedProduct.precio_actual) * Math.max(1, Number(cantidad) || 1)
    : 0;

  const saldoNum = toNumber(resumen?.saldo_pendiente);
  const tieneSaldoVencido =
    Boolean(resumen) && saldoNum > 0 && (resumen?.pagos_atrasados ?? 0) > 0;

  const siguienteCortePreview = useMemo(() => {
    if (!resumen) return fechaCompra;
    return siguienteFechaPago(
      fechaCompra,
      resumen.cliente.frecuencia_pago,
      resumen.cliente.dia_pago_1,
      resumen.cliente.dia_pago_2
    );
  }, [resumen, fechaCompra]);

  const montoIngresado = toNumber(montoPago);
  const exceedsBalance =
    montoPago.trim() !== "" && saldoNum > 0 && montoIngresado > saldoNum + 0.0001;

  async function handleAddCompra(e: FormEvent) {
    e.preventDefault();
    if (!selectedProduct) return;

    const quiereCambiarFecha = primerPagoModo !== "mantener";
    if (tieneSaldoVencido && quiereCambiarFecha && !forzarCambioVencida) {
      notify(
        "Confirma si deseas reemplazar la fecha vencida actual o mantén la fecha existente.",
        "error"
      );
      return;
    }

    setSavingCompra(true);
    try {
      await api.createCompra({
        cliente_id: clienteId,
        producto_id: selectedProduct.id,
        cantidad: Number(cantidad) || 1,
        plazo_meses: plazoMeses.trim() ? Number(plazoMeses) : null,
        fecha_compra: fechaCompra,
        notas: notasCompra.trim() || null,
        primer_pago_modo: primerPagoModo,
        proxima_fecha_pago_manual:
          primerPagoModo === "manual" ? primerPagoManual : null,
        forzar_actualizar_fecha_vencida: forzarCambioVencida,
      });
      notify(`Compra de "${selectedProduct.nombre}" registrada.`);
      setProductoId("");
      setCantidad("1");
      setPlazoMeses("");
      setNotasCompra("");
      setForzarCambioVencida(false);
      await loadData();
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "No se pudo registrar la compra.",
        "error"
      );
    } finally {
      setSavingCompra(false);
    }
  }

  async function handleAddPago(e: FormEvent) {
    e.preventDefault();
    setPagoError(null);
    if (saldoNum <= 0) {
      setPagoError("El cliente ya no tiene saldo pendiente.");
      return;
    }
    if (!montoPago || montoIngresado <= 0) {
      setPagoError("Ingresa un monto mayor a cero.");
      return;
    }
    if (exceedsBalance) {
      setPagoError(
        `El monto supera el saldo pendiente actual de ${formatMoney(saldoNum)}.`
      );
      return;
    }

    setSavingPago(true);
    try {
      const res = await api.createPago({
        cliente_id: clienteId,
        monto: Number(montoIngresado.toFixed(2)),
        fecha_pago: fechaPago,
        metodo: metodoPago,
        notas: notasPago.trim() || null,
        avanzar_fecha_pago: avanzarFecha,
      });
      notify(
        res.fecha_avanzada
          ? `Abono registrado. Próximo cobro actualizado al ${formatDate(res.proxima_fecha_pago)}.`
          : "Abono registrado en el historial."
      );
      setMontoPago("");
      setNotasPago("");
      await loadData();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "No se pudo registrar el abono.";
      setPagoError(msg);
      notify(msg, "error");
    } finally {
      setSavingPago(false);
    }
  }

  async function handleArchiveCliente() {
    if (!resumen) return;
    const confirmed = window.confirm(
      `¿Desactivar a ${resumen.cliente.nombre}? Su historial de compras y pagos se conservará intacto.`
    );
    if (!confirmed) return;
    try {
      await api.deleteCliente(resumen.cliente.id);
      notify("Cliente archivado correctamente.");
      navigate("/clientes");
    } catch (err) {
      notify(
        err instanceof Error ? err.message : "No se pudo archivar el cliente.",
        "error"
      );
    }
  }

  if (loading && !resumen) {
    return (
      <div className="py-16 text-center text-sm text-foreground-muted">
        Cargando expediente del cliente...
      </div>
    );
  }

  if (error || !resumen) {
    return (
      <div className="space-y-4">
        <Link
          to="/clientes"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground-muted hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a clientes
        </Link>
        <div className="rounded-2xl border border-status-danger/25 bg-status-danger-bg px-5 py-4 text-sm text-status-danger">
          {error ?? "Cliente no encontrado."}
        </div>
      </div>
    );
  }

  const { cliente } = resumen;
  const scheduleLabel = describeSchedule(
    cliente.frecuencia_pago,
    cliente.dia_pago_1,
    cliente.dia_pago_2
  );

  return (
    <div className="space-y-6 animate-[jp-fade-in_0.22s_ease-out]">
      {/* Top breadcrumb */}
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/clientes"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground-muted hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Clientes
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground hover:bg-surface-blush/50"
          >
            <Pencil className="h-3.5 w-3.5" />
            Editar
          </button>
          <button
            type="button"
            onClick={handleArchiveCliente}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-xs font-medium text-foreground-muted hover:border-status-danger/30 hover:text-status-danger"
          >
            <Archive className="h-3.5 w-3.5" />
            Archivar
          </button>
        </div>
      </div>

      {/* Client Identity & Primary WhatsApp Action */}
      <header className="rounded-2xl border border-border bg-surface p-5 shadow-[var(--shadow-atelier)] sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-editorial text-3xl font-semibold text-foreground sm:text-4xl">
                {cliente.nombre}
              </h1>
              <StatusBadge
                estado={resumen.estado_pago}
                esHoy={resumen.es_pago_hoy}
              />
              <OverdueBadge
                count={resumen.pagos_atrasados}
                fechas={resumen.fechas_atrasadas}
              />
              <WhatsappStatusPill
                sent={resumen.whatsapp_enviado_actual}
                label="WhatsApp enviado (fecha actual)"
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-foreground-muted">
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Phone className="h-4 w-4 text-primary" strokeWidth={1.65} />
                {formatPhoneDisplay(cliente.telefono)}
              </span>
              {cliente.lugar ? (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-champagne" strokeWidth={1.65} />
                  {cliente.lugar}
                </span>
              ) : null}
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4 text-foreground-subtle" strokeWidth={1.65} />
                {scheduleLabel} · Próx. {formatDate(cliente.proxima_fecha_pago)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end">
            <button
              type="button"
              onClick={() => setWaOpen(true)}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-whatsapp px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-whatsapp-hover"
            >
              <MessageCircle className="h-4 w-4" strokeWidth={1.85} />
              {resumen.whatsapp_enviado_actual
                ? "Reenviar recordatorio"
                : "Enviar recordatorio WhatsApp"}
            </button>
            <button
              type="button"
              onClick={() => setWaHistoryOpen(true)}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-surface-blush/50"
            >
              <FileText className="h-3.5 w-3.5 text-primary" />
              Enviar historial por WhatsApp
            </button>
          </div>
        </div>

        {/* Financial Balance Strip */}
        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-border pt-5 sm:grid-cols-4">
          <div>
            <p className="text-xs text-foreground-muted">Saldo pendiente</p>
            <p
              className={`mt-1 font-editorial text-2xl font-semibold tabular-nums sm:text-3xl ${
                saldoNum > 0 ? "text-primary" : "text-status-ok"
              }`}
            >
              {formatMoney(resumen.saldo_pendiente)}
            </p>
          </div>
          <div>
            <p className="text-xs text-foreground-muted">Total comprado</p>
            <p className="mt-1 text-lg font-semibold text-foreground tabular-nums">
              {formatMoney(resumen.total_comprado)}
            </p>
          </div>
          <div>
            <p className="text-xs text-foreground-muted">Total pagado</p>
            <p className="mt-1 text-lg font-semibold text-status-ok tabular-nums">
              {formatMoney(resumen.total_pagado)}
            </p>
          </div>
          <div>
            <p className="text-xs text-foreground-muted">Abono pactado</p>
            <p className="mt-1 text-lg font-semibold text-champagne-ink tabular-nums">
              {toNumber(cliente.monto_abono_pactado) > 0
                ? formatMoney(cliente.monto_abono_pactado)
                : "Sin monto fijo"}
            </p>
          </div>
        </div>
      </header>

      {/* Compound Tabs: Resumen | Productos comprados | Historial de pagos */}
      <Tabs.Root value={activeTab} onValueChange={setActiveTab}>
        <Tabs.List>
          <Tabs.Trigger value="resumen">Resumen</Tabs.Trigger>
          <Tabs.Trigger value="compras" count={resumen.compras.length}>
            Productos comprados
          </Tabs.Trigger>
          <Tabs.Trigger value="pagos" count={resumen.pagos.length}>
            Historial de pagos
          </Tabs.Trigger>
        </Tabs.List>

        {/* Tab 1: Resumen */}
        <Tabs.Panel value="resumen">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-border bg-surface p-5 lg:col-span-6">
              <h2 className="font-editorial text-xl font-semibold text-foreground">
                Condiciones de cuenta
              </h2>
              <dl className="mt-4 divide-y divide-border text-sm">
                <div className="flex justify-between py-2.5">
                  <dt className="text-foreground-muted">Próxima fecha de pago</dt>
                  <dd className="font-medium text-foreground tabular-nums">
                    {formatDate(cliente.proxima_fecha_pago)}
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-foreground-muted">Calendario</dt>
                  <dd className="font-medium text-foreground">{scheduleLabel}</dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-foreground-muted">Pagos atrasados</dt>
                  <dd
                    className={`font-medium tabular-nums ${
                      resumen.pagos_atrasados > 0
                        ? "text-status-danger"
                        : "text-status-ok"
                    }`}
                  >
                    {resumen.pagos_atrasados > 0
                      ? `${resumen.pagos_atrasados} (${resumen.fechas_atrasadas
                          .map(formatDate)
                          .join(", ")})`
                      : "Al corriente (0)"}
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-foreground-muted">Recordatorio WhatsApp actual</dt>
                  <dd className="font-medium text-foreground">
                    {resumen.whatsapp_enviado_actual ? "Enviado" : "Pendiente"}
                  </dd>
                </div>
                <div className="flex justify-between py-2.5">
                  <dt className="text-foreground-muted">Notificación Push actual</dt>
                  <dd className="font-medium text-foreground">
                    {resumen.push_enviado_actual ? "Enviada" : "Sin enviar"}
                  </dd>
                </div>
              </dl>

              {cliente.notas ? (
                <div className="mt-4 rounded-xl bg-surface-blush/45 p-3.5 text-sm text-foreground-muted">
                  <p className="text-xs font-medium text-foreground">Notas</p>
                  <p className="mt-1 whitespace-pre-line">{cliente.notas}</p>
                </div>
              ) : null}
            </div>

            <div className="rounded-2xl border border-border bg-surface p-5 lg:col-span-6">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-champagne" />
                <h2 className="font-editorial text-xl font-semibold text-foreground">
                  Últimos envíos y recordatorios
                </h2>
              </div>

              {resumen.recordatorios.length === 0 ? (
                <p className="mt-4 text-sm text-foreground-muted">
                  Aún no se han enviado recordatorios ni historiales por WhatsApp o Push a este cliente.
                </p>
              ) : (
                <ul className="mt-4 divide-y divide-border text-sm">
                  {resumen.recordatorios.map((rec) => {
                    const isHistory = rec.tipo === "historial_pagos";
                    return (
                      <li
                        key={rec.id}
                        className="flex items-center justify-between gap-3 py-2.5"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              isHistory
                                ? "bg-surface-champagne text-champagne-ink"
                                : rec.canal === "whatsapp"
                                  ? "bg-whatsapp-bg text-whatsapp"
                                  : "bg-primary-soft text-primary"
                            }`}
                          >
                            {isHistory
                              ? "Historial WhatsApp"
                              : rec.canal === "whatsapp"
                                ? "Recordatorio WhatsApp"
                                : "Push"}
                          </span>
                          {!isHistory ? (
                            <span className="text-xs text-foreground-muted tabular-nums">
                              Cobro: {formatDate(rec.fecha_cobro_objetivo)}
                            </span>
                          ) : null}
                        </div>
                        <span className="text-xs text-foreground-subtle tabular-nums">
                          {formatDateTime(rec.enviado_at)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </Tabs.Panel>

        {/* Tab 2: Productos comprados + Agregar compra */}
        <Tabs.Panel value="compras">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Add Purchase Form */}
            <form
              onSubmit={handleAddCompra}
              className="rounded-2xl border border-border bg-surface p-5 lg:col-span-5 lg:self-start"
            >
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-primary" />
                <h2 className="font-editorial text-xl font-semibold text-foreground">
                  Agregar compra
                </h2>
              </div>
              <p className="mt-1 text-xs text-foreground-muted">
                El precio vigente del catálogo quedará congelado en esta compra.
              </p>

              <div className="mt-4 space-y-3.5">
                <div>
                  <label htmlFor="comp-prod" className="block text-xs font-medium text-foreground-muted">
                    Pieza del catálogo *
                  </label>
                  <select
                    id="comp-prod"
                    required
                    value={productoId}
                    onChange={(e) => setProductoId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="">Selecciona una joya...</option>
                    {productos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre} — {formatMoney(p.precio_actual)}
                        {p.stock !== null ? ` (Stock: ${p.stock})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="comp-cant" className="block text-xs font-medium text-foreground-muted">
                      Cantidad *
                    </label>
                    <input
                      id="comp-cant"
                      type="number"
                      min="1"
                      required
                      value={cantidad}
                      onChange={(e) => setCantidad(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground tabular-nums focus:border-primary focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="comp-plazo" className="block text-xs font-medium text-foreground-muted">
                      Plazo (meses, opc.)
                    </label>
                    <input
                      id="comp-plazo"
                      type="number"
                      min="1"
                      value={plazoMeses}
                      onChange={(e) => setPlazoMeses(e.target.value)}
                      placeholder="Ej. 3"
                      className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground tabular-nums focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="comp-fecha" className="block text-xs font-medium text-foreground-muted">
                    Fecha de compra *
                  </label>
                  <input
                    id="comp-fecha"
                    type="date"
                    required
                    value={fechaCompra}
                    onChange={(e) => setFechaCompra(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>

                {/* First Payment Date Option */}
                <div className="space-y-2 rounded-xl border border-border bg-surface-blush/35 p-3">
                  <p className="text-xs font-medium text-foreground">
                    Fecha del primer / próximo pago
                  </p>
                  <div className="space-y-1.5 text-xs">
                    {saldoNum > 0 ? (
                      <label className="flex cursor-pointer items-start gap-2">
                        <input
                          type="radio"
                          name="primer-pago-modo"
                          checked={primerPagoModo === "mantener"}
                          onChange={() => setPrimerPagoModo("mantener")}
                          className="mt-0.5 accent-primary"
                        />
                        <span className="text-foreground-muted">
                          Mantener fecha actual ({formatDate(cliente.proxima_fecha_pago)})
                        </span>
                      </label>
                    ) : null}
                    <label className="flex cursor-pointer items-start gap-2">
                      <input
                        type="radio"
                        name="primer-pago-modo"
                        checked={primerPagoModo === "siguiente_corte"}
                        onChange={() => setPrimerPagoModo("siguiente_corte")}
                        className="mt-0.5 accent-primary"
                      />
                      <span className="text-foreground-muted">
                        Primer pago en la siguiente quincena / corte:{" "}
                        <strong className="text-foreground tabular-nums">
                          {formatDate(siguienteCortePreview)}
                        </strong>
                      </span>
                    </label>
                    <label className="flex cursor-pointer items-start gap-2">
                      <input
                        type="radio"
                        name="primer-pago-modo"
                        checked={primerPagoModo === "manual"}
                        onChange={() => setPrimerPagoModo("manual")}
                        className="mt-0.5 accent-primary"
                      />
                      <span className="text-foreground-muted">
                        Elegir fecha manualmente
                      </span>
                    </label>
                  </div>

                  {primerPagoModo === "manual" ? (
                    <input
                      type="date"
                      required
                      value={primerPagoManual}
                      onChange={(e) => setPrimerPagoManual(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-foreground tabular-nums focus:border-primary focus:outline-none"
                    />
                  ) : null}

                  {tieneSaldoVencido && primerPagoModo !== "mantener" ? (
                    <div className="mt-2 rounded-lg border border-status-warn/30 bg-status-warn-bg p-2.5 text-[11px] text-status-warn">
                      <div className="flex items-start gap-1.5">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>
                          Este cliente tiene saldo vencido desde{" "}
                          <strong>{formatDate(cliente.proxima_fecha_pago)}</strong>.
                        </span>
                      </div>
                      <label className="mt-2 flex cursor-pointer items-center gap-2 font-medium text-foreground">
                        <input
                          type="checkbox"
                          checked={forzarCambioVencida}
                          onChange={(e) => setForzarCambioVencida(e.target.checked)}
                          className="h-3.5 w-3.5 accent-primary"
                        />
                        Confirmar reemplazo de la fecha vencida
                      </label>
                    </div>
                  ) : null}
                </div>

                <div>
                  <label htmlFor="comp-notas" className="block text-xs font-medium text-foreground-muted">
                    Notas (opcional)
                  </label>
                  <input
                    id="comp-notas"
                    type="text"
                    value={notasCompra}
                    onChange={(e) => setNotasCompra(e.target.value)}
                    placeholder="Talla, grabado o entrega..."
                    className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
                  />
                </div>

                {selectedProduct ? (
                  <div className="flex items-center justify-between rounded-xl bg-surface-blush/55 px-3.5 py-2.5 text-sm tabular-nums">
                    <span className="text-foreground-muted">Total a cargar</span>
                    <span className="font-semibold text-foreground">
                      {formatMoney(previewCompraTotal)}
                    </span>
                  </div>
                ) : null}

                <button
                  type="submit"
                  disabled={savingCompra || !selectedProduct}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  {savingCompra ? "Registrando..." : "Registrar compra"}
                </button>
              </div>
            </form>

            {/* Purchases List */}
            <div className="overflow-hidden rounded-2xl border border-border bg-surface lg:col-span-7">
              {resumen.compras.length === 0 ? (
                <div className="p-10 text-center text-sm text-foreground-muted">
                  Este cliente aún no tiene joyas registradas en su historial.
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {resumen.compras.map((comp) => (
                    <li key={comp.id} className="flex items-start gap-3.5 px-5 py-4">
                      <ProductThumb
                        src={comp.producto_imagen_url}
                        alt={comp.producto_nombre}
                        className="h-12 w-12"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-foreground">
                          {comp.producto_nombre}
                        </p>
                        <p className="mt-0.5 text-xs text-foreground-muted tabular-nums">
                          {comp.cantidad} × {formatMoney(comp.precio_unitario_snapshot)} ·{" "}
                          {formatDate(comp.fecha_compra)}
                          {comp.plazo_meses ? ` · Plazo ${comp.plazo_meses} meses` : ""}
                        </p>
                        {comp.notas ? (
                          <p className="mt-1 text-xs text-foreground-subtle">{comp.notas}</p>
                        ) : null}
                      </div>
                      <p className="shrink-0 text-sm font-semibold text-foreground tabular-nums">
                        {formatMoney(comp.total)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </Tabs.Panel>

        {/* Tab 3: Historial de pagos + Registrar abono */}
        <Tabs.Panel value="pagos">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Register Payment Form */}
            <form
              onSubmit={handleAddPago}
              className="rounded-2xl border border-border bg-surface p-5 lg:col-span-5 lg:self-start"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-status-ok" />
                  <h2 className="font-editorial text-xl font-semibold text-foreground">
                    Registrar abono
                  </h2>
                </div>
              </div>

              {/* Visible current pending balance */}
              <div className="mt-3 flex items-center justify-between rounded-xl border border-border bg-surface-blush/50 px-3.5 py-2.5 text-sm">
                <span className="text-xs text-foreground-muted">
                  Saldo pendiente actual
                </span>
                <span
                  className={`font-semibold tabular-nums ${
                    saldoNum > 0 ? "text-primary" : "text-status-ok"
                  }`}
                >
                  {formatMoney(resumen.saldo_pendiente)}
                </span>
              </div>

              {saldoNum <= 0 ? (
                <div className="mt-4 rounded-xl border border-status-ok/25 bg-status-ok-bg px-3.5 py-3 text-xs text-status-ok">
                  Esta cuenta está liquidada. No se pueden registrar más abonos hasta agregar una nueva compra.
                </div>
              ) : (
                <div className="mt-4 space-y-3.5">
                  {pagoError ? (
                    <div className="rounded-xl border border-status-danger/25 bg-status-danger-bg px-3.5 py-2.5 text-xs text-status-danger">
                      {pagoError}
                    </div>
                  ) : null}

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor="pago-monto" className="text-xs font-medium text-foreground-muted">
                        Monto del abono (MXN) *
                      </label>
                      <div className="flex items-center gap-2.5">
                        {toNumber(cliente.monto_abono_pactado) > 0 &&
                        toNumber(cliente.monto_abono_pactado) < saldoNum ? (
                          <button
                            type="button"
                            onClick={() => {
                              setMontoPago(cliente.monto_abono_pactado ?? "");
                              setPagoError(null);
                            }}
                            className="text-[11px] font-medium text-foreground-muted hover:text-primary"
                          >
                            Abono pactado
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            setMontoPago(resumen.saldo_pendiente);
                            setPagoError(null);
                          }}
                          className="rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-semibold text-primary transition-colors hover:bg-primary hover:text-white"
                        >
                          Liquidar todo
                        </button>
                      </div>
                    </div>
                    <div className="relative mt-1.5">
                      <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm text-foreground-subtle">
                        $
                      </span>
                      <input
                        id="pago-monto"
                        type="number"
                        required
                        min="0.01"
                        max={saldoNum}
                        step="0.01"
                        value={montoPago}
                        onChange={(e) => {
                          setMontoPago(e.target.value);
                          setPagoError(null);
                        }}
                        placeholder="0.00"
                        className={`w-full rounded-xl border bg-background py-2.5 pr-3.5 pl-8 text-sm text-foreground tabular-nums focus:outline-none ${
                          exceedsBalance
                            ? "border-status-danger focus:border-status-danger"
                            : "border-border focus:border-primary"
                        }`}
                      />
                    </div>
                    {exceedsBalance ? (
                      <p className="mt-1.5 text-xs font-medium text-status-danger">
                        El monto supera el saldo pendiente actual de {formatMoney(saldoNum)}.
                      </p>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="pago-fecha" className="block text-xs font-medium text-foreground-muted">
                        Fecha de pago *
                      </label>
                      <input
                        id="pago-fecha"
                        type="date"
                        required
                        value={fechaPago}
                        onChange={(e) => setFechaPago(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground tabular-nums focus:border-primary focus:outline-none"
                      />
                    </div>

                    <div>
                      <label htmlFor="pago-metodo" className="block text-xs font-medium text-foreground-muted">
                        Método *
                      </label>
                      <select
                        id="pago-metodo"
                        value={metodoPago}
                        onChange={(e) => setMetodoPago(e.target.value as MetodoPago)}
                        className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
                      >
                        <option value="efectivo">Efectivo</option>
                        <option value="transferencia">Transferencia</option>
                        <option value="tarjeta">Tarjeta</option>
                        <option value="otro">Otro</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="pago-notas" className="block text-xs font-medium text-foreground-muted">
                      Notas / referencia (opcional)
                    </label>
                    <input
                      id="pago-notas"
                      type="text"
                      value={notasPago}
                      onChange={(e) => setNotasPago(e.target.value)}
                      placeholder="Ej. Comprobante BBVA o pago en entrega"
                      className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:border-primary focus:outline-none"
                    />
                  </div>

                  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-background/70 p-3 text-xs text-foreground-muted">
                    <input
                      type="checkbox"
                      checked={avanzarFecha}
                      onChange={(e) => setAvanzarFecha(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded accent-primary"
                    />
                    <span>
                      Avanzar automáticamente al siguiente corte ({scheduleLabel}) si queda saldo pendiente.
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={savingPago || !montoPago || exceedsBalance || montoIngresado <= 0}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-50"
                  >
                    <Plus className="h-4 w-4" />
                    {savingPago ? "Registrando abono..." : "Registrar abono"}
                  </button>
                </div>
              )}
            </form>

            {/* Payments List + WhatsApp History Share */}
            <div className="overflow-hidden rounded-2xl border border-border bg-surface lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
                <p className="text-sm font-semibold text-foreground">
                  Abonos registrados ({resumen.pagos.length})
                </p>
                <button
                  type="button"
                  onClick={() => setWaHistoryOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-whatsapp/25 bg-whatsapp-bg px-3 py-1.5 text-xs font-semibold text-whatsapp transition-colors hover:bg-whatsapp hover:text-white"
                >
                  <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.9} />
                  Enviar historial por WhatsApp
                </button>
              </div>

              {resumen.pagos.length === 0 ? (
                <div className="p-10 text-center text-sm text-foreground-muted">
                  Todavía no hay abonos registrados para este cliente.
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {resumen.pagos.map((pago) => (
                    <li
                      key={pago.id}
                      className="flex items-start justify-between gap-4 px-5 py-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-surface-blush px-2.5 py-0.5 text-xs font-medium text-foreground">
                            {METODO_LABEL[pago.metodo]}
                          </span>
                          <span className="text-xs text-foreground-muted tabular-nums">
                            {formatDate(pago.fecha_pago)}
                          </span>
                        </div>
                        {pago.notas ? (
                          <p className="text-xs text-foreground-subtle">{pago.notas}</p>
                        ) : null}
                      </div>
                      <p className="text-sm font-semibold text-status-ok tabular-nums">
                        +{formatMoney(pago.monto)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </Tabs.Panel>
      </Tabs.Root>

      <ClienteFormSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        cliente={cliente}
        onSaved={() => void loadData()}
      />

      <WhatsappModal
        open={waOpen}
        onClose={() => setWaOpen(false)}
        clienteId={cliente.id}
        input={{
          nombre: cliente.nombre,
          telefono: cliente.telefono,
          saldoPendiente: resumen.saldo_pendiente,
          montoAbonoPactado: cliente.monto_abono_pactado,
          proximaFechaPago: cliente.proxima_fecha_pago,
          pagosAtrasados: resumen.pagos_atrasados,
        }}
        onSent={() => void loadData()}
      />

      <WhatsappHistoryModal
        open={waHistoryOpen}
        onClose={() => setWaHistoryOpen(false)}
        clienteId={cliente.id}
        input={{
          nombre: cliente.nombre,
          telefono: cliente.telefono,
          pagos: resumen.pagos,
          totalComprado: resumen.total_comprado,
          totalPagado: resumen.total_pagado,
          saldoPendiente: resumen.saldo_pendiente,
          proximaFechaPago: cliente.proxima_fecha_pago,
        }}
        onSent={() => void loadData()}
      />
    </div>
  );
}
