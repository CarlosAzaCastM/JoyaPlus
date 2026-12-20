from __future__ import annotations

import json
import logging
from datetime import date
from decimal import Decimal

from pywebpush import WebPushException, webpush
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models import Cliente, PushSubscription, RecordatorioLog
from app.schemas.crm import PushCheckDueResponse
from app.services.finance import ZERO, build_clientes_con_saldo

logger = logging.getLogger(__name__)


def format_mxn(amount: Decimal) -> str:
    return f"${amount:,.2f}"


def check_and_send_due_payment_pushes(db: Session, today: date | None = None) -> PushCheckDueResponse:
    settings = get_settings()
    hoy = today or date.today()

    # Covers all active clients whose due cut falls today (day 1, day 16, custom, or monthly) or earlier
    clientes_activos = list(
        db.scalars(
            select(Cliente)
            .where(Cliente.activo.is_(True), Cliente.proxima_fecha_pago <= hoy)
            .order_by(Cliente.proxima_fecha_pago.asc(), Cliente.nombre.asc())
        ).all()
    )
    enriched = build_clientes_con_saldo(db, clientes_activos, today=hoy)
    due_clients = [c for c in enriched if c.saldo_pendiente > ZERO]

    subscriptions = list(db.scalars(select(PushSubscription)).all())
    stale_ids: set[int] = set()
    clientes_notificados = 0
    dispositivos_enviados = 0
    omitidos_duplicado = 0
    detalle: list[str] = []

    if not settings.VAPID_PUBLIC_KEY or not settings.VAPID_PRIVATE_KEY:
        return PushCheckDueResponse(
            clientes_vencidos_o_hoy=len(due_clients),
            clientes_notificados=0,
            dispositivos_enviados=0,
            suscripciones_activas=len(subscriptions),
            suscripciones_eliminadas=0,
            omitidos_por_duplicado=0,
            detalle=["Llaves VAPID no configuradas en el servidor."],
        )

    for cliente in due_clients:
        if cliente.push_enviado_actual:
            omitidos_duplicado += 1
            continue

        if not subscriptions:
            detalle.append(f"{cliente.nombre}: sin dispositivos suscritos para enviar push.")
            continue

        abono_txt = (
            f" Abono sugerido: {format_mxn(cliente.monto_abono_pactado)}."
            if cliente.monto_abono_pactado and cliente.monto_abono_pactado > ZERO
            else ""
        )
        if cliente.es_pago_hoy:
            estado_label = "Toca pagar hoy"
            atraso_txt = ""
        else:
            estado_label = "Pago vencido"
            atraso_txt = (
                f" ({cliente.pagos_atrasados} "
                f"{'pago atrasado' if cliente.pagos_atrasados == 1 else 'pagos atrasados'})"
                if cliente.pagos_atrasados > 0
                else ""
            )

        payload = json.dumps(
            {
                "title": f"JoyaPlus+ · {estado_label}: {cliente.nombre}",
                "body": f"Saldo pendiente: {format_mxn(cliente.saldo_pendiente)}{atraso_txt}.{abono_txt}",
                "url": f"/clientes/{cliente.id}",
                "cliente_id": cliente.id,
                "tag": f"joyaplus-cobro-{cliente.id}-{cliente.proxima_fecha_pago.isoformat()}",
            },
            ensure_ascii=False,
        )

        sent_for_client = 0
        for sub in subscriptions:
            if sub.id in stale_ids:
                continue
            try:
                webpush(
                    subscription_info={
                        "endpoint": sub.endpoint,
                        "keys": {"p256dh": sub.p256dh, "auth": sub.auth},
                    },
                    data=payload,
                    vapid_private_key=settings.VAPID_PRIVATE_KEY,
                    vapid_claims={"sub": settings.VAPID_SUBJECT},
                    ttl=86400,
                )
                sent_for_client += 1
                dispositivos_enviados += 1
            except WebPushException as exc:
                status_code = exc.response.status_code if exc.response is not None else None
                logger.warning("WebPush error (%s) for subscription %s: %s", status_code, sub.id, exc)
                if status_code in (404, 410):
                    stale_ids.add(sub.id)
            except Exception as exc:  # pragma: no cover - defensive runtime safeguard
                logger.exception("Unexpected error sending push to subscription %s: %s", sub.id, exc)

        if sent_for_client > 0:
            log_entry = RecordatorioLog(
                cliente_id=cliente.id,
                canal="push",
                tipo="recordatorio_pago",
                fecha_cobro_objetivo=cliente.proxima_fecha_pago,
            )
            db.add(log_entry)
            try:
                db.commit()
                clientes_notificados += 1
                detalle.append(
                    f"{cliente.nombre}: enviado a {sent_for_client} dispositivo(s)."
                )
            except IntegrityError:
                db.rollback()
                omitidos_duplicado += 1

    if stale_ids:
        for sub in subscriptions:
            if sub.id in stale_ids:
                db.delete(sub)
        db.commit()

    return PushCheckDueResponse(
        clientes_vencidos_o_hoy=len(due_clients),
        clientes_notificados=clientes_notificados,
        dispositivos_enviados=dispositivos_enviados,
        suscripciones_activas=len(subscriptions) - len(stale_ids),
        suscripciones_eliminadas=len(stale_ids),
        omitidos_por_duplicado=omitidos_duplicado,
        detalle=detalle,
    )
