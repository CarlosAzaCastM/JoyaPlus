from __future__ import annotations

from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Cliente, CompraCliente, PagoCliente, RecordatorioLog
from app.schemas.crm import ClienteConSaldo, EstadoPagoCliente
from app.services.payment_schedule import (
    ZERO,
    calcular_pagos_atrasados,
    siguiente_fecha_pago,
)

PROXIMO_DIAS_VENTANA = 5


def compute_estado_pago(
    saldo_pendiente: Decimal,
    proxima_fecha_pago: date,
    today: date | None = None,
) -> EstadoPagoCliente:
    hoy = today or date.today()
    if saldo_pendiente <= ZERO:
        return "liquidado"
    if proxima_fecha_pago < hoy:
        return "vencido"
    if proxima_fecha_pago <= hoy + timedelta(days=PROXIMO_DIAS_VENTANA):
        return "proximo"
    return "al_corriente"


def advance_payment_date(
    current_date: date,
    frecuencia_pago: str,
    dia_pago_1: int | None = None,
    dia_pago_2: int | None = None,
) -> date:
    return siguiente_fecha_pago(current_date, frecuencia_pago, dia_pago_1, dia_pago_2)


def get_client_totals(db: Session, cliente_id: int) -> tuple[Decimal, Decimal, Decimal]:
    total_comprado = db.scalar(
        select(func.coalesce(func.sum(CompraCliente.total), ZERO)).where(
            CompraCliente.cliente_id == cliente_id
        )
    )
    total_pagado = db.scalar(
        select(func.coalesce(func.sum(PagoCliente.monto), ZERO)).where(
            PagoCliente.cliente_id == cliente_id
        )
    )
    tc = Decimal(total_comprado or ZERO).quantize(Decimal("0.01"))
    tp = Decimal(total_pagado or ZERO).quantize(Decimal("0.01"))
    saldo = (tc - tp).quantize(Decimal("0.01"))
    return tc, tp, saldo


def build_clientes_con_saldo(
    db: Session,
    clientes: list[Cliente],
    today: date | None = None,
) -> list[ClienteConSaldo]:
    if not clientes:
        return []

    hoy = today or date.today()
    ids = [c.id for c in clientes]

    compras_rows = db.execute(
        select(CompraCliente.cliente_id, func.coalesce(func.sum(CompraCliente.total), ZERO))
        .where(CompraCliente.cliente_id.in_(ids))
        .group_by(CompraCliente.cliente_id)
    ).all()
    compras_map = {cid: Decimal(val).quantize(Decimal("0.01")) for cid, val in compras_rows}

    pagos_rows = db.execute(
        select(PagoCliente.cliente_id, func.coalesce(func.sum(PagoCliente.monto), ZERO))
        .where(PagoCliente.cliente_id.in_(ids))
        .group_by(PagoCliente.cliente_id)
    ).all()
    pagos_map = {cid: Decimal(val).quantize(Decimal("0.01")) for cid, val in pagos_rows}

    # Only payment reminders count towards blocking/marking payment due notifications
    rec_rows = db.execute(
        select(
            RecordatorioLog.cliente_id,
            RecordatorioLog.canal,
            RecordatorioLog.fecha_cobro_objetivo,
        ).where(
            RecordatorioLog.cliente_id.in_(ids),
            RecordatorioLog.tipo == "recordatorio_pago",
        )
    ).all()
    rec_set = {(cid, canal, fecha) for cid, canal, fecha in rec_rows}

    result: list[ClienteConSaldo] = []
    for c in clientes:
        tc = compras_map.get(c.id, ZERO)
        tp = pagos_map.get(c.id, ZERO)
        saldo = (tc - tp).quantize(Decimal("0.01"))
        estado = compute_estado_pago(saldo, c.proxima_fecha_pago, hoy)
        pagos_atrasados, fechas_atrasadas = calcular_pagos_atrasados(
            saldo,
            c.proxima_fecha_pago,
            c.frecuencia_pago,
            c.dia_pago_1,
            c.dia_pago_2,
            hoy,
        )
        result.append(
            ClienteConSaldo(
                id=c.id,
                nombre=c.nombre,
                lugar=c.lugar,
                telefono=c.telefono,
                frecuencia_pago=c.frecuencia_pago,
                dia_pago_1=c.dia_pago_1,
                dia_pago_2=c.dia_pago_2,
                proxima_fecha_pago=c.proxima_fecha_pago,
                monto_abono_pactado=c.monto_abono_pactado,
                notas=c.notas,
                activo=c.activo,
                created_at=c.created_at,
                total_comprado=tc,
                total_pagado=tp,
                saldo_pendiente=saldo,
                estado_pago=estado,
                es_pago_hoy=(saldo > ZERO and c.proxima_fecha_pago == hoy),
                pagos_atrasados=pagos_atrasados,
                fechas_atrasadas=fechas_atrasadas,
                whatsapp_enviado_actual=(c.id, "whatsapp", c.proxima_fecha_pago) in rec_set,
                push_enviado_actual=(c.id, "push", c.proxima_fecha_pago) in rec_set,
            )
        )
    return result
