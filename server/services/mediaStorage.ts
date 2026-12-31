/**
 * Product media storage abstraction.
 *
 * Drivers:
 * - supabase: Supabase Storage REST API using the service-role key (server-only).
 * - local: filesystem fallback under MEDIA_DIR (./server/media by default).
 *
 * storage_path is always a relative, server-generated key (never user input), and
 * local operations resolve and verify containment in the media directory.
 */

import fsp from 'fs/promises';
import { createReadStream } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import {
  assertPersistentStorage,
  bucketNameForMediaType,
  getMediaConfig,
  isPrivateMediaType,
  MediaStorageDriverName,
  ProductMediaType,
} from '../config/media.js';
export { isPrivateMediaType } from '../config/media.js';

export interface StoredObject {
  driver: MediaStorageDriverName;
  bucket: string;
  storagePath: string;
  sizeBytes: number;
  mimeType: string;
}

export interface SignedUploadUrl {
  url: string;
  method: 'PUT' | 'POST';
  headers: Record<string, string>;
  fields: Record<string, string>;
  storagePath: string;
  bucket: string;
  expiresIn: number;
}

export class StorageError extends Error {
  code: string;
  statusCode: number;
  constructor(code: string, message: string, statusCode = 502) {
    super(message);
    this.name = 'StorageError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'application/pdf': '.pdf',
  'application/zip': '.zip',
  'application/x-zip-compressed': '.zip',
};

export function extensionForMime(mimeType: string, fallback = '.bin'): string {
  return EXT_BY_MIME[mimeType.toLowerCase()] || fallback;
}

/** Builds a server-generated storage key. Never uses user-supplied text. */
export function buildStorageKey(productId: string, mediaType: ProductMediaType, mimeType: string): string {
  const safeProductId = /^[a-zA-Z0-9-]+$/.test(productId) ? productId : 'unknown';
  const ext = extensionForMime(mimeType);
  return `products/${safeProductId}/${mediaType}/${randomUUID()}${ext}`;
}

// Local driver
// ---------------------------------------------------------------------------

function resolveLocalPath(storagePath: string): string {
  const base = path.resolve(getMediaConfig().localDir);
  const target = path.resolve(base, storagePath);
  const rel = path.relative(base, target);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new StorageError('INVALID_STORAGE_PATH', 'Invalid storage path', 400);
  }
  return target;
}

async function localPut(storagePath: string, data: Buffer): Promise<void> {
  const target = resolveLocalPath(storagePath);
  await fsp.mkdir(path.dirname(target), { recursive: true });
  await fsp.writeFile(target, data);
}

async function localGet(storagePath: string): Promise<Buffer> {
  const target = resolveLocalPath(storagePath);
  try {
    return await fsp.readFile(target);
  } catch (err: any) {
    if (err?.code === 'ENOENT') {
      throw new StorageError('MEDIA_NOT_FOUND', 'Media file not found in storage', 404);
    }
    throw err;
  }
}

async function localDelete(storagePath: string): Promise<void> {
  const target = resolveLocalPath(storagePath);
  await fsp.rm(target, { force: true });
}

// ---------------------------------------------------------------------------
// Supabase Storage driver (REST)
// ---------------------------------------------------------------------------

function supabaseObjectUrl(bucket: string, storagePath: string): string {
  const cfg = getMediaConfig();
  const encoded = storagePath.split('/').map(encodeURIComponent).join('/');
  return `${cfg.supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}/${encoded}`;
}

async function supabaseFetch(
  url: string,
  init: RequestInit,
  allowStatuses: number[] = []
): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (err: any) {
    console.error(`[storage] ${init.method} ${new URL(url).pathname} driver=supabase error=StorageError body=network error`);
    throw new StorageError(
      'STORAGE_UNAVAILABLE',
      `Storage service unreachable: ${err?.message ?? 'network error'}`,
      503
    );
  }
  if (!res.ok && !allowStatuses.includes(res.status)) {
    const body = await res.text().catch(() => '');
    const sanitizedBody = body.slice(0, 200);
    console.error(
      `[storage] ${init.method} ${new URL(url).pathname} status=${res.status} driver=supabase error=StorageError body=${sanitizedBody}`
    );
    throw new StorageError(
      'STORAGE_ERROR',
      `Storage request failed (${res.status})${sanitizedBody ? `: ${sanitizedBody}` : ''}`,
      502
    );
  }
  return res;
}

