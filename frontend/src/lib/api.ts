import type {
  Cliente,
  ClienteConSaldo,
  ClientePayload,
  ClienteResumen,
  CompraCliente,
  CompraPayload,
  DashboardData,
  EstadoPagoCliente,
  HistorialPrecioProducto,
  PagoPayload,
  Producto,
  ProductoPayload,
  PushCheckDueResponse,
  RecordatorioLog,
  TipoRecordatorio,
  UploadImagenResponse,
} from "../types/crm";

const RAW_API_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? "";
export const API_BASE_URL = RAW_API_URL.replace(/\/+$/, "");

export function resolveMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("/api/media/")) {
    return `${API_BASE_URL}${trimmed}`;
  }
  return trimmed;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function parseErrorDetail(res: Response): Promise<string> {
  let detail = `Error de servidor (${res.status})`;
  try {
    const body = (await res.json()) as { detail?: string | Array<{ msg?: string }> };
    if (typeof body.detail === "string") {
      detail = body.detail;
    } else if (Array.isArray(body.detail) && body.detail[0]?.msg) {
      detail = body.detail[0].msg;
    }
  } catch {
    // ignore non-json error body
  }
  return detail;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE_URL}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    throw new ApiError(await parseErrorDetail(res), res.status);
  }

  return (await res.json()) as T;
}

export const api = {
  health: () => request<{ status: string; database: string; service: string }>("/api/health"),

  getDashboard: () => request<DashboardData>("/api/dashboard"),

  // Clientes
  listClientes: (params?: { search?: string; estado?: EstadoPagoCliente | "" }) => {
    const query = new URLSearchParams();
    if (params?.search?.trim()) query.set("search", params.search.trim());
    if (params?.estado) query.set("estado", params.estado);
    const qs = query.toString();
    return request<ClienteConSaldo[]>(`/api/clientes${qs ? `?${qs}` : ""}`);
  },

  createCliente: (payload: ClientePayload) =>
    request<Cliente>("/api/clientes", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateCliente: (id: number, payload: Partial<ClientePayload>) =>
    request<Cliente>(`/api/clientes/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteCliente: (id: number) =>
    request<{ id: number; activo: boolean; message: string }>(`/api/clientes/${id}`, {
      method: "DELETE",
    }),

  getClienteResumen: (id: number) => request<ClienteResumen>(`/api/clientes/${id}/resumen`),

  logWhatsappReminder: (id: number, tipo: TipoRecordatorio = "recordatorio_pago") =>
    request<RecordatorioLog>(`/api/clientes/${id}/recordatorios/whatsapp`, {
      method: "POST",
      body: JSON.stringify({ tipo }),
    }),

  // Productos
  listProductos: (search?: string) => {
    const query = new URLSearchParams();
    if (search?.trim()) query.set("search", search.trim());
    const qs = query.toString();
    return request<Producto[]>(`/api/productos${qs ? `?${qs}` : ""}`);
  },

  createProducto: (payload: ProductoPayload) =>
    request<Producto>("/api/productos", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateProducto: (id: number, payload: Partial<ProductoPayload>) =>
    request<Producto>(`/api/productos/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  deleteProducto: (id: number) =>
    request<{ id: number; activo: boolean; message: string }>(`/api/productos/${id}`, {
      method: "DELETE",
    }),

  getHistorialPrecios: (id: number) =>
    request<HistorialPrecioProducto[]>(`/api/productos/${id}/historial-precios`),

  // Uploads (S3 Railway Bucket)
  uploadProductoImagen: async (file: File): Promise<UploadImagenResponse> => {
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch(`${API_BASE_URL}/api/uploads/imagen`, {
      method: "POST",
      body: formData,
    });
    if (!res.ok) {
      throw new ApiError(await parseErrorDetail(res), res.status);
    }
    return (await res.json()) as UploadImagenResponse;
  },

  // Compras & Pagos
  createCompra: (payload: CompraPayload) =>
    request<CompraCliente[]>("/api/compras", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createPago: (payload: PagoPayload) =>
    request<{
      pago: { id: number };
      saldo_pendiente: string;
      proxima_fecha_pago: string;
      fecha_avanzada: boolean;
    }>("/api/pagos", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Web Push
  getVapidPublicKey: () => request<{ public_key: string }>("/api/push/vapid-public-key"),

  subscribePush: (payload: {
    endpoint: string;
    keys: { p256dh: string; auth: string };
    user_agent?: string;
  }) =>
    request<{ id: number; endpoint: string }>("/api/push/subscribe", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  unsubscribePush: (endpoint: string) =>
    request<{ deleted: boolean; message: string }>("/api/push/unsubscribe", {
      method: "DELETE",
      body: JSON.stringify({ endpoint }),
    }),

  checkDuePaymentsPush: (cronSecret: string) =>
    request<PushCheckDueResponse>("/api/push/check-due-payments", {
      method: "POST",
      headers: cronSecret.trim()
        ? { "X-Cron-Secret": cronSecret.trim() }
        : undefined,
    }),
};
