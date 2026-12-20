import { Request, Response } from 'express';
import { query, transaction } from '../utils/db.js';
import { mapStoreSettingsToApi } from '../utils/apiMappers.js';

function serializeSettingValue(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

export class StoreSettingsController {
  getAll = async (_req: Request, res: Response): Promise<void> => {
    try {
      const result = await query('SELECT key, value FROM store_settings');
      const settings: Record<string, string> = {};
      for (const row of result.rows) {
        settings[row.key] = row.value;
      }
      res.status(200).json({ data: mapStoreSettingsToApi(settings) });
    } catch (error: any) {
      console.error('[storeSettings.getAll]', error);
      res
        .status(500)
        .json({ error: { code: 'FETCH_ERROR', message: 'Failed to load store settings' } });
    }
  };

  update = async (req: Request, res: Response): Promise<void> => {
    try {
      const { key, value } = req.body ?? {};
      const keyStr = String(key ?? '').trim();
      if (!keyStr) {
        res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'key is required' } });
        return;
      }
      const result = await query(
        `INSERT INTO store_settings (key, value)
         VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = CURRENT_TIMESTAMP
         RETURNING key, value`,
        [keyStr, serializeSettingValue(value)]
      );
      res.status(200).json({ data: result.rows[0] });
    } catch (error: any) {
      console.error('[storeSettings.update]', error);
      res.status(400).json({ error: { code: 'UPDATE_ERROR', message: error.message } });
    }
  };

  bulkUpdate = async (req: Request, res: Response): Promise<void> => {
    try {
      const { updates } = req.body ?? {};
      if (!Array.isArray(updates)) {
        res.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: 'updates must be an array' },
        });
        return;
      }
      for (const update of updates) {
        if (!update || !String(update.key ?? '').trim()) {
          res.status(400).json({
            error: { code: 'VALIDATION_ERROR', message: 'Each update requires a key' },
          });
          return;
        }
      }
      await transaction(async (client) => {
        for (const { key, value } of updates) {
          await client.query(
            `INSERT INTO store_settings (key, value)
             VALUES ($1, $2)
             ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = CURRENT_TIMESTAMP`,
            [String(key), serializeSettingValue(value)]
          );
        }
      });
      res.status(200).json({ data: { message: 'Store settings updated' } });
    } catch (error: any) {
      console.error('[storeSettings.bulkUpdate]', error);
      res.status(400).json({ error: { code: 'UPDATE_ERROR', message: error.message } });
    }
  };
}

export const storeSettingsController = new StoreSettingsController();
