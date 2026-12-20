from __future__ import annotations

import hmac
import os

from fastapi import APIRouter, Body, Depends, Header, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import PushSubscription
from app.schemas.crm import (
    PushCheckDueResponse,
    PushSubscribeRequest,
    PushSubscriptionRead,
    PushUnsubscribeRequest,
)
from app.services.push import check_and_send_due_payment_pushes

router = APIRouter(prefix="/api/push", tags=["Push Notifications"])


def verify_cron_secret(
    x_cron_secret: str | None = Header(default=None, alias="X-Cron-Secret"),
) -> None:
    expected = (os.getenv("CRON_SECRET") or get_settings().CRON_SECRET or "").strip()
    if not expected:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="CRON_SECRET no está configurada en el servidor.",
        )

    if not x_cron_secret or not hmac.compare_digest(x_cron_secret, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Header X-Cron-Secret inválido o ausente.",
        )


@router.get("/vapid-public-key")
def get_vapid_public_key() -> dict[str, str]:
    settings = get_settings()
    if not settings.VAPID_PUBLIC_KEY:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Llave pública VAPID no configurada en el servidor.",
        )
    return {"public_key": settings.VAPID_PUBLIC_KEY}


@router.post("/subscribe", response_model=PushSubscriptionRead, status_code=status.HTTP_201_CREATED)
def subscribe_push(
    payload: PushSubscribeRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> PushSubscription:
    existing = db.scalar(
        select(PushSubscription).where(PushSubscription.endpoint == payload.endpoint)
    )
    user_agent = payload.user_agent or request.headers.get("user-agent")

    if existing:
        existing.p256dh = payload.keys.p256dh
        existing.auth = payload.keys.auth
        existing.user_agent = user_agent
        db.commit()
        db.refresh(existing)
        return existing

    subscription = PushSubscription(
        endpoint=payload.endpoint,
        p256dh=payload.keys.p256dh,
        auth=payload.keys.auth,
        user_agent=user_agent,
    )
    db.add(subscription)
    db.commit()
    db.refresh(subscription)
    return subscription


@router.delete("/unsubscribe", status_code=status.HTTP_200_OK)
def unsubscribe_push(
    endpoint: str | None = Query(default=None),
    payload: PushUnsubscribeRequest | None = Body(default=None),
    db: Session = Depends(get_db),
) -> dict[str, object]:
    target_endpoint = endpoint or (payload.endpoint if payload else None)
    if not target_endpoint:
        raise HTTPException(status_code=422, detail="Debes indicar el 'endpoint' a cancelar.")

    existing = db.scalar(
        select(PushSubscription).where(PushSubscription.endpoint == target_endpoint)
    )
    if not existing:
        return {"deleted": False, "message": "La suscripción no estaba registrada."}

    db.delete(existing)
    db.commit()
    return {"deleted": True, "message": "Suscripción Web Push eliminada."}


@router.post(
    "/check-due-payments",
    response_model=PushCheckDueResponse,
    dependencies=[Depends(verify_cron_secret)],
)
def trigger_due_payments_push(db: Session = Depends(get_db)) -> PushCheckDueResponse:
    return check_and_send_due_payment_pushes(db)
