import { Request, Response } from 'express';
import { query } from '../utils/db.js';
import { mapPaymentSettingsToApi } from '../utils/apiMappers.js';

function pickDefined(source: Record<string, any>, keys: string[]): unknown {
  for (const key of keys) {
    if (source[key] !== undefined) return source[key];
  }
  return undefined;
}

export class PaymentSettingsController {
  get = async (_req: Request, res: Response): Promise<void> => {
    try {
      const result = await query('SELECT * FROM payment_settings ORDER BY updated_at DESC LIMIT 1');
      if (!result.rows[0]) {
        res.status(200).json({ data: null });
        return;
      }
      res.status(200).json({ data: mapPaymentSettingsToApi(result.rows[0]) });
    } catch (error: any) {
      console.error('[paymentSettings.get]', error);
      res
        .status(500)
        .json({ error: { code: 'FETCH_ERROR', message: 'Failed to load payment settings' } });
    }
  };

  update = async (req: Request, res: Response): Promise<void> => {
    try {
      const body = req.body ?? {};
      const existingResult = await query(
        'SELECT * FROM payment_settings ORDER BY updated_at DESC LIMIT 1'
      );
      const existing = existingResult.rows[0] ?? null;

      const pick = (keys: string[], fallback: unknown) => {
        const value = pickDefined(body, keys);
        return value !== undefined ? value : fallback;
      };

      const cardNumber = String(
        pick(['cardNumber', 'card_number'], existing?.card_number ?? '') ?? ''
      );
      const accountHolder = String(
        pick(['accountHolder', 'account_holder'], existing?.account_holder ?? '') ?? ''
      );
      const bankName = String(pick(['bankName', 'bank_name'], existing?.bank_name ?? '') ?? '');
      const enabledValue = pick(['enabled'], existing?.enabled ?? false);
      const enabled = Boolean(enabledValue);
      const timeoutRaw = pick(
        ['timeoutMinutes', 'timeout_minutes'],
        existing?.timeout_minutes ?? 30
      );
      const timeoutMinutes = Math.max(1, Math.floor(Number(timeoutRaw) || 30));
      const telegramSupport = String(
        pick(['telegramSupport', 'telegram_support'], existing?.telegram_support ?? '') ?? ''
      );
      const instructions = String(
        pick(['instructions'], existing?.instructions ?? '') ?? ''
      );

      if (!existing) {
        const result = await query(
          `INSERT INTO payment_settings
            (card_number, account_holder, bank_name, enabled, timeout_minutes, telegram_support, instructions)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
          [cardNumber, accountHolder, bankName, enabled, timeoutMinutes, telegramSupport, instructions]
        );
        res.status(201).json({ data: mapPaymentSettingsToApi(result.rows[0]) });
        return;
      }

      const result = await query(
        `UPDATE payment_settings
         SET card_number = $2, account_holder = $3, bank_name = $4, enabled = $5,
             timeout_minutes = $6, telegram_support = $7, instructions = $8, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1 RETURNING *`,
        [
          existing.id,
          cardNumber,
          accountHolder,
          bankName,
          enabled,
          timeoutMinutes,
          telegramSupport,
          instructions,
        ]
      );
      res.status(200).json({ data: mapPaymentSettingsToApi(result.rows[0]) });
    } catch (error: any) {
      console.error('[paymentSettings.update]', error);
      res.status(400).json({ error: { code: 'UPDATE_ERROR', message: error.message } });
    }
  };
}

export const paymentSettingsController = new PaymentSettingsController();
