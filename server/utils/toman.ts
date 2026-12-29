/**
 * Canonical money model for HOOD: integer Iranian Toman (تومان).
 *
 * The official currency unit throughout HOOD is Iranian Toman.
 * All monetary values are stored, transferred, calculated and displayed
 * as integer Toman. There is NO hidden multiplication by 100 and NO
 * floating-point financial arithmetic.
 *
 * If a payment gateway requires Iranian Rial (IRR), convert Toman → Rial
 * ONLY at the gateway integration boundary using the documented factor of 10
 * (1 Toman = 10 Rial). Never confuse Rial, Toman, or an arbitrary cents unit.
 */

// Maximum safe integer for monetary values. BIGINT in PostgreSQL is
// -2^63 .. 2^63-1, but we cap application-side at Number.MAX_SAFE_INTEGER
// to keep JavaScript arithmetic exact and avoid overflow.
export const MAX_TOMAN = Number.MAX_SAFE_INTEGER; // 9,007,199,254,740,991

// Conversion factor Toman → Rial (gateway boundary only).
export const TOMAN_TO_RIAL = 10;

/** Thrown when a monetary value is invalid. */
export class TomanError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TomanError';
  }
}

/**
 * Parse a value into an integer Toman.
 * Accepts: integer strings, whole numbers, or null/undefined → null.
 * Rejects: decimals (30,000,000.50), negatives where invalid, NaN, Infinity,
 * non-numeric strings, and values exceeding MAX_TOMAN.
 *
 * @param allowNegative - when false (default), negative values throw.
 * @param allowNull - when true, null/undefined/empty returns null instead of throwing.
 */
export function parseToman(
  value: unknown,
  options: { allowNegative?: boolean; allowNull?: boolean } = {}
): number | null {
  const { allowNegative = false, allowNull = false } = options;

  if (value === null || value === undefined || value === '') {
    if (allowNull) return null;
    throw new TomanError('Monetary value is required.');
  }

  // Reject booleans explicitly.
  if (typeof value === 'boolean') {
    throw new TomanError('Monetary value must be a number, not a boolean.');
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') {
      if (allowNull) return null;
      throw new TomanError('Monetary value is required.');
    }
    // Reject any string containing a decimal point or comma thousands separators
    // that are not part of a clean integer representation.
    if (/[,.]/.test(trimmed)) {
      // Allow only a plain integer string (no separators).
      throw new TomanError('Decimal or grouped monetary values are not allowed. Use integer Toman.');
    }
    if (!/^-?\d+$/.test(trimmed)) {
      throw new TomanError('Monetary value must be an integer.');
    }
  }

  const n = Number(value);
  if (!Number.isFinite(n) || !Number.isInteger(n)) {
    throw new TomanError('Monetary value must be a finite integer.');
  }

  if (!allowNegative && n < 0) {
    throw new TomanError('Negative monetary values are not allowed.');
  }

  if (n > MAX_TOMAN) {
    throw new TomanError(`Monetary value exceeds maximum safe integer (${MAX_TOMAN}).`);
  }

  return n;
}

/**
 * Validate that a value is a valid non-negative integer Toman.
 * Returns the normalized integer or null if allowNull and value is empty.
 * Throws TomanError on invalid input.
 */
export function validateToman(
  value: unknown,
  options: { allowNegative?: boolean; allowNull?: boolean } = {}
): number | null {
  return parseToman(value, options);
}

/**
 * Format an integer Toman amount for display using Persian/Arabic digits
 * and the "تومان" suffix. Mirrors src/utils/formatters.formatToman but
 * lives on the server for API-side formatting and receipts.
 *
 * @param short - when true, uses the "ت" abbreviation.
 */
export function formatToman(amount: number, short = false): string {
  if (!Number.isFinite(amount) || !Number.isInteger(amount)) {
    throw new TomanError('formatToman requires an integer Toman amount.');
  }
  const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  const formatted = Math.abs(amount).toLocaleString('en-US');
  const fa = formatted.replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
  const sign = amount < 0 ? '−' : '';
  return short ? `${sign}${fa} ت` : `${sign}${fa} تومان`;
}

