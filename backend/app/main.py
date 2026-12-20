from __future__ import annotations

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.routers import clientes, dashboard, media, operaciones, productos, push

settings = get_settings()

app = FastAPI(
    title="JoyaPlus+ CRM API",
    version="1.0.0",
    description="API REST para gestión de ventas de joyería, cobranza, catálogo y notificaciones Web Push.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(dashboard.router)
app.include_router(clientes.router)
app.include_router(productos.router)
app.include_router(operaciones.router)
app.include_router(push.router)
app.include_router(media.router)


@app.get("/api/health", tags=["Health"])
def health_check(db: Session = Depends(get_db)) -> dict[str, str]:
    try:
        db.execute(text("SELECT 1"))
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Error al conectar con PostgreSQL: {exc}",
        ) from exc

    return {
        "status": "ok",
        "database": "connected",
        "service": "JoyaPlus+ API",
    }
