import { Request, Response } from 'express';
import { query } from '../utils/db';
import { authenticate, authorize } from '../middleware/auth';
import { mapDiscountToApi } from '../utils/apiMappers';

export class DiscountController {
  getAll = async (_req: Request, res: Response): Promise<void> => {
    const result = await query('SELECT * FROM discount_codes ORDER BY created_at DESC');
    res.status(200).json({ data: result.rows.map((d) => mapDiscountToApi(d)) });
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const result = await query('SELECT * FROM discount_codes WHERE id = $1', [req.params.id]);
    if (!result.rows[0]) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Discount not found' } });
      return;
    }
    res.status(200).json({ data: mapDiscountToApi(result.rows[0]) });
  };

  create = async (req: Request, res: Response): Promise<void> => {
    try {
      const { code, type, valueCents, minPurchaseCents, maxDiscountCents, startDate, endDate, usageLimit, applicableProduct, applicableCategory, status } = req.body;
      const result = await query(
        `INSERT INTO discount_codes (code, type, value_cents, min_purchase_cents, max_discount_cents, start_date, end_date, usage_limit, applicable_product, applicable_category, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
        [code, type, valueCents, minPurchaseCents, maxDiscountCents, startDate, endDate, usageLimit, applicableProduct, applicableCategory, status]
      );
      res.status(201).json({ data: mapDiscountToApi(result.rows[0]) });
    } catch (error: any) {
      res.status(400).json({ error: { code: 'CREATE_ERROR', message: error.message } });
    }
  };

  update = async (req: Request, res: Response): Promise<void> => {
    try {
      const { code, type, valueCents, minPurchaseCents, maxDiscountCents, startDate, endDate, usageLimit, applicableProduct, applicableCategory, status } = req.body;
      const result = await query(
        `UPDATE discount_codes SET code = $2, type = $3, value_cents = $4, min_purchase_cents = $5, max_discount_cents = $6, start_date = $7, end_date = $8, usage_limit = $9, applicable_product = $10, applicable_category = $11, status = $12, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1 RETURNING *`,
        [req.params.id, code, type, valueCents, minPurchaseCents, maxDiscountCents, startDate, endDate, usageLimit, applicableProduct, applicableCategory, status]
      );
      if (!result.rows[0]) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Discount not found' } });
        return;
      }
      res.status(200).json({ data: mapDiscountToApi(result.rows[0]) });
    } catch (error: any) {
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
      res.status(200).json({ message: 'Discount deleted' });
    } catch (error: any) {
      res.status(500).json({ error: { code: 'DELETE_ERROR', message: error.message } });
    }
  };
}

export const discountController = new DiscountController();
