import type { FrecuenciaPago } from "../types/crm";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function toIsoDate(year: number, month1Based: number, day: number): string {
  return `${year}-${pad2(month1Based)}-${pad2(day)}`;
}

function daysInMonth(year: number, month1Based: number): number {
  return new Date(year, month1Based, 0).getDate();
}

export function clampDayInMonth(year: number, month1Based: number, day: number): string {
  const safeDay = Math.min(Math.max(1, Math.trunc(day)), daysInMonth(year, month1Based));
  return toIsoDate(year, month1Based, safeDay);
}

function nextYearMonth(year: number, month1Based: number): [number, number] {
  if (month1Based === 12) return [year + 1, 1];
  return [year, month1Based + 1];
}

export function normalizeQuincenalDays(
  diaPago1: number | null | undefined,
  diaPago2: number | null | undefined
): [number, number] {
  const d1 = diaPago1 ?? 1;
  const d2 = diaPago2 ?? 16;
  return d1 <= d2 ? [d1, d2] : [d2, d1];
}

/**
 * Mirrors backend `siguiente_fecha_pago`: returns next scheduled date strictly after `fechaBaseIso`.
 */
export function siguienteFechaPago(
  fechaBaseIso: string,
  frecuencia: FrecuenciaPago,
  diaPago1?: number | null,
  diaPago2?: number | null
): string {
  const [yStr, mStr, dStr] = fechaBaseIso.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);

  if (!year || !month || !day) return fechaBaseIso;

  if (frecuencia === "quincenal") {
    const [d1, d2] = normalizeQuincenalDays(diaPago1, diaPago2);
    const cands = Array.from(
      new Set([clampDayInMonth(year, month, d1), clampDayInMonth(year, month, d2)])
    ).sort();

    for (const candidate of cands) {
      if (candidate > fechaBaseIso) {
        return candidate;
      }
    }
    const [ny, nm] = nextYearMonth(year, month);
    return clampDayInMonth(ny, nm, d1);
  }

  const targetDay = diaPago1 ?? day;
  const cand = clampDayInMonth(year, month, targetDay);
  if (cand > fechaBaseIso) {
    return cand;
  }
  const [ny, nm] = nextYearMonth(year, month);
  return clampDayInMonth(ny, nm, targetDay);
}

export function describeSchedule(
  frecuencia: FrecuenciaPago,
  diaPago1?: number | null,
  diaPago2?: number | null
): string {
  if (frecuencia === "quincenal") {
    const [d1, d2] = normalizeQuincenalDays(diaPago1, diaPago2);
    return `Quincenal (días ${d1} y ${d2})`;
  }
  return diaPago1 ? `Mensual (día ${diaPago1})` : "Mensual";
}