/**
 * Calculate a discount amount in Toman.
 * - percentage: discount = floor(subtotal * percent / 100), capped at maxDiscount and subtotal.
 * - fixed: discount = value, capped at maxDiscount and subtotal.
 * Returns an integer Toman discount (never negative, never exceeds subtotal).
 */
export function calculateDiscountToman({
  type,
  value,
  subtotal,
  maxDiscount,
}: {
  type: 'percentage' | 'fixed';
  value: number; // percentage points (e.g. 20) or fixed Toman amount
  subtotal: number; // integer Toman
  maxDiscount?: number | null; // integer Toman cap
}): { discount: number; subtotal: number; total: number } {
  const sub = validateToman(subtotal, { allowNegative: false });
  const val = validateToman(value, { allowNegative: false });
  if (sub === null || val === null) {
    throw new TomanError('Discount calculation requires valid integer Toman values.');
  }

  let discount: number;
  if (type === 'percentage') {
    if (val > 100) {
      throw new TomanError('Percentage discount cannot exceed 100.');
    }
    // Integer arithmetic: floor(subtotal * percent / 100). No floating point.
    discount = Math.floor((sub * val) / 100);
  } else {
    discount = val;
  }

  discount = Math.max(0, discount);
  discount = Math.min(discount, sub); // never exceed subtotal

  if (maxDiscount != null) {
    const cap = validateToman(maxDiscount, { allowNegative: false });
    if (cap !== null) {
      discount = Math.min(discount, cap);
    }
  }

  const total = Math.max(0, sub - discount);
  return { discount, subtotal: sub, total };
}

/**
 * Calculate an order total in Toman from line items.
 * Each item: { unitPriceToman, quantity }.
 * Returns subtotal, discount, total as integer Toman.
 */
export function calculateOrderTotalToman({
  items,
  discount = 0,
}: {
  items: { unitPriceToman: number; quantity: number }[];
  discount?: number;
}): { subtotal: number; discount: number; total: number } {
  let subtotal = 0;
  for (const item of items) {
    const unit = validateToman(item.unitPriceToman, { allowNegative: false });
    const qty = validateToman(item.quantity, { allowNegative: false, allowNull: false });
    if (unit === null || qty === null) {
      throw new TomanError('Each order item needs a valid integer unitPriceToman and quantity.');
    }
    // Integer multiplication only. Check for overflow beyond MAX_TOMAN.
    const line = unit * qty;
    if (!Number.isFinite(line) || line > MAX_TOMAN) {
      throw new TomanError('Order line total exceeds maximum safe integer.');
    }
    subtotal += line;
    if (subtotal > MAX_TOMAN) {
      throw new TomanError('Order subtotal exceeds maximum safe integer.');
    }
  }

  const disc = validateToman(discount, { allowNegative: false, allowNull: true }) ?? 0;
  const appliedDiscount = Math.max(0, Math.min(disc, subtotal));
  const total = Math.max(0, subtotal - appliedDiscount);

  return { subtotal, discount: appliedDiscount, total };
}

/**
 * Convert Toman to Rial at the gateway integration boundary only.
 * 1 Toman = 10 Rial.
 */
export function tomanToRial(toman: number): number {
  const value = validateToman(toman, { allowNegative: false });
  if (value === null) {
    throw new TomanError('Cannot convert null Toman to Rial.');
  }
  const rial = value * TOMAN_TO_RIAL;
  if (rial > MAX_TOMAN) {
    throw new TomanError('Rial conversion exceeds maximum safe integer.');
  }
  return rial;
}

/**
 * Convert Rial to Toman at the gateway integration boundary only.
 * 1 Toman = 10 Rial. Rejects amounts not divisible by 10.
 */
export function rialToToman(rial: number): number {
  const value = validateToman(rial, { allowNegative: false });
  if (value === null) {
    throw new TomanError('Cannot convert null Rial to Toman.');
  }
  if (value % 10 !== 0) {
    throw new TomanError('Rial amount is not divisible by 10; cannot convert to whole Toman.');
  }
  return value / 10;
}
