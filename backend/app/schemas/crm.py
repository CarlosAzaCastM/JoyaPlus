from __future__ import annotations

import re
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.services.payment_schedule import normalize_quincenal_days

FrecuenciaPago = Literal["quincenal", "mensual"]
MetodoPago = Literal["efectivo", "transferencia", "tarjeta", "otro"]
CanalRecordatorio = Literal["push", "whatsapp"]
TipoRecordatorio = Literal["recordatorio_pago", "historial_pagos"]
EstadoPagoCliente = Literal["al_corriente", "proximo", "vencido", "liquidado"]
PrimerPagoModo = Literal["mantener", "siguiente_corte", "manual"]


def normalize_phone_mx(value: str) -> str:
    digits = re.sub(r"\D", "", value or "")
    if len(digits) == 10:
        return f"52{digits}"
    if len(digits) < 10 or len(digits) > 15:
        raise ValueError("El teléfono debe tener 10 dígitos nacionales o incluir lada internacional válida.")
    return digits


def quantize_money(value: Decimal | None) -> Decimal | None:
    if value is None:
        return None
    return value.quantize(Decimal("0.01"))


# --- Clientes ---


class ClienteBase(BaseModel):
    nombre: str = Field(..., min_length=1, max_length=200)
    lugar: str | None = Field(default=None, max_length=200)
    telefono: str = Field(..., min_length=10, max_length=30)
    frecuencia_pago: FrecuenciaPago
    dia_pago_1: int | None = Field(default=None, ge=1, le=31)
    dia_pago_2: int | None = Field(default=None, ge=1, le=31)
    proxima_fecha_pago: date
    monto_abono_pactado: Decimal | None = Field(default=None, ge=Decimal("0"))
    notas: str | None = None

    @field_validator("nombre")
    @classmethod
    def clean_nombre(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("El nombre del cliente es obligatorio.")
        return cleaned

    @field_validator("lugar", "notas")
    @classmethod
    def clean_optional_str(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None

    @field_validator("telefono")
    @classmethod
    def clean_telefono(cls, v: str) -> str:
        return normalize_phone_mx(v)

    @field_validator("monto_abono_pactado")
    @classmethod
    def round_abono(cls, v: Decimal | None) -> Decimal | None:
        return quantize_money(v)

    @model_validator(mode="after")
    def normalize_schedule_days(self) -> ClienteBase:
        if self.frecuencia_pago == "quincenal":
            d1, d2 = normalize_quincenal_days(self.dia_pago_1, self.dia_pago_2)
            self.dia_pago_1 = d1
            self.dia_pago_2 = d2
        else:
            self.dia_pago_2 = None
        return self


class ClienteCreate(ClienteBase):
    pass


class ClienteUpdate(BaseModel):
    nombre: str | None = Field(default=None, min_length=1, max_length=200)
    lugar: str | None = Field(default=None, max_length=200)
    telefono: str | None = Field(default=None, min_length=10, max_length=30)
    frecuencia_pago: FrecuenciaPago | None = None
    dia_pago_1: int | None = Field(default=None, ge=1, le=31)
    dia_pago_2: int | None = Field(default=None, ge=1, le=31)
    proxima_fecha_pago: date | None = None
    monto_abono_pactado: Decimal | None = Field(default=None, ge=Decimal("0"))
    notas: str | None = None
    activo: bool | None = None

    @field_validator("nombre")
    @classmethod
    def clean_nombre(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("El nombre no puede quedar vacío.")
        return cleaned

    @field_validator("telefono")
    @classmethod
    def clean_telefono(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return normalize_phone_mx(v)

    @field_validator("monto_abono_pactado")
    @classmethod
    def round_abono(cls, v: Decimal | None) -> Decimal | None:
        return quantize_money(v)


class ClienteRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: str
    lugar: str | None
    telefono: str
    frecuencia_pago: FrecuenciaPago
    dia_pago_1: int | None
    dia_pago_2: int | None
    proxima_fecha_pago: date
    monto_abono_pactado: Decimal | None
    notas: str | None
    activo: bool
    created_at: datetime


class ClienteConSaldo(ClienteRead):
    total_comprado: Decimal
    total_pagado: Decimal
    saldo_pendiente: Decimal
    estado_pago: EstadoPagoCliente
    es_pago_hoy: bool
    pagos_atrasados: int
    fechas_atrasadas: list[date]
    whatsapp_enviado_actual: bool
    push_enviado_actual: bool


# --- Productos ---


class ProductoBase(BaseModel):
    nombre: str = Field(..., min_length=1, max_length=200)
    descripcion: str | None = None
    precio_actual: Decimal = Field(..., ge=Decimal("0"))
    imagen_url: str | None = None
    stock: int | None = Field(default=None, ge=0)

    @field_validator("nombre")
    @classmethod
    def clean_nombre(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("El nombre del producto es obligatorio.")
        return cleaned

    @field_validator("descripcion", "imagen_url")
    @classmethod
    def clean_optional(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None

    @field_validator("precio_actual")
    @classmethod
    def round_precio(cls, v: Decimal) -> Decimal:
        return v.quantize(Decimal("0.01"))


class ProductoCreate(ProductoBase):
    pass


class ProductoUpdate(BaseModel):
    nombre: str | None = Field(default=None, min_length=1, max_length=200)
    descripcion: str | None = None
    precio_actual: Decimal | None = Field(default=None, ge=Decimal("0"))
    imagen_url: str | None = None
    stock: int | None = Field(default=None, ge=0)
    activo: bool | None = None
    motivo_cambio_precio: str | None = None

    @field_validator("nombre")
    @classmethod
    def clean_nombre(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("El nombre del producto no puede quedar vacío.")
        return cleaned

    @field_validator("precio_actual")
    @classmethod
    def round_precio(cls, v: Decimal | None) -> Decimal | None:
        return quantize_money(v)


class ProductoRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    nombre: str
    descripcion: str | None
    precio_actual: Decimal
    imagen_url: str | None
    stock: int | None
    activo: bool
    created_at: datetime
    updated_at: datetime


class HistorialPrecioRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    producto_id: int
    precio_anterior: Decimal
    precio_nuevo: Decimal
    motivo: str | None
    created_at: datetime


# --- Compras ---


class CompraItemInput(BaseModel):
    producto_id: int
    cantidad: int = Field(..., gt=0)
    plazo_meses: int | None = Field(default=None, gt=0)
    notas: str | None = None


class CompraCreateRequest(BaseModel):
    cliente_id: int
    producto_id: int | None = None
    cantidad: int | None = Field(default=None, gt=0)
    plazo_meses: int | None = Field(default=None, gt=0)
    fecha_compra: date = Field(default_factory=date.today)
    notas: str | None = None
    items: list[CompraItemInput] | None = None
    primer_pago_modo: PrimerPagoModo = "mantener"
    proxima_fecha_pago_manual: date | None = None
    forzar_actualizar_fecha_vencida: bool = False


class CompraRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    cliente_id: int
    producto_id: int
    producto_nombre: str
    producto_imagen_url: str | None = None
    cantidad: int
    precio_unitario_snapshot: Decimal
    total: Decimal
    plazo_meses: int | None
    fecha_compra: date
    notas: str | None
    created_at: datetime


# --- Pagos ---


class PagoCreate(BaseModel):
    cliente_id: int
    monto: Decimal = Field(..., gt=Decimal("0"))
    fecha_pago: date = Field(default_factory=date.today)
    metodo: MetodoPago = "efectivo"
    notas: str | None = None
    avanzar_fecha_pago: bool = True

    @field_validator("monto")
    @classmethod
    def round_monto(cls, v: Decimal) -> Decimal:
        return v.quantize(Decimal("0.01"))


class PagoUpdate(BaseModel):
    monto: Decimal | None = Field(default=None, gt=Decimal("0"))
    fecha_pago: date | None = None
    metodo: MetodoPago | None = None
    notas: str | None = None

    @field_validator("monto")
    @classmethod
    def round_monto(cls, v: Decimal | None) -> Decimal | None:
        return quantize_money(v)


class PagoRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    cliente_id: int
    monto: Decimal
    fecha_pago: date
    metodo: MetodoPago
    notas: str | None
    created_at: datetime


class PagoCreateResponse(BaseModel):
    pago: PagoRead
    total_comprado: Decimal
    total_pagado: Decimal
    saldo_pendiente: Decimal
    proxima_fecha_pago: date
    fecha_avanzada: bool


# --- Recordatorios ---


class WhatsappRecordatorioRequest(BaseModel):
    tipo: TipoRecordatorio = "recordatorio_pago"


class RecordatorioLogRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    cliente_id: int
    canal: CanalRecordatorio
    tipo: TipoRecordatorio
    fecha_cobro_objetivo: date
    enviado_at: datetime


class ClienteResumenResponse(BaseModel):
    cliente: ClienteRead
    total_comprado: Decimal
    total_pagado: Decimal
    saldo_pendiente: Decimal
    estado_pago: EstadoPagoCliente
    es_pago_hoy: bool
    pagos_atrasados: int
    fechas_atrasadas: list[date]
    whatsapp_enviado_actual: bool
    push_enviado_actual: bool
    compras: list[CompraRead]
    pagos: list[PagoRead]
    recordatorios: list[RecordatorioLogRead]


# --- Dashboard ---


class ProductoMasVendido(BaseModel):
    producto_id: int
    nombre: str
    imagen_url: str | None
    precio_actual: Decimal
    unidades_vendidas: int
    total_vendido: Decimal


class DashboardResponse(BaseModel):
    total_por_cobrar: Decimal
    total_cobrado_mes: Decimal
    clientes_activos: int
    pagos_vencidos_count: int
    clientes_con_atraso_count: int
    total_pagos_atrasados: int
    pagos_hoy_count: int
    pagos_proximos_count: int
    clientes_por_cobrar: list[ClienteConSaldo]
    productos_mas_vendidos: list[ProductoMasVendido]


# --- Push ---


class PushKeys(BaseModel):
    p256dh: str
    auth: str


class PushSubscribeRequest(BaseModel):
    endpoint: str
    keys: PushKeys
    user_agent: str | None = None


class PushUnsubscribeRequest(BaseModel):
    endpoint: str


class PushSubscriptionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    endpoint: str
    user_agent: str | None
    created_at: datetime


class PushCheckDueResponse(BaseModel):
    clientes_vencidos_o_hoy: int
    clientes_notificados: int
    dispositivos_enviados: int
    suscripciones_activas: int
    suscripciones_eliminadas: int
    omitidos_por_duplicado: int
    detalle: list[str]
