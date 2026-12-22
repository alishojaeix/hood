import { describe, it, expect } from 'vitest';
import {
  OFFICIAL_TELEGRAM_HANDLE,
  OFFICIAL_TELEGRAM_URL,
  resolveTelegramHandle,
  resolveTelegramUrl,
} from '../../src/utils/telegram';

describe('telegram config — official account standardization', () => {
  it('exposes the official URL and handle', () => {
    expect(OFFICIAL_TELEGRAM_URL).toBe('https://t.me/alishojaeix');
    expect(OFFICIAL_TELEGRAM_HANDLE).toBe('@alishojaeix');
  });

  it('always resolves to the official URL, including legacy and invalid values', () => {
    expect(resolveTelegramUrl('https://t.me/alishojaeix')).toBe('https://t.me/alishojaeix');
    expect(resolveTelegramUrl('https://t.me/Alishojaeix')).toBe('https://t.me/alishojaeix');
    expect(resolveTelegramUrl('https://t.me/old_handle')).toBe('https://t.me/alishojaeix');
    expect(resolveTelegramUrl('')).toBe('https://t.me/alishojaeix');
    expect(resolveTelegramUrl(undefined)).toBe('https://t.me/alishojaeix');
    expect(resolveTelegramUrl('#')).toBe('https://t.me/alishojaeix');
  });

  it('always resolves the displayed handle to the official one', () => {
    expect(resolveTelegramHandle('@alishojaeix')).toBe('@alishojaeix');
    expect(resolveTelegramHandle('@Alishojaeix')).toBe('@alishojaeix');
    expect(resolveTelegramHandle('https://t.me/Alishojaeix')).toBe('@alishojaeix');
    expect(resolveTelegramHandle('@old_support')).toBe('@alishojaeix');
    expect(resolveTelegramHandle('')).toBe('@alishojaeix');
  });
});
