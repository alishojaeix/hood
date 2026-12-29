import { createHash } from 'crypto';
import fsp from 'fs/promises';
import path from 'path';
import { query } from '../utils/db.js';
import { productRepository } from '../repositories/productRepository.js';
import { productMediaRepository, type ProductMediaRow } from '../repositories/productMediaRepository.js';
import { detectMimeFromContent } from '../services/mediaTypes.js';
import { getMediaConfig, isPrivateMediaType, type MediaStorageDriverName, type ProductMediaType } from '../config/media.js';
import { mediaStorage, StorageError } from '../services/mediaStorage.js';
import { sha256Hex, validateZipBuffer } from './zipIntegrity.js';

const MANIFEST_SCHEMA_VERSION = 1;
const RELEASES_ROOT = path.resolve(process.cwd(), 'releases');
const SAFE_MAX = Number.MAX_SAFE_INTEGER;
const DIGITS_RE = /^\d+$/;
const VERSION_RE = /^[A-Za-z0-9._-]+$/;
const VALID_STATUSES = new Set(['published', 'draft', 'out_of_stock']);
const FORBIDDEN_KEYS = [
  'password_hash',
  'passwordHash',
  'email',
  'session',
  'token_hash',
  'order_id',
  'orderId',
  'user_id',
  'userId',
  'payment',
  'customer_purchases',
  'customerPurchases',
];

export interface ManifestMediaItem {
  mediaType: ProductMediaType;
  storageDriver: MediaStorageDriverName;
  bucket: string;
  storagePath: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  checksum: string | null;
  displayOrder: number;
  altText: string | null;
}

export interface ManifestProduct {
  id: string;
  categoryId: string | null;
  name: string;
  model: string;
  sku: string;
  slug: string;
  shortDescription: string | null;
  fullDescription: string | null;
  priceToman: number;
  discountPriceToman: number | null;
  stock: number;
  status: string;
  featured: boolean;
  bestseller: boolean;
  isNew: boolean;
  salesCount: number;
  telegramLink: string | null;
  seoTitle: string | null;
  metaDescription: string | null;
  mainImageUrl: string | null;
  mainImageAlt: string | null;
  livePreviewUrl: string | null;
}

export interface ReleaseManifestRelease {
  version: string;
  sku: string;
  slug: string;
  createdAt: string;
  contentHash: string | null;
}

export interface ReleaseManifestStorage {
  driver: MediaStorageDriverName;
  publicBucket: string;
  privateBucket: string;
}

export interface ReleaseManifest {
  schema_version: number;
  release: ReleaseManifestRelease;
  product: ManifestProduct;
  media: ManifestMediaItem[];
  storage: ReleaseManifestStorage;
}

export interface FieldError {
  field: string;
  code: string;
  message: string;
}

export class ManifestError extends Error {
  code: string;
  errors: FieldError[];
  constructor(code: string, message: string, errors: FieldError[] = []) {
    super(message);
    this.name = 'ManifestError';
    this.code = code;
    this.errors = errors;
  }
}

export function parseToman(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0 || value > SAFE_MAX) return null;
    return value;
  }
  if (typeof value === 'string') {
    if (!DIGITS_RE.test(value)) return null;
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n < 0) return null;
    if (String(n) !== value) return null;
    return n;
  }
  return null;
}

export function canonicalStringify(value: unknown): string {
  if (value === undefined) return 'null';
  if (value === null) return 'null';
  if (typeof value === 'boolean' || typeof value === 'number') return JSON.stringify(value);
  if (typeof value === 'string') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalStringify).join(',') + ']';
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return '{' + keys
    .filter((key) => obj[key] !== undefined)
    .map((key) => JSON.stringify(key) + ':' + canonicalStringify(obj[key]))
    .join(',') + '}';
}

export function computeContentHash(manifest: ReleaseManifest): string {
  const releaseCopy = { ...manifest.release };
  delete (releaseCopy as Record<string, unknown>).contentHash;
  const input = { ...manifest, release: releaseCopy };
  return createHash('sha256').update(canonicalStringify(input), 'utf8').digest('hex');
}

