/** Official HOOD / ALIMODES Telegram contact — single source of truth. */
export const OFFICIAL_TELEGRAM_USERNAME = 'alishojaeix';
export const OFFICIAL_TELEGRAM_URL = `https://t.me/${OFFICIAL_TELEGRAM_USERNAME}`;
export const OFFICIAL_TELEGRAM_HANDLE = `@${OFFICIAL_TELEGRAM_USERNAME}`;

/**
 * Resolve any admin/product-configured Telegram link to the official account.
 * Empty, malformed, placeholder or legacy values (e.g. old handles) all fall
 * back to OFFICIAL_TELEGRAM_URL, so no public CTA can point elsewhere.
 */
export function resolveTelegramUrl(configured?: string | null): string {
  const raw = (configured ?? '').trim();
  if (!raw) return OFFICIAL_TELEGRAM_URL;
  const match = raw.match(/^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/([A-Za-z0-9_]{4,32})\/?$/i);
  if (match && match[1].toLowerCase() === OFFICIAL_TELEGRAM_USERNAME) {
    return OFFICIAL_TELEGRAM_URL;
  }
  return OFFICIAL_TELEGRAM_URL;
}

/** Resolve a configured Telegram handle (`@name` or link) for display. */
export function resolveTelegramHandle(configured?: string | null): string {
  const raw = (configured ?? '').trim();
  if (!raw) return OFFICIAL_TELEGRAM_HANDLE;
  const linkMatch = raw.match(/^(?:https?:\/\/)?(?:www\.)?(?:t\.me|telegram\.me)\/([A-Za-z0-9_]{4,32})\/?$/i);
  const handle = linkMatch
    ? linkMatch[1]
    : raw.startsWith('@')
    ? raw.slice(1)
    : '';
  if (handle.toLowerCase() === OFFICIAL_TELEGRAM_USERNAME) {
    return OFFICIAL_TELEGRAM_HANDLE;
  }
  return OFFICIAL_TELEGRAM_HANDLE;
}
