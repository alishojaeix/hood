import { Request, Response } from 'express';
import { query } from '../utils/db';
import { authenticate, authorize } from '../middleware/auth';
import { UserRole } from '../types';
import { mapCategoryToApi } from '../utils/apiMappers';

export class CategoryController {
  getAll = async (_req: Request, res: Response): Promise<void> => {
    const result = await query('SELECT * FROM categories ORDER BY display_order ASC, created_at DESC');
    res.status(200).json({ data: result.rows.map((c) => mapCategoryToApi(c)) });
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const result = await query('SELECT * FROM categories WHERE id = $1', [req.params.id]);
    if (!result.rows[0]) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Category not found' } });
      return;
    }
    res.status(200).json({ data: mapCategoryToApi(result.rows[0]) });
  };

  create = async (req: Request, res: Response): Promise<void> => {
    try {
      const { name, slug, imageUrl, displayOrder, active } = req.body;
      const result = await query(
        `INSERT INTO categories (name, slug, image_url, display_order, active)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [name, slug, imageUrl, displayOrder ?? 0, active ?? true]
      );
      res.status(201).json({ data: mapCategoryToApi(result.rows[0]) });
    } catch (error: any) {
      res.status(400).json({ error: { code: 'CREATE_ERROR', message: error.message } });
    }
  };

  update = async (req: Request, res: Response): Promise<void> => {
    try {
      const { name, slug, imageUrl, displayOrder, active } = req.body;
      const result = await query(
        `UPDATE categories SET name = $2, slug = $3, image_url = $4, display_order = $5, active = $6
         WHERE id = $1 RETURNING *`,
        [req.params.id, name, slug, imageUrl, displayOrder, active]
      );
      if (!result.rows[0]) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Category not found' } });
        return;
      }
      res.status(200).json({ data: mapCategoryToApi(result.rows[0]) });
    } catch (error: any) {
      res.status(400).json({ error: { code: 'UPDATE_ERROR', message: error.message } });
    }
  };

  delete = async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await query('DELETE FROM categories WHERE id = $1', [req.params.id]);
      if ((result.rowCount ?? 0) === 0) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Category not found' } });
        return;
      }
      res.status(200).json({ message: 'Category deleted' });
    } catch (error: any) {
      res.status(500).json({ error: { code: 'DELETE_ERROR', message: error.message } });
    }
  };
}

export const categoryController = new CategoryController();
