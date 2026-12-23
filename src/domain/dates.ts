import type { DateRange, ISODate, TimeOfDay } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(date: Date): ISODate {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Convierte `YYYY-MM-DD` en una fecha local a medianoche. */
export function parseISODate(iso: ISODate): Date {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = parseISODate(value);
  return toISODate(date) === value && date.getFullYear() >= 1900;
}

export function isValidTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function todayISO(now: Date = new Date()): ISODate {
  return toISODate(now);
}

export function currentTime(now: Date = new Date()): TimeOfDay {
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function addDays(iso: ISODate, days: number): ISODate {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

/** Días entre dos fechas (b - a), ignorando horario de verano. */
export function diffDays(a: ISODate, b: ISODate): number {
  const ms = Date.UTC(...utcParts(b)) - Date.UTC(...utcParts(a));
  return Math.round(ms / 86_400_000);
}

function utcParts(iso: ISODate): [number, number, number] {
  const [y = 0, m = 1, d = 1] = iso.split('-').map(Number);
  return [y, m - 1, d];
}

export function daysInRange(range: DateRange): number {
  return diffDays(range.start, range.end) + 1;
}

export function isInRange(date: ISODate, range: DateRange): boolean {
  return date >= range.start && date <= range.end;
}

export type PeriodPreset = 'today' | 'week' | 'month' | 'lastMonth' | 'year' | 'custom';

export interface Period {
  preset: PeriodPreset;
  /** Solo se usa cuando `preset === 'custom'`. */
  custom?: DateRange;
}

export const PERIOD_LABELS: Record<PeriodPreset, string> = {
  today: 'Hoy',
  week: 'Semana',
  month: 'Mes',
  lastMonth: 'Mes anterior',
  year: 'Año',
  custom: 'Personalizado',
};

/** Resuelve un período a un rango concreto de fechas (semanas de lunes a domingo). */
export function resolvePeriod(period: Period, now: Date = new Date()): DateRange {
  const today = toISODate(now);
  switch (period.preset) {
    case 'today':
      return { start: today, end: today };
    case 'week': {
      const offset = (now.getDay() + 6) % 7;
      const start = addDays(today, -offset);
      return { start, end: addDays(start, 6) };
    }
    case 'month':
      return monthRange(now.getFullYear(), now.getMonth());
    case 'lastMonth':
      return monthRange(now.getFullYear(), now.getMonth() - 1);
    case 'year':
      return { start: `${now.getFullYear()}-01-01`, end: `${now.getFullYear()}-12-31` };
    case 'custom': {
      const custom = period.custom;
      if (!custom || !isValidISODate(custom.start) || !isValidISODate(custom.end)) {
        return { start: today, end: today };
      }
      return custom.start <= custom.end ? custom : { start: custom.end, end: custom.start };
    }
  }
}

function monthRange(year: number, month: number): DateRange {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  return { start: toISODate(first), end: toISODate(last) };
}

/**
 * Días transcurridos del rango hasta hoy (incluido). Para rangos pasados
 * cuenta el rango completo; para rangos futuros, también.
 */
export function elapsedDays(range: DateRange, today: ISODate): number {
  if (today < range.start || today > range.end) return daysInRange(range);
  return diffDays(range.start, today) + 1;
}

function lastDayOfMonth(iso: ISODate): ISODate {
  const d = parseISODate(iso);
  return toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

function addMonths(iso: ISODate, months: number): ISODate {
  const d = parseISODate(iso);
  return toISODate(new Date(d.getFullYear(), d.getMonth() + months, 1));
}

function monthIndex(iso: ISODate): number {
  const [y = 0, m = 1] = iso.split('-').map(Number);
  return y * 12 + (m - 1);
}

/**
 * Rango inmediatamente anterior y de la misma "forma": meses completos se
 * comparan con los meses completos anteriores (dic → nov, año → año anterior);
 * cualquier otro rango, con el mismo número de días justo antes.
 */
export function previousRange(range: DateRange): DateRange {
  const fullMonths = range.start.endsWith('-01') && range.end === lastDayOfMonth(range.end);
  if (fullMonths) {
    const months = monthIndex(range.end) - monthIndex(range.start) + 1;
    const start = addMonths(range.start, -months);
    return { start, end: lastDayOfMonth(addMonths(range.end, -months)) };
  }
  const length = daysInRange(range);
  return { start: addDays(range.start, -length), end: addDays(range.start, -1) };
}

export interface ComparisonRanges {
  current: DateRange;
  previous: DateRange;
  /** El período actual todavía está en curso (se compara la misma porción). */
  partial: boolean;
}

/**
 * Rangos comparables: si el período está en curso, compara solo los días
 * transcurridos (1–23 dic vs 1–23 nov) para no comparar un mes parcial con uno completo.
 */
export function comparisonRanges(range: DateRange, today: ISODate): ComparisonRanges {
  const previous = previousRange(range);
  if (today >= range.start && today < range.end) {
    const elapsed = diffDays(range.start, today);
    const end = addDays(previous.start, elapsed);
    return {
      current: { start: range.start, end: today },
      previous: { start: previous.start, end: end < previous.end ? end : previous.end },
      partial: true,
    };
  }
  return { current: range, previous, partial: false };
}

/** Día de la semana con lunes = 0 … domingo = 6. */
export function weekdayIndex(iso: ISODate): number {
  return (parseISODate(iso).getDay() + 6) % 7;
}

export const WEEKDAY_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const dayHeaderFormat = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
const shortFormat = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' });
const monthFormat = new Intl.DateTimeFormat('es-CO', { month: 'short', year: '2-digit' });

export function formatDayHeader(iso: ISODate, today: ISODate = todayISO()): string {
  if (iso === today) return 'Hoy';
  if (iso === addDays(today, -1)) return 'Ayer';
  return capitalize(dayHeaderFormat.format(parseISODate(iso)));
}

export function formatShortDate(iso: ISODate): string {
  return shortFormat.format(parseISODate(iso)).replace('.', '');
}

export function formatMonth(isoMonth: string): string {
  return monthFormat.format(parseISODate(`${isoMonth}-01`)).replace('.', '');
}

export function formatRange(range: DateRange): string {
  if (range.start === range.end) return formatShortDate(range.start);
  return `${formatShortDate(range.start)} – ${formatShortDate(range.end)}`;
}

export function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase('es-CO') + text.slice(1);
}
