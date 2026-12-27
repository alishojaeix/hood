import { query } from '../utils/db.js';
import { toCamelCaseObject } from '../utils/caseMapper.js';
import {
  MediaStorageDriverName,
  ProductMediaType,
  SINGLE_VALUE_MEDIA_TYPES,
} from '../config/media.js';

export interface ProductMediaRow {
  id: string;
  productId: string;
  mediaType: ProductMediaType;
  storageDriver: MediaStorageDriverName;
  storagePath: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  checksum: string | null;
  displayOrder: number;
  altText: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateProductMediaInput {
  productId: string;
  mediaType: ProductMediaType;
  storageDriver: MediaStorageDriverName;
  storagePath: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  checksum?: string | null;
  displayOrder?: number;
  altText?: string | null;
}

const SELECT_COLUMNS = `
  id, product_id, media_type, storage_driver, storage_path, original_filename,
  mime_type, size_bytes, checksum, display_order, alt_text, created_at, updated_at
`;

export class ProductMediaRepository {
  async findByProduct(productId: string): Promise<ProductMediaRow[]> {
    const result = await query(
      `SELECT ${SELECT_COLUMNS} FROM product_media
       WHERE product_id = $1
       ORDER BY media_type, display_order, created_at`,
      [productId]
    );
    return result.rows.map((row) => toCamelCaseObject(row) as ProductMediaRow);
  }

  async findById(id: string): Promise<ProductMediaRow | null> {
    const result = await query(
      `SELECT ${SELECT_COLUMNS} FROM product_media WHERE id = $1`,
      [id]
    );
    return result.rows[0] ? (toCamelCaseObject(result.rows[0]) as ProductMediaRow) : null;
  }

  async findByProductAndType(productId: string, mediaType: ProductMediaType): Promise<ProductMediaRow[]> {
    const result = await query(
      `SELECT ${SELECT_COLUMNS} FROM product_media
       WHERE product_id = $1 AND media_type = $2
       ORDER BY display_order, created_at`,
      [productId, mediaType]
    );
    return result.rows.map((row) => toCamelCaseObject(row) as ProductMediaRow);
  }

  async nextDisplayOrder(productId: string, mediaType: ProductMediaType): Promise<number> {
    const result = await query(
      `SELECT COALESCE(MAX(display_order) + 1, 0)::int AS next
       FROM product_media WHERE product_id = $1 AND media_type = $2`,
      [productId, mediaType]
    );
    return Number(result.rows[0]?.next ?? 0);
  }

  async create(input: CreateProductMediaInput): Promise<ProductMediaRow> {
    const result = await query(
      `INSERT INTO product_media
         (product_id, media_type, storage_driver, storage_path, original_filename,
          mime_type, size_bytes, checksum, display_order, alt_text)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING ${SELECT_COLUMNS}`,
      [
        input.productId,
        input.mediaType,
        input.storageDriver,
        input.storagePath,
        input.originalFilename.slice(0, 255),
        input.mimeType,
        input.sizeBytes,
        input.checksum ?? null,
        input.displayOrder ?? 0,
        input.altText ?? null,
      ]
    );
    return toCamelCaseObject(result.rows[0]) as ProductMediaRow;
  }

  async update(
    id: string,
    patch: Partial<Pick<ProductMediaRow, 'displayOrder' | 'altText' | 'originalFilename'>>
  ): Promise<ProductMediaRow | null> {
    const sets: string[] = [];
    const params: unknown[] = [id];
    const assign = (column: string, value: unknown) => {
      params.push(value);
      sets.push(`${column} = $${params.length}`);
    };
    if (patch.displayOrder !== undefined) assign('display_order', patch.displayOrder);
    if (patch.altText !== undefined) assign('alt_text', patch.altText);
    if (patch.originalFilename !== undefined) assign('original_filename', patch.originalFilename);
    if (sets.length === 0) return this.findById(id);

    const result = await query(
      `UPDATE product_media SET ${sets.join(', ')}, updated_at = CURRENT_TIMESTAMP
       WHERE id = $1 RETURNING ${SELECT_COLUMNS}`,
      params
    );
    return result.rows[0] ? (toCamelCaseObject(result.rows[0]) as ProductMediaRow) : null;
  }

  /** Re-numbers gallery images to the given id order. */
  async reorder(productId: string, mediaType: ProductMediaType, orderedIds: string[]): Promise<void> {
    for (let i = 0; i < orderedIds.length; i++) {
      await query(
        `UPDATE product_media SET display_order = $4, updated_at = CURRENT_TIMESTAMP
         WHERE id = $1 AND product_id = $2 AND media_type = $3`,
        [orderedIds[i], productId, mediaType, i]
      );
    }
  }

  async replaceFile(
    id: string,
    file: Pick<
      ProductMediaRow,
      'storageDriver' | 'storagePath' | 'originalFilename' | 'mimeType' | 'sizeBytes' | 'checksum'
    >
  ): Promise<ProductMediaRow | null> {
    const result = await query(
      `UPDATE product_media
          SET storage_driver = $2, storage_path = $3, original_filename = $4,
              mime_type = $5, size_bytes = $6, checksum = $7, updated_at = CURRENT_TIMESTAMP
        WHERE id = $1
        RETURNING ${SELECT_COLUMNS}`,
      [
        id,
        file.storageDriver,
        file.storagePath,
        file.originalFilename.slice(0, 255),
        file.mimeType,
        file.sizeBytes,
        file.checksum ?? null,
      ]
    );
    return result.rows[0] ? (toCamelCaseObject(result.rows[0]) as ProductMediaRow) : null;
  }

  async delete(id: string): Promise<boolean> {
    const result = await query('DELETE FROM product_media WHERE id = $1', [id]);
    return (result.rowCount ?? 0) > 0;
  }

  isSingleValue(mediaType: ProductMediaType): boolean {
    return SINGLE_VALUE_MEDIA_TYPES.includes(mediaType);
  }
}

export const productMediaRepository = new ProductMediaRepository();
