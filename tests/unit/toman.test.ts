import { describe, it, expect } from 'vitest';
import {
  parseToman,
  validateToman,
  formatToman,
  calculateDiscountToman,
  calculateOrderTotalToman,
  tomanToRial,
  rialToToman,
  TomanError,
  MAX_TOMAN,
  TOMAN_TO_RIAL,
} from '../../server/utils/toman';

describe('parseToman — canonical integer Toman parsing', () => {
  it('parses an integer toman value unchanged (no ×100)', () => {
    expect(parseToman(30000000)).toBe(30000000);
  });

  it('parses an integer toman string', () => {
    expect(parseToman('30000000')).toBe(30000000);
  });

  it('parses zero', () => {
    expect(parseToman(0)).toBe(0);
    expect(parseToman('0')).toBe(0);
  });

  it('rejects decimal toman', () => {
    expect(() => parseToman(30000000.5)).toThrow(TomanError);
    expect(() => parseToman('30000000.50')).toThrow(TomanError);
  });

  it('rejects negative values by default', () => {
    expect(() => parseToman(-5)).toThrow(TomanError);
    expect(() => parseToman('-1')).toThrow(TomanError);
  });

  it('accepts negative when allowNegative is true', () => {
    expect(parseToman(-5, { allowNegative: true })).toBe(-5);
  });

  it('rejects NaN, Infinity, booleans, and non-numeric strings', () => {
    expect(() => parseToman(NaN)).toThrow(TomanError);
    expect(() => parseToman(Infinity)).toThrow(TomanError);
    expect(() => parseToman(true)).toThrow(TomanError);
    expect(() => parseToman('abc')).toThrow(TomanError);
    expect(() => parseToman('')).toThrow(TomanError);
    expect(() => parseToman(null as unknown as number)).toThrow(TomanError);
  });

  it('rejects values exceeding MAX_TOMAN (overflow guard)', () => {
    expect(() => parseToman(MAX_TOMAN + 1)).toThrow(TomanError);
  });

  it('accepts MAX_TOMAN itself', () => {
    expect(parseToman(MAX_TOMAN)).toBe(MAX_TOMAN);
  });

  it('returns null for empty when allowNull is true', () => {
    expect(parseToman(null, { allowNull: true })).toBeNull();
    expect(parseToman(undefined, { allowNull: true })).toBeNull();
    expect(parseToman('', { allowNull: true })).toBeNull();
  });
});

describe('validateToman — canonical validation', () => {
  it('returns the integer for valid input', () => {
    expect(validateToman(30000000)).toBe(30000000);
  });

  it('returns null for empty when allowNull', () => {
    expect(validateToman(null, { allowNull: true })).toBeNull();
  });

  it('throws for invalid input', () => {
    expect(() => validateToman('not-a-number')).toThrow(TomanError);
    expect(() => validateToman(-100)).toThrow(TomanError);
  });
});

describe('formatToman — Persian digit display', () => {
  it('formats toman with Persian digits and تومان suffix', () => {
    expect(formatToman(30000000)).toBe('۳۰,۰۰۰,۰۰۰ تومان');
  });

  it('formats with abbreviations in short mode', () => {
    expect(formatToman(30000000, true)).toBe('۳۰,۰۰۰,۰۰۰ ت');
  });

  it('formats zero', () => {
    expect(formatToman(0)).toBe('۰ تومان');
  });

  it('throws for non-integer', () => {
    expect(() => formatToman(1.5)).toThrow(TomanError);
  });
});

describe('calculateDiscountToman — integer discount math', () => {
  it('computes percentage discount with integer arithmetic', () => {
    const { discount, subtotal, total } = calculateDiscountToman({
      type: 'percentage',
      value: 20,
      subtotal: 30000000,
    });
    expect(discount).toBe(6000000); // 20% of 30,000,000
    expect(subtotal).toBe(30000000);
    expect(total).toBe(24000000);
  });

  it('caps percentage discount at subtotal (100% → free)', () => {
    const { discount, total } = calculateDiscountToman({
      type: 'percentage',
      value: 100,
      subtotal: 30000000,
    });
    expect(discount).toBe(30000000);
    expect(total).toBe(0);
  });

  it('computes fixed discount capped at maxDiscount and subtotal', () => {
    const { discount, total } = calculateDiscountToman({
      type: 'fixed',
      value: 5000000,
      subtotal: 30000000,
      maxDiscount: 2000000,
    });
    expect(discount).toBe(2000000); // capped at maxDiscount
    expect(total).toBe(28000000);
  });

  it('never returns negative discount or total', () => {
    const { discount, total } = calculateDiscountToman({
      type: 'fixed',
      value: 999999999,
      subtotal: 30000000,
    });
    expect(discount).toBe(30000000);
    expect(total).toBe(0);
  });

  it('rejects percentage over 100', () => {
    expect(() =>
      calculateDiscountToman({ type: 'percentage', value: 101, subtotal: 30000000 })
    ).toThrow(TomanError);
  });
});

describe('calculateOrderTotalToman — integer order math', () => {
  it('sums line items in integer toman with no floating point', () => {
    const { subtotal, discount, total } = calculateOrderTotalToman({
      items: [
        { unitPriceToman: 30000000, quantity: 1 },
        { unitPriceToman: 1500000, quantity: 2 },
      ],
    });
    expect(subtotal).toBe(33000000); // 30,000,000 + 2*1,500,000
    expect(discount).toBe(0);
    expect(total).toBe(33000000);
  });

  it('applies a toman discount', () => {
    const { total } = calculateOrderTotalToman({
      items: [{ unitPriceToman: 30000000, quantity: 1 }],
      discount: 5000000,
    });
    expect(total).toBe(25000000);
  });

  it('rejects overflow beyond MAX_TOMAN', () => {
    expect(() =>
      calculateOrderTotalToman({
        items: [{ unitPriceToman: MAX_TOMAN, quantity: 2 }],
      })
    ).toThrow(TomanError);
  });
});

describe('toman ↔ rial gateway boundary (factor of 10)', () => {
  it('converts toman to rial at the boundary only', () => {
    expect(tomanToRial(30000000)).toBe(300000000); // 30,000,000 Toman × 10 = 300,000,000 Rial
    expect(TOMAN_TO_RIAL).toBe(10);
  });

  it('converts rial to toman when divisible by 10', () => {
    expect(rialToToman(300000000)).toBe(30000000);
  });

  it('rejects rial not divisible by 10', () => {
    expect(() => rialToToman(300000001)).toThrow(TomanError);
  });

  it('rejects negative rial/toman', () => {
    expect(() => tomanToRial(-5)).toThrow(TomanError);
    expect(() => rialToToman(-5)).toThrow(TomanError);
  });
});
