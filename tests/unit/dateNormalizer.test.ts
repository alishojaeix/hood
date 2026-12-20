import { describe, it, expect } from 'vitest';
import {
  normalizeIsoDate,
  normalizeIsoTimestamp,
} from '../../server/utils/dateNormalizer';

describe('dateNormalizer - normalizeIsoDate', () => {
  it('accepts valid ISO calendar dates', () => {
    expect(normalizeIsoDate('2026-01-15')).toBe('2026-01-15');
    expect(normalizeIsoDate(' 2026-01-15 ')).toBe('2026-01-15');
    expect(normalizeIsoDate('2024-02-29')).toBe('2024-02-29');
  });

  it('extracts the date portion of ISO timestamps', () => {
    expect(normalizeIsoDate('2026-01-15T10:30:00Z')).toBe('2026-01-15');
    expect(normalizeIsoDate('2026-01-15T10:30:00.123+03:30')).toBe('2026-01-15');
    expect(normalizeIsoDate(new Date('2026-03-01T00:00:00Z'))).toBe('2026-03-01');
  });

  it('rejects impossible calendar dates instead of normalizing them', () => {
    expect(normalizeIsoDate('2026-02-31')).toBeNull();
    expect(normalizeIsoDate('2025-02-29')).toBeNull();
    expect(normalizeIsoDate('2026-13-01')).toBeNull();
    expect(normalizeIsoDate('2026-00-10')).toBeNull();
    expect(normalizeIsoDate('2026-04-31T10:00:00Z')).toBeNull();
  });

  it('rejects empty values, invalid dates, and non-ISO/Jalali strings', () => {
    expect(normalizeIsoDate(null)).toBeNull();
    expect(normalizeIsoDate(undefined)).toBeNull();
    expect(normalizeIsoDate('')).toBeNull();
    expect(normalizeIsoDate('1404/10/01')).toBeNull();
    expect(normalizeIsoDate('not-a-date')).toBeNull();
    expect(normalizeIsoDate(new Date('invalid'))).toBeNull();
    expect(normalizeIsoDate('2026-01-15T25:00:00Z')).toBeNull();
  });
});

describe('dateNormalizer - normalizeIsoTimestamp', () => {
  it('accepts ISO timestamps and date-only values', () => {
    expect(normalizeIsoTimestamp('2026-01-15T10:30:00Z')?.toISOString()).toBe(
      '2026-01-15T10:30:00.000Z'
    );
    expect(normalizeIsoTimestamp('2026-01-15')?.toISOString()).toBe(
      '2026-01-15T00:00:00.000Z'
    );
    const date = new Date('2026-01-15T10:30:00Z');
    expect(normalizeIsoTimestamp(date)).toBe(date);
  });

  it('rejects empty, invalid, and localized/non-Gregorian values', () => {
    expect(normalizeIsoTimestamp(null)).toBeNull();
    expect(normalizeIsoTimestamp(undefined)).toBeNull();
    expect(normalizeIsoTimestamp('')).toBeNull();
    expect(normalizeIsoTimestamp('2026-02-31T10:00:00Z')).toBeNull();
    expect(normalizeIsoTimestamp('2025-02-29')).toBeNull();
    expect(normalizeIsoTimestamp('2026-01-15T24:00:00Z')).toBeNull();
    expect(normalizeIsoTimestamp('2026-01-15T10:60:00Z')).toBeNull();
    expect(normalizeIsoTimestamp('1404/10/01')).toBeNull();
    expect(normalizeIsoTimestamp('January 15, 2026')).toBeNull();
    expect(normalizeIsoTimestamp(new Date('invalid'))).toBeNull();
  });
});
