import { Request, Response } from 'express';
import { query } from '../utils/db.js';
import { mapCategoryToApi } from '../utils/apiMappers.js';

function pickDefined(source: Record<string, any>, keys: string[]): unknown {
  for (const key of keys) {
    if (source[key] !== undefined) return source[key];
  }
  return undefined;
}

const CATEGORY_SELECT = `
  SELECT c.*, COUNT(p.id)::int AS product_count
  FROM categories c
  LEFT JOIN products p ON p.category_id = c.id
`;

export class CategoryController {
  getAll = async (_req: Request, res: Response): Promise<void> => {
    try {
      const result = await query(
        `${CATEGORY_SELECT} GROUP BY c.id ORDER BY c.display_order ASC, c.created_at DESC`
      );
      res.status(200).json({ data: result.rows.map((c) => mapCategoryToApi(c)) });
    } catch (error: any) {
      console.error('[category.getAll]', error);
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to load categories' } });
    }
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    try {
      const result = await query(
        `${CATEGORY_SELECT} WHERE c.id = $1 GROUP BY c.id`,
        [req.params.id]
      );
      if (!result.rows[0]) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Category not found' } });
        return;
      }
      res.status(200).json({ data: mapCategoryToApi(result.rows[0]) });
    } catch (error: any) {
      console.error('[category.getById]', error);
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to load category' } });
    }
  };

  create = async (req: Request, res: Response): Promise<void> => {
    try {
      const body = req.body ?? {};
      const name = String(body.name ?? '').trim();
      const slug = String(body.slug ?? '').trim();
      if (!name || !slug) {
        res.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: 'name and slug are required' },
        });
        return;
      }
      const imageUrl = pickDefined(body, ['imageUrl', 'image_url', 'image']);
      const displayOrder = pickDefined(body, ['displayOrder', 'display_order', 'order']);
      const active = body.active;
      const result = await query(
        `INSERT INTO categories (name, slug, image_url, display_order, active)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [
          name,
          slug,
          imageUrl !== undefined ? String(imageUrl ?? '') : '',
          Number.isFinite(Number(displayOrder)) ? Number(displayOrder) : 0,
          active === undefined ? true : Boolean(active),
        ]
      );
      res.status(201).json({ data: mapCategoryToApi(result.rows[0]) });
    } catch (error: any) {
      console.error('[category.create]', error);
      res.status(400).json({ error: { code: 'CREATE_ERROR', message: error.message } });
    }
  };

  update = async (req: Request, res: Response): Promise<void> => {
    try {
      const existingResult = await query('SELECT * FROM categories WHERE id = $1', [req.params.id]);
      const existing = existingResult.rows[0];
      if (!existing) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Category not found' } });
        return;
      }

      const body = req.body ?? {};
      const name = body.name !== undefined ? String(body.name ?? '').trim() : existing.name;
      const slug = body.slug !== undefined ? String(body.slug ?? '').trim() : existing.slug;
      if (!name || !slug) {
        res.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: 'name and slug cannot be empty' },
        });
        return;
      }
      const imageInput = pickDefined(body, ['imageUrl', 'image_url', 'image']);
      const imageUrl = imageInput !== undefined ? String(imageInput ?? '') : existing.image_url;
      const orderInput = pickDefined(body, ['displayOrder', 'display_order', 'order']);
      const displayOrder =
        orderInput !== undefined && Number.isFinite(Number(orderInput))
          ? Number(orderInput)
          : existing.display_order;
      const active = body.active !== undefined ? Boolean(body.active) : existing.active;

      const result = await query(
        `UPDATE categories
         SET name = $2, slug = $3, image_url = $4, display_order = $5, active = $6, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1 RETURNING *`,
        [req.params.id, name, slug, imageUrl, displayOrder, active]
      );
      res.status(200).json({ data: mapCategoryToApi(result.rows[0]) });
    } catch (error: any) {
      console.error('[category.update]', error);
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
      res.status(200).json({ data: { message: 'Category deleted' } });
    } catch (error: any) {
      console.error('[category.delete]', error);
      res.status(500).json({ error: { code: 'DELETE_ERROR', message: error.message } });
    }
  };
}

export const categoryController = new CategoryController();