function supabaseHeaders(): Record<string, string> {
  const cfg = getMediaConfig();
  return {
    Authorization: `Bearer ${cfg.supabaseServiceRoleKey}`,
    apikey: cfg.supabaseServiceRoleKey,
  };
}

/** Creates the public and private buckets if they do not exist yet. */
export async function ensureSupabaseBucket(): Promise<void> {
  const cfg = getMediaConfig();
  assertPersistentStorage(cfg.driver);
  if (cfg.driver !== 'supabase') return;

  const buckets: Array<{ id: string; public: boolean }> = [
    { id: cfg.supabasePublicBucket, public: true },
    { id: cfg.supabasePrivateBucket, public: false },
  ];

  for (const bucket of buckets) {
    let head: Response;
    try {
      head = await fetch(
        `${cfg.supabaseUrl}/storage/v1/bucket/${encodeURIComponent(bucket.id)}`,
        { method: 'GET', headers: supabaseHeaders() },
      );
    } catch (err: any) {
      console.error(
        `[storage] GET /storage/v1/bucket/${bucket.id} driver=supabase error=StorageError body=network error`,
      );
      throw new StorageError(
        'STORAGE_UNAVAILABLE',
        `Storage bucket inspection unreachable: ${err?.message ?? 'network error'}`,
        503,
      );
    }
    if (head.ok) continue;
    if (head.status !== 404 && head.status !== 400) {
      const body = await head.text().catch(() => '');
      const sanitizedBody = body.slice(0, 200);
      console.error(
        `[storage] GET /storage/v1/bucket/${bucket.id} status=${head.status} driver=supabase error=StorageError body=${sanitizedBody}`,
      );
      throw new StorageError(
        'STORAGE_ERROR',
        `Unable to inspect storage bucket ${bucket.id} (${head.status})${sanitizedBody ? `: ${sanitizedBody}` : ''}`,
        502,
      );
    }
    await supabaseFetch(
      `${cfg.supabaseUrl}/storage/v1/bucket`,
      {
        method: 'POST',
        headers: { ...supabaseHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: bucket.id,
          name: bucket.id,
          public: bucket.public,
          file_size_limit: null,
          allowed_mime_types: null,
        }),
      },
      [409],
    );
  }
}

async function supabasePut(bucket: string, storagePath: string, data: Buffer, mimeType: string): Promise<void> {
  await ensureSupabaseBucket();
  await supabaseFetch(supabaseObjectUrl(bucket, storagePath), {
    method: 'POST',
    headers: {
      ...supabaseHeaders(),
      'Content-Type': mimeType,
      'x-upsert': 'true',
      'cache-control': 'max-age=31536000',
    },
    body: new Uint8Array(data),
  });
}

async function supabaseGet(bucket: string, storagePath: string): Promise<Buffer> {
  const res = await supabaseFetch(supabaseObjectUrl(bucket, storagePath), {
    method: 'GET',
    headers: supabaseHeaders(),
  });
  const arr = await res.arrayBuffer();
  return Buffer.from(arr);
}

async function supabaseDelete(bucket: string, storagePath: string): Promise<void> {
  const cfg = getMediaConfig();
  await supabaseFetch(
    `${cfg.supabaseUrl}/storage/v1/object/${encodeURIComponent(bucket)}`,
    {
      method: 'DELETE',
      headers: { ...supabaseHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: [storagePath] }),
    },
    [404]
  );
}

