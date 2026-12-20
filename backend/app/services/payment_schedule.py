from __future__ import annotations

import calendar
from datetime import date
from decimal import Decimal

DEFAULT_QUINCENAL_DIA_1 = 1
DEFAULT_QUINCENAL_DIA_2 = 16
ZERO = Decimal("0.00")


def clamp_day_in_month(year: int, month: int, day: int) -> date:
    """Return a valid date in (year, month), clamping day to the month's real last day."""
    if day < 1 or day > 31:
        raise ValueError("El día de pago debe estar entre 1 y 31.")
    last_day = calendar.monthrange(year, month)[1]
    return date(year, month, min(day, last_day))


def _next_year_month(year: int, month: int) -> tuple[int, int]:
    if month == 12:
        return year + 1, 1
    return year, month + 1


def normalize_quincenal_days(
    dia_pago_1: int | None,
    dia_pago_2: int | None,
) -> tuple[int, int]:
    """Return ordered (d1, d2) for biweekly schedules, defaulting to (1, 16)."""
    if dia_pago_1 is None and dia_pago_2 is None:
        return DEFAULT_QUINCENAL_DIA_1, DEFAULT_QUINCENAL_DIA_2

    d1 = dia_pago_1 if dia_pago_1 is not None else DEFAULT_QUINCENAL_DIA_1
    d2 = dia_pago_2 if dia_pago_2 is not None else DEFAULT_QUINCENAL_DIA_2

    if not (1 <= d1 <= 31) or not (1 <= d2 <= 31):
        raise ValueError("Los días de pago quincenal deben estar entre 1 y 31.")
    if d1 == d2:
        raise ValueError("Los dos días de pago quincenal deben ser distintos.")

    return (d1, d2) if d1 < d2 else (d2, d1)


def siguiente_fecha_pago(
    fecha_base: date,
    frecuencia_pago: str,
    dia_pago_1: int | None = None,
    dia_pago_2: int | None = None,
) -> date:
    """Return the next scheduled payment date strictly after `fecha_base`."""
    if frecuencia_pago == "quincenal":
        d1, d2 = normalize_quincenal_days(dia_pago_1, dia_pago_2)
        cands = sorted(
            {
                clamp_day_in_month(fecha_base.year, fecha_base.month, d1),
                clamp_day_in_month(fecha_base.year, fecha_base.month, d2),
            }
        )
        for candidate in cands:
            if candidate > fecha_base:
                return candidate

        ny, nm = _next_year_month(fecha_base.year, fecha_base.month)
        return clamp_day_in_month(ny, nm, d1)

    if frecuencia_pago == "mensual":
        target_day = dia_pago_1 if dia_pago_1 is not None else fecha_base.day
        candidate = clamp_day_in_month(fecha_base.year, fecha_base.month, target_day)
        if candidate > fecha_base:
            return candidate
        ny, nm = _next_year_month(fecha_base.year, fecha_base.month)
        return clamp_day_in_month(ny, nm, target_day)

    raise ValueError(f"Frecuencia de pago no soportada: {frecuencia_pago}")


def calcular_pagos_atrasados(
    saldo_pendiente: Decimal,
    proxima_fecha_pago: date,
    frecuencia_pago: str,
    dia_pago_1: int | None = None,
    dia_pago_2: int | None = None,
    hoy: date | None = None,
) -> tuple[int, list[date]]:
    """Count overdue scheduled payment dates from `proxima_fecha_pago` (inclusive) up to yesterday."""
    if saldo_pendiente <= ZERO:
        return 0, []

    today = hoy or date.today()
    if proxima_fecha_pago >= today:
        return 0, []

    fechas: list[date] = []
    cursor = proxima_fecha_pago
    anchor_day_1 = (
        dia_pago_1
        if dia_pago_1 is not None
        else (proxima_fecha_pago.day if frecuencia_pago == "mensual" else None)
    )

    max_iterations = 400
    while cursor < today and len(fechas) < max_iterations:
        fechas.append(cursor)
        nxt = siguiente_fecha_pago(cursor, frecuencia_pago, anchor_day_1, dia_pago_2)
        if nxt <= cursor:
            break
        cursor = nxt

    return len(fechas), fechas