function mapProduct(row: Record<string, unknown>): ManifestProduct {
  const priceToman = parseToman(row.priceCents ?? row.priceToman ?? row.price_toman);
  const discountPriceToman = parseToman(row.discountPriceCents ?? row.discountPriceToman ?? row.discount_price_toman);
  if (priceToman === null) {
    throw new ManifestError('INVALID_PRICE', 'Product price_toman must be a positive integer.');
  }
  return {
    id: String(row.id ?? ''),
    categoryId: (row.categoryId ?? row.category_id ?? null) as string | null,
    name: String(row.name ?? ''),
    model: String(row.model ?? ''),
    sku: String(row.sku ?? ''),
    slug: String(row.slug ?? ''),
    shortDescription: (row.shortDescription ?? row.short_description ?? null) as string | null,
    fullDescription: (row.fullDescription ?? row.full_description ?? null) as string | null,
    priceToman,
    discountPriceToman,
    stock: Number(row.stock ?? 0) || 0,
    status: String(row.status ?? 'draft'),
    featured: Boolean(row.featured),
    bestseller: Boolean(row.bestseller),
    isNew: Boolean(row.isNew ?? row.is_new),
    salesCount: Number(row.salesCount ?? row.sales_count ?? 0) || 0,
    telegramLink: (row.telegramLink ?? row.telegram_link ?? null) as string | null,
    seoTitle: (row.seoTitle ?? row.seo_title ?? null) as string | null,
    metaDescription: (row.metaDescription ?? row.meta_description ?? null) as string | null,
    mainImageUrl: (row.mainImageUrl ?? row.main_image_url ?? null) as string | null,
    mainImageAlt: (row.mainImageAlt ?? row.main_image_alt ?? null) as string | null,
    livePreviewUrl: (row.livePreviewUrl ?? row.live_preview_url ?? null) as string | null,
  };
}

function mapMedia(row: ProductMediaRow): ManifestMediaItem {
  const sizeBytes = parseToman(row.sizeBytes);
  if (sizeBytes === null) {
    throw new ManifestError('INVALID_SIZE', `Invalid size_bytes for media ${row.id}.`);
  }
  return {
    mediaType: row.mediaType,
    storageDriver: row.storageDriver,
    bucket: '',
    storagePath: row.storagePath,
    originalFilename: row.originalFilename,
    mimeType: row.mimeType,
    sizeBytes,
    checksum: row.checksum ?? null,
    displayOrder: row.displayOrder,
    altText: row.altText ?? null,
  };
}

export function buildManifest(
  product: Record<string, unknown>,
  media: ProductMediaRow[],
  version: string,
  storage: ReleaseManifestStorage,
  createdAt?: string | null,
): ReleaseManifest {
  const productMapped = mapProduct(product);
  const mediaMapped = media.map((row) => {
    const mapped = mapMedia(row);
    mapped.bucket = isPrivateMediaType(row.mediaType) ? storage.privateBucket : storage.publicBucket;
    return mapped;
  });
  const release: ReleaseManifestRelease = {
    version,
    sku: productMapped.sku,
    slug: productMapped.slug,
    createdAt: createdAt ?? new Date().toISOString(),
    contentHash: null,
  };
  const manifest: ReleaseManifest = {
    schema_version: MANIFEST_SCHEMA_VERSION,
    release,
    product: productMapped,
    media: mediaMapped,
    storage,
  };
  manifest.release.contentHash = computeContentHash(manifest);
  return manifest;
}

