from __future__ import annotations

from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Cliente, CompraCliente, PagoCliente, Producto
from app.schemas.crm import (
    CompraCreateRequest,
    CompraItemInput,
    CompraRead,
    PagoCreate,
    PagoCreateResponse,
    PagoRead,
)
from app.services.finance import ZERO, advance_payment_date, get_client_totals

router = APIRouter(prefix="/api", tags=["Compras y Pagos"])


@router.post("/compras", response_model=list[CompraRead], status_code=status.HTTP_201_CREATED)
def create_compras(payload: CompraCreateRequest, db: Session = Depends(get_db)) -> list[CompraRead]:
    cliente = db.get(Cliente, payload.cliente_id)
    if not cliente or not cliente.activo:
        raise HTTPException(status_code=404, detail="Cliente activo no encontrado.")

    items: list[CompraItemInput] = []
    if payload.items:
        items = payload.items
    elif payload.producto_id is not None and payload.cantidad is not None:
        items = [
            CompraItemInput(
                producto_id=payload.producto_id,
                cantidad=payload.cantidad,
                plazo_meses=payload.plazo_meses,
                notas=payload.notas,
            )
        ]
    else:
        raise HTTPException(
            status_code=422,
            detail="Debes indicar 'producto_id' y 'cantidad' o una lista de 'items'.",
        )

    created_pairs: list[tuple[CompraCliente, Producto]] = []
    for item in items:
        producto = db.get(Producto, item.producto_id)
        if not producto or not producto.activo:
            raise HTTPException(
                status_code=404,
                detail=f"Producto #{item.producto_id} no encontrado o inactivo.",
            )

        if producto.stock is not None:
            if producto.stock < item.cantidad:
                raise HTTPException(
                    status_code=400,
                    detail=(
                        f"Stock insuficiente para '{producto.nombre}'. "
                        f"Disponible: {producto.stock}, solicitado: {item.cantidad}."
                    ),
                )
            producto.stock -= item.cantidad

        precio_snapshot = Decimal(producto.precio_actual).quantize(Decimal("0.01"))
        total = (precio_snapshot * Decimal(item.cantidad)).quantize(Decimal("0.01"))

        compra = CompraCliente(
            cliente_id=cliente.id,
            producto_id=producto.id,
            cantidad=item.cantidad,
            precio_unitario_snapshot=precio_snapshot,
            total=total,
            plazo_meses=item.plazo_meses if item.plazo_meses is not None else payload.plazo_meses,
            fecha_compra=payload.fecha_compra,
            notas=item.notas if item.notas is not None else payload.notas,
        )
        db.add(compra)
        created_pairs.append((compra, producto))

    db.commit()

    response: list[CompraRead] = []
    for compra, producto in created_pairs:
        db.refresh(compra)
        response.append(
            CompraRead(
                id=compra.id,
                cliente_id=compra.cliente_id,
                producto_id=compra.producto_id,
                producto_nombre=producto.nombre,
                producto_imagen_url=producto.imagen_url,
                cantidad=compra.cantidad,
                precio_unitario_snapshot=compra.precio_unitario_snapshot,
                total=compra.total,
                plazo_meses=compra.plazo_meses,
                fecha_compra=compra.fecha_compra,
                notas=compra.notas,
                created_at=compra.created_at,
            )
        )
    return response


@router.post("/pagos", response_model=PagoCreateResponse, status_code=status.HTTP_201_CREATED)
def create_pago(payload: PagoCreate, db: Session = Depends(get_db)) -> PagoCreateResponse:
    cliente = db.get(Cliente, payload.cliente_id)
    if not cliente or not cliente.activo:
        raise HTTPException(status_code=404, detail="Cliente activo no encontrado.")

    pago = PagoCliente(
        cliente_id=cliente.id,
        monto=payload.monto,
        fecha_pago=payload.fecha_pago,
        metodo=payload.metodo,
        notas=payload.notas.strip() if payload.notas and payload.notas.strip() else None,
    )
    db.add(pago)
    db.flush()

    total_comprado, total_pagado, saldo_pendiente = get_client_totals(db, cliente.id)

    fecha_avanzada = False
    if payload.avanzar_fecha_pago and saldo_pendiente > ZERO:
        cliente.proxima_fecha_pago = advance_payment_date(
            cliente.proxima_fecha_pago, cliente.frecuencia_pago
        )
        fecha_avanzada = True

    db.commit()
    db.refresh(pago)
    db.refresh(cliente)

    return PagoCreateResponse(
        pago=PagoRead.model_validate(pago),
        total_comprado=total_comprado,
        total_pagado=total_pagado,
        saldo_pendiente=saldo_pendiente,
        proxima_fecha_pago=cliente.proxima_fecha_pago,
        fecha_avanzada=fecha_avanzada,
    )
