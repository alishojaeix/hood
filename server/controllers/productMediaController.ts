import { Request, Response } from 'express';
import { AuthRequest } from '../middleware/auth.js';
import { productRepository } from '../repositories/productRepository.js';
import { productMediaRepository, ProductMediaRow } from '../repositories/productMediaRepository.js';
import {
  getMediaConfig,
  getMediaStorageInfo,
  ProductMediaType,
} from '../config/media.js';
import {
  mediaStorage,
  StorageError,
} from '../services/mediaStorage.js';
import { validateMediaBuffer, MEDIA_RULES, isProductMediaType } from '../services/mediaTypes.js';
import { validateZipBuffer, sha256Hex } from '../services/zipIntegrity.js';
import { auditService } from '../services/auditService.js';
import { query } from '../utils/db.js';


/** Maps a stored row to the API shape the admin UI consumes. */
export function mapMediaToApi(row: ProductMediaRow): Record<string, unknown> {
  const isPublic = !mediaStorage.isPrivateMediaType(row.mediaType);
  const url = mediaStorage.getPublicUrl(row.storageDriver, row.storagePath);
  return {
    id: row.id,
    productId: row.productId,
    mediaType: row.mediaType,
    originalFilename: row.originalFilename,
    mimeType: row.mimeType,
    sizeBytes: Number(row.sizeBytes),
    checksum: row.checksum ?? '',
    displayOrder: row.displayOrder,
    altText: row.altText ?? '',
    // Publicly renderable URL for images/video. Private files (PDF/ZIP) are
    // only exposed through the authenticated download endpoint.
    url: isPublic ? url : '',
    downloadUrl: `/api/products/${row.productId}/media/${row.id}/download`,
    createdAt: row.createdAt,
  };
}

function hasValidId(req: Request): boolean {
  const raw = req.params.productId;
  return typeof raw === 'string' && raw.trim().length > 0;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

function fail(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ error: { code, message } });
}

/** Strips any path component and control characters from a user filename. */
export function sanitizeOriginalFilename(name: unknown): string {
  const raw = typeof name === 'string' ? name : '';
  const base = raw.split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return cleaned.slice(0, 255) || 'file';
}

