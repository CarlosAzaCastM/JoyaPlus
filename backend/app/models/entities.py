from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Cliente(Base):
    __tablename__ = "clientes"
    __table_args__ = (
        CheckConstraint(
            "frecuencia_pago IN ('quincenal', 'mensual')",
            name="ck_clientes_frecuencia_pago",
        ),
        CheckConstraint(
            "monto_abono_pactado IS NULL OR monto_abono_pactado >= 0",
            name="ck_clientes_monto_abono_pactado",
        ),
        CheckConstraint(
            "dia_pago_1 IS NULL OR (dia_pago_1 >= 1 AND dia_pago_1 <= 31)",
            name="ck_clientes_dia_pago_1",
        ),
        CheckConstraint(
            "dia_pago_2 IS NULL OR (dia_pago_2 >= 1 AND dia_pago_2 <= 31)",
            name="ck_clientes_dia_pago_2",
        ),
        CheckConstraint(
            "NOT (dia_pago_1 IS NOT NULL AND dia_pago_2 IS NOT NULL AND dia_pago_1 = dia_pago_2)",
            name="ck_clientes_dias_pago_distintos",
        ),
        Index("ix_clientes_proxima_fecha_pago", "proxima_fecha_pago"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    nombre: Mapped[str] = mapped_column(String(200), nullable=False)
    lugar: Mapped[str | None] = mapped_column(String(200), nullable=True)
    telefono: Mapped[str] = mapped_column(String(20), nullable=False)
    frecuencia_pago: Mapped[str] = mapped_column(String(20), nullable=False)
    dia_pago_1: Mapped[int | None] = mapped_column(Integer, nullable=True)
    dia_pago_2: Mapped[int | None] = mapped_column(Integer, nullable=True)
    proxima_fecha_pago: Mapped[date] = mapped_column(Date, nullable=False)
    monto_abono_pactado: Mapped[Decimal | None] = mapped_column(Numeric(12, 2), nullable=True)
    notas: Mapped[str | None] = mapped_column(Text, nullable=True)
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"), default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    compras: Mapped[list[CompraCliente]] = relationship(
        back_populates="cliente", cascade="all, delete-orphan"
    )
    pagos: Mapped[list[PagoCliente]] = relationship(
        back_populates="cliente", cascade="all, delete-orphan"
    )
    recordatorios: Mapped[list[RecordatorioLog]] = relationship(
        back_populates="cliente", cascade="all, delete-orphan"
    )


class Producto(Base):
    __tablename__ = "productos"
    __table_args__ = (
        CheckConstraint("precio_actual >= 0", name="ck_productos_precio_actual"),
        CheckConstraint("stock IS NULL OR stock >= 0", name="ck_productos_stock"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    nombre: Mapped[str] = mapped_column(String(200), nullable=False)
    descripcion: Mapped[str | None] = mapped_column(Text, nullable=True)
    precio_actual: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    imagen_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    stock: Mapped[int | None] = mapped_column(Integer, nullable=True)
    activo: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"), default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now(),
    )

    historial_precios: Mapped[list[HistorialPrecioProducto]] = relationship(
        back_populates="producto", cascade="all, delete-orphan"
    )
    compras: Mapped[list[CompraCliente]] = relationship(back_populates="producto")


class HistorialPrecioProducto(Base):
    __tablename__ = "historial_precios_producto"
    __table_args__ = (
        Index("ix_historial_precios_producto_id", "producto_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    producto_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("productos.id", ondelete="CASCADE"), nullable=False
    )
    precio_anterior: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    precio_nuevo: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    motivo: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    producto: Mapped[Producto] = relationship(back_populates="historial_precios")


class CompraCliente(Base):
    __tablename__ = "compras_cliente"
    __table_args__ = (
        CheckConstraint("cantidad > 0", name="ck_compras_cliente_cantidad"),
        CheckConstraint(
            "plazo_meses IS NULL OR plazo_meses > 0",
            name="ck_compras_cliente_plazo_meses",
        ),
        Index("ix_compras_cliente_cliente_id", "cliente_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    cliente_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("clientes.id", ondelete="RESTRICT"), nullable=False
    )
    producto_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("productos.id", ondelete="RESTRICT"), nullable=False
    )
    cantidad: Mapped[int] = mapped_column(Integer, nullable=False)
    precio_unitario_snapshot: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    total: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    plazo_meses: Mapped[int | None] = mapped_column(Integer, nullable=True)
    fecha_compra: Mapped[date] = mapped_column(Date, nullable=False)
    notas: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    cliente: Mapped[Cliente] = relationship(back_populates="compras")
    producto: Mapped[Producto] = relationship(back_populates="compras")


class PagoCliente(Base):
    __tablename__ = "pagos_cliente"
    __table_args__ = (
        CheckConstraint("monto > 0", name="ck_pagos_cliente_monto"),
        CheckConstraint(
            "metodo IN ('efectivo', 'transferencia', 'tarjeta', 'otro')",
            name="ck_pagos_cliente_metodo",
        ),
        Index("ix_pagos_cliente_cliente_id", "cliente_id"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    cliente_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("clientes.id", ondelete="RESTRICT"), nullable=False
    )
    monto: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    fecha_pago: Mapped[date] = mapped_column(Date, nullable=False)
    metodo: Mapped[str] = mapped_column(String(20), nullable=False)
    notas: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    cliente: Mapped[Cliente] = relationship(back_populates="pagos")


class RecordatorioLog(Base):
    __tablename__ = "recordatorios_log"
    __table_args__ = (
        CheckConstraint(
            "canal IN ('push', 'whatsapp')",
            name="ck_recordatorios_log_canal",
        ),
        CheckConstraint(
            "tipo IN ('recordatorio_pago', 'historial_pagos')",
            name="ck_recordatorios_log_tipo",
        ),
        Index(
            "ix_recordatorios_cliente_canal_fecha",
            "cliente_id",
            "canal",
            "fecha_cobro_objetivo",
        ),
        Index(
            "uq_recordatorios_push_cliente_fecha",
            "cliente_id",
            "fecha_cobro_objetivo",
            unique=True,
            postgresql_where=text("canal = 'push' AND tipo = 'recordatorio_pago'"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    cliente_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("clientes.id", ondelete="CASCADE"), nullable=False
    )
    canal: Mapped[str] = mapped_column(String(20), nullable=False)
    tipo: Mapped[str] = mapped_column(
        String(30),
        nullable=False,
        server_default=text("'recordatorio_pago'"),
        default="recordatorio_pago",
    )
    fecha_cobro_objetivo: Mapped[date] = mapped_column(Date, nullable=False)
    enviado_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    cliente: Mapped[Cliente] = relationship(back_populates="recordatorios")


class PushSubscription(Base):
    __tablename__ = "push_subscriptions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    endpoint: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    p256dh: Mapped[str] = mapped_column(Text, nullable=False)
    auth: Mapped[str] = mapped_column(Text, nullable=False)
    user_agent: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