async function supabaseSignUpload(bucket: string, storagePath: string, mimeType: string): Promise<SignedUploadUrl> {
  const cfg = getMediaConfig();
  const encodedBucket = encodeURIComponent(bucket);
  // Encoded per-segment so object keys containing spaces or special characters
  // produce a valid storage path; the encoded path is the exact path the client
  // must PUT to and that completeUpload later verifies against.
  const encodedPath = storagePath.split('/').map(encodeURIComponent).join('/');
  // Ensure buckets exist on a best-effort basis. Bucket inspection/creation may
  // fail if the service-role key lacks bucket-management permissions, but the
  // buckets may already exist and sign-upload may still succeed.
  try {
    await ensureSupabaseBucket();
  } catch (err: any) {
    console.error(
      `[storage] ensureSupabaseBucket failed driver=supabase error=${err instanceof StorageError ? err.code : 'unknown'} status=${err instanceof StorageError ? err.statusCode : 0}`,
    );
  }
  const res = await supabaseFetch(
    `${cfg.supabaseUrl}/storage/v1/object/upload/sign/${encodedBucket}/${encodedPath}`,
    {
      method: 'POST',
      headers: {
        ...supabaseHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ contentType: mimeType }),
    }
  );
  let body: {
    url?: string;
    token?: string;
    method?: string;
    headers?: Record<string, string>;
    fields?: Record<string, string>;
  };
  try {
    body = (await res.json()) as {
      url?: string;
      token?: string;
      method?: string;
      headers?: Record<string, string>;
      fields?: Record<string, string>;
    };
  } catch {
    throw new StorageError(
      'STORAGE_ERROR',
      'Supabase sign-upload returned an invalid response',
      502
    );
  }
  if (!body.url || typeof body.url !== 'string') {
    throw new StorageError(
      'STORAGE_ERROR',
      'Supabase sign-upload did not return a signed URL',
      502
    );
  }
  // Supabase returns a relative URL like
  // /object/upload/sign/<bucket>/<path>?token=<token>
  // It must always start with /. If it doesn't, the response is invalid.
  if (!body.url.startsWith('/')) {
    throw new StorageError(
      'STORAGE_ERROR',
      'Supabase sign-upload returned an invalid URL',
      502
    );
  }
  // Normalize the relative URL to ensure it has the /storage/v1/object/upload/sign/ prefix.
  // Supabase may return /object/upload/sign/... without the /storage/v1/ prefix,
  // or /storage/v1/object/sign/... (different route). The backend must add the correct prefix
  // to construct the correct absolute URL for the signed upload.
  let relativeUrl = body.url;
  if (!relativeUrl.startsWith('/storage/v1/object/upload/sign/')) {
    if (relativeUrl.startsWith('/object/upload/sign/')) {
      relativeUrl = `/storage/v1${relativeUrl}`;
    } else {
      throw new StorageError(
        'STORAGE_ERROR',
        'Supabase sign-upload returned an invalid URL',
        502
      );
    }
  }
  const absoluteUrl = `${cfg.supabaseUrl}${relativeUrl}`;
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(absoluteUrl);
  } catch {
    throw new StorageError(
      'STORAGE_ERROR',
      'Supabase sign-upload returned an invalid URL',
      502
    );
  }
  // Validate the URL host matches the configured Supabase project host to
  // prevent redirect or host-substitution attacks.
  if (parsedUrl.hostname !== new URL(cfg.supabaseUrl).hostname) {
    throw new StorageError(
      'STORAGE_ERROR',
      'Supabase sign-upload returned a URL with an unexpected host',
      502
    );
  }
  return {
    url: absoluteUrl,
    method: (body.method === 'POST' ? 'POST' : 'PUT') as 'PUT' | 'POST',
    headers: { 'Content-Type': mimeType, ...(body.headers ?? {}) },
    fields: body.fields ?? {},
    storagePath,
    bucket,
    expiresIn: 300,
  };
}

