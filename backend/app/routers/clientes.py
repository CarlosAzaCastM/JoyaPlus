from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Body, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import Cliente, CompraCliente, PagoCliente, RecordatorioLog
from app.schemas.crm import (
    ClienteConSaldo,
    ClienteCreate,
    ClienteRead,
    ClienteResumenResponse,
    ClienteUpdate,
    CompraRead,
    EstadoPagoCliente,
    PagoRead,
    RecordatorioLogRead,
    WhatsappRecordatorioRequest,
)
from app.services.finance import (
    ZERO,
    build_clientes_con_saldo,
    compute_estado_pago,
    get_client_totals,
)
from app.services.payment_schedule import (
    calcular_pagos_atrasados,
    normalize_quincenal_days,
)

router = APIRouter(prefix="/api/clientes", tags=["Clientes"])


@router.get("", response_model=list[ClienteConSaldo])
def list_clientes(
    search: str | None = Query(default=None, description="Filtrar por nombre o lugar"),
    estado: EstadoPagoCliente | None = Query(default=None),
    incluir_inactivos: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> list[ClienteConSaldo]:
    stmt = select(Cliente)
    if not incluir_inactivos:
        stmt = stmt.where(Cliente.activo.is_(True))
    if search and search.strip():
        term = f"%{search.strip()}%"
        stmt = stmt.where(or_(Cliente.nombre.ilike(term), Cliente.lugar.ilike(term)))

    stmt = stmt.order_by(Cliente.proxima_fecha_pago.asc(), Cliente.nombre.asc())
    clientes = list(db.scalars(stmt).all())
    enriched = build_clientes_con_saldo(db, clientes)
    if estado is not None:
        enriched = [c for c in enriched if c.estado_pago == estado]
    return enriched


@router.post("", response_model=ClienteRead, status_code=status.HTTP_201_CREATED)
def create_cliente(payload: ClienteCreate, db: Session = Depends(get_db)) -> Cliente:
    cliente = Cliente(**payload.model_dump())
    db.add(cliente)
    db.commit()
    db.refresh(cliente)
    return cliente


@router.get("/{cliente_id}", response_model=ClienteRead)
def get_cliente(cliente_id: int, db: Session = Depends(get_db)) -> Cliente:
    cliente = db.get(Cliente, cliente_id)
    if not cliente:
        raise HTTPException(status_code=404, detail="Cliente no encontrado.")
    return cliente


@router.put("/{cliente_id}", response_model=ClienteRead)
@router.patch("/{cliente_id}", response_model=ClienteRead)
def update_cliente(
    cliente_id: int, payload: ClienteUpdate, db: Session = Depends(get_db)
) -> Cliente:
    cliente = db.get(Cliente, cliente_id)
    if not cliente:
        raise HTTPException(status_code=404, detail="Cliente no encontrado.")

    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(cliente, field, value)

    if cliente.frecuencia_pago == "quincenal":
        try:
            d1, d2 = normalize_quincenal_days(cliente.dia_pago_1, cliente.dia_pago_2)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        cliente.dia_pago_1 = d1
        cliente.dia_pago_2 = d2
    else:
        cliente.dia_pago_2 = None

    db.commit()
    db.refresh(cliente)
    return cliente


@router.delete("/{cliente_id}", status_code=status.HTTP_200_OK)
def soft_delete_cliente(cliente_id: int, db: Session = Depends(get_db)) -> dict[str, object]:
    cliente = db.get(Cliente, cliente_id)
    if not cliente:
        raise HTTPException(status_code=404, detail="Cliente no encontrado.")

    cliente.activo = False
    db.commit()
    return {"id": cliente.id, "activo": False, "message": "Cliente desactivado correctamente."}


@router.get("/{cliente_id}/resumen", response_model=ClienteResumenResponse)
def get_cliente_resumen(cliente_id: int, db: Session = Depends(get_db)) -> ClienteResumenResponse:
    cliente = db.get(Cliente, cliente_id)
    if not cliente:
        raise HTTPException(status_code=404, detail="Cliente no encontrado.")

    total_comprado, total_pagado, saldo_pendiente = get_client_totals(db, cliente.id)
    hoy = date.today()
    estado = compute_estado_pago(saldo_pendiente, cliente.proxima_fecha_pago, hoy)
    pagos_atrasados, fechas_atrasadas = calcular_pagos_atrasados(
        saldo_pendiente,
        cliente.proxima_fecha_pago,
        cliente.frecuencia_pago,
        cliente.dia_pago_1,
        cliente.dia_pago_2,
        hoy,
    )

    compras_db = list(
        db.scalars(
            select(CompraCliente)
            .options(selectinload(CompraCliente.producto))
            .where(CompraCliente.cliente_id == cliente.id)
            .order_by(CompraCliente.fecha_compra.desc(), CompraCliente.id.desc())
        ).all()
    )
    compras = [
        CompraRead(
            id=comp.id,
            cliente_id=comp.cliente_id,
            producto_id=comp.producto_id,
            producto_nombre=comp.producto.nombre if comp.producto else f"Producto #{comp.producto_id}",
            producto_imagen_url=comp.producto.imagen_url if comp.producto else None,
            cantidad=comp.cantidad,
            precio_unitario_snapshot=comp.precio_unitario_snapshot,
            total=comp.total,
            plazo_meses=comp.plazo_meses,
            fecha_compra=comp.fecha_compra,
            notas=comp.notas,
            created_at=comp.created_at,
        )
        for comp in compras_db
    ]

    pagos_db = list(
        db.scalars(
            select(PagoCliente)
            .where(PagoCliente.cliente_id == cliente.id)
            .order_by(PagoCliente.fecha_pago.desc(), PagoCliente.id.desc())
        ).all()
    )
    pagos = [PagoRead.model_validate(p) for p in pagos_db]

    recordatorios_db = list(
        db.scalars(
            select(RecordatorioLog)
            .where(RecordatorioLog.cliente_id == cliente.id)
            .order_by(RecordatorioLog.enviado_at.desc())
            .limit(25)
        ).all()
    )
    recordatorios = [RecordatorioLogRead.model_validate(r) for r in recordatorios_db]

    whatsapp_enviado = any(
        r.canal == "whatsapp"
        and r.tipo == "recordatorio_pago"
        and r.fecha_cobro_objetivo == cliente.proxima_fecha_pago
        for r in recordatorios_db
    )
    push_enviado = any(
        r.canal == "push"
        and r.tipo == "recordatorio_pago"
        and r.fecha_cobro_objetivo == cliente.proxima_fecha_pago
        for r in recordatorios_db
    )

    return ClienteResumenResponse(
        cliente=ClienteRead.model_validate(cliente),
        total_comprado=total_comprado,
        total_pagado=total_pagado,
        saldo_pendiente=saldo_pendiente,
        estado_pago=estado,
        es_pago_hoy=(saldo_pendiente > ZERO and cliente.proxima_fecha_pago == hoy),
        pagos_atrasados=pagos_atrasados,
        fechas_atrasadas=fechas_atrasadas,
        whatsapp_enviado_actual=whatsapp_enviado,
        push_enviado_actual=push_enviado,
        compras=compras,
        pagos=pagos,
        recordatorios=recordatorios,
    )


@router.post(
    "/{cliente_id}/recordatorios/whatsapp",
    response_model=RecordatorioLogRead,
    status_code=status.HTTP_201_CREATED,
)
def log_whatsapp_reminder(
    cliente_id: int,
    payload: WhatsappRecordatorioRequest | None = Body(default=None),
    db: Session = Depends(get_db),
) -> RecordatorioLog:
    cliente = db.get(Cliente, cliente_id)
    if not cliente:
        raise HTTPException(status_code=404, detail="Cliente no encontrado.")

    tipo = payload.tipo if payload else "recordatorio_pago"
    log_entry = RecordatorioLog(
        cliente_id=cliente.id,
        canal="whatsapp",
        tipo=tipo,
        fecha_cobro_objetivo=cliente.proxima_fecha_pago,
    )
    db.add(log_entry)
    db.commit()
    db.refresh(log_entry)
    return log_entry
