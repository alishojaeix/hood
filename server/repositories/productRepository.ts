import { BaseRepository } from './baseRepository';
import { query } from '../utils/db';
import { Product, ProductFilters } from '../types';
import { toCamelCaseObject } from '../utils/caseMapper';

export interface ProductRow extends Product {
  id: string;
}

export class ProductRepository extends BaseRepository<ProductRow> {
  constructor() {
    super('products');
  }

  async findBySlug(slug: string): Promise<ProductRow | null> {
    const result = await query(
      'SELECT * FROM products WHERE slug = $1',
      [slug]
    );
    return result.rows[0] ? toCamelCaseObject(result.rows[0]) : null;
  }

  async findBySku(sku: string): Promise<ProductRow | null> {
    const result = await query(
      'SELECT * FROM products WHERE sku = $1',
      [sku]
    );
    return result.rows[0] ? toCamelCaseObject(result.rows[0]) : null;
  }

  async findPublished(filters?: ProductFilters): Promise<ProductRow[]> {
    let sql = 'SELECT * FROM products WHERE status = $1';
    const params: unknown[] = ['published'];
    let paramIndex = 2;

    if (filters?.search) {
      sql += ` AND (name ILIKE $${paramIndex} OR sku ILIKE $${paramIndex} OR model ILIKE $${paramIndex})`;
      params.push(`%${filters.search}%`);
      paramIndex++;
    }

    if (filters?.category) {
      sql += ` AND category = $${paramIndex}`;
      params.push(filters.category);
      paramIndex++;
    }

    if (filters?.featured !== undefined) {
      sql += ` AND featured = $${paramIndex}`;
      params.push(filters.featured);
      paramIndex++;
    }

    if (filters?.bestseller !== undefined) {
      sql += ` AND bestseller = $${paramIndex}`;
      params.push(filters.bestseller);
      paramIndex++;
    }

    if (filters?.inStock !== undefined) {
      if (filters.inStock) {
        sql += ` AND stock > 0`;
      } else {
        sql += ` AND stock = 0`;
      }
    }

    sql += ` ORDER BY created_at DESC`;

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
      whereSql += ` AND (name ILIKE $${paramIndex} OR sku ILIKE $${paramIndex})`;
      params.push(`%${filters.search}%`);
      paramIndex++;
    }

    if (filters.category) {
      whereSql += ` AND category = $${paramIndex}`;
      params.push(filters.category);
      paramIndex++;
    }

    if (filters.status) {
      whereSql += ` AND status = $${paramIndex}`;
      params.push(filters.status);
      paramIndex++;
    }

    const offset = (page - 1) * limit;

    const dataResult = await query(
      `SELECT * FROM products WHERE ${whereSql} ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
      [...params, limit, offset]
    );

    const countResult = await query(
      `SELECT COUNT(*) FROM products WHERE ${whereSql}`,
      params
    );

    return {
      data: dataResult.rows.map((row) => toCamelCaseObject(row)),
      total: parseInt(countResult.rows[0].count, 10),
    };
  }
}

export const productRepository = new ProductRepository();
