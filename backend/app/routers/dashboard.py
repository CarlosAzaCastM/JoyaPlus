from __future__ import annotations

from datetime import date, timedelta
from decimal import Decimal

from fastapi import APIRouter, Depends
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Cliente, CompraCliente, PagoCliente, Producto
from app.schemas.crm import DashboardResponse, ProductoMasVendido
from app.services.finance import ZERO, build_clientes_con_saldo

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("", response_model=DashboardResponse)
def get_dashboard(db: Session = Depends(get_db)) -> DashboardResponse:
    hoy = date.today()
    inicio_mes = hoy.replace(day=1)

    clientes_activos_db = list(
        db.scalars(
            select(Cliente)
            .where(Cliente.activo.is_(True))
            .order_by(Cliente.proxima_fecha_pago.asc(), Cliente.nombre.asc())
        ).all()
    )
    enriched = build_clientes_con_saldo(db, clientes_activos_db, today=hoy)

    total_por_cobrar = sum(
        (c.saldo_pendiente for c in enriched if c.saldo_pendiente > ZERO), ZERO
    ).quantize(Decimal("0.01"))

    cobrado_mes_raw = db.scalar(
        select(func.coalesce(func.sum(PagoCliente.monto), ZERO)).where(
            PagoCliente.fecha_pago >= inicio_mes,
            PagoCliente.fecha_pago <= hoy,
        )
    )
    total_cobrado_mes = Decimal(cobrado_mes_raw or ZERO).quantize(Decimal("0.01"))

    pagos_vencidos_count = sum(1 for c in enriched if c.estado_pago == "vencido")
    clientes_con_atraso_count = sum(1 for c in enriched if c.pagos_atrasados > 0)
    total_pagos_atrasados = sum(c.pagos_atrasados for c in enriched)
    pagos_hoy_count = sum(1 for c in enriched if c.es_pago_hoy)
    pagos_proximos_count = sum(
        1 for c in enriched if c.estado_pago == "proximo" and not c.es_pago_hoy
    )

    ventana_dashboard = hoy + timedelta(days=7)
    clientes_por_cobrar = [
        c
        for c in enriched
        if c.saldo_pendiente > ZERO and c.proxima_fecha_pago <= ventana_dashboard
    ]

    top_rows = db.execute(
        select(
            Producto.id,
            Producto.nombre,
            Producto.imagen_url,
            Producto.precio_actual,
            func.coalesce(func.sum(CompraCliente.cantidad), 0).label("unidades"),
            func.coalesce(func.sum(CompraCliente.total), ZERO).label("total_vendido"),
        )
        .join(CompraCliente, CompraCliente.producto_id == Producto.id)
        .group_by(Producto.id)
        .order_by(desc("unidades"), desc("total_vendido"))
        .limit(6)
    ).all()

    productos_mas_vendidos = [
        ProductoMasVendido(
            producto_id=row.id,
            nombre=row.nombre,
            imagen_url=row.imagen_url,
            precio_actual=Decimal(row.precio_actual).quantize(Decimal("0.01")),
            unidades_vendidas=int(row.unidades),
            total_vendido=Decimal(row.total_vendido).quantize(Decimal("0.01")),
        )
        for row in top_rows
    ]

    return DashboardResponse(
        total_por_cobrar=total_por_cobrar,
        total_cobrado_mes=total_cobrado_mes,
        clientes_activos=len(enriched),
        pagos_vencidos_count=pagos_vencidos_count,
        clientes_con_atraso_count=clientes_con_atraso_count,
        total_pagos_atrasados=total_pagos_atrasados,
        pagos_hoy_count=pagos_hoy_count,
        pagos_proximos_count=pagos_proximos_count,
        clientes_por_cobrar=clientes_por_cobrar,
        productos_mas_vendidos=productos_mas_vendidos,
    )
