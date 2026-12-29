import { Request, Response } from 'express';
import { productRepository } from '../repositories/productRepository.js';
import { productMediaRepository } from '../repositories/productMediaRepository.js';
import { AuthRequest } from '../middleware/auth.js';
import { auditService } from '../services/auditService.js';
import { mapProductToApi } from '../utils/apiMappers.js';
import { query } from '../utils/db.js';
import { normalizeSafeHttpUrl } from '../utils/safeUrl.js';
import { mediaStorage } from '../services/mediaStorage.js';
import { toCamelCaseObject } from '../utils/caseMapper.js';

async function resolveCategoryId(value: unknown): Promise<string | null> {
  if (typeof value !== 'string' || !value.trim()) return null;
  const result = await query(
    'SELECT id FROM categories WHERE slug = $1 OR id::text = $1 LIMIT 1',
    [value.trim()]
  );
  return result.rows[0]?.id ?? null;
}

export function toToman(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) return null;
  return n;
}

function pickDefined(source: Record<string, any>, keys: string[]): unknown {
  for (const key of keys) {
    if (source[key] !== undefined) return source[key];
  }
  return undefined;
}

export interface ProductFieldError {
  field: string;
  code: string;
  message: string;
}

function productFieldError(field: string, code: string, message: string): ProductFieldError {
  return { field, code, message };
}

const SLUG_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;

/**
 * Structured, user-facing (Persian) validation for product creation input.
 * Runs after field mapping so resolved values (categoryId, priceToman, ...)
 * are available. Returns zero errors when the input is acceptable.
 */
export async function validateProductInput(
  body: Record<string, any>,
  mapped: Record<string, unknown>
): Promise<ProductFieldError[]> {
  const errors: ProductFieldError[] = [];

  if (!mapped.name) errors.push(productFieldError('name', 'REQUIRED', 'نام محصول الزامی است.'));
  if (!mapped.sku) errors.push(productFieldError('sku', 'REQUIRED', 'SKU / کد محصول الزامی است.'));
  if (!mapped.slug) errors.push(productFieldError('slug', 'REQUIRED', 'شناسه URL (slug) الزامی است.'));
  else if (!SLUG_RE.test(String(mapped.slug))) {
    errors.push(productFieldError('slug', 'INVALID_SLUG', 'شناسه URL فقط می‌تواند شامل حروف کوچک، عدد و خط تیره باشد.'));
  }

  const rawCategory = body.category;
  if (rawCategory === undefined || rawCategory === null || rawCategory === '') {
    errors.push(productFieldError('category', 'REQUIRED', 'دسته‌بندی را انتخاب کنید.'));
  } else if (!mapped.categoryId) {
    errors.push(productFieldError('category', 'INVALID_CATEGORY', 'دسته‌بندی محصول معتبر نیست.'));
  }

  const rawPrice = body.price;
  if (rawPrice !== undefined && rawPrice !== null && rawPrice !== '') {
    const n = Number(rawPrice);
    if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
      errors.push(productFieldError('price', 'INVALID_PRICE', 'قیمت محصول باید عدد معتبر (تومان، عدد صحیح) باشد.'));
    } else if (n > 1000000000) {
      errors.push(productFieldError('price', 'PRICE_TOO_LARGE', 'قیمت محصول بزرگتر از حد مجاز است.'));
    }
  }

  const rawStock = body.stock;
  if (rawStock !== undefined && rawStock !== null && rawStock !== '') {
    const n = Number(rawStock);
    if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
      errors.push(productFieldError('stock', 'INVALID_STOCK', 'موجودی محصول نامعتبر است.'));
    }
  }

  const rawDiscount = body.discountPrice;
  if (rawDiscount !== undefined && rawDiscount !== null && rawDiscount !== '') {
    const n = Number(rawDiscount);
    if (!Number.isFinite(n) || n < 0) {
      errors.push(productFieldError('discountPrice', 'INVALID_DISCOUNT', 'قیمت تخفیف باید عدد معتبر باشد.'));
    } else if (mapped.priceToman != null && Number(mapped.discountPriceToman ?? 0) > Number(mapped.priceToman)) {
      errors.push(productFieldError('discountPrice', 'DISCOUNT_EXCEEDS_PRICE', 'قیمت تخفیف نمی‌تواند از قیمت محصول بیشتر باشد.'));
    }
  }

  return errors;
}