export function validateManifestStructure(manifest: ReleaseManifest): FieldError[] {
  const errors: FieldError[] = [];
  const { release, product, media, storage } = manifest;

  if (manifest.schema_version !== MANIFEST_SCHEMA_VERSION) {
    errors.push({ field: 'schema_version', code: 'INVALID_SCHEMA_VERSION', message: 'Unsupported manifest schema version.' });
  }
  if (!release.version || !VERSION_RE.test(release.version)) {
    errors.push({ field: 'release.version', code: 'INVALID_VERSION', message: 'Release version is required and must be a valid identifier.' });
  }
  if (!release.sku) errors.push({ field: 'release.sku', code: 'REQUIRED', message: 'Release SKU is required.' });
  if (!release.slug) errors.push({ field: 'release.slug', code: 'REQUIRED', message: 'Release slug is required.' });
  if (!release.createdAt) errors.push({ field: 'release.createdAt', code: 'REQUIRED', message: 'Release creation timestamp is required.' });
  if (release.contentHash === null || release.contentHash === undefined) {
    errors.push({ field: 'release.contentHash', code: 'REQUIRED', message: 'Release content hash is required.' });
  }
  if (!product.name) errors.push({ field: 'product.name', code: 'REQUIRED', message: 'Product name is required.' });
  if (!product.sku) errors.push({ field: 'product.sku', code: 'REQUIRED', message: 'Product SKU is required.' });
  if (!product.slug) errors.push({ field: 'product.slug', code: 'REQUIRED', message: 'Product slug is required.' });
  if (product.priceToman === null || product.priceToman <= 0) {
    errors.push({ field: 'product.priceToman', code: 'INVALID_PRICE', message: 'Product price must be a positive integer.' });
  }
  if (product.priceToman !== null && product.priceToman > SAFE_MAX) {
    errors.push({ field: 'product.priceToman', code: 'PRICE_TOO_LARGE', message: 'Product price exceeds the supported range.' });
  }
  if (product.discountPriceToman !== null && product.discountPriceToman > SAFE_MAX) {
    errors.push({ field: 'product.discountPriceToman', code: 'PRICE_TOO_LARGE', message: 'Discount price exceeds the supported range.' });
  }
  if (!VALID_STATUSES.has(product.status)) {
    errors.push({ field: 'product.status', code: 'INVALID_STATUS', message: 'Product status is not valid.' });
  }
  if (!storage.driver) errors.push({ field: 'storage.driver', code: 'REQUIRED', message: 'Storage driver is required.' });
  if (!storage.publicBucket) errors.push({ field: 'storage.publicBucket', code: 'REQUIRED', message: 'Public storage bucket is required.' });
  if (!storage.privateBucket) errors.push({ field: 'storage.privateBucket', code: 'REQUIRED', message: 'Private storage bucket is required.' });

  const seenMedia = new Set<string>();
  for (const item of media) {
    const mediaKey = `${item.mediaType}:${item.displayOrder}`;
    if (seenMedia.has(mediaKey)) {
      errors.push({ field: 'media', code: 'DUPLICATE_MEDIA', message: 'Duplicate media reference detected.' });
      continue;
    }
    seenMedia.add(mediaKey);
    if (!item.storagePath) errors.push({ field: 'media.storagePath', code: 'REQUIRED', message: 'Media storage path is required.' });
    if (!item.mimeType) errors.push({ field: 'media.mimeType', code: 'REQUIRED', message: 'Media MIME type is required.' });
    if (item.sizeBytes === null || item.sizeBytes < 0) {
      errors.push({ field: 'media.sizeBytes', code: 'INVALID_SIZE', message: 'Media size must be a non-negative integer.' });
    }
  }

  const serialized = JSON.stringify(manifest);
  for (const forbidden of FORBIDDEN_KEYS) {
    if (serialized.includes(forbidden)) {
      errors.push({ field: 'manifest', code: 'FORBIDDEN_DATA', message: 'Manifest contains forbidden customer or secret data.' });
      break;
    }
  }

  return errors;
}

async function validateMediaFile(item: ManifestMediaItem): Promise<FieldError[]> {
  const errors: FieldError[] = [];
  let data: Buffer;
  try {
    data = await mediaStorage.getObject('local', item.storagePath);
  } catch (err: any) {
    if (err instanceof StorageError && err.statusCode === 404) {
      return [{ field: `media.${item.storagePath}`, code: 'MEDIA_NOT_FOUND', message: 'Media file not found in local storage.' }];
    }
    if (err?.code === 'ENOENT') {
      return [{ field: `media.${item.storagePath}`, code: 'MEDIA_NOT_FOUND', message: 'Media file not found in local storage.' }];
    }
    throw err;
  }

  if (data.length !== item.sizeBytes) {
    errors.push({ field: `media.${item.storagePath}`, code: 'SIZE_MISMATCH', message: 'File size does not match metadata.' });
  }

  const detected = detectMimeFromContent(data);
  if (detected && detected !== item.mimeType) {
    errors.push({ field: `media.${item.storagePath}`, code: 'MIME_MISMATCH', message: 'MIME type does not match file content.' });
  }

  const actualChecksum = sha256Hex(data);
  if (item.checksum && item.checksum !== actualChecksum) {
    errors.push({ field: `media.${item.storagePath}`, code: 'CHECKSUM_MISMATCH', message: 'Checksum does not match file content.' });
  }

  if (item.mediaType === 'template_zip') {
    const zip = validateZipBuffer(data);
    if (!zip.ok) {
      errors.push({ field: `media.${item.storagePath}`, code: 'INVALID_ZIP', message: zip.error ?? 'Invalid ZIP archive.' });
    }
  }

  return errors;
}

