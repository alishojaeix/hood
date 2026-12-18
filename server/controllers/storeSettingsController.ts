import { Request, Response } from 'express';
import { query } from '../utils/db';
import { authenticate, authorize } from '../middleware/auth';
import { mapStoreSettingsToApi } from '../utils/apiMappers';

export class StoreSettingsController {
  getAll = async (_req: Request, res: Response): Promise<void> => {
    const result = await query('SELECT * FROM store_settings');
    const settings: Record<string, string> = {};
    for (const row of result.rows) {
      settings[row.key] = row.value;
    }
    res.status(200).json({ data: mapStoreSettingsToApi(settings) });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    try {
      const { key, value } = req.body;
      const result = await query(
        `INSERT INTO store_settings (key, value)
         VALUES ($1, $2)
         ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = CURRENT_TIMESTAMP
         RETURNING *`,
        [key, value]
      );
      res.status(200).json({ data: result.rows[0] });
    } catch (error: any) {
      res.status(400).json({ error: { code: 'UPDATE_ERROR', message: error.message } });
    }
  };

  bulkUpdate = async (req: Request, res: Response): Promise<void> => {
    try {
      const { updates } = req.body;
      for (const { key, value } of updates) {
        await query(
          `INSERT INTO store_settings (key, value)
           VALUES ($1, $2)
           ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = CURRENT_TIMESTAMP`,
          [key, value]
        );
      }
      res.status(200).json({ message: 'Store settings updated' });
    } catch (error: any) {
      res.status(400).json({ error: { code: 'UPDATE_ERROR', message: error.message } });
    }
  };
}

export const storeSettingsController = new StoreSettingsController();