function contentDisposition(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

/**
 * Mirrors uploaded media into the legacy product columns that the storefront
 * and the admin product list already render:
 * - main_image_url  <- public URL of the main_image media row
 * - product_images  <- public URLs of gallery_image rows (in display order)
 * Only touches rows when media rows exist, so legacy manually-entered image
 * URLs on products without uploads are left untouched.
 */
async function syncLegacyProductImages(productId: string): Promise<void> {
  const rows = await productMediaRepository.findByProduct(productId);

  const mainRows = rows
    .filter((r) => r.mediaType === 'main_image')
    .sort((a, b) => a.displayOrder - b.displayOrder);
  if (mainRows.length > 0) {
    const url = mediaStorage.getPublicUrl(mainRows[0].storageDriver, mainRows[0].storagePath, mainRows[0].mediaType);
    await query('UPDATE products SET main_image_url = $2 WHERE id = $1', [productId, url]);
  } else {
    await query('UPDATE products SET main_image_url = NULL WHERE id = $1', [productId]);
  }

  const galleryRows = rows
    .filter((r) => r.mediaType === 'gallery_image')
    .sort((a, b) => a.displayOrder - b.displayOrder);
  await query('DELETE FROM product_images WHERE product_id = $1', [productId]);
  for (let i = 0; i < galleryRows.length; i++) {
    const row = galleryRows[i];
  const url = mediaStorage.getPublicUrl(row.storageDriver, row.storagePath, row.mediaType);
    await query(
      'INSERT INTO product_images (product_id, url, alt_text, sort_order) VALUES ($1, $2, $3, $4)',
      [productId, url, row.altText ?? null, i]
    );
  }
}

/**
 * True when the signed-in user is allowed to download a paid product file:
 * - admins always can
 * - customers can when they have a successful purchase entitlement
 *   (customer_purchases.user_id + product_id) with an optional expiry window
 *   configured via MEDIA_DOWNLOAD_EXPIRY_DAYS
 */
async function canDownloadProductFile(
  req: AuthRequest,
  productId: string,
  mediaType: ProductMediaType
): Promise<boolean> {
  if (req.user?.role === 'super_admin') return true;
  if (!req.user || req.user.role !== 'customer') return false;

  const rawExpiry = process.env.MEDIA_DOWNLOAD_EXPIRY_DAYS;
  const parsedExpiry =
    rawExpiry === undefined || rawExpiry === ''
      ? 30
      : Number(rawExpiry);
  const expiryDays = Number.isFinite(parsedExpiry) && parsedExpiry >= 0 ? parsedExpiry : 30;
  const hasExpiry = expiryDays > 0;

  const userId = req.user.id;

  if (mediaType === 'manual_pdf' || mediaType === 'template_zip') {
    // Purchase entitlement is recorded in customer_purchases at payment time.
    // Only successful purchases (paid/completed) insert into this table.
    const result = await query(
      `SELECT 1 FROM customer_purchases cp
       WHERE cp.user_id = $1
         AND cp.product_id = $2
         AND ($3::boolean = false OR cp.created_at > NOW() - ($4 || ' days')::interval)
       LIMIT 1`,
      [userId, productId, hasExpiry, String(expiryDays)]
    );
    return result.rows.length > 0;
  }

  return false;
}


export class ProductMediaController {
  /** GET /api/products/:productId/media â€” admin only. */
  list = async (req: Request, res: Response): Promise<void> => {
    try {
      if (!hasValidId(req)) {
        res.status(400).json({ error: { code: 'INVALID_PRODUCT_ID', message: 'ط´ظ†ط§ط³ظ‡ ظ…ط­طµظˆظ„ ظ†ط§ظ…ط¹طھط¨ط± ط§ط³طھ.' } });
        return;
      }
      const product = await productRepository.findById(req.params.productId);
      if (!product) {
        res.status(404).json({ error: { code: 'NOT_FOUND', message: 'ظ…ط­طµظˆظ„ غŒط§ظپطھ ظ†ط´ط¯.' } });
        return;
      }
      const rows = await productMediaRepository.findByProduct(req.params.productId);
      res.status(200).json({ data: rows.map(mapMediaToApi) });
    } catch (error: any) {
      res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'ط®ط·ط§ ط¯ط± ط¯ط±غŒط§ظپطھ ظپط§غŒظ„â€Œظ‡ط§غŒ ظ…ط­طµظˆظ„.' } });
    }
  };

  /** POST /api/products/:productId/media â€” admin only, multipart field "file". */
  upload = async (req: AuthRequest, res: Response): Promise<void> => {
    const uploaded: Express.Multer.File | undefined = (req as any).file;
    try {
      if (!hasValidId(req)) {
        fail(res, 400, 'INVALID_PRODUCT_ID', 'ط´ظ†ط§ط³ظ‡ ظ…ط­طµظˆظ„ ظ†ط§ظ…ط¹طھط¨ط± ط§ط³طھ.');
        return;
      }
      const productId = req.params.productId;
      const product = await productRepository.findById(productId);
      if (!product) {
        fail(res, 404, 'NOT_FOUND', 'ظ…ط­طµظˆظ„ غŒط§ظپطھ ظ†ط´ط¯.');
        return;
      }
      const mediaTypeRaw = (req.body?.mediaType ?? req.query?.mediaType) as unknown;
      if (!isProductMediaType(mediaTypeRaw)) {
        fail(res, 400, 'INVALID_MEDIA_TYPE', 'ظ†ظˆط¹ ظپط§غŒظ„ ط§ط±ط³ط§ظ„غŒ ظ…ط´ط®طµ ظ†غŒط³طھ.');
        return;
      }
      const mediaType = mediaTypeRaw;

      if (!uploaded || !uploaded.buffer || uploaded.buffer.length === 0) {
        fail(res, 400, 'NO_FILE', 'ظپط§غŒظ„غŒ ط§ظ†طھط®ط§ط¨ ظ†ط´ط¯ظ‡ ط§ط³طھ.');
        return;
      }

      const cfg = getMediaConfig();
      const validation = validateMediaBuffer({
        mediaType,
        buffer: uploaded.buffer,
        declaredMime: uploaded.mimetype,
        declaredName: uploaded.originalname,
        declaredSize: uploaded.size,
        maxBytes: cfg.maxBytes[mediaType],
      });
      if (!validation.ok || !validation.mimeType) {
        fail(res, 400, validation.code ?? 'INVALID_FILE', validation.message ?? 'ظپط§غŒظ„ ظ†ط§ظ…ط¹طھط¨ط± ط§ط³طھ.');
        return;
      }

      const existingForType = await productMediaRepository.findByProductAndType(productId, mediaType);
      const isSingle = productMediaRepository.isSingleValue(mediaType);
      if (isSingle && existingForType.length > 0) {
        fail(
          res,
          409,
          'MEDIA_ALREADY_EXISTS',
          `${MEDIA_RULES[mediaType].labelFa} ط¨ط±ط§غŒ ط§غŒظ† ظ…ط­طµظˆظ„ ظ‚ط¨ظ„ط§ظ‹ ط«ط¨طھ ط´ط¯ظ‡ ط§ط³طھ. ط§ط² ع¯ط²غŒظ†ظ‡ آ«ط¬ط§غŒع¯ط²غŒظ†غŒآ» ط§ط³طھظپط§ط¯ظ‡ ع©ظ†غŒط¯.`
        );
        return;
      }

      const stored = await mediaStorage.putObject({
        productId,
        mediaType,
        mimeType: validation.mimeType,
        data: uploaded.buffer,
      });

      const checksum = sha256Hex(uploaded.buffer);

      const row = await productMediaRepository.create({
        productId,
        mediaType,
        storageDriver: stored.driver,
        storagePath: stored.storagePath,
        originalFilename: sanitizeOriginalFilename(uploaded.originalname),
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        checksum,
        displayOrder: isSingle
          ? 0
          : await productMediaRepository.nextDisplayOrder(productId, mediaType),
      });

      await auditService.log({
        actorId: req.user?.id ?? null,
        action: 'media.upload',
        entityType: 'product_media',
        entityId: row.id,
        oldValues: null,
        newValues: { productId, mediaType, sizeBytes: stored.sizeBytes },
        ipAddress: req.ip ?? null,
      });

      await syncLegacyProductImages(productId);
      res.status(201).json({ data: mapMediaToApi(row) });
    } catch (error: any) {
      if (error instanceof StorageError) {
        fail(res, error.statusCode, error.code, 'ط°ط®غŒط±ظ‡â€Œط³ط§ط²غŒ ظپط§غŒظ„ ط¯ط± ط­ط§ظ„ ط­ط§ط¶ط± ط¯ط± ط¯ط³طھط±ط³ ظ†غŒط³طھ. ظ„ط·ظپط§ظ‹ ط¨ط¹ط¯ط§ظ‹ طھظ„ط§ط´ ع©ظ†غŒط¯.');
        return;
      }
      if (error?.code === 'LIMIT_FILE_SIZE') {
        fail(res, 413, 'FILE_TOO_LARGE', 'ط­ط¬ظ… ظپط§غŒظ„ ط¨غŒط´طھط± ط§ط² ط­ط¯ ظ…ط¬ط§ط² ط§ط³طھ.');
        return;
      }
      fail(res, 500, 'UPLOAD_ERROR', 'ط®ط·ط§ ط¯ط± ط¨ط§ط±ع¯ط°ط§ط±غŒ ظپط§غŒظ„.');
    }
  };

  /**
   * POST /api/products/:productId/media/upload-url — admin only.
   * Issues a direct-to-storage signed upload URL so the client can PUT large
   * objects (e.g. a 23 MB template ZIP) to the provider without routing bytes
   * through the serverless function request body.
   */
  issueUploadUrl = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      if (!hasValidId(req)) {
        fail(res, 400, 'INVALID_PRODUCT_ID', 'شناسه محصول نامعتبر است.');
        return;
      }
      const productId = req.params.productId;
      const product = await productRepository.findById(productId);
      if (!product) {
        fail(res, 404, 'NOT_FOUND', 'ظ…ط­طµظˆظ„ غŒط§ظپطھ ظ†ط´ط¯.');
        return;
      }
      const mediaTypeRaw = (req.body?.mediaType ?? req.query?.mediaType) as unknown;
      if (!isProductMediaType(mediaTypeRaw)) {
        fail(res, 400, 'INVALID_MEDIA_TYPE', 'ظ†ظˆط¹ ظپط§غŒظ„ ط§ط±ط³ط§ظ„غŒ ظ…ط´ط®طµ ظ†غŒط³طھ.');
        return;
      }
      const mediaType = mediaTypeRaw;
      const { fileName, mimeType, sizeBytes } = req.body ?? {};

      const cfg = getMediaConfig();
      const maxBytes = cfg.maxBytes[mediaType];
      const declaredSize = typeof sizeBytes === 'number' ? sizeBytes : 0;
      if (!declaredSize || declaredSize <= 0 || declaredSize > maxBytes) {
        const mb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
        fail(
          res,
          400,
          'FILE_TOO_LARGE',
          `حجم فایل نباید بیشتر از ${mb} مگابایت باشد.`
        );
        return;
      }
      const rule = MEDIA_RULES[mediaType];
      const ext =
        typeof fileName === 'string' && fileName.includes('.')
          ? fileName.slice(fileName.lastIndexOf('.')).toLowerCase()
          : '';
      if (ext && !rule.allowedExtensions.includes(ext)) {
        fail(
          res,
          400,
          'INVALID_FILE_EXTENSION',
          `پسوند فایل برای ${rule.labelFa} مجاز نیست. پسوندهای مجاز: ${rule.allowedExtensions.join('، ')}`
        );
        return;
      }
      const declaredMime = (mimeType || '').toLowerCase().trim();
      if (
        declaredMime &&
        !rule.allowedMimeTypes.includes(declaredMime) &&
        !(declaredMime === 'application/octet-stream' || declaredMime === 'binary/octet-stream') &&
        !(mediaType === 'template_zip' && (declaredMime === 'application/x-zip-compressed' || declaredMime === 'application/x-zip'))
      ) {
        fail(res, 400, 'MIME_MISMATCH', 'نوع فایل ارسالی با نوع رسانه همخوانی ندارد.');
        return;
      }

      const isSingle = productMediaRepository.isSingleValue(mediaType);
      if (isSingle) {
        const existing = await productMediaRepository.findByProductAndType(productId, mediaType);
        if (existing.length > 0) {
          fail(
            res,
            409,
            'MEDIA_ALREADY_EXISTS',
            `${MEDIA_RULES[mediaType].labelFa} ط¨ط±ط§غŒ ط§غŒظ† ظ…ط­طµظˆظ„ ظ‚ط¨ظ„ط§ظ‹ ط«ط¨طھ ط´ط¯ظ‡ ط§ط³طھ.`
          );
          return;
        }
      }

      const uploadMimeType = mimeType || 'application/octet-stream';
      const storagePath = mediaStorage.buildStorageKey(productId, mediaType, uploadMimeType);
      const signed = await mediaStorage.getSignedUploadUrl({ storagePath, mimeType: uploadMimeType, mediaType });
      if (!signed) {
        fail(res, 500, 'STORAGE_UNAVAILABLE', 'زیرساخت ذخیره‌سازی برای بارگذاری مستقیم فعال نیست.');
        return;
      }

      res.status(200).json({
        data: {
          storagePath,
          uploadUrl: signed.url,
          method: signed.method,
          headers: signed.headers,
          fields: signed.fields,
          expiresIn: signed.expiresIn,
        },
      });
    } catch (error: any) {
      if (error instanceof StorageError) {
        fail(res, error.statusCode, error.code, 'خطا در ایجاد آدرس بارگذاری.');
        return;
      }
      fail(res, 500, 'UPLOAD_URL_ERROR', 'خطا در ایجاد آدرس بارگذاری.');
    }
  };

  /**
   * POST /api/products/:productId/media/complete — admin only.
   * Client confirms a direct upload. The server verifies the object exists,
   * checks size and content, verifies the checksum, then creates or replaces
   * the media row. The previous object (if any) is kept until the new row is
   * committed.
   */
  completeUpload = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      if (!hasValidId(req)) {
        fail(res, 400, 'INVALID_PRODUCT_ID', 'شناسه محصول نامعتبر است.');
        return;
      }
      const productId = req.params.productId;
      const product = await productRepository.findById(productId);
      if (!product) {
        fail(res, 404, 'NOT_FOUND', 'ظ…ط­طµظˆظ„ غŒط§ظپطھ ظ†ط´ط¯.');
        return;
      }
      const {
        storagePath,
        checksum,
        originalFilename,
        mimeType,
        sizeBytes,
        mediaType: mediaTypeRaw,
        mediaId,
      } = req.body ?? {};
      if (!storagePath || typeof storagePath !== 'string') {
        fail(res, 400, 'INVALID_STORAGE_PATH', 'مسیر ذخیره‌سازی نامconsidered است.');
        return;
      }
      const mediaType = mediaTypeRaw;
      if (!isProductMediaType(mediaType)) {
        fail(res, 400, 'INVALID_MEDIA_TYPE', 'نوع رسانه نامconsidered است.');
        return;
      }
      const cfg = getMediaConfig();
      const maxBytes = cfg.maxBytes[mediaType];
      const declaredSize = typeof sizeBytes === 'number' ? sizeBytes : 0;
      if (!declaredSize || declaredSize <= 0 || declaredSize > maxBytes) {
        fail(res, 400, 'INVALID_SIZE', 'حجم فایل نامعتبر است.');
        return;
      }

      const driver = getMediaStorageInfo().driver;

      let data: Buffer;
      try {
        data = await mediaStorage.getObject(driver, storagePath, mediaType);
      } catch (error: any) {
        if (error instanceof StorageError && error.statusCode === 404) {
          fail(res, 404, 'MEDIA_NOT_FOUND', 'بارگذاری فایل در ذخیره‌سازی یافت نشد.');
          return;
        }
        throw error;
      }

      if (data.length !== declaredSize) {
        await mediaStorage.deleteObject(driver, storagePath, mediaType).catch(() => {});
        fail(res, 400, 'SIZE_MISMATCH', 'حجم فایل بارگذاری‌شده با ارسالی همخوانی ندارد.');
        return;
      }

      const validation = validateMediaBuffer({
        mediaType,
        buffer: data,
        declaredMime: mimeType,
        declaredName: originalFilename,
        declaredSize: data.length,
        maxBytes,
      });
      if (!validation.ok || !validation.mimeType) {
        await mediaStorage.deleteObject(driver, storagePath, mediaType).catch(() => {});
        fail(res, 400, validation.code ?? 'INVALID_FILE', validation.message ?? 'فایل نامعتبر است.');
        return;
      }

      if (mediaType === 'template_zip') {
        const zip = validateZipBuffer(data);
        if (!zip.ok) {
          await mediaStorage.deleteObject(driver, storagePath, mediaType).catch(() => {});
          fail(res, 400, 'INVALID_ZIP', zip.error ?? 'فایل ZIP معتبر نیست.');
          return;
        }
      }

      const computedChecksum = sha256Hex(data);
      if (checksum && String(checksum) !== computedChecksum) {
        await mediaStorage.deleteObject(driver, storagePath, mediaType).catch(() => {});
        fail(res, 400, 'CHECKSUM_MISMATCH', 'کد یکتای فایل با origins همخوانی ندارد.');
        return;
      }

      const isSingle = productMediaRepository.isSingleValue(mediaType);

      let row;
      if (mediaId) {
        const existing = await productMediaRepository.findById(mediaId);
        if (!existing || existing.productId !== productId) {
          await mediaStorage.deleteObject(driver, storagePath, mediaType).catch(() => {});
          fail(res, 404, 'MEDIA_NOT_FOUND', 'ظپط§غŒظ„ ظ…ظˆط±ط¯ غŒط§ظپطھ ظ†ط´ط¯.');
          return;
        }
        if (isSingle) {
          const existingForType = await productMediaRepository.findByProductAndType(productId, mediaType);
          const owns = existingForType.some((r) => r.id === mediaId);
          if (!owns) {
            await mediaStorage.deleteObject(driver, storagePath, mediaType).catch(() => {});
            fail(res, 403, 'FORBIDDEN', 'نمی‌توان رسانه دیگری را جایگزین کرد.');
            return;
          }
        }
        row = await productMediaRepository.replaceFile(mediaId, {
          storageDriver: driver,
          storagePath,
          originalFilename: sanitizeOriginalFilename(originalFilename),
          mimeType: validation.mimeType,
          sizeBytes: data.length,
          checksum: computedChecksum,
        });
        if (!row) {
          await mediaStorage.deleteObject(driver, storagePath, mediaType).catch(() => {});
          fail(res, 404, 'MEDIA_NOT_FOUND', 'ظپط§غŒظ„ یافت نشد.');
          return;
        }
        await mediaStorage.deleteObject(existing.storageDriver, existing.storagePath, existing.mediaType).catch(() => {});
      } else {
        if (isSingle) {
          const existing = await productMediaRepository.findByProductAndType(productId, mediaType);
          if (existing.length > 0) {
            await mediaStorage.deleteObject(driver, storagePath, mediaType).catch(() => {});
            fail(
              res,
              409,
              'MEDIA_ALREADY_EXISTS',
              `${MEDIA_RULES[mediaType].labelFa} قبلاً برای این محصول ثبت شده است. برای جایگزینی از مسیر جایگزینی استفاده کنید.`
            );
            return;
          }
        }
        row = await productMediaRepository.create({
          productId,
          mediaType,
          storageDriver: driver,
          storagePath,
          originalFilename: sanitizeOriginalFilename(originalFilename),
          mimeType: validation.mimeType,
          sizeBytes: data.length,
          checksum: computedChecksum,
          displayOrder: isSingle ? 0 : await productMediaRepository.nextDisplayOrder(productId, mediaType),
        });
      }

      await auditService.log({
        actorId: req.user?.id ?? null,
        action: mediaId ? 'media.replace' : 'media.upload',
        entityType: 'product_media',
        entityId: row.id,
        oldValues: null,
        newValues: { productId, mediaType, sizeBytes: data.length, checksum: computedChecksum, mediaId },
        ipAddress: req.ip ?? null,
      });

      await syncLegacyProductImages(productId);
      res.status(201).json({ data: mapMediaToApi(row) });
    } catch (error: any) {
      if (error instanceof StorageError) {
        fail(res, error.statusCode, error.code, 'خطا در تأیید بارگذاری فایل.');
        return;
      }
      if (error?.code === '23505') {
        fail(res, 409, 'MEDIA_ALREADY_EXISTS', 'موردی با این مشخصات قبلاً وجود دارد.');
        return;
      }
      fail(res, 500, 'UPLOAD_COMPLETE_ERROR', 'خطا در ثبت بارگذاری فایل.');
    }
  };

  /**
   * PUT /api/products/:productId/media/:mediaId â€” replace an existing file,
   * keeping the same metadata row (and thus display order / alt text).
   * Private types (PDF/ZIP) are only replaced when ?privateToken matches or by
   * the existing admin-only rule; the admin panel always uses the token flow.
   */
  replace = async (req: AuthRequest, res: Response): Promise<void> => {
    const uploaded: Express.Multer.File | undefined = (req as any).file;
    try {
      if (!hasValidId(req)) {
        fail(res, 400, 'INVALID_PRODUCT_ID', 'ط´ظ†ط§ط³ظ‡ ظ…ط­طµظˆظ„ ظ†ط§ظ…ط¹طھط¨ط± ط§ط³طھ.');
        return;
      }
      const productId = req.params.productId;
      const mediaId = req.params.mediaId;
      if (!isUuid(mediaId)) {
        fail(res, 400, 'INVALID_MEDIA_ID', 'ط´ظ†ط§ط³ظ‡ ظپط§غŒظ„ ظ†ط§ظ…ط¹طھط¨ط± ط§ط³طھ.');
        return;
      }
      const existing = await productMediaRepository.findById(mediaId);
      if (!existing || existing.productId !== productId) {
        fail(res, 404, 'MEDIA_NOT_FOUND', 'ظپط§غŒظ„ ظ…ظˆط±ط¯ ظ†ط¸ط± غŒط§ظپطھ ظ†ط´ط¯.');
        return;
      }
      if (!uploaded || !uploaded.buffer || uploaded.buffer.length === 0) {
        fail(res, 400, 'NO_FILE', 'ظپط§غŒظ„غŒ ط§ظ†طھط®ط§ط¨ ظ†ط´ط¯ظ‡ ط§ط³طھ.');
        return;
      }
      const mediaType = existing.mediaType;
      const cfg = getMediaConfig();
      const validation = validateMediaBuffer({
        mediaType,
        buffer: uploaded.buffer,
        declaredMime: uploaded.mimetype,
        declaredName: uploaded.originalname,
        declaredSize: uploaded.size,
        maxBytes: cfg.maxBytes[mediaType],
      });
      if (!validation.ok || !validation.mimeType) {
        fail(res, 400, validation.code ?? 'INVALID_FILE', validation.message ?? 'ظپط§غŒظ„ ظ†ط§ظ…ط¹طھط¨ط± ط§ط³طھ.');
        return;
      }

      const stored = await mediaStorage.putObject({
        productId,
        mediaType,
        mimeType: validation.mimeType,
        data: uploaded.buffer,
      });

      const checksum = sha256Hex(uploaded.buffer);

      const updated = await productMediaRepository.replaceFile(mediaId, {
        storageDriver: stored.driver,
        storagePath: stored.storagePath,
        originalFilename: sanitizeOriginalFilename(uploaded.originalname),
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        checksum,
      });

      if (!updated) {
        // DB update failed. Clean up the new file to prevent orphaned storage objects.
        await mediaStorage.deleteObject(stored.driver, stored.storagePath, mediaType).catch(() => {});
        fail(res, 500, 'DATABASE_REPLACE_FAILED', 'خطا در به‌روزرسانی اطلاعات فایل.');
        return;
      }

      // Successful DB commit. Clean up the old file.
      await mediaStorage.deleteObject(existing.storageDriver, existing.storagePath, existing.mediaType).catch((err) => {
        console.error(`[media] Failed to delete superseded object ${existing.storagePath}:`, err);
      });

      await auditService.log({
        actorId: req.user?.id ?? null,
        action: 'media.replace',
        entityType: 'product_media',
        entityId: mediaId,
        oldValues: null,
        newValues: { productId, mediaType, sizeBytes: stored.sizeBytes },
        ipAddress: req.ip ?? null,
      });

      await syncLegacyProductImages(productId);
      res.status(200).json({ data: mapMediaToApi(updated) });
    } catch (error: any) {
      if (error instanceof StorageError) {
        fail(res, error.statusCode, error.code, 'ط°ط®غŒط±ظ‡â€Œط³ط§ط²غŒ ظپط§غŒظ„ ط¯ط± ط­ط§ظ„ ط­ط§ط¶ط± ط¯ط± ط¯ط³طھط±ط³ ظ†غŒط³طھ. ظ„ط·ظپط§ظ‹ ط¨ط¹ط¯ط§ظ‹ طھظ„ط§ط´ ع©ظ†غŒط¯.');
        return;
      }
      if (error?.code === 'LIMIT_FILE_SIZE') {
        fail(res, 413, 'FILE_TOO_LARGE', 'ط­ط¬ظ… ظپط§غŒظ„ ط¨غŒط´طھط± ط§ط² ط­ط¯ ظ…ط¬ط§ط² ط§ط³طھ.');
        return;
      }
      fail(res, 500, 'UPLOAD_ERROR', 'ط®ط·ط§ ط¯ط± ط¬ط§غŒع¯ط²غŒظ†غŒ ظپط§غŒظ„.');
    }
  };

  /** DELETE /api/products/:productId/media/:mediaId â€” admin only. */
  remove = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      if (!hasValidId(req)) {
        fail(res, 400, 'INVALID_PRODUCT_ID', 'ط´ظ†ط§ط³ظ‡ ظ…ط­طµظˆظ„ ظ†ط§ظ…ط¹طھط¨ط± ط§ط³طھ.');
        return;
      }
      const productId = req.params.productId;
      const mediaId = req.params.mediaId;
      if (!isUuid(mediaId)) {
        fail(res, 400, 'INVALID_MEDIA_ID', 'ط´ظ†ط§ط³ظ‡ ظپط§غŒظ„ ظ†ط§ظ…ط¹طھط¨ط± ط§ط³طھ.');
        return;
      }
      const existing = await productMediaRepository.findById(mediaId);
      if (!existing || existing.productId !== productId) {
        fail(res, 404, 'MEDIA_NOT_FOUND', 'ظپط§غŒظ„ ظ…ظˆط±ط¯ ظ†ط¸ط± غŒط§ظپطھ ظ†ط´ط¯.');
        return;
      }
      await productMediaRepository.delete(mediaId);
      await mediaStorage.deleteObject(existing.storageDriver, existing.storagePath, existing.mediaType);
      await auditService.log({
        actorId: req.user?.id ?? null,
        action: 'media.delete',
        entityType: 'product_media',
        entityId: mediaId,
        oldValues: { productId, mediaType: existing.mediaType },
        newValues: null,
        ipAddress: req.ip ?? null,
      });
      await syncLegacyProductImages(productId);
      res.status(200).json({ data: { id: mediaId } });
    } catch {
      fail(res, 500, 'DELETE_ERROR', 'ط®ط·ط§ ط¯ط± ط­ط°ظپ ظپط§غŒظ„.');
    }
  };

  /** GET /api/products/:productId/media/:mediaId/download — permission-checked download. */
  download = async (req: AuthRequest, res: Response): Promise<void> => {
    let downloadSucceeded = false;
    try {
      const productId = req.params.productId;
      const mediaId = req.params.mediaId;

      // Authentication is required for any download attempt. optionalAuth
      // populates req.user only for valid sessions; anonymous requests must
      // receive 401, not 403, to avoid leaking authorization state.
      if (!req.user) {
        await auditService.log({
          actorId: null,
          action: 'media.download',
          entityType: 'product_media',
          entityId: mediaId,
          oldValues: null,
          newValues: { productId, mediaId, outcome: 'rejected', reason: 'unauthenticated' },
          ipAddress: req.ip ?? null,
        });
        fail(res, 401, 'UNAUTHORIZED', 'Authentication required');
        return;
      }

      if (!hasValidId(req) || !isUuid(mediaId)) {
        await auditService.log({
          actorId: req.user?.id ?? null,
          action: 'media.download',
          entityType: 'product_media',
          entityId: mediaId,
          oldValues: null,
          newValues: { productId, mediaId, outcome: 'rejected', reason: 'invalid_id' },
          ipAddress: req.ip ?? null,
        });
        fail(res, 400, 'INVALID_MEDIA_ID', 'شناسه فایل نامعتبر است.');
        return;
      }
      const row = await productMediaRepository.findById(mediaId);
      if (!row || row.productId !== productId) {
        await auditService.log({
          actorId: req.user?.id ?? null,
          action: 'media.download',
          entityType: 'product_media',
          entityId: mediaId,
          oldValues: null,
          newValues: { productId, mediaId, outcome: 'rejected', reason: 'not_found' },
          ipAddress: req.ip ?? null,
        });
        fail(res, 404, 'MEDIA_NOT_FOUND', 'فایل مورد نظر یافت نشد.');
        return;
      }
      const allowed = await canDownloadProductFile(req, productId, row.mediaType);
      if (!allowed) {
        await auditService.log({
          actorId: req.user?.id ?? null,
          action: 'media.download',
          entityType: 'product_media',
          entityId: mediaId,
          oldValues: null,
          newValues: { productId, mediaId, outcome: 'rejected', reason: 'forbidden' },
          ipAddress: req.ip ?? null,
        });
        fail(res, 403, 'FORBIDDEN', 'شما به این فایل دسترسی ندارید.');
        return;
      }

      // Stream the file instead of buffering the entire object into memory.
      // Local driver uses createReadStream; supabase falls back to buffer.
      let stream: NodeJS.ReadableStream | null = null;
      let data: Buffer | null = null;
      try {
        stream = await mediaStorage.getObjectStream(row.storageDriver, row.storagePath, row.mediaType);
      } catch (streamError: any) {
        if (streamError instanceof StorageError && streamError.statusCode === 404) {
          await auditService.log({
            actorId: req.user?.id ?? null,
            action: 'media.download',
            entityType: 'product_media',
            entityId: mediaId,
            oldValues: null,
            newValues: { productId, mediaId, outcome: 'rejected', reason: 'file_missing' },
            ipAddress: req.ip ?? null,
          });
          fail(res, 404, 'MEDIA_NOT_FOUND', 'فایل در ذخیره‌سازی یافت نشد.');
          return;
        }
        throw streamError;
      }

      if (stream) {
        // Integrity gate: compute checksum while streaming and compare before
        // sending headers. We buffer into memory for the integrity check since
        // the checksum must be verified before any bytes are sent to the client.
        // For large files this is a tradeoff; the integrity gate takes priority.
        const chunks: Buffer[] = [];
        for await (const chunk of stream) {
          chunks.push(Buffer.from(chunk));
        }
        data = Buffer.concat(chunks);

        if (row.checksum) {
          const actual = sha256Hex(data);
          if (actual !== row.checksum) {
            await auditService.log({
              actorId: req.user?.id ?? null,
              action: 'media.download',
              entityType: 'product_media',
              entityId: mediaId,
              oldValues: null,
              newValues: { productId, mediaId, outcome: 'rejected', reason: 'checksum_mismatch' },
              ipAddress: req.ip ?? null,
            });
            fail(res, 500, 'CHECKSUM_MISMATCH', 'فایل ذخیره شده با ثبت‌شده همخوانی ندارد.');
            return;
          }
        }

        res.setHeader('Content-Type', row.mimeType);
        res.setHeader('Content-Length', String(data.length));
        res.setHeader('Content-Disposition', contentDisposition(row.originalFilename));
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'private, no-store');

        // Handle client disconnect during write.
        res.on('close', () => {
          if (!downloadSucceeded && !res.writableEnded) {
            downloadSucceeded = false;
          }
        });

        res.status(200).end(data);
        downloadSucceeded = true;

        await auditService.log({
          actorId: req.user?.id ?? null,
          action: 'media.download',
          entityType: 'product_media',
          entityId: mediaId,
          oldValues: null,
          newValues: { productId, mediaId, outcome: 'success', sizeBytes: data.length },
          ipAddress: req.ip ?? null,
        });
        return;
      }

      // Supabase fallback: buffer-based download (existing behavior).
      const fallbackData = await mediaStorage.getObject(row.storageDriver, row.storagePath, row.mediaType);

      if (row.checksum) {
        const actual = sha256Hex(fallbackData);
        if (actual !== row.checksum) {
          await auditService.log({
            actorId: req.user?.id ?? null,
            action: 'media.download',
            entityType: 'product_media',
            entityId: mediaId,
            oldValues: null,
            newValues: { productId, mediaId, outcome: 'rejected', reason: 'checksum_mismatch' },
            ipAddress: req.ip ?? null,
          });
          fail(res, 500, 'CHECKSUM_MISMATCH', 'فایل ذخیره شده با ثبت‌شده همخوانی ندارد.');
          return;
        }
      }

      res.setHeader('Content-Type', row.mimeType);
      res.setHeader('Content-Length', String(fallbackData.length));
      res.setHeader('Content-Disposition', contentDisposition(row.originalFilename));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.status(200).end(fallbackData);
      downloadSucceeded = true;

      await auditService.log({
        actorId: req.user?.id ?? null,
        action: 'media.download',
        entityType: 'product_media',
        entityId: mediaId,
        oldValues: null,
        newValues: { productId, mediaId, outcome: 'success', sizeBytes: fallbackData.length },
        ipAddress: req.ip ?? null,
      });
    } catch (error: any) {
      try {
        await auditService.log({
          actorId: req.user?.id ?? null,
          action: 'media.download',
          entityType: 'product_media',
          entityId: req.params.mediaId,
          oldValues: null,
          newValues: { productId: req.params.productId, mediaId: req.params.mediaId, outcome: 'error', reason: String(error?.message ?? 'unknown') },
          ipAddress: req.ip ?? null,
        });
      } catch {
        // Audit logging must not break the response
      }
      if (error instanceof StorageError) {
        fail(res, error.statusCode, error.code, 'فایل در ذخیره‌سازی یافت نشد.');
        return;
      }
      fail(res, 500, 'DOWNLOAD_ERROR', 'خطا در دریافت فایل.');
    }
  };

  /** PATCH /api/products/:productId/media/reorder — gallery display order. */
  reorder = async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const productId = req.params.productId;
      if (!hasValidId(req)) {
        fail(res, 400, 'INVALID_PRODUCT_ID', 'شناسه محصول نامعتبر است.');
        return;
      }
      const ids = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : null;
      if (!ids || !ids.every((id: unknown) => isUuid(id))) {
        fail(res, 400, 'INVALID_ORDER', 'ترتیب ارسالی نامعتبر است.');
        return;
      }
      const rows = await productMediaRepository.findByProductAndType(productId, 'gallery_image');
      const owned = new Set(rows.map((r) => r.id));
      if (ids.length !== rows.length || !ids.every((id: string) => owned.has(id))) {
        fail(res, 400, 'INVALID_ORDER', 'ترتیب ارسالی با فایل‌های محصول همخوانی ندارد.');
        return;
      }
      await productMediaRepository.reorder(productId, 'gallery_image', ids);
      const updated = await productMediaRepository.findByProduct(productId);
      await syncLegacyProductImages(productId);
      res.status(200).json({ data: updated.map(mapMediaToApi) });
    } catch {
      fail(res, 500, 'REORDER_ERROR', 'خطا در تغییر ترتیب فایل‌ها.');
    }
  };

  /** GET /api/products/:productId/media/storage-info — diagnostics for admin UI. */
  storageInfo = async (_req: AuthRequest, res: Response): Promise<void> => {
    res.status(200).json({ data: { ...getMediaStorageInfo(), maxBytes: getMediaConfig().maxBytes } });
  };
};
