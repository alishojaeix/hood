import { describe, it, expect } from 'vitest';
import {
  detectMimeFromContent,
  validateMediaBuffer,
  MEDIA_RULES,
  isProductMediaType,
} from '../../server/services/mediaTypes';

const png = () =>
  Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6300010000050001' +
      '0d0a2db40000000049454e44ae426082',
    'hex'
  );
const jpeg = () => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const gif = () => Buffer.from('GIF89a' + 'x'.repeat(20), 'ascii');
const webp = () => Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(8)]);
const pdf = () => Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'ascii');
const zip = () => Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(40)]);
const mp4 = () => Buffer.concat([Buffer.alloc(4), Buffer.from('ftypisom'), Buffer.alloc(16)]);
const webm = () => Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(16)]);

const MB = 1024 * 1024;

describe('detectMimeFromContent', () => {
  it('detects supported types from magic bytes', () => {
    expect(detectMimeFromContent(png())).toBe('image/png');
    expect(detectMimeFromContent(jpeg())).toBe('image/jpeg');
    expect(detectMimeFromContent(gif())).toBe('image/gif');
    expect(detectMimeFromContent(webp())).toBe('image/webp');
    expect(detectMimeFromContent(pdf())).toBe('application/pdf');
    expect(detectMimeFromContent(zip())).toBe('application/zip');
    expect(detectMimeFromContent(mp4())).toBe('video/mp4');
    expect(detectMimeFromContent(webm())).toBe('video/webm');
  });

  it('returns null for text/unknown content and tiny buffers', () => {
    expect(detectMimeFromContent(Buffer.from('this is not an image at all'))).toBeNull();
    expect(detectMimeFromContent(Buffer.from('abc'))).toBeNull();
    expect(detectMimeFromContent(Buffer.alloc(0))).toBeNull();
  });
});

describe('isProductMediaType', () => {
  it('accepts the five supported media types and rejects others', () => {
    for (const t of ['main_image', 'gallery_image', 'demo_video', 'manual_pdf', 'template_zip']) {
      expect(isProductMediaType(t)).toBe(true);
    }
    expect(isProductMediaType('image')).toBe(false);
    expect(isProductMediaType('')).toBe(false);
    expect(isProductMediaType(undefined)).toBe(false);
  });

describe('validateMediaBuffer', () => {
  it('accepts a valid PNG as main_image and reports the sniffed type', () => {
    const res = validateMediaBuffer({
      mediaType: 'main_image',
      buffer: png(),
      declaredMime: 'image/png',
      declaredName: 'hero.png',
      maxBytes: 5 * MB,
    });
    expect(res.ok).toBe(true);
    expect(res.mimeType).toBe('image/png');
  });

  it('rejects a spoofed image (text content declared as image/png)', () => {
    const res = validateMediaBuffer({
      mediaType: 'main_image',
      buffer: Buffer.from('this is not an image at all'),
      declaredMime: 'image/png',
      declaredName: 'evil.png',
      maxBytes: 5 * MB,
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('INVALID_FILE_TYPE');
    expect(res.message).toContain('تصویر اصلی');
  });

  it('rejects a file whose content does not match the declared MIME', () => {
    const res = validateMediaBuffer({
      mediaType: 'main_image',
      buffer: png(),
      declaredMime: 'image/jpeg',
      declaredName: 'hero.jpg',
      maxBytes: 5 * MB,
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('MIME_MISMATCH');
  });

  it('rejects an empty file', () => {
    const res = validateMediaBuffer({
      mediaType: 'main_image',
      buffer: Buffer.alloc(0),
      declaredMime: 'image/png',
      declaredName: 'empty.png',
      maxBytes: 5 * MB,
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('EMPTY_FILE');
  });


  it('enforces the per-type size limit', () => {
    const big = Buffer.concat([png(), Buffer.alloc(MB * 6)]);
    const res = validateMediaBuffer({
      mediaType: 'main_image',
      buffer: big,
      declaredMime: 'image/png',
      declaredName: 'big.png',
      maxBytes: 5 * MB,
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('FILE_TOO_LARGE');
    expect(res.message).toContain('5');
  });

  it('accepts a PDF only for manual_pdf, not as an image', () => {
    const asImage = validateMediaBuffer({
      mediaType: 'main_image',
      buffer: pdf(),
      declaredMime: 'application/pdf',
      declaredName: 'doc.pdf',
      maxBytes: 20 * MB,
    });
    expect(asImage.ok).toBe(false);

    const asPdf = validateMediaBuffer({
      mediaType: 'manual_pdf',
      buffer: pdf(),
      declaredMime: 'application/pdf',
      declaredName: 'guide.pdf',
      maxBytes: 20 * MB,
    });
    expect(asPdf.ok).toBe(true);
    expect(asPdf.mimeType).toBe('application/pdf');
  });

  it('tolerates generic octet-stream declarations and .zip alt mime', () => {
    const octet = validateMediaBuffer({
      mediaType: 'demo_video',
      buffer: mp4(),
      declaredMime: 'application/octet-stream',
      declaredName: 'demo.mp4',
      maxBytes: 50 * MB,
    });
    expect(octet.ok).toBe(true);
    expect(octet.mimeType).toBe('video/mp4');

    const zipAlt = validateMediaBuffer({
      mediaType: 'template_zip',
      buffer: zip(),
      declaredMime: 'application/x-zip-compressed',
      declaredName: 'template.zip',
      maxBytes: 50 * MB,
    });
    expect(zipAlt.ok).toBe(true);
    expect(zipAlt.mimeType).toBe('application/zip');
  });

  it('rejects disallowed extensions even when content is valid', () => {
    const res = validateMediaBuffer({
      mediaType: 'main_image',
      buffer: png(),
      declaredMime: 'image/png',
      declaredName: 'photo.exe',
      maxBytes: 5 * MB,
    });
    expect(res.ok).toBe(false);
    expect(res.code).toBe('INVALID_FILE_EXTENSION');
  });

  it('exposes sensible rules for every media type', () => {
    expect(MEDIA_RULES.main_image.allowedExtensions).toContain('.png');
    expect(MEDIA_RULES.demo_video.allowedMimeTypes).toEqual(['video/mp4', 'video/webm']);
    expect(MEDIA_RULES.manual_pdf.allowedMimeTypes).toEqual(['application/pdf']);
    expect(MEDIA_RULES.template_zip.allowedMimeTypes).toEqual(['application/zip']);
  });
});

});
