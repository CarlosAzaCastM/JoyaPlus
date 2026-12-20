from __future__ import annotations

import unittest
from datetime import date
from decimal import Decimal

from app.services.payment_schedule import (
    calcular_pagos_atrasados,
    clamp_day_in_month,
    normalize_quincenal_days,
    siguiente_fecha_pago,
)


class PaymentScheduleTests(unittest.TestCase):
    def test_quincenal_default_1_y_16(self) -> None:
        self.assertEqual(
            siguiente_fecha_pago(date(2026, 12, 1), "quincenal", 1, 16),
            date(2026, 12, 16),
        )
        self.assertEqual(
            siguiente_fecha_pago(date(2026, 12, 10), "quincenal", 1, 16),
            date(2026, 12, 16),
        )
        self.assertEqual(
            siguiente_fecha_pago(date(2026, 12, 16), "quincenal", 1, 16),
            date(2027, 1, 1),
        )
        self.assertEqual(
            siguiente_fecha_pago(date(2026, 12, 20), "quincenal", None, None),
            date(2027, 1, 1),
        )

    def test_quincenal_custom_ordering_and_short_months(self) -> None:
        # Unordered custom days (30, 15) should normalize to (15, 30)
        self.assertEqual(normalize_quincenal_days(30, 15), (15, 30))
        self.assertEqual(
            siguiente_fecha_pago(date(2026, 2, 15), "quincenal", 30, 15),
            date(2026, 2, 28),  # 2026 is not leap year
        )
        self.assertEqual(
            siguiente_fecha_pago(date(2028, 2, 15), "quincenal", 15, 30),
            date(2028, 2, 29),  # 2028 is leap year
        )
        self.assertEqual(
            siguiente_fecha_pago(date(2026, 2, 28), "quincenal", 15, 30),
            date(2026, 3, 15),
        )
        self.assertEqual(
            siguiente_fecha_pago(date(2026, 4, 15), "quincenal", 15, 31),
            date(2026, 4, 30),
        )

    def test_quincenal_rejects_equal_days(self) -> None:
        with self.assertRaises(ValueError):
            normalize_quincenal_days(15, 15)

    def test_mensual_february_clamping(self) -> None:
        self.assertEqual(
            siguiente_fecha_pago(date(2026, 1, 31), "mensual", 31, None),
            date(2026, 2, 28),
        )
        self.assertEqual(
            siguiente_fecha_pago(date(2026, 2, 28), "mensual", 31, None),
            date(2026, 3, 31),
        )
        self.assertEqual(
            siguiente_fecha_pago(date(2026, 12, 5), "mensual", None, None),
            date(2027, 1, 5),
        )
        self.assertEqual(clamp_day_in_month(2026, 2, 31), date(2026, 2, 28))

    def test_pagos_atrasados_rules(self) -> None:
        # Paid off -> 0
        cnt, dates = calcular_pagos_atrasados(
            Decimal("0.00"), date(2026, 11, 16), "quincenal", 1, 16, hoy=date(2026, 12, 20)
        )
        self.assertEqual(cnt, 0)
        self.assertEqual(dates, [])

        # Due today -> 0 overdue
        cnt, dates = calcular_pagos_atrasados(
            Decimal("500.00"), date(2026, 12, 16), "quincenal", 1, 16, hoy=date(2026, 12, 16)
        )
        self.assertEqual(cnt, 0)
        self.assertEqual(dates, [])

        # Future due date -> 0 overdue
        cnt, dates = calcular_pagos_atrasados(
            Decimal("500.00"), date(2026, 12, 25), "quincenal", 1, 16, hoy=date(2026, 12, 20)
        )
        self.assertEqual(cnt, 0)

        # Prompt example: 1 & 16, hoy=2026-12-20, proxima=2026-11-16 -> 3 overdue
        cnt, dates = calcular_pagos_atrasados(
            Decimal("1200.00"), date(2026, 11, 16), "quincenal", 1, 16, hoy=date(2026, 12, 20)
        )
        self.assertEqual(cnt, 3)
        self.assertEqual(dates, [date(2026, 11, 16), date(2026, 12, 1), date(2026, 12, 16)])

        # Custom biweekly across February
        cnt, dates = calcular_pagos_atrasados(
            Decimal("800.00"), date(2026, 2, 15), "quincenal", 15, 30, hoy=date(2026, 3, 20)
        )
        self.assertEqual(cnt, 3)
        self.assertEqual(dates, [date(2026, 2, 15), date(2026, 2, 28), date(2026, 3, 15)])


if __name__ == "__main__":
    unittest.main()
