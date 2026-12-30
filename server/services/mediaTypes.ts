/**
 * Product media type rules and content sniffing.
 *
 * Declared multipart MIME types and extensions are user-controlled, so files
 * are validated by inspecting their magic bytes. The detected type is what we
 * store and serve back with Content-Type.
 */

import { ProductMediaType } from '../config/media.js';

export interface MediaTypeRule {
  allowedMimeTypes: string[];
  allowedExtensions: string[];
  labelFa: string;
}

export const MEDIA_RULES: Record<ProductMediaType, MediaTypeRule> = {
  main_image: {
    allowedMimeTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'],
    allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp', '.gif'],
    labelFa: 'تصویر اصلی',
  },
  gallery_image: {
    allowedMimeTypes: ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'],
    allowedExtensions: ['.jpg', '.jpeg', '.png', '.webp', '.gif'],
    labelFa: 'تصویر گالری',
  },
  demo_video: {
    allowedMimeTypes: ['video/mp4', 'video/webm'],
    allowedExtensions: ['.mp4', '.webm'],
    labelFa: 'ویدیو معرفی',
  },
  manual_pdf: {
    allowedMimeTypes: ['application/pdf'],
    allowedExtensions: ['.pdf'],
    labelFa: 'فایل PDF راهنما',
  },
  template_zip: {
    allowedMimeTypes: ['application/zip'],
    allowedExtensions: ['.zip'],
    labelFa: 'فایل ZIP قالب',
  },
};

export function isProductMediaType(value: unknown): value is ProductMediaType {
  return (
    value === 'main_image' ||
    value === 'gallery_image' ||
    value === 'demo_video' ||
    value === 'manual_pdf' ||
    value === 'template_zip'
  );
}

function startsWith(buf: Buffer, bytes: number[]): boolean {
  if (buf.length < bytes.length) return false;
  for (let i = 0; i < bytes.length; i++) {
    if (buf[i] !== bytes[i]) return false;
  }
  return true;
}

/** Detects the canonical MIME type from file content; null when unsupported. */
export function detectMimeFromContent(buf: Buffer): string | null {
  if (!buf || buf.length < 4) return null;

  if (startsWith(buf, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (buf.length >= 6) {
    const sig = buf.subarray(0, 6).toString('ascii');
    if (sig === 'GIF87a' || sig === 'GIF89a') return 'image/gif';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  if (startsWith(buf, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'application/pdf';
  if (startsWith(buf, [0x50, 0x4b, 0x03, 0x04]) || startsWith(buf, [0x50, 0x4b, 0x05, 0x06])) {
    return 'application/zip';
  }
  // ISO Base Media (MP4/MOV): 'ftyp' box at offset 4
  if (buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    return 'video/mp4';
  }
  // WebM/Matroska: 1A 45 DF A3
  if (startsWith(buf, [0x1a, 0x45, 0xdf, 0xa3])) return 'video/webm';

  return null;
}

export interface MediaValidationResult {
  ok: boolean;
  /** Canonical MIME type detected from the content. */
  mimeType?: string;
  code?: string;
  /** Persian, user-facing message. */
  message?: string;
}

/**
 * Validates an uploaded buffer for the given media type:
 * 1. content sniffing (magic bytes) must identify a supported type
 * 2. the sniffed type must be allowed for this media type
 * 3. the declared MIME (when provided) must agree with the sniffed type
 * 4. the declared extension (when provided) must be allowed for this media type
 */
export function validateMediaBuffer(args: {
  mediaType: ProductMediaType;
  buffer: Buffer;
  declaredMime?: string;
  declaredName?: string;
  declaredSize?: number;
  maxBytes: number;
}): MediaValidationResult {
  const { mediaType, buffer, maxBytes } = args;
  const rule = MEDIA_RULES[mediaType];

  const size = typeof args.declaredSize === 'number' ? args.declaredSize : buffer.length;
  if (size <= 0 || buffer.length === 0) {
    return { ok: false, code: 'EMPTY_FILE', message: 'فایل انتخاب‌شده خالی است.' };
  }
  if (size > maxBytes) {
    const mb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    return {
      ok: false,
      code: 'FILE_TOO_LARGE',
      message: `حجم ${rule.labelFa} نباید بیشتر از ${mb} مگابایت باشد.`,
    };
  }

  const detected = detectMimeFromContent(buffer);
  if (!detected) {
    return {
      ok: false,
      code: 'INVALID_FILE_TYPE',
      message: `نوع فایل ${rule.labelFa} قابل شناسایی نیست. فرمت‌های مجاز: ${rule.allowedExtensions.join('، ')}`,
    };
  }
  if (!rule.allowedMimeTypes.includes(detected)) {
    return {
      ok: false,
      code: 'INVALID_FILE_TYPE',
      message: `فرمت فایل برای ${rule.labelFa} مجاز نیست. فرمت‌های مجاز: ${rule.allowedExtensions.join('، ')}`,
    };
  }

  const declaredMime = (args.declaredMime || '').toLowerCase().trim();
  if (declaredMime) {
    const normalizedDeclared = declaredMime === 'image/jpg' ? 'image/jpeg' : declaredMime;
    const generic =
      normalizedDeclared === 'application/octet-stream' ||
      normalizedDeclared === 'binary/octet-stream';
    if (!generic && normalizedDeclared !== detected) {
      const zipAlt =
        detected === 'application/zip' &&
        (normalizedDeclared === 'application/x-zip-compressed' ||
          normalizedDeclared === 'application/x-zip');
      if (!zipAlt) {
        return {
          ok: false,
          code: 'MIME_MISMATCH',
          message: `محتوای فایل با پسوند آن همخوانی ندارد (${rule.labelFa}).`,
        };
      }
    }
  }

  const declaredName = (args.declaredName || '').toLowerCase();
  const ext = declaredName.includes('.') ? declaredName.slice(declaredName.lastIndexOf('.')) : '';
  if (ext && !rule.allowedExtensions.includes(ext)) {
    return {
      ok: false,
      code: 'INVALID_FILE_EXTENSION',
      message: `پسوند فایل برای ${rule.labelFa} مجاز نیست. پسوندهای مجاز: ${rule.allowedExtensions.join('، ')}`,
    };
  }

  return { ok: true, mimeType: detected };
}
