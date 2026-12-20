/**
 * Shared date normalization/validation helpers.
 *
 * Database DATE/TIMESTAMPTZ inputs must be validated before reaching
 * PostgreSQL. JavaScript's Date constructor normalizes impossible calendar
 * dates (e.g. 2026-02-31 -> 2026-03-03), so ISO strings are checked against
 * a UTC calendar round-trip first. Non-Gregorian strings (e.g. Jalali dates)
 * and localized date formats are rejected rather than guessed.
 */

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const ISO_DATE_PREFIX = /^(\d{4})-(\d{2})-(\d{2})(?:$|T|\s)/;

/**
 * Normalizes an ISO date or timestamp to YYYY-MM-DD for PostgreSQL DATE
 * columns. Returns null for empty, invalid, or non-ISO values.
 */
export function normalizeIsoDate(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return value.toISOString().slice(0, 10);
  }

  if (typeof value !== 'string') return null;
  const str = value.trim();
  if (!str) return null;

  const match = ISO_DATE_PREFIX.exec(str);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidCalendarDate(year, month, day)) return null;

  // A full timestamp suffix must also be parseable.
  if (str.length > 10 && Number.isNaN(new Date(str).getTime())) return null;

  return `${match[1]}-${match[2]}-${match[3]}`;
}

const ISO_TIMESTAMP =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

/**
 * Parses an ISO date/timestamp (including date-only YYYY-MM-DD) into a valid
 * Date for PostgreSQL TIMESTAMPTZ columns. Returns null for empty, invalid,
 * or non-ISO values.
 */
export function normalizeIsoTimestamp(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  if (typeof value !== 'string') return null;
  const str = value.trim();
  if (!str) return null;

  const match = ISO_TIMESTAMP.exec(str);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidCalendarDate(year, month, day)) return null;

  if (match[4] !== undefined) {
    const hour = Number(match[4]);
    const minute = Number(match[5]);
    const second = match[6] !== undefined ? Number(match[6]) : 0;
    if (hour > 23 || minute > 59 || second > 59) return null;
  }

  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
