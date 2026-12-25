import { Request, Response } from 'express';
import { productRepository } from '../repositories/productRepository.js';
import { productMediaRepository } from '../repositories/productMediaRepository.js';
import { AuthRequest } from '../middleware/auth.js';
import { auditService } from '../services/auditService.js';
import { mapProductToApi } from '../utils/apiMappers.js';
import { query } from '../utils/db.js';
import { normalizeSafeHttpUrl } from '../utils/safeUrl.js';
import { mediaStorage } from '../services/mediaStorage.js';

async function resolveCategoryId(value: unknown): Promise<string | null> {
  if (typeof value !== 'string' || !value.trim()) return null;
  const result = await query(
    'SELECT id FROM categories WHERE slug = $1 OR id::text = $1 LIMIT 1',
    [value.trim()]
  );
  return result.rows[0]?.id ?? null;
}

export function toCents(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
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
 * Runs after field mapping so resolved values (categoryId, priceCents, ...)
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
    if (!Number.isFinite(n) || n < 0) {
      errors.push(productFieldError('price', 'INVALID_PRICE', 'قیمت محصول باید عدد معتبر باشد.'));
    } else if (n > 9000000000) {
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
    } else if (mapped.priceCents != null && Number(mapped.discountPriceCents ?? 0) > Number(mapped.priceCents)) {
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
    assign('priceCents', toCents(price) ?? 0);
  } else {
    const cents = pickDefined(body, ['priceCents', 'price_cents']);
    if (cents !== undefined) assign('priceCents', Number(cents) || 0);
  }

  const discountPrice = pickDefined(body, ['discountPrice']);
  if (discountPrice !== undefined) {
    assign(
      'discountPriceCents',
      discountPrice === null || discountPrice === '' ? null : toCents(discountPrice)
    );
  } else {
    const cents = pickDefined(body, ['discountPriceCents', 'discount_price_cents']);
    if (cents !== undefined) {
      assign(
        'discountPriceCents',
        cents === null || cents === '' ? null : Number(cents) || 0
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
      if (data.priceCents === undefined) data.priceCents = 0;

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
