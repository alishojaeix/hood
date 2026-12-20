import { Request, Response } from 'express';
import { query } from '../utils/db.js';
import { mapInquiryToApi } from '../utils/apiMappers.js';

export class InquiryController {
  create = async (req: Request, res: Response): Promise<void> => {
    try {
      const body = req.body ?? {};
      const name = String(body.name ?? '').trim();
      const email = String(body.email ?? '').trim();
      const projectType = String(body.projectType ?? body.project_type ?? '').trim();
      const brief = String(body.brief ?? '').trim();
      if (!name || !email || !projectType || !brief) {
        res.status(400).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'name, email, projectType and brief are required',
          },
        });
        return;
      }
      const result = await query(
        `INSERT INTO inquiries (name, email, project_type, brief)
         VALUES ($1, $2, $3, $4) RETURNING *`,
        [name, email, projectType, brief]
      );
      res.status(201).json({ data: mapInquiryToApi(result.rows[0]) });
    } catch (error: any) {
      console.error('[inquiry.create]', error);
      res.status(400).json({ error: { code: 'CREATE_ERROR', message: error.message } });
    }
  };

  getAll = async (_req: Request, res: Response): Promise<void> => {
    try {
      const result = await query('SELECT * FROM inquiries ORDER BY created_at DESC');
      res.status(200).json({ data: result.rows.map((i) => mapInquiryToApi(i)) });
    } catch (error: any) {
      console.error('[inquiry.getAll]', error);
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to load inquiries' } });
    }
  };
}

export const inquiryController = new InquiryController();
