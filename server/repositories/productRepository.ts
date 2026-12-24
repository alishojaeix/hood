import { BaseRepository } from './baseRepository.js';
import { query } from '../utils/db.js';
import { Product, ProductFilters } from '../types/index.js';
import { toCamelCaseObject } from '../utils/caseMapper.js';

export interface ProductRow extends Product {
  id: string;
}

const PRODUCT_SELECT = `
  SELECT p.*,
         COALESCE(
           (SELECT json_agg(pi.url ORDER BY pi.sort_order, pi.created_at)
            FROM product_images pi
            WHERE pi.product_id = p.id),
           '[]'::json
         ) AS gallery,
         COALESCE(
           (SELECT json_agg(json_build_object(
              'id', pm.id,
              'productId', pm.product_id,
              'mediaType', pm.media_type,
              'storageDriver', pm.storage_driver,
              'storagePath', pm.storage_path,
              'originalFilename', pm.original_filename,
              'mimeType', pm.mime_type,
              'sizeBytes', pm.size_bytes,
              'displayOrder', pm.display_order,
              'altText', pm.alt_text,
              'createdAt', pm.created_at,
              'updatedAt', pm.updated_at
            ) ORDER BY pm.media_type, pm.display_order, pm.created_at)
            FROM product_media pm
            WHERE pm.product_id = p.id),
           '[]'::json
         ) AS media
  FROM products p
`;

export class ProductRepository extends BaseRepository<ProductRow> {
  constructor() {
    super('products');
  }

  async findById(id: string): Promise<ProductRow | null> {
    const result = await query(`${PRODUCT_SELECT} WHERE p.id = $1`, [id]);
    return result.rows[0] ? toCamelCaseObject(result.rows[0]) : null;
  }

  async findBySlug(slug: string): Promise<ProductRow | null> {
    const result = await query(
      `${PRODUCT_SELECT} WHERE p.slug = $1`,
      [slug]
    );
    return result.rows[0] ? toCamelCaseObject(result.rows[0]) : null;
  }

  async findBySku(sku: string): Promise<ProductRow | null> {
    const result = await query(
      `${PRODUCT_SELECT} WHERE p.sku = $1`,
      [sku]
    );
    return result.rows[0] ? toCamelCaseObject(result.rows[0]) : null;
  }

  async findPublished(filters?: ProductFilters): Promise<ProductRow[]> {
    let sql = `${PRODUCT_SELECT} WHERE p.status = $1`;
    const params: unknown[] = ['published'];
    let paramIndex = 2;

    if (filters?.search) {
      sql += ` AND (p.name ILIKE $${paramIndex} OR p.sku ILIKE $${paramIndex} OR p.model ILIKE $${paramIndex})`;
      params.push(`%${filters.search}%`);
      paramIndex++;
    }

    if (filters?.category) {
      sql += ` AND p.category_id IN (SELECT id FROM categories WHERE slug = $${paramIndex} OR id::text = $${paramIndex})`;
      params.push(filters.category);
      paramIndex++;
    }

    if (filters?.featured !== undefined) {
      sql += ` AND p.featured = $${paramIndex}`;
      params.push(filters.featured);
      paramIndex++;
    }

    if (filters?.bestseller !== undefined) {
      sql += ` AND p.bestseller = $${paramIndex}`;
      params.push(filters.bestseller);
      paramIndex++;
    }

    if (filters?.inStock !== undefined) {
      if (filters.inStock) {
        sql += ` AND p.stock > 0`;
      } else {
        sql += ` AND p.stock = 0`;
      }
    }

    sql += ` ORDER BY p.created_at DESC`;

    const result = await query(sql, params);
    return result.rows.map((row) => toCamelCaseObject(row));
  }

  async searchAndPaginate(
    filters: ProductFilters,
    page: number,
    limit: number
  ): Promise<{ data: ProductRow[]; total: number }> {
    let whereSql = '1=1';
    const params: unknown[] = [];
    let paramIndex = 1;

    if (filters.search) {
      whereSql += ` AND (p.name ILIKE $${paramIndex} OR p.sku ILIKE $${paramIndex} OR p.model ILIKE $${paramIndex})`;
      params.push(`%${filters.search}%`);
      paramIndex++;
    }

    if (filters.category) {
      whereSql += ` AND p.category_id IN (SELECT id FROM categories WHERE slug = $${paramIndex} OR id::text = $${paramIndex})`;
      params.push(filters.category);
      paramIndex++;
    }

    if (filters.status) {
      whereSql += ` AND p.status = $${paramIndex}`;
      params.push(filters.status);
      paramIndex++;
    }

    if (filters.featured !== undefined) {
      whereSql += ` AND p.featured = $${paramIndex}`;
      params.push(filters.featured);
      paramIndex++;
    }

    if (filters.bestseller !== undefined) {
      whereSql += ` AND p.bestseller = $${paramIndex}`;
      params.push(filters.bestseller);
      paramIndex++;
    }

    if (filters.inStock !== undefined) {
      whereSql += filters.inStock ? ' AND p.stock > 0' : ' AND p.stock = 0';
    }

    const offset = (page - 1) * limit;

    const dataResult = await query(
      `${PRODUCT_SELECT} WHERE ${whereSql} ORDER BY p.created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
      [...params, limit, offset]
    );

    const countResult = await query(
      `SELECT COUNT(*) FROM products p WHERE ${whereSql}`,
      params
    );

    return {
      data: dataResult.rows.map((row) => toCamelCaseObject(row)),
      total: parseInt(countResult.rows[0].count, 10),
    };
  }
}

export const productRepository = new ProductRepository();
