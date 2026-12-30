import { describe, it, expect } from 'vitest';
import { validateMediaBuffer, MEDIA_RULES } from '../../server/services/mediaTypes';

const MB = 1024 * 1024;
const MAX_BYTES = 5 * MB;

const makeImageBuffer = (mimeType: string, sizeBytes: number): Buffer => {
  let header: Buffer;
  switch (mimeType) {
    case 'image/jpeg':
    case 'image/jpg':
      header = Buffer.from([0xff, 0xd8, 0xff]);
      break;
    case 'image/png':
      header = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      break;
    case 'image/webp':
      header = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(8)]);
      break;
    case 'image/gif':
      header = Buffer.from('GIF89a', 'ascii');
      break;
    default:
      header = Buffer.alloc(0);
  }
  return Buffer.concat([header, Buffer.alloc(Math.max(0, sizeBytes - header.length))]);
};

describe('image upload policy — 5 MB limit and all five formats', () => {
  it('accepts JPG under 5 MB as main_image', () => {
    const res = validateMediaBuffer({
      mediaType: 'main_image',
      buffer: makeImageBuffer('image/jpeg', 1024),
      declaredMime: 'image/jpeg',
      declaredName: 'photo.jpg',
      maxBytes: MAX_BYTES,
    });
    expect(res.ok).toBe(true);
    expect(res.mimeType).toBe('image/jpeg');
  });

  it('accepts JPEG under 5 MB as main_image', () => {
    const res = validateMediaBuffer({
      mediaType: 'main_image',
      buffer: makeImageBuffer('image/jpeg', 1024),
      declaredMime: 'image/jpeg',
      declaredName: 'photo.jpeg',
      maxBytes: MAX_BYTES,
    });
    expect(res.ok).toBe(true);
    expect(res.mimeType).toBe('image/jpeg');
  });

  it('accepts PNG under 5 MB as main_image', () => {
    const res = validateMediaBuffer({
      mediaType: 'main_image',
      buffer: makeImageBuffer('image/png', 1024),
      declaredMime: 'image/png',
      declaredName: 'photo.png',
      maxBytes: MAX_BYTES,
    });
    expect(res.ok).toBe(true);
    expect(res.mimeType).toBe('image/png');
  });

  it('accepts WebP under 5 MB as main_image', () => {
    const res = validateMediaBuffer({
      mediaType: 'main_image',
      buffer: makeImageBuffer('image/webp', 1024),
      declaredMime: 'image/webp',
      declaredName: 'photo.webp',
      maxBytes: MAX_BYTES,
    });
    expect(res.ok).toBe(true);
    expect(res.mimeType).toBe('image/webp');
  });

  it('accepts GIF under 5 MB as main_image', () => {
    const res = validateMediaBuffer({
      mediaType: 'main_image',
      buffer: makeImageBuffer('image/gif', 1024),
      declaredMime: 'image/gif',
      declaredName: 'photo.gif',
      maxBytes: MAX_BYTES,
    });
    expect(res.ok).toBe(true);
    expect(res.mimeType).toBe('image/gif');
  });

  it('accepts all five formats as gallery_image', () => {
    for (const [mime, ext] of [
      ['image/jpeg', '.jpg'],
      ['image/jpeg', '.jpeg'],
      ['image/png', '.png'],
      ['image/webp', '.webp'],
      ['image/gif', '.gif'],
    ]) {
      const res = validateMediaBuffer({
        mediaType: 'gallery_image',
        buffer: makeImageBuffer(mime, 1024),
        declaredMime: mime,
        declaredName: `photo${ext}`,
        maxBytes: MAX_BYTES,
      });
      expect(res.ok).toBe(true);
      expect(res.mimeType).toBe(mime);
    }
  });

  it('accepts exactly 5,242,880 bytes (5 MB boundary)', () => {
    const res = validateMediaBuffer({
      mediaType: 'main_image',
      buffer: makeImageBuffer('image/png', MAX_BYTES),
      declaredMime: 'image/png',
      declaredName: 'boundary.png',
      maxBytes: MAX_BYTES,
    });
    expect(res.ok).toBe(true);
    expect(res.mimeType).toBe('image/png');
  });

  it('rejects 5,242,881 bytes (1 byte over 5 MB)', () => {
    const res = validateMediaBuffer({
      mediaType: 'main_image',
      buffer: makeImageBuffer('image/png', MAX_BYTES + 1),
      declaredMime: 'image/png',
      declaredName: 'oversized.png',
      maxBytes: MAX_BYTES,
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('FILE_TOO_LARGE');
  });

  it('rejects clearly oversized image', () => {
    const res = validateMediaBuffer({
      mediaType: 'main_image',
      buffer: makeImageBuffer('image/png', 10 * MB),
      declaredMime: 'image/png',
      declaredName: 'huge.png',
      maxBytes: MAX_BYTES,
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('FILE_TOO_LARGE');
  });

  it('normalizes declared MIME image/jpg to image/jpeg', () => {
    const res = validateMediaBuffer({
      mediaType: 'main_image',
      buffer: makeImageBuffer('image/jpeg', 1024),
      declaredMime: 'image/jpg',
      declaredName: 'photo.jpg',
      maxBytes: MAX_BYTES,
    });
    expect(res.ok).toBe(true);
    expect(res.mimeType).toBe('image/jpeg');
  });

  it('rejects unsupported extension even with valid image content', () => {
    const res = validateMediaBuffer({
      mediaType: 'main_image',
      buffer: makeImageBuffer('image/png', 1024),
      declaredMime: 'image/png',
      declaredName: 'photo.exe',
      maxBytes: MAX_BYTES,
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('INVALID_FILE_EXTENSION');
  });

  it('rejects invalid image content (text renamed as .jpg)', () => {
    const res = validateMediaBuffer({
      mediaType: 'main_image',
      buffer: Buffer.from('this is not an image at all'),
      declaredMime: 'image/jpeg',
      declaredName: 'evil.jpg',
      maxBytes: MAX_BYTES,
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('INVALID_FILE_TYPE');
  });

  it('rejects MIME/extension mismatch', () => {
    const res = validateMediaBuffer({
      mediaType: 'main_image',
      buffer: makeImageBuffer('image/png', 1024),
      declaredMime: 'image/jpeg',
      declaredName: 'photo.jpg',
      maxBytes: MAX_BYTES,
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('MIME_MISMATCH');
  });

  it('does not apply 5 MB image limit to videos', () => {
    const mp4Buf = Buffer.concat([Buffer.alloc(4), Buffer.from('ftypisom'), Buffer.alloc(16)]);
    const res = validateMediaBuffer({
      mediaType: 'demo_video',
      buffer: mp4Buf,
      declaredMime: 'video/mp4',
      declaredName: 'demo.mp4',
      maxBytes: 50 * MB,
    });
    expect(res.ok).toBe(true);
    expect(res.mimeType).toBe('video/mp4');
  });

  it('does not apply 5 MB image limit to PDFs', () => {
    const pdfBuf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'ascii');
    const res = validateMediaBuffer({
      mediaType: 'manual_pdf',
      buffer: pdfBuf,
      declaredMime: 'application/pdf',
      declaredName: 'guide.pdf',
      maxBytes: 20 * MB,
    });
    expect(res.ok).toBe(true);
    expect(res.mimeType).toBe('application/pdf');
  });

  it('does not apply 5 MB image limit to ZIPs', () => {
    const zipBuf = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(40)]);
    const res = validateMediaBuffer({
      mediaType: 'template_zip',
      buffer: zipBuf,
      declaredMime: 'application/zip',
      declaredName: 'template.zip',
      maxBytes: 50 * MB,
    });
    expect(res.ok).toBe(true);
    expect(res.mimeType).toBe('application/zip');
  });
});

describe('image upload policy — MEDIA_RULES exposure', () => {
  it('main_image allows all five image extensions', () => {
    expect(MEDIA_RULES.main_image.allowedExtensions).toEqual(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
    expect(MEDIA_RULES.main_image.allowedMimeTypes).toEqual([
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'image/gif',
    ]);
  });

  it('gallery_image allows all five image extensions', () => {
    expect(MEDIA_RULES.gallery_image.allowedExtensions).toEqual(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
    expect(MEDIA_RULES.gallery_image.allowedMimeTypes).toEqual([
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'image/gif',
    ]);
  });

  it('non-image media types keep their own limits', () => {
    expect(MEDIA_RULES.demo_video.allowedMimeTypes).toEqual(['video/mp4', 'video/webm']);
    expect(MEDIA_RULES.manual_pdf.allowedMimeTypes).toEqual(['application/pdf']);
    expect(MEDIA_RULES.template_zip.allowedMimeTypes).toEqual(['application/zip']);
  });
});