async function supabaseObjectExists(bucket: string, storagePath: string): Promise<boolean> {
  const cfg = getMediaConfig();
  try {
    const res = await supabaseFetch(supabaseObjectUrl(bucket, storagePath), {
      method: 'HEAD',
      headers: supabaseHeaders(),
    });
    return res.ok;
  } catch (err: any) {
    if (err instanceof StorageError && err.statusCode === 404) return false;
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Public storage API
// ---------------------------------------------------------------------------

export async function putObject(args: {
  productId: string;
  mediaType: ProductMediaType;
  mimeType: string;
  data: Buffer;
}): Promise<StoredObject> {
  const cfg = getMediaConfig();
  assertPersistentStorage(cfg.driver);
  const storagePath = buildStorageKey(args.productId, args.mediaType, args.mimeType);
  const bucket = bucketNameForMediaType(cfg, args.mediaType);
  if (cfg.driver === 'supabase') {
    await supabasePut(bucket, storagePath, args.data, args.mimeType);
  } else {
    await localPut(storagePath, args.data);
  }
  return {
    driver: cfg.driver,
    bucket,
    storagePath,
    sizeBytes: args.data.length,
    mimeType: args.mimeType,
  };
}

export async function getObject(
  driver: MediaStorageDriverName,
  storagePath: string,
  mediaType?: ProductMediaType,
): Promise<Buffer> {
  assertPersistentStorage(driver);
  if (driver === 'supabase') {
    const cfg = getMediaConfig();
    const bucket = mediaType ? bucketNameForMediaType(cfg, mediaType) : cfg.supabasePublicBucket;
    return supabaseGet(bucket, storagePath);
  }
  return localGet(storagePath);
}

/**
 * Returns a readable stream for the stored object. Local driver streams from
 * disk without buffering the entire file into memory. Supabase driver is not
 * stream-capable in this implementation; callers should use getObject instead.
 * Throws StorageError with status 404 if the file does not exist (local only).
 */
export async function getObjectStream(
  driver: MediaStorageDriverName,
  storagePath: string,
  mediaType?: ProductMediaType,
): Promise<NodeJS.ReadableStream> {
  assertPersistentStorage(driver);
  if (driver === 'supabase') {
    throw new StorageError('STREAM_NOT_SUPPORTED', 'Streaming not supported for supabase driver', 502);
  }
  const target = resolveLocalPath(storagePath);
  try {
    await fsp.access(target);
  } catch (err: any) {
    if (err?.code === 'ENOENT') {
      throw new StorageError('MEDIA_NOT_FOUND', 'Media file not found in storage', 404);
    }
    throw err;
  }
  return createReadStream(target);
}

export async function deleteObject(
  driver: MediaStorageDriverName,
  storagePath: string,
  mediaType?: ProductMediaType,
): Promise<void> {
  assertPersistentStorage(driver);
  try {
    if (driver === 'supabase') {
      const cfg = getMediaConfig();
      const bucket = mediaType ? bucketNameForMediaType(cfg, mediaType) : cfg.supabasePublicBucket;
      await supabaseDelete(bucket, storagePath);
    } else {
      await localDelete(storagePath);
    }
  } catch {
    // Deletion is best-effort; DB metadata is the source of truth.
  }
}

export async function getSignedUploadUrl(args: {
  storagePath: string;
  mimeType: string;
  mediaType: ProductMediaType;
}): Promise<SignedUploadUrl | null> {
  const cfg = getMediaConfig();
  assertPersistentStorage(cfg.driver);
  if (cfg.driver !== 'supabase') return null;
  const bucket = bucketNameForMediaType(cfg, args.mediaType);
  return supabaseSignUpload(bucket, args.storagePath, args.mimeType);
}

export async function objectExists(
  driver: MediaStorageDriverName,
  storagePath: string,
  mediaType?: ProductMediaType,
): Promise<boolean> {
  assertPersistentStorage(driver);
  if (driver === 'supabase') {
    const cfg = getMediaConfig();
    const bucket = mediaType ? bucketNameForMediaType(cfg, mediaType) : cfg.supabasePublicBucket;
    return supabaseObjectExists(bucket, storagePath);
  }
  try {
    await fsp.access(resolveLocalPath(storagePath));
    return true;
  } catch {
    return false;
  }
}

/** Public URL for browser-renderable media (images, video). Private types
 *  (ZIP/PDF) must never return a public URL; they are served only through the
 *  authorized download endpoint. */
export function getPublicUrl(
  driver: MediaStorageDriverName,
  storagePath: string,
  mediaType?: ProductMediaType,
): string {
  if (mediaType && isPrivateMediaType(mediaType)) return '';
  if (driver === 'supabase') {
    const cfg = getMediaConfig();
    return supabaseObjectUrl(cfg.supabasePublicBucket, storagePath);
  }
  // Local driver: streamed by the /api/media route (non-public directory).
  const encoded = storagePath.split('/').map(encodeURIComponent).join('/');
  return `/api/media/${encoded}`;
}

export const mediaStorage = {
  putObject,
  getObject,
  getObjectStream,
  deleteObject,
  getPublicUrl,
  getSignedUploadUrl,
  objectExists,
  ensureSupabaseBucket,
  isPrivateMediaType,
  extensionForMime,
  buildStorageKey,
};
