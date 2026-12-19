import { Request, Response } from 'express';
import { query } from '../utils/db';
import { mapDiscountToApi } from '../utils/apiMappers';

function pickDefined(source: Record<string, any>, keys: string[]): unknown {
  for (const key of keys) {
    if (source[key] !== undefined) return source[key];
  }
  return undefined;
}

function toCentsOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

function normalizeDate(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  const str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? null : str.slice(0, 10);
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  // Non-Gregorian strings (e.g. Jalali UI dates) cannot be stored in a DATE column.
  return null;
}

function normalizeUsageLimit(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

function normalizeType(value: unknown, fallback = 'percentage'): string {
  const type = String(value ?? fallback);
  return type === 'fixed' ? 'fixed' : 'percentage';
}

function normalizeStatus(value: unknown, fallback = 'active'): string {
  const status = String(value ?? fallback);
  return ['active', 'expired', 'inactive'].includes(status) ? status : fallback;
}

export class DiscountController {
  getAll = async (_req: Request, res: Response): Promise<void> => {
    try {
      const result = await query('SELECT * FROM discount_codes ORDER BY created_at DESC');
      res.status(200).json({ data: result.rows.map((d) => mapDiscountToApi(d)) });
    } catch (error: any) {
      console.error('[discount.getAll]', error);
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to load discounts' } });
    }
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await query('SELECT * FROM discount_codes WHERE id = $1', [req.params.id]);
      if (!result.rows[0]) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Discount not found' } });
        return;
      }
      res.status(200).json({ data: mapDiscountToApi(result.rows[0]) });
    } catch (error: any) {
      console.error('[discount.getById]', error);
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to load discount' } });
    }
  };

  create = async (req: Request, res: Response): Promise<void> => {
    try {
      const body = req.body ?? {};
      const code = String(body.code ?? '').trim().toUpperCase();
      if (!code) {
        res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'code is required' } });
        return;
      }

      const valueCentsInput = pickDefined(body, ['valueCents', 'value_cents']);
      const valueInput = pickDefined(body, ['value']);
      const valueCents =
        valueCentsInput !== undefined
          ? Math.max(0, Math.round(Number(valueCentsInput) || 0))
          : Math.max(0, toCentsOrNull(valueInput) ?? 0);

      const minPurchaseCentsInput = pickDefined(body, ['minPurchaseCents', 'min_purchase_cents']);
      const minPurchaseInput = pickDefined(body, ['minPurchase', 'min_purchase']);
      const minPurchaseCents =
        minPurchaseCentsInput !== undefined
          ? Math.max(0, Math.round(Number(minPurchaseCentsInput) || 0))
          : Math.max(0, toCentsOrNull(minPurchaseInput) ?? 0);

      const maxDiscountCentsInput = pickDefined(body, ['maxDiscountCents', 'max_discount_cents']);
      const maxDiscountInput = pickDefined(body, ['maxDiscount', 'max_discount']);
      const maxDiscountCents =
        maxDiscountCentsInput !== undefined
          ? maxDiscountCentsInput === null || maxDiscountCentsInput === ''
            ? null
            : Math.max(0, Math.round(Number(maxDiscountCentsInput) || 0))
          : toCentsOrNull(maxDiscountInput);

      const startDate = normalizeDate(pickDefined(body, ['startDate', 'start_date']));
      const endDate = normalizeDate(pickDefined(body, ['endDate', 'end_date']));
      const usedCount = Math.max(0, Math.round(Number(pickDefined(body, ['usedCount', 'used_count']) ?? 0) || 0));
      const usageLimit = normalizeUsageLimit(pickDefined(body, ['usageLimit', 'usage_limit']));
      const applicableProduct =
        pickDefined(body, ['applicableProduct', 'applicable_product']) ?? null;
      const applicableCategory =
        pickDefined(body, ['applicableCategory', 'applicable_category']) ?? null;

      const result = await query(
        `INSERT INTO discount_codes
          (code, type, value_cents, min_purchase_cents, max_discount_cents, start_date, end_date, used_count, usage_limit, applicable_product, applicable_category, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING *`,
        [
          code,
          normalizeType(body.type),
          valueCents,
          minPurchaseCents,
          maxDiscountCents,
          startDate,
          endDate,
          usedCount,
          usageLimit,
          applicableProduct != null ? String(applicableProduct) : null,
          applicableCategory != null ? String(applicableCategory) : null,
          normalizeStatus(body.status),
        ]
      );
      res.status(201).json({ data: mapDiscountToApi(result.rows[0]) });
    } catch (error: any) {
      console.error('[discount.create]', error);
      res.status(400).json({ error: { code: 'CREATE_ERROR', message: error.message } });
    }
  };

  update = async (req: Request, res: Response): Promise<void> => {
    try {
      const existingResult = await query('SELECT * FROM discount_codes WHERE id = $1', [req.params.id]);
      const existing = existingResult.rows[0];
      if (!existing) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Discount not found' } });
        return;
      }

      const body = req.body ?? {};
      const code =
        body.code !== undefined ? String(body.code ?? '').trim().toUpperCase() : existing.code;
      if (!code) {
        res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'code is required' } });
        return;
      }

      const valueCentsInput = pickDefined(body, ['valueCents', 'value_cents']);
      const valueInput = pickDefined(body, ['value']);
      const valueCents =
        valueCentsInput !== undefined
          ? Math.max(0, Math.round(Number(valueCentsInput) || 0))
          : valueInput !== undefined
          ? Math.max(0, toCentsOrNull(valueInput) ?? 0)
          : existing.value_cents;

      const minPurchaseCentsInput = pickDefined(body, ['minPurchaseCents', 'min_purchase_cents']);
      const minPurchaseInput = pickDefined(body, ['minPurchase', 'min_purchase']);
      const minPurchaseCents =
        minPurchaseCentsInput !== undefined
          ? Math.max(0, Math.round(Number(minPurchaseCentsInput) || 0))
          : minPurchaseInput !== undefined
          ? Math.max(0, toCentsOrNull(minPurchaseInput) ?? 0)
          : existing.min_purchase_cents;

      const maxDiscountCentsInput = pickDefined(body, ['maxDiscountCents', 'max_discount_cents']);
      const maxDiscountInput = pickDefined(body, ['maxDiscount', 'max_discount']);
      const maxDiscountCents =
        maxDiscountCentsInput !== undefined
          ? maxDiscountCentsInput === null || maxDiscountCentsInput === ''
            ? null
            : Math.max(0, Math.round(Number(maxDiscountCentsInput) || 0))
          : maxDiscountInput !== undefined
          ? toCentsOrNull(maxDiscountInput)
          : existing.max_discount_cents;

      const startDateInput = pickDefined(body, ['startDate', 'start_date']);
      const endDateInput = pickDefined(body, ['endDate', 'end_date']);
      const startDate =
        startDateInput !== undefined ? normalizeDate(startDateInput) : existing.start_date;
      const endDate = endDateInput !== undefined ? normalizeDate(endDateInput) : existing.end_date;

      const usedCountInput = pickDefined(body, ['usedCount', 'used_count']);
      const usedCount =
        usedCountInput !== undefined
          ? Math.max(0, Math.round(Number(usedCountInput) || 0))
          : existing.used_count;

      const usageLimitInput = pickDefined(body, ['usageLimit', 'usage_limit']);
      const usageLimit =
        usageLimitInput !== undefined
          ? normalizeUsageLimit(usageLimitInput)
          : existing.usage_limit;

      const applicableProductInput = pickDefined(body, ['applicableProduct', 'applicable_product']);
      const applicableProduct =
        applicableProductInput !== undefined
          ? applicableProductInput != null
            ? String(applicableProductInput)
            : null
          : existing.applicable_product;

      const applicableCategoryInput = pickDefined(body, ['applicableCategory', 'applicable_category']);
      const applicableCategory =
        applicableCategoryInput !== undefined
          ? applicableCategoryInput != null
            ? String(applicableCategoryInput)
            : null
          : existing.applicable_category;

      const type = body.type !== undefined ? normalizeType(body.type, existing.type) : existing.type;
      const status =
        body.status !== undefined ? normalizeStatus(body.status, existing.status) : existing.status;

      const result = await query(
        `UPDATE discount_codes
         SET code = $2, type = $3, value_cents = $4, min_purchase_cents = $5, max_discount_cents = $6,
             start_date = $7, end_date = $8, used_count = $9, usage_limit = $10,
             applicable_product = $11, applicable_category = $12, status = $13, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1 RETURNING *`,
        [
          req.params.id,
          code,
          type,
          valueCents,
          minPurchaseCents,
          maxDiscountCents,
          startDate,
          endDate,
          usedCount,
          usageLimit,
          applicableProduct,
          applicableCategory,
          status,
        ]
      );
      res.status(200).json({ data: mapDiscountToApi(result.rows[0]) });
    } catch (error: any) {
      console.error('[discount.update]', error);
      res.status(400).json({ error: { code: 'UPDATE_ERROR', message: error.message } });
    }
  };

  delete = async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await query('DELETE FROM discount_codes WHERE id = $1', [req.params.id]);
      if ((result.rowCount ?? 0) === 0) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Discount not found' } });
        return;
      }
      res.status(200).json({ data: { message: 'Discount deleted' } });
    } catch (error: any) {
      console.error('[discount.delete]', error);
      res.status(500).json({ error: { code: 'DELETE_ERROR', message: error.message } });
    }
  };
}

export const discountController = new DiscountController();
