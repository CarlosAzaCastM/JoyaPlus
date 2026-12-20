"""add_payment_days_and_recordatorio_tipo

Revision ID: 9c4f2a71d8e0
Revises: 25da8b4bbaf3
Create Date: 2026-12-20 16:45:00.000000
"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "9c4f2a71d8e0"
down_revision: Union[str, None] = "25da8b4bbaf3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Add custom/default biweekly payment days to clientes
    op.add_column("clientes", sa.Column("dia_pago_1", sa.Integer(), nullable=True))
    op.add_column("clientes", sa.Column("dia_pago_2", sa.Integer(), nullable=True))

    op.create_check_constraint(
        "ck_clientes_dia_pago_1",
        "clientes",
        "dia_pago_1 IS NULL OR (dia_pago_1 >= 1 AND dia_pago_1 <= 31)",
    )
    op.create_check_constraint(
        "ck_clientes_dia_pago_2",
        "clientes",
        "dia_pago_2 IS NULL OR (dia_pago_2 >= 1 AND dia_pago_2 <= 31)",
    )
    op.create_check_constraint(
        "ck_clientes_dias_pago_distintos",
        "clientes",
        "NOT (dia_pago_1 IS NOT NULL AND dia_pago_2 IS NOT NULL AND dia_pago_1 = dia_pago_2)",
    )

    # Backfill existing quincenal clients safely to days 1 and 16
    op.execute(
        sa.text(
            "UPDATE clientes "
            "SET dia_pago_1 = 1, dia_pago_2 = 16 "
            "WHERE frecuencia_pago = 'quincenal' AND dia_pago_1 IS NULL AND dia_pago_2 IS NULL"
        )
    )

    # 2. Distinguish payment reminders vs. payment history shares in recordatorios_log
    op.add_column(
        "recordatorios_log",
        sa.Column(
            "tipo",
            sa.String(length=30),
            nullable=False,
            server_default=sa.text("'recordatorio_pago'"),
        ),
    )
    op.create_check_constraint(
        "ck_recordatorios_log_tipo",
        "recordatorios_log",
        "tipo IN ('recordatorio_pago', 'historial_pagos')",
    )

    # Update partial unique index so push dedup only applies to recordatorio_pago
    op.drop_index(
        "uq_recordatorios_push_cliente_fecha",
        table_name="recordatorios_log",
        postgresql_where=sa.text("canal = 'push'"),
    )
    op.create_index(
        "uq_recordatorios_push_cliente_fecha",
        "recordatorios_log",
        ["cliente_id", "fecha_cobro_objetivo"],
        unique=True,
        postgresql_where=sa.text("canal = 'push' AND tipo = 'recordatorio_pago'"),
    )


def downgrade() -> None:
    op.drop_index(
        "uq_recordatorios_push_cliente_fecha",
        table_name="recordatorios_log",
        postgresql_where=sa.text("canal = 'push' AND tipo = 'recordatorio_pago'"),
    )
    op.create_index(
        "uq_recordatorios_push_cliente_fecha",
        "recordatorios_log",
        ["cliente_id", "fecha_cobro_objetivo"],
        unique=True,
        postgresql_where=sa.text("canal = 'push'"),
    )
    op.drop_constraint("ck_recordatorios_log_tipo", "recordatorios_log", type_="check")
    op.drop_column("recordatorios_log", "tipo")

    op.drop_constraint("ck_clientes_dias_pago_distintos", "clientes", type_="check")
    op.drop_constraint("ck_clientes_dia_pago_2", "clientes", type_="check")
    op.drop_constraint("ck_clientes_dia_pago_1", "clientes", type_="check")
    op.drop_column("clientes", "dia_pago_2")
    op.drop_column("clientes", "dia_pago_1")
