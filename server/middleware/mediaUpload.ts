import multer, { MulterError } from 'multer';
import { Request, Response, NextFunction } from 'express';
import { getAbsoluteMaxUploadBytes } from '../config/media.js';

/**
 * Memory-storage multer instance for product media.
 *
 * Files are held in memory only long enough to sniff magic bytes and hand the
 * buffer to the storage driver; nothing is written to a public or temporary
 * web-served directory. The hard limit is the largest per-type limit; the
 * controller enforces the specific limit for the requested media type.
 */
export const mediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: getAbsoluteMaxUploadBytes(),
    files: 1,
    fields: 10,
  },
});

/** Translates multer errors into Persian, user-facing API errors. */
export const handleMediaUploadError = (
  err: any,
  _req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (err instanceof MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({
        error: {
          code: 'FILE_TOO_LARGE',
          message: 'حجم فایل انتخاب‌شده بیشتر از حد مجاز است.',
        },
      });
      return;
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      res.status(400).json({
        error: { code: 'TOO_MANY_FILES', message: 'در هر بار فقط یک فایل قابل بارگذاری است.' },
      });
      return;
    }
    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      res.status(400).json({
        error: { code: 'UNEXPECTED_FILE', message: 'فیلد فایل ارسالی نامعتبر است.' },
      });
      return;
    }
    res.status(400).json({
      error: { code: 'UPLOAD_ERROR', message: 'خطا در دریافت فایل ارسالی.' },
    });
    return;
  }
  next(err);
};
