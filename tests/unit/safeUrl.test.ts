import { describe, it, expect } from 'vitest';
import { isSafeHttpUrl, normalizeSafeHttpUrl } from '../../server/utils/safeUrl.js';

describe('safeUrl - normalizeSafeHttpUrl', () => {
  it('accepts empty and nullish values', () => {
    expect(normalizeSafeHttpUrl(null)).toBe('');
    expect(normalizeSafeHttpUrl(undefined)).toBe('');
    expect(normalizeSafeHttpUrl('')).toBe('');
    expect(normalizeSafeHttpUrl('  ')).toBe('');
  });

  it('rejects non-string values', () => {
    expect(normalizeSafeHttpUrl(123)).toBeNull();
    expect(normalizeSafeHttpUrl({})).toBeNull();
  });

  it('accepts http and https URLs', () => {
    expect(normalizeSafeHttpUrl('https://example.com')).toBe('https://example.com');
    expect(normalizeSafeHttpUrl('http://localhost:3000/path?q=1')).toBe(
      'http://localhost:3000/path?q=1'
    );
  });

  it('rejects javascript, data, ftp and relative URLs', () => {
    expect(normalizeSafeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeSafeHttpUrl('data:text/html,<script>')).toBeNull();
    expect(normalizeSafeHttpUrl('ftp://example.com/file')).toBeNull();
    expect(normalizeSafeHttpUrl('/products/halden')).toBeNull();
    expect(normalizeSafeHttpUrl('//example.com/path')).toBeNull();
  });

  it('rejects whitespace and control characters', () => {
    expect(normalizeSafeHttpUrl('https://example.com\nalert(1)')).toBeNull();
    expect(normalizeSafeHttpUrl('https://example.com \t ')).toBeNull();
    expect(normalizeSafeHttpUrl('https://example.com\u0001path')).toBeNull();
  });

  it('rejects overly long URLs', () => {
    const long = 'https://' + 'a'.repeat(2040) + '.com';
    expect(normalizeSafeHttpUrl(long)).toBeNull();
  });

  it('rejects credentials in URLs', () => {
    expect(normalizeSafeHttpUrl('https://user:pass@example.com')).toBeNull();
  });
});

describe('safeUrl - isSafeHttpUrl', () => {
  it('returns boolean for valid and invalid inputs', () => {
    expect(isSafeHttpUrl('https://hood-gilt.vercel.app/preview/halden-peaks')).toBe(true);
    expect(isSafeHttpUrl('https://t.me/alishojaeix')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('')).toBe(true);
    expect(isSafeHttpUrl(null)).toBe(true);
  });
});
