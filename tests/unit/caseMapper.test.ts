import { describe, it, expect } from 'vitest';
import { toCamelCase, toCamelCaseObject } from '../../server/utils/caseMapper';

describe('caseMapper', () => {
  describe('toCamelCase', () => {
    it('converts snake_case to camelCase', () => {
      expect(toCamelCase('price_cents')).toBe('priceCents');
      expect(toCamelCase('created_at')).toBe('createdAt');
      expect(toCamelCase('updated_at')).toBe('updatedAt');
      expect(toCamelCase('order_number')).toBe('orderNumber');
      expect(toCamelCase('provider_reference')).toBe('providerReference');
      expect(toCamelCase('callback_verified')).toBe('callbackVerified');
      expect(toCamelCase('idempotency_key')).toBe('idempotencyKey');
      expect(toCamelCase('total_spent_cents')).toBe('totalSpentCents');
    });

    it('handles already-camelCase strings', () => {
      expect(toCamelCase('priceCents')).toBe('priceCents');
      expect(toCamelCase('id')).toBe('id');
    });

    it('handles strings without underscores', () => {
      expect(toCamelCase('name')).toBe('name');
      expect(toCamelCase('email')).toBe('email');
    });

    it('handles empty string', () => {
      expect(toCamelCase('')).toBe('');
    });
  });

  describe('toCamelCaseObject', () => {
    it('converts flat object keys to camelCase', () => {
      const input = {
        price_cents: 1000,
        created_at: '2026-01-01',
        order_number: '#ALM-1085',
      };
      const result = toCamelCaseObject(input);
      expect(result).toEqual({
        priceCents: 1000,
        createdAt: '2026-01-01',
        orderNumber: '#ALM-1085',
      });
    });

    it('converts nested object keys to camelCase', () => {
      const input = {
        user: {
          first_name: 'John',
          last_name: 'Doe',
          email_address: 'john@example.com',
        },
      };
      const result = toCamelCaseObject(input);
      expect(result).toEqual({
        user: {
          firstName: 'John',
          lastName: 'Doe',
          emailAddress: 'john@example.com',
        },
      });
    });

    it('converts array of objects to camelCase', () => {
      const input = [
        { product_id: 1, unit_price_cents: 500 },
        { product_id: 2, unit_price_cents: 750 },
      ];
      const result = toCamelCaseObject(input);
      expect(result).toEqual([
        { productId: 1, unitPriceCents: 500 },
        { productId: 2, unitPriceCents: 750 },
      ]);
    });

    it('preserves non-object values', () => {
      expect(toCamelCaseObject(42)).toBe(42);
      expect(toCamelCaseObject('hello')).toBe('hello');
      expect(toCamelCaseObject(null)).toBeNull();
      expect(toCamelCaseObject(undefined)).toBeUndefined();
    });

    it('handles mixed nested arrays and objects', () => {
      const input = {
        order_items: [
          { product_id: 1, unit_price_cents: 1000 },
          { product_id: 2, unit_price_cents: 2000 },
        ],
        customer_info: {
          first_name: 'Jane',
          last_name: 'Smith',
        },
      };
      const result = toCamelCaseObject(input);
      expect(result).toEqual({
        orderItems: [
          { productId: 1, unitPriceCents: 1000 },
          { productId: 2, unitPriceCents: 2000 },
        ],
        customerInfo: {
          firstName: 'Jane',
          lastName: 'Smith',
        },
      });
    });

    it('does not mutate the original object', () => {
      const input = { price_cents: 1000 };
      const result = toCamelCaseObject(input);
      expect(input).toEqual({ price_cents: 1000 });
      expect(result).toEqual({ priceCents: 1000 });
      expect(input).not.toBe(result);
    });

    it('preserves Date instances instead of converting them to empty objects', () => {
      const createdAt = new Date('2026-01-01T10:00:00Z');
      const lastOrderDate = new Date('2026-02-03T12:00:00Z');
      const result = toCamelCaseObject({
        created_at: createdAt,
        customer: { last_order_date: lastOrderDate },
        dates: [createdAt, lastOrderDate],
      });
      expect(result.createdAt).toBeInstanceOf(Date);
      expect(result.createdAt).toBe(createdAt);
      expect(result.createdAt.toISOString()).toBe('2026-01-01T10:00:00.000Z');
      expect(result.customer.lastOrderDate).toBe(lastOrderDate);
      expect(result.dates).toEqual([createdAt, lastOrderDate]);
    });
  });
});
