export type FrecuenciaPago = "quincenal" | "mensual";
export type MetodoPago = "efectivo" | "transferencia" | "tarjeta" | "otro";
export type CanalRecordatorio = "push" | "whatsapp";
export type TipoRecordatorio = "recordatorio_pago" | "historial_pagos";
export type EstadoPagoCliente = "al_corriente" | "proximo" | "vencido" | "liquidado";
export type PrimerPagoModo = "mantener" | "siguiente_corte" | "manual";

export interface Cliente {
  id: number;
  nombre: string;
  lugar: string | null;
  telefono: string;
  frecuencia_pago: FrecuenciaPago;
  dia_pago_1: number | null;
  dia_pago_2: number | null;
  proxima_fecha_pago: string; // YYYY-MM-DD
  monto_abono_pactado: string | null;
  notas: string | null;
  activo: boolean;
  created_at: string;
}

export interface ClienteConSaldo extends Cliente {
  total_comprado: string;
  total_pagado: string;
  saldo_pendiente: string;
  estado_pago: EstadoPagoCliente;
  es_pago_hoy: boolean;
  pagos_atrasados: number;
  fechas_atrasadas: string[];
  whatsapp_enviado_actual: boolean;
  push_enviado_actual: boolean;
}

export interface Producto {
  id: number;
  nombre: string;
  descripcion: string | null;
  precio_actual: string;
  imagen_url: string | null;
  stock: number | null;
  activo: boolean;
  created_at: string;
  updated_at: string;
}

export interface HistorialPrecioProducto {
  id: number;
  producto_id: number;
  precio_anterior: string;
  precio_nuevo: string;
  motivo: string | null;
  created_at: string;
}

export interface CompraCliente {
  id: number;
  cliente_id: number;
  producto_id: number;
  producto_nombre: string;
  producto_imagen_url: string | null;
  cantidad: number;
  precio_unitario_snapshot: string;
  total: string;
  plazo_meses: number | null;
  fecha_compra: string;
  notas: string | null;
  created_at: string;
}

export interface PagoCliente {
  id: number;
  cliente_id: number;
  monto: string;
  fecha_pago: string;
  metodo: MetodoPago;
  notas: string | null;
  created_at: string;
}

export interface RecordatorioLog {
  id: number;
  cliente_id: number;
  canal: CanalRecordatorio;
  tipo: TipoRecordatorio;
  fecha_cobro_objetivo: string;
  enviado_at: string;
}

export interface ClienteResumen {
  cliente: Cliente;
  total_comprado: string;
  total_pagado: string;
  saldo_pendiente: string;
  estado_pago: EstadoPagoCliente;
  es_pago_hoy: boolean;
  pagos_atrasados: number;
  fechas_atrasadas: string[];
  whatsapp_enviado_actual: boolean;
  push_enviado_actual: boolean;
  compras: CompraCliente[];
  pagos: PagoCliente[];
  recordatorios: RecordatorioLog[];
}

export interface ProductoMasVendido {
  producto_id: number;
  nombre: string;
  imagen_url: string | null;
  precio_actual: string;
  unidades_vendidas: number;
  total_vendido: string;
}

export interface DashboardData {
  total_por_cobrar: string;
  total_cobrado_mes: string;
  clientes_activos: number;
  pagos_vencidos_count: number;
  clientes_con_atraso_count: number;
  total_pagos_atrasados: number;
  pagos_hoy_count: number;
  pagos_proximos_count: number;
  clientes_por_cobrar: ClienteConSaldo[];
  productos_mas_vendidos: ProductoMasVendido[];
}

export interface PushCheckDueResponse {
  clientes_vencidos_o_hoy: number;
  clientes_notificados: number;
  dispositivos_enviados: number;
  suscripciones_activas: number;
  suscripciones_eliminadas: number;
  omitidos_por_duplicado: number;
  detalle: string[];
}

export interface ClientePayload {
  nombre: string;
  lugar?: string | null;
  telefono: string;
  frecuencia_pago: FrecuenciaPago;
  dia_pago_1?: number | null;
  dia_pago_2?: number | null;
  proxima_fecha_pago: string;
  monto_abono_pactado?: number | string | null;
  notas?: string | null;
}

export interface ProductoPayload {
  nombre: string;
  descripcion?: string | null;
  precio_actual: number | string;
  imagen_url?: string | null;
  stock?: number | null;
  motivo_cambio_precio?: string | null;
}

export interface CompraPayload {
  cliente_id: number;
  producto_id: number;
  cantidad: number;
  plazo_meses?: number | null;
  fecha_compra: string;
  notas?: string | null;
  primer_pago_modo?: PrimerPagoModo;
  proxima_fecha_pago_manual?: string | null;
  forzar_actualizar_fecha_vencida?: boolean;
}

export interface PagoPayload {
  cliente_id: number;
  monto: number | string;
  fecha_pago: string;
  metodo: MetodoPago;
  notas?: string | null;
  avanzar_fecha_pago: boolean;
}

export interface UploadImagenResponse {
  key: string;
  filename: string;
  imagen_url: string;
}
