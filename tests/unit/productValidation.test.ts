import { describe, it, expect } from 'vitest';
import { toCents, validateProductInput } from '../../server/controllers/productController';

describe('product price validation (root cause: int4 overflow on price_cents)', () => {
  it('converts a 30,000,000 toman price to 3,000,000,000 cents (exceeds int4 max)', () => {
    expect(toCents(30000000)).toBe(3000000000);
    expect(3000000000).toBeGreaterThan(2147483647);
  });

  it('rejects non-numeric and negative prices', async () => {
    const mapped: Record<string, unknown> = {
      name: 'x', sku: 'x', slug: 'x', categoryId: 'cat-1', priceCents: 0, stock: 0,
    };
    const body: Record<string, any> = { price: 'abc' };
    const errors = await validateProductInput(body, mapped);
    expect(errors.some((e) => e.field === 'price' && e.code === 'INVALID_PRICE')).toBe(true);
  });

  it('rejects negative prices', async () => {
    const mapped: Record<string, unknown> = { name: 'x', sku: 'x', slug: 'x', categoryId: 'cat-1', priceCents: 0, stock: 0 };
    const errors = await validateProductInput({ ...mapped, price: -5000 } as any, mapped);
    expect(errors.some((e) => e.field === 'price')).toBe(true);
  });

  it('accepts a large valid price (30,000,000) with no validation error', async () => {
    const mapped: Record<string, unknown> = {
      name: 'Halden Peaks Residences', sku: 'HOOD-TPL-001', slug: 'halden-peaks-residences',
      categoryId: 'cat-1', priceCents: toCents(30000000), stock: 1,
    };
    const errors = await validateProductInput(
      { name: mapped.name, sku: mapped.sku, slug: mapped.slug, category: mapped.categoryId, price: 30000000, stock: 1 } as any,
      mapped,
    );
    expect(errors).toEqual([]);
  });

  it('rejects missing required fields', async () => {
    const mapped: Record<string, unknown> = { name: '', sku: '', slug: '', categoryId: null, priceCents: 0, stock: 0 };
    const errors = await validateProductInput({}, mapped);
    const fields = errors.map((e) => e.field);
    expect(fields).toContain('name');
    expect(fields).toContain('sku');
    expect(fields).toContain('slug');
    expect(fields).toContain('category');
  });

  it('rejects an unknown category', async () => {
    const mapped: Record<string, unknown> = { name: 'x', sku: 'x', slug: 'x', categoryId: null, priceCents: 0, stock: 0 };
    const errors = await validateProductInput({ category: '00000000-0000-0000-0000-000000000000' } as any, mapped);
    expect(errors.some((e) => e.field === 'category' && e.code === 'INVALID_CATEGORY')).toBe(true);
  });

  it('rejects invalid stock values', async () => {
    const mapped: Record<string, unknown> = { name: 'x', sku: 'x', slug: 'x', categoryId: 'cat-1', priceCents: 1000, stock: 0 };
    const badStock = await validateProductInput({ stock: 'abc' } as any, mapped);
    expect(badStock.some((e) => e.field === 'stock')).toBe(true);
    const negStock = await validateProductInput({ stock: -3 } as any, mapped);
    expect(negStock.some((e) => e.field === 'stock')).toBe(true);
  });

  it('rejects slugs with invalid characters', async () => {
    const mapped: Record<string, unknown> = { name: 'x', sku: 'x', slug: '', categoryId: 'cat-1', priceCents: 0, stock: 0 };
    const errors = await validateProductInput({ slug: 'Bad Slug!' } as any, mapped);
    expect(errors.some((e) => e.field === 'slug')).toBe(true);
  });

  it('accepts valid discount price not exceeding price', async () => {
    const mapped: Record<string, unknown> = { name: 'x', sku: 'x', slug: 'x', categoryId: 'c', priceCents: toCents(30000000), discountPriceCents: toCents(10000000), stock: 0 };
    const errors = await validateProductInput({ category: 'c', discountPrice: 10000000 } as any, mapped);
    expect(errors).toEqual([]);
  });

  it('rejects discount price exceeding the product price', async () => {
    const mapped: Record<string, unknown> = { name: 'x', sku: 'x', slug: 'x', categoryId: 'c', priceCents: toCents(30000000), discountPriceCents: toCents(40000000), stock: 0 };
    const errors = await validateProductInput({ category: 'c', discountPrice: 40000000 } as any, mapped);
    expect(errors.some((e) => e.field === 'discountPrice')).toBe(true);
  });
});
