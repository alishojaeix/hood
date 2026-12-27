import { Router } from 'express';
import {
  authenticate,
  authorize,
  optionalAuth,
} from '../middleware/auth.js';
import { csrfProtection } from '../middleware/csrf.js';
import { mediaUpload, handleMediaUploadError } from '../middleware/mediaUpload.js';
import { ProductMediaController } from '../controllers/productMediaController.js';
import { mediaStorage } from '../services/mediaStorage.js';
import { query } from '../utils/db.js';
import path from 'path';

const controller = new ProductMediaController();

/** Routes mounted at /api/products/:productId/media (admin-only mutations). */
export const productMediaRouter = Router({ mergeParams: true });

const adminOnly = [authenticate, authorize('super_admin')] as const;

// Download is accessible to admins and to customers with a paid order, so it
// is declared BEFORE and outside the global admin guard (per-route guards).
productMediaRouter.get('/:mediaId/download', optionalAuth, controller.download);

productMediaRouter.get('/', ...adminOnly, controller.list);
productMediaRouter.get('/storage-info', ...adminOnly, controller.storageInfo);
// Direct-to-storage upload: client obtains a signed URL, PUTs the object to the
// storage provider directly, then confirms via /complete. Avoids routing large
// bodies (e.g. a 23 MB template ZIP) through the Vercel function request limit.
productMediaRouter.post('/upload-url', ...adminOnly, csrfProtection, controller.issueUploadUrl);
productMediaRouter.post(
  '/',
  ...adminOnly,
  csrfProtection,
  mediaUpload.single('file'),
  handleMediaUploadError,
  controller.upload
);
productMediaRouter.post('/complete', ...adminOnly, csrfProtection, controller.completeUpload);
productMediaRouter.patch('/reorder', ...adminOnly, csrfProtection, controller.reorder);
productMediaRouter.put(
  '/:mediaId',
  ...adminOnly,
  csrfProtection,
  mediaUpload.single('file'),
  handleMediaUploadError,
  controller.replace
);
productMediaRouter.delete('/:mediaId', ...adminOnly, csrfProtection, controller.remove);

/** Serves media objects stored by the local driver (/api/media/<storagePath>). */
export const mediaObjectRouter = Router();

const PUBLIC_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm']);

mediaObjectRouter.get('/*', async (req, res) => {
  try {
    const rawPath = decodeURIComponent((req.params as Record<string, string>)[0] || '');
    if (rawPath.includes('..')) {
      res.status(400).json({ error: { code: 'INVALID_PATH', message: 'Invalid media path' } });
      return;
    }
    const result = await query(
      `SELECT media_type, storage_driver, storage_path, mime_type
       FROM product_media WHERE storage_path = $1 LIMIT 1`,
      [rawPath]
    );
    const row = result.rows[0];
    if (!row || row.storage_driver !== 'local') {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Media not found' } });
      return;
    }
    // Only images/video are publicly streamable; PDF/ZIP go through download.
    if (!PUBLIC_TYPES.has(row.mime_type)) {
      res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Media requires authorized download' } });
      return;
    }
    const data = await mediaStorage.getObject('local', row.storage_path);
    res.setHeader('Content-Type', row.mime_type);
    res.setHeader('Content-Length', String(data.length));
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `inline; filename="${path.basename(row.storage_path)}"`);
    res.status(200).end(data);
  } catch {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Media not found' } });
  }
});
