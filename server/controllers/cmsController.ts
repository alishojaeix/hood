import { Request, Response } from 'express';
import { query, transaction } from '../utils/db.js';
import { mapCmsToApi } from '../utils/apiMappers.js';

function serializeCmsValue(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value);
}

export class CmsController {
  getAll = async (_req: Request, res: Response): Promise<void> => {
    try {
      const result = await query('SELECT section, key, value FROM cms_content');
      const flat: Record<string, string> = {};
      for (const row of result.rows) {
        // Frontend CMSData uses flat keys stored under section "cms".
        // Other sections keep their qualified key for backwards compatibility.
        const flatKey = row.section === 'cms' ? row.key : `${row.section}.${row.key}`;
        flat[flatKey] = row.value;
      }
      res.status(200).json({ data: mapCmsToApi(flat) });
    } catch (error: any) {
      console.error('[cms.getAll]', error);
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to load CMS content' } });
    }
  };

  getBySection = async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await query('SELECT key, value FROM cms_content WHERE section = $1', [
        req.params.section,
      ]);
      const cms: Record<string, string> = {};
      for (const row of result.rows) {
        cms[row.key] = row.value;
      }
      res.status(200).json({ data: mapCmsToApi(cms) });
    } catch (error: any) {
      console.error('[cms.getBySection]', error);
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to load CMS section' } });
    }
  };

  update = async (req: Request, res: Response): Promise<void> => {
    try {
      const { section, key, value } = req.body ?? {};
      const sectionStr = String(section ?? '').trim();
      const keyStr = String(key ?? '').trim();
      if (!sectionStr || !keyStr) {
        res.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: 'section and key are required' },
        });
        return;
      }
      const serialized = serializeCmsValue(value);
      const result = await query(
        `INSERT INTO cms_content (section, key, value)
         VALUES ($1, $2, $3)
         ON CONFLICT (section, key) DO UPDATE SET value = $3, updated_at = CURRENT_TIMESTAMP
         RETURNING section, key, value`,
        [sectionStr, keyStr, serialized]
      );
      res.status(200).json({ data: result.rows[0] });
    } catch (error: any) {
      console.error('[cms.update]', error);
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
        if (!update || !update.key || !update.section) {
          res.status(400).json({
            error: { code: 'VALIDATION_ERROR', message: 'Each update requires section and key' },
          });
          return;
        }
      }
      await transaction(async (client) => {
        for (const { section, key, value } of updates) {
          await client.query(
            `INSERT INTO cms_content (section, key, value)
             VALUES ($1, $2, $3)
             ON CONFLICT (section, key) DO UPDATE SET value = $3, updated_at = CURRENT_TIMESTAMP`,
            [String(section), String(key), serializeCmsValue(value)]
          );
        }
      });
      res.status(200).json({ data: { message: 'CMS content updated' } });
    } catch (error: any) {
      console.error('[cms.bulkUpdate]', error);
      res.status(400).json({ error: { code: 'UPDATE_ERROR', message: error.message } });
    }
  };
}

export const cmsController = new CmsController();
