import { Request, Response } from 'express';
import { query } from '../utils/db';
import { mapInquiryToApi } from '../utils/apiMappers';

export class InquiryController {
  create = async (req: Request, res: Response): Promise<void> => {
    try {
      const { name, email, projectType, brief } = req.body;
      const result = await query(
        `INSERT INTO inquiries (name, email, project_type, brief)
         VALUES ($1, $2, $3, $4) RETURNING *`,
        [name, email, projectType, brief]
      );
      res.status(201).json({ data: mapInquiryToApi(result.rows[0]) });
    } catch (error: any) {
      res.status(400).json({ error: { code: 'CREATE_ERROR', message: error.message } });
    }
  };

  getAll = async (_req: Request, res: Response): Promise<void> => {
    const result = await query('SELECT * FROM inquiries ORDER BY created_at DESC');
    res.status(200).json({ data: result.rows.map((i) => mapInquiryToApi(i)) });
  };
}

export const inquiryController = new InquiryController();
