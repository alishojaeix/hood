import multer, { FileFilterCallback, MulterError } from 'multer';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import fs from 'fs';
import { Request, Response, NextFunction } from 'express';
import { config } from '../config/index.js';

const MAX_FILE_SIZE = config.uploadMaxSize * 1024 * 1024;

const ALLOWED_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
];

const ALLOWED_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];

// Ensure upload directory exists
const ensureUploadDir = (dir: string) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
};

// Storage engine: disk storage with randomized filenames
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureUploadDir(config.uploadDir);
    cb(null, config.uploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const randomName = `${uuidv4()}${ext}`;
    cb(null, randomName);
  },
});

// File filter: validate MIME type and extension
const fileFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: FileFilterCallback
): void => {
  const ext = path.extname(file.originalname).toLowerCase();
  const mimeOk = ALLOWED_MIME_TYPES.includes(file.mimetype);
  const extOk = ALLOWED_EXTENSIONS.includes(ext);

  if (!mimeOk || !extOk) {
    cb(new Error('INVALID_FILE_TYPE'));
    return;
  }
  cb(null, true);
};

export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1,
  },
});

// Error handler for multer errors
export const handleUploadError = (
  err: any,
  _req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (err instanceof MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json({
        error: {
          code: 'FILE_TOO_LARGE',
          message: `File exceeds ${config.uploadMaxSize} MB limit`,
        },
      });
      return;
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      res.status(400).json({
        error: {
          code: 'TOO_MANY_FILES',
          message: 'Only one file is allowed per upload',
        },
      });
      return;
    }
    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      res.status(400).json({
        error: {
          code: 'UNEXPECTED_FILE',
          message: 'Unexpected file field',
        },
      });
      return;
    }
  }

  if (err.message === 'INVALID_FILE_TYPE') {
    res.status(400).json({
      error: {
        code: 'INVALID_FILE_TYPE',
        message: 'Only PNG, JPEG, and WebP images are allowed',
      },
    });
    return;
  }

  next(err);
};

// Helper to delete a file safely
export const deleteFile = (filePath: string): void => {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore deletion errors
  }
};

// Helper to get file URL
export const getFileUrl = (filename: string): string => {
  return `/uploads/${filename}`;
};

export { MAX_FILE_SIZE, ALLOWED_MIME_TYPES };