async function mapProductInput(
  body: Record<string, any>
): Promise<Record<string, unknown>> {
  const data: Record<string, unknown> = {};
  const assign = (key: string, value: unknown) => {
    if (value !== undefined) data[key] = value;
  };

  if (body.name !== undefined) assign('name', String(body.name ?? '').trim());
  if (body.model !== undefined) assign('model', String(body.model ?? '').trim());
  if (body.sku !== undefined) assign('sku', String(body.sku ?? '').trim());
  if (body.shortDescription !== undefined)
    assign('shortDescription', String(body.shortDescription ?? ''));
  if (body.fullDescription !== undefined)
    assign('fullDescription', String(body.fullDescription ?? ''));
  if (body.stock !== undefined) assign('stock', Math.max(0, Number(body.stock) || 0));
  if (body.status !== undefined) assign('status', String(body.status));
  if (body.featured !== undefined) assign('featured', Boolean(body.featured));
  if (body.bestseller !== undefined) assign('bestseller', Boolean(body.bestseller));
  if (body.isNew !== undefined) assign('isNew', Boolean(body.isNew));
  if (body.salesCount !== undefined)
    assign('salesCount', Math.max(0, Number(body.salesCount) || 0));
  if (body.telegramLink !== undefined)
    assign('telegramLink', String(body.telegramLink ?? ''));
  if (body.seoTitle !== undefined) assign('seoTitle', String(body.seoTitle ?? ''));
  if (body.slug !== undefined) assign('slug', String(body.slug ?? '').trim());
  if (body.metaDescription !== undefined)
    assign('metaDescription', String(body.metaDescription ?? ''));
  const mainImage = pickDefined(body, ['mainImage', 'mainImageUrl', 'main_image_url']);
  if (mainImage !== undefined) assign('mainImageUrl', String(mainImage ?? ''));
  const mainImageAlt = pickDefined(body, ['mainImageAlt', 'main_image_alt']);
  if (mainImageAlt !== undefined) assign('mainImageAlt', String(mainImageAlt ?? ''));

  const livePreviewUrl = pickDefined(body, ['livePreviewUrl', 'live_preview_url']);
  if (livePreviewUrl !== undefined) {
    const normalized = normalizeSafeHttpUrl(livePreviewUrl);
    if (normalized === null) {
      throw new Error('livePreviewUrl must be a safe HTTP/HTTPS URL');
    }
    assign('livePreviewUrl', normalized);
  }

  const category = pickDefined(body, ['category', 'categoryId', 'category_id']);
  if (category !== undefined) {
    assign('categoryId', await resolveCategoryId(category));
  }

  const price = pickDefined(body, ['price']);
  if (price !== undefined) {
    assign('priceToman', toToman(price) ?? 0);
  } else {
    const toman = pickDefined(body, ['priceToman', 'price_toman']);
    if (toman !== undefined) assign('priceToman', Number(toman) || 0);
  }

  const discountPrice = pickDefined(body, ['discountPrice']);
  if (discountPrice !== undefined) {
    assign(
      'discountPriceToman',
      discountPrice === null || discountPrice === '' ? null : toToman(discountPrice)
    );
  } else {
    const toman = pickDefined(body, ['discountPriceToman', 'discount_price_toman']);
    if (toman !== undefined) {
      assign(
        'discountPriceToman',
        toman === null || toman === '' ? null : Number(toman) || 0
      );
    }
  }

  return data;
}

async function syncGallery(productId: string, gallery: unknown): Promise<void> {
  if (!Array.isArray(gallery)) return;
  const urls = gallery
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((url) => url.trim());
  await query('DELETE FROM product_images WHERE product_id = $1', [productId]);
  for (let i = 0; i < urls.length; i++) {
    await query(
      'INSERT INTO product_images (product_id, url, sort_order) VALUES ($1, $2, $3)',
      [productId, urls[i], i]
    );
  }
}

