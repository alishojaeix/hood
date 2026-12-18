import { Request, Response } from 'express';
import { query } from '../utils/db';
import { authenticate, authorize } from '../middleware/auth';
import { mapCmsToApi } from '../utils/apiMappers';

export class CmsController {
  getAll = async (_req: Request, res: Response): Promise<void> => {
    const result = await query('SELECT * FROM cms_content');
    res.status(200).json({ data: mapCmsToApi(result.rows.reduce((acc: Record<string, string>, row) => {
      acc[`${row.section}.${row.key}`] = row.value;
      return acc;
    }, {})) });
  };

  getBySection = async (req: Request, res: Response): Promise<void> => {
    const result = await query('SELECT * FROM cms_content WHERE section = $1', [req.params.section]);
    const cms: Record<string, string> = {};
    for (const row of result.rows) {
      cms[row.key] = row.value;
    }
    res.status(200).json({ data: mapCmsToApi(cms) });
  };

  update = async (req: Request, res: Response): Promise<void> => {
    try {
      const { section, key, value } = req.body;
      const result = await query(
        `INSERT INTO cms_content (section, key, value)
         VALUES ($1, $2, $3)
         ON CONFLICT (section, key) DO UPDATE SET value = $3, updated_at = CURRENT_TIMESTAMP
         RETURNING *`,
        [section, key, value]
      );
      res.status(200).json({ data: result.rows[0] });
    } catch (error: any) {
      res.status(400).json({ error: { code: 'UPDATE_ERROR', message: error.message } });
    }
  };

  bulkUpdate = async (req: Request, res: Response): Promise<void> => {
    try {
      const { updates } = req.body;
      for (const { section, key, value } of updates) {
        await query(
          `INSERT INTO cms_content (section, key, value)
           VALUES ($1, $2, $3)
           ON CONFLICT (section, key) DO UPDATE SET value = $3, updated_at = CURRENT_TIMESTAMP`,
          [section, key, value]
        );
      }
      res.status(200).json({ message: 'CMS content updated' });
    } catch (error: any) {
      res.status(400).json({ error: { code: 'UPDATE_ERROR', message: error.message } });
    }
  };
}

export const cmsController = new CmsController();