export async function validateMediaFiles(
  media: ManifestMediaItem[],
  driver: MediaStorageDriverName,
): Promise<FieldError[]> {
  const errors: FieldError[] = [];
  if (driver !== 'local') return errors;
  for (const item of media) {
    const fileErrors = await validateMediaFile(item);
    errors.push(...fileErrors);
  }
  return errors;
}

export interface GenerateManifestOptions {
  version: string;
  requiredMediaTypes?: ProductMediaType[];
  outputDir?: string;
}

export async function generateManifest(productId: string, options: GenerateManifestOptions): Promise<ReleaseManifest> {
  const product = await productRepository.findById(productId);
  if (!product) {
    throw new ManifestError('PRODUCT_NOT_FOUND', `Product ${productId} not found.`);
  }

  if (product.categoryId) {
    const category = await query('SELECT id FROM categories WHERE id = $1 LIMIT 1', [product.categoryId]);
    if (category.rows.length === 0) {
      throw new ManifestError('INVALID_CATEGORY', `Product category ${product.categoryId} does not exist.`);
    }
  }

  const mediaRows = await productMediaRepository.findByProduct(productId);
  if (mediaRows.length === 0) {
    throw new ManifestError('NO_MEDIA', `Product ${productId} has no media records.`);
  }

  const cfg = getMediaConfig();
  const storage: ReleaseManifestStorage = {
    driver: cfg.driver,
    publicBucket: cfg.supabasePublicBucket,
    privateBucket: cfg.supabasePrivateBucket,
  };

  const dir = path.resolve(options.outputDir ?? RELEASES_ROOT, product.slug, `v${options.version}`);
  await fsp.mkdir(dir, { recursive: true });
  const filePath = path.join(dir, 'manifest.json');

  let existingCreatedAt: string | null = null;
  let existingHash: string | null = null;
  try {
    const existing = await fsp.readFile(filePath, 'utf8');
    const parsed = JSON.parse(existing) as ReleaseManifest;
    existingCreatedAt = parsed.release?.createdAt ?? null;
    existingHash = parsed.release?.contentHash ?? null;
  } catch {
    existingCreatedAt = null;
    existingHash = null;
  }

  const manifest = buildManifest(product as unknown as Record<string, unknown>, mediaRows, options.version, storage, existingCreatedAt);
  const errors = validateManifestStructure(manifest);

  const fileErrors = await validateMediaFiles(manifest.media, cfg.driver);
  errors.push(...fileErrors);

  const presentTypes = new Set(manifest.media.map((item) => item.mediaType));
  for (const required of options.requiredMediaTypes ?? []) {
    if (!presentTypes.has(required)) {
      errors.push({
        field: 'media',
        code: 'MISSING_REQUIRED_MEDIA',
        message: `Required media type ${required} is missing.`,
      });
    }
  }

  if (errors.length > 0) {
    throw new ManifestError('VALIDATION_ERROR', 'Product release validation failed.', errors);
  }

  if (existingHash !== null && existingHash !== manifest.release.contentHash) {
    throw new ManifestError(
      'DUPLICATE_VERSION',
      `Release version ${manifest.release.version} already exists with different content.`,
    );
  }

  await fsp.writeFile(filePath, canonicalStringify(manifest) + '\n', 'utf8');
  return manifest;
}

export function releasesRoot(): string {
  return RELEASES_ROOT;
}


