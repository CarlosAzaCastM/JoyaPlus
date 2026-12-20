from __future__ import annotations

from datetime import date
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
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
    PagoUpdate,
)
from app.services.finance import ZERO, advance_payment_date, get_client_totals
from app.services.payment_schedule import siguiente_fecha_pago

router = APIRouter(prefix="/api", tags=["Compras y Pagos"])


@router.post("/compras", response_model=list[CompraRead], status_code=status.HTTP_201_CREATED)
def create_compras(payload: CompraCreateRequest, db: Session = Depends(get_db)) -> list[CompraRead]:
    cliente = db.scalar(
        select(Cliente)
        .where(Cliente.id == payload.cliente_id, Cliente.activo.is_(True))
        .with_for_update()
    )
    if not cliente:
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

    _, _, saldo_previo = get_client_totals(db, cliente.id)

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

    # Optional first-payment date adjustment (safeguards existing overdue balances)
    tiene_fecha_vencida_activa = (
        saldo_previo > ZERO and cliente.proxima_fecha_pago < date.today()
    )
    puede_actualizar_fecha = (
        not tiene_fecha_vencida_activa or payload.forzar_actualizar_fecha_vencida
    )

    if payload.primer_pago_modo == "siguiente_corte" and puede_actualizar_fecha:
        cliente.proxima_fecha_pago = siguiente_fecha_pago(
            payload.fecha_compra,
            cliente.frecuencia_pago,
            cliente.dia_pago_1,
            cliente.dia_pago_2,
        )
    elif (
        payload.primer_pago_modo == "manual"
        and payload.proxima_fecha_pago_manual is not None
        and puede_actualizar_fecha
    ):
        cliente.proxima_fecha_pago = payload.proxima_fecha_pago_manual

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
    # Row-level lock on cliente prevents double-click / concurrent overpayment race conditions
    cliente = db.scalar(
        select(Cliente)
        .where(Cliente.id == payload.cliente_id, Cliente.activo.is_(True))
        .with_for_update()
    )
    if not cliente:
        raise HTTPException(status_code=404, detail="Cliente activo no encontrado.")

    _, _, saldo_actual = get_client_totals(db, cliente.id)

    if saldo_actual <= ZERO:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El cliente ya no tiene saldo pendiente.",
        )

    if payload.monto > saldo_actual:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"El monto supera el saldo pendiente actual de ${saldo_actual:,.2f}.",
        )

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
            cliente.proxima_fecha_pago,
            cliente.frecuencia_pago,
            cliente.dia_pago_1,
            cliente.dia_pago_2,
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


@router.put("/pagos/{pago_id}", response_model=PagoRead)
def update_pago(
    pago_id: int,
    payload: PagoUpdate,
    db: Session = Depends(get_db),
) -> PagoCliente:
    pago = db.get(PagoCliente, pago_id)
    if not pago:
        raise HTTPException(status_code=404, detail="Pago no encontrado.")

    # Lock parent client row before modifying payment amount
    cliente = db.scalar(
        select(Cliente).where(Cliente.id == pago.cliente_id).with_for_update()
    )
    if not cliente:
        raise HTTPException(status_code=404, detail="Cliente no encontrado.")

    updates = payload.model_dump(exclude_unset=True)
    if "monto" in updates and updates["monto"] is not None:
        total_comprado, total_pagado, _ = get_client_totals(db, cliente.id)
        pagado_sin_este = (total_pagado - pago.monto).quantize(Decimal("0.01"))
        max_permitido = (total_comprado - pagado_sin_este).quantize(Decimal("0.01"))
        if max_permitido <= ZERO:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="El cliente ya no tiene saldo pendiente.",
            )
        if updates["monto"] > max_permitido:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"El monto supera el saldo pendiente actual de ${max_permitido:,.2f}.",
            )

    for field, value in updates.items():
        setattr(pago, field, value)

    db.commit()
    db.refresh(pago)
    return pago