export class ProductController {
  getAll = async (req: Request, res: Response): Promise<void> => {
    try {
      const { search, category, status, featured, bestseller, inStock, page, limit } = req.query;
      const user = (req as AuthRequest).user;
      const isAdmin = user?.role === 'super_admin';

      const filters: any = {};
      if (search) filters.search = String(search);
      if (category) filters.category = String(category);
      if (status) filters.status = String(status);
      if (featured !== undefined) filters.featured = featured === 'true';
      if (bestseller !== undefined) filters.bestseller = bestseller === 'true';
      if (inStock !== undefined) filters.inStock = inStock === 'true';

      const pageNum = Math.max(1, page ? parseInt(String(page), 10) || 1 : 1);
      const limitNum = Math.min(200, Math.max(1, limit ? parseInt(String(limit), 10) || 12 : 12));

      const isPublicPublishedRequest =
        !isAdmin && (!filters.status || filters.status === 'published');

      if (isPublicPublishedRequest) {
        filters.status = 'published';
        const result = await productRepository.findPublished(filters);
        const mapped = result.map((p) => mapProductToApi(p));
        const start = (pageNum - 1) * limitNum;
        const data = mapped.slice(start, start + limitNum);
        res.status(200).json({
          data,
          total: mapped.length,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.ceil(mapped.length / limitNum),
        });
        return;
      }

      if (!isAdmin) {
        res.status(403).json({
          error: { code: 'FORBIDDEN', message: 'Admin access required for this filter' },
        });
        return;
      }

      const result = await productRepository.searchAndPaginate(filters, pageNum, limitNum);
      // Admin/staff requests may omit status to retrieve all products.
      res.status(200).json({
        data: result.data.map((p) => mapProductToApi(p)),
        total: result.total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(result.total / limitNum),
      });
    } catch (error: any) {
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: error.message } });
    }
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    try {
      const product = await productRepository.findById(req.params.id);
      const user = (req as AuthRequest).user;
      const isAdmin = user?.role === 'super_admin';
      if (!product || (!isAdmin && product.status !== 'published')) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found' } });
        return;
      }
      res.status(200).json({ data: mapProductToApi(product) });
    } catch (error: any) {
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: error.message } });
    }
  };

  getBySlug = async (req: Request, res: Response): Promise<void> => {
    try {
      const product = await productRepository.findBySlug(req.params.slug);
      const user = (req as AuthRequest).user;
      const isAdmin = user?.role === 'super_admin';
      if (!product || (!isAdmin && product.status !== 'published')) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found' } });
        return;
      }
      res.status(200).json({ data: mapProductToApi(product) });
    } catch (error: any) {
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: error.message } });
    }
  };

  /** GET /api/products/me/purchased — authenticated customer's purchased products. */
  getPurchased = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      if (!req.user || req.user.role !== 'customer') {
        res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Customer access required' } });
        return;
      }
      const result = await query(
        `SELECT p.*,
          cp.created_at AS purchase_date,
          pm_main.id AS main_media_id,
          pm_main.media_type AS main_media_type,
          pm_main.storage_path AS main_storage_path,
          pm_main.mime_type AS main_mime_type,
          pm_main.original_filename AS main_original_filename,
          pm_main.size_bytes AS main_size_bytes,
          pm_main.checksum AS main_checksum,
          pm_main.display_order AS main_display_order,
          pm_main.alt_text AS main_alt_text,
          pm_main.created_at AS main_media_created_at,
          pm_zip.id AS zip_media_id,
          pm_zip.storage_path AS zip_storage_path,
          pm_zip.original_filename AS zip_original_filename
         FROM customer_purchases cp
         JOIN products p ON p.id = cp.product_id
         LEFT JOIN LATERAL (
           SELECT * FROM product_media
           WHERE product_id = p.id AND media_type = 'main_image'
           ORDER BY display_order, created_at LIMIT 1
         ) pm_main ON true
         LEFT JOIN LATERAL (
           SELECT * FROM product_media
           WHERE product_id = p.id AND media_type = 'template_zip'
           ORDER BY display_order, created_at LIMIT 1
         ) pm_zip ON true
         WHERE cp.user_id = $1 AND p.status = 'published'
         ORDER BY cp.created_at DESC`,
        [req.user.id]
      );
      const products = result.rows.map((row) => {
        const mainMedia = row.main_media_id ? {
          id: row.main_media_id,
          productId: row.id,
          mediaType: row.main_media_type,
          originalFilename: row.main_original_filename,
          mimeType: row.main_mime_type,
          sizeBytes: Number(row.main_size_bytes ?? 0),
          checksum: row.main_checksum ?? null,
          displayOrder: row.main_display_order,
          altText: row.main_alt_text ?? '',
          createdAt: row.main_media_created_at,
          storageDriver: 'local',
          storagePath: row.main_storage_path,
        } : null;
        const media = mainMedia ? [mainMedia] : [];
        const downloadUrl = row.zip_media_id
          ? `/api/products/${row.id}/media/${row.zip_media_id}/download`
          : '';
        return {
          id: row.id,
          name: row.name,
          model: row.model,
          sku: row.sku,
          category: row.category_id ?? '',
          shortDescription: row.short_description ?? '',
          fullDescription: row.full_description ?? '',
          mainImage: row.main_image_url ?? '',
          gallery: [],
          price: Number(row.price_toman ?? 0),
          discountPrice: row.discount_price_toman != null ? Number(row.discount_price_toman) : null,
          stock: row.stock ?? 0,
          status: row.status,
          featured: row.featured ?? false,
          bestseller: row.bestseller ?? false,
          isNew: row.isNew ?? false,
          salesCount: row.salesCount ?? 0,
          telegramLink: row.telegram_link ?? '',
          seoTitle: row.seo_title ?? '',
          slug: row.slug ?? '',
          metaDescription: row.meta_description ?? '',
          mainImageAlt: row.main_image_alt ?? '',
          video: '',
          livePreviewUrl: '',
          demoVideo: '',
          hasManualPdf: media.some((m) => m.mediaType === 'manual_pdf'),
          hasTemplateZip: !!row.zip_media_id,
          media: media.map((m) => ({
            id: m.id,
            productId: m.productId,
            mediaType: m.mediaType,
            originalFilename: m.originalFilename,
            mimeType: m.mimeType,
            sizeBytes: m.sizeBytes,
            displayOrder: m.displayOrder,
            altText: m.altText,
            url: m.mediaType === 'template_zip' || m.mediaType === 'manual_pdf' ? '' : mediaStorage.getPublicUrl(m.storageDriver as 'local' | 'supabase', m.storagePath),
            downloadUrl: m.mediaType === 'template_zip' ? `/api/products/${row.id}/media/${m.id}/download` : '',
            createdAt: m.createdAt,
          })),
          selected: false,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          purchaseDate: row.purchase_date,
          downloadUrl,
        };
      });
      res.status(200).json({ data: products });
    } catch (error: any) {
      console.error('[product.getPurchased]', error);
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to load purchased products' } });
    }
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const requestId = (req as any).id ?? 'unknown';
    try {
      const body = req.body ?? {};
      const data = await mapProductInput(body);
      const errors = await validateProductInput(body, data);
      if (errors.length > 0) {
        res.status(422).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'خطا در اعتبارسنجی اطلاعات. لطفاً فرم را بررسی کنید.',
            fields: errors,
            requestId,
          },
        });
        return;
      }
      if (!data.model) data.model = 'ALM-NEW';
      if (data.status === undefined) data.status = 'draft';
      if (data.priceToman === undefined) data.priceToman = 0;

      const created = await productRepository.create(data);
      const productId = (created as any).id;
      await syncGallery(productId, req.body?.gallery);
      const product = (await productRepository.findById(productId)) ?? created;
      res.status(201).json({ data: mapProductToApi(product) });
      await auditService.log({
        actorId: (req as any).user?.id ?? null,
        action: 'product.create',
        entityType: 'product',
        entityId: productId,
        oldValues: null,
        newValues: { name: product.name, sku: product.sku },
        ipAddress: req.ip ?? null,
      });
    } catch (error: any) {
      if (error?.code === '23505') {
        const message = String(error?.message ?? '');
        const field = message.includes('products_slug_key') ? 'slug'
          : message.includes('products_sku_key') ? 'sku' : 'unknown';
        res.status(409).json({
          error: {
            code: 'DUPLICATE',
            message: 'موردی با این مشخصات قبلاً وجود دارد.',
            fields: [{ field, code: 'DUPLICATE', message: 'این مقدار قبلاً ثبت شده است.' }],
            requestId,
          },
        });
        return;
      }
      res.status(400).json({
        error: {
          code: 'CREATE_ERROR',
          message: process.env.NODE_ENV === 'production'
            ? 'خطا در ایجاد محصول.'
            : (error?.message ?? 'خطای ناشناس رخ داد.'),
          requestId,
        },
      });
    }
  };

  update = async (req: Request, res: Response): Promise<void> => {
    try {
      const existing = await productRepository.findById(req.params.id);
      if (!existing) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found' } });
        return;
      }
      const data = await mapProductInput(req.body ?? {});
      const updated = await productRepository.update(req.params.id, data);
      if (!updated) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found' } });
        return;
      }
      await syncGallery(req.params.id, req.body?.gallery);
      const product = (await productRepository.findById(req.params.id)) ?? updated;
      res.status(200).json({ data: mapProductToApi(product) });
      await auditService.log({
        actorId: (req as any).user?.id ?? null,
        action: 'product.update',
        entityType: 'product',
        entityId: req.params.id,
        oldValues: null,
        newValues: req.body,
        ipAddress: req.ip ?? null,
      });
    } catch (error: any) {
      res.status(400).json({ error: { code: 'UPDATE_ERROR', message: error.message } });
    }
  };

  delete = async (req: Request, res: Response): Promise<void> => {
    try {
      const existing = await productRepository.findById(req.params.id);
      if (!existing) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found' } });
        return;
      }
      // Best-effort removal of the physical media files so no orphaned objects
      // remain after the DB rows are cascade-deleted.
      const mediaRows = await productMediaRepository.findByProduct(req.params.id);
      for (const row of mediaRows) {
        await mediaStorage.deleteObject(row.storageDriver, row.storagePath).catch(() => {
          // Best-effort; DB metadata is the source of truth.
        });
      }
      const deleted = await productRepository.delete(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Product not found' } });
        return;
      }
      res.status(200).json({ data: { message: 'Product deleted' } });
      await auditService.log({
        actorId: (req as any).user?.id ?? null,
        action: 'product.delete',
        entityType: 'product',
        entityId: req.params.id,
        oldValues: null,
        newValues: null,
        ipAddress: req.ip ?? null,
      });
    } catch (error: any) {
      res.status(500).json({ error: { code: 'DELETE_ERROR', message: error.message } });
    }
  };
}

export const productController = new ProductController();


