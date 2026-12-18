import { Request, Response } from 'express';
import { query } from '../utils/db';
import { authenticate, authorize } from '../middleware/auth';
import { mapPaymentSettingsToApi } from '../utils/apiMappers';

export class PaymentSettingsController {
  get = async (_req: Request, res: Response): Promise<void> => {
    const result = await query('SELECT * FROM payment_settings LIMIT 1');
    if (!result.rows[0]) {
      res.status(200).json({ data: null });
      return;
    }
    res.status(200).json({ data: mapPaymentSettingsToApi(result.rows[0]) });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    try {
      const { cardNumber, accountHolder, bankName, enabled, timeoutMinutes, telegramSupport, instructions } = req.body;

      const existing = await query('SELECT id FROM payment_settings LIMIT 1');
      if (existing.rows.length === 0) {
        const result = await query(
          `INSERT INTO payment_settings (card_number, account_holder, bank_name, enabled, timeout_minutes, telegram_support, instructions)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
          [cardNumber, accountHolder, bankName, enabled, timeoutMinutes, telegramSupport, instructions]
        );
        res.status(201).json({ data: mapPaymentSettingsToApi(result.rows[0]) });
      } else {
        const result = await query(
          `UPDATE payment_settings SET card_number = $2, account_holder = $3, bank_name = $4, enabled = $5, timeout_minutes = $6, telegram_support = $7, instructions = $8, updated_at = CURRENT_TIMESTAMP
           WHERE id = $1 RETURNING *`,
          [existing.rows[0].id, cardNumber, accountHolder, bankName, enabled, timeoutMinutes, telegramSupport, instructions]
        );
        res.status(200).json({ data: mapPaymentSettingsToApi(result.rows[0]) });
      }
    } catch (error: any) {
      res.status(400).json({ error: { code: 'UPDATE_ERROR', message: error.message } });
    }
  };
}

export const paymentSettingsController = new PaymentSettingsController();
