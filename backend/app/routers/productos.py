from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import HistorialPrecioProducto, Producto
from app.schemas.crm import (
    HistorialPrecioRead,
    ProductoCreate,
    ProductoRead,
    ProductoUpdate,
)

router = APIRouter(prefix="/api/productos", tags=["Productos"])


@router.get("", response_model=list[ProductoRead])
def list_productos(
    search: str | None = Query(default=None),
    incluir_inactivos: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> list[Producto]:
    stmt = select(Producto)
    if not incluir_inactivos:
        stmt = stmt.where(Producto.activo.is_(True))
    if search and search.strip():
        term = f"%{search.strip()}%"
        stmt = stmt.where(or_(Producto.nombre.ilike(term), Producto.descripcion.ilike(term)))

    stmt = stmt.order_by(Producto.nombre.asc())
    return list(db.scalars(stmt).all())


@router.post("", response_model=ProductoRead, status_code=status.HTTP_201_CREATED)
def create_producto(payload: ProductoCreate, db: Session = Depends(get_db)) -> Producto:
    producto = Producto(**payload.model_dump())
    db.add(producto)
    db.commit()
    db.refresh(producto)
    return producto


@router.get("/{producto_id}", response_model=ProductoRead)
def get_producto(producto_id: int, db: Session = Depends(get_db)) -> Producto:
    producto = db.get(Producto, producto_id)
    if not producto:
        raise HTTPException(status_code=404, detail="Producto no encontrado.")
    return producto


@router.put("/{producto_id}", response_model=ProductoRead)
@router.patch("/{producto_id}", response_model=ProductoRead)
def update_producto(
    producto_id: int, payload: ProductoUpdate, db: Session = Depends(get_db)
) -> Producto:
    producto = db.get(Producto, producto_id)
    if not producto:
        raise HTTPException(status_code=404, detail="Producto no encontrado.")

    updates = payload.model_dump(exclude_unset=True)
    motivo = updates.pop("motivo_cambio_precio", None)
    precio_anterior = producto.precio_actual
    nuevo_precio = updates.get("precio_actual")

    for field, value in updates.items():
        setattr(producto, field, value)

    producto.updated_at = datetime.now(timezone.utc)

    # Automatic atomic price change log in the same transaction
    if nuevo_precio is not None and nuevo_precio != precio_anterior:
        historial = HistorialPrecioProducto(
            producto_id=producto.id,
            precio_anterior=precio_anterior,
            precio_nuevo=nuevo_precio,
            motivo=motivo.strip() if isinstance(motivo, str) and motivo.strip() else None,
        )
        db.add(historial)

    db.commit()
    db.refresh(producto)
    return producto


@router.delete("/{producto_id}", status_code=status.HTTP_200_OK)
def soft_delete_producto(producto_id: int, db: Session = Depends(get_db)) -> dict[str, object]:
    producto = db.get(Producto, producto_id)
    if not producto:
        raise HTTPException(status_code=404, detail="Producto no encontrado.")

    producto.activo = False
    producto.updated_at = datetime.now(timezone.utc)
    db.commit()
    return {"id": producto.id, "activo": False, "message": "Producto desactivado correctamente."}


@router.get("/{producto_id}/historial-precios", response_model=list[HistorialPrecioRead])
def get_historial_precios(producto_id: int, db: Session = Depends(get_db)) -> list[HistorialPrecioProducto]:
    producto = db.get(Producto, producto_id)
    if not producto:
        raise HTTPException(status_code=404, detail="Producto no encontrado.")

    stmt = (
        select(HistorialPrecioProducto)
        .where(HistorialPrecioProducto.producto_id == producto_id)
        .order_by(HistorialPrecioProducto.created_at.desc(), HistorialPrecioProducto.id.desc())
    )
    return list(db.scalars(stmt).all())
