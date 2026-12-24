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
import path from 'path';
import { randomUUID } from 'crypto';
import {
  getMediaConfig,
  MediaStorageDriverName,
  ProductMediaType,
} from '../config/media.js';

export interface StoredObject {
  driver: MediaStorageDriverName;
  storagePath: string;
  sizeBytes: number;
  mimeType: string;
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

/** True for media types that must never be served from an unauthenticated URL. */
export function isPrivateMediaType(mediaType: ProductMediaType): boolean {
  return mediaType === 'manual_pdf' || mediaType === 'template_zip';
}

// ---------------------------------------------------------------------------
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

function supabaseObjectUrl(storagePath: string): string {
  const cfg = getMediaConfig();
  const encoded = storagePath.split('/').map(encodeURIComponent).join('/');
  return `${cfg.supabaseUrl}/storage/v1/object/${encodeURIComponent(cfg.supabaseBucket)}/${encoded}`;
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
    throw new StorageError(
      'STORAGE_UNAVAILABLE',
      `Storage service unreachable: ${err?.message ?? 'network error'}`,
      503
    );
  }
  if (!res.ok && !allowStatuses.includes(res.status)) {
    const body = await res.text().catch(() => '');
    throw new StorageError(
      'STORAGE_ERROR',
      `Storage request failed (${res.status})${body ? `: ${body.slice(0, 200)}` : ''}`,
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

/** Creates the bucket if it does not exist yet. */
export async function ensureSupabaseBucket(): Promise<void> {
  const cfg = getMediaConfig();
  if (cfg.driver !== 'supabase') return;
  const bucketUrl = `${cfg.supabaseUrl}/storage/v1/bucket/${encodeURIComponent(cfg.supabaseBucket)}`;
  const head = await fetch(bucketUrl, { method: 'GET', headers: supabaseHeaders() });
  if (head.ok) return;
  if (head.status !== 404 && head.status !== 400) {
    const body = await head.text().catch(() => '');
    throw new StorageError(
      'STORAGE_ERROR',
      `Unable to inspect storage bucket (${head.status})${body ? `: ${body.slice(0, 200)}` : ''}`,
      502
    );
  }
  // Public bucket so image/video URLs render directly. Private types (PDF/ZIP)
  // are still gated by the authenticated download route; their raw object URL
  // is never returned to the browser.
  await supabaseFetch(
    `${cfg.supabaseUrl}/storage/v1/bucket`,
    {
      method: 'POST',
      headers: { ...supabaseHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: cfg.supabaseBucket,
        name: cfg.supabaseBucket,
        public: true,
        file_size_limit: null,
        allowed_mime_types: null,
      }),
    },
    [409]
  );
}

async function supabasePut(storagePath: string, data: Buffer, mimeType: string): Promise<void> {
  await ensureSupabaseBucket();
  await supabaseFetch(supabaseObjectUrl(storagePath), {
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

async function supabaseGet(storagePath: string): Promise<Buffer> {
  const res = await supabaseFetch(supabaseObjectUrl(storagePath), {
    method: 'GET',
    headers: supabaseHeaders(),
  });
  const arr = await res.arrayBuffer();
  return Buffer.from(arr);
}

async function supabaseDelete(storagePath: string): Promise<void> {
  const cfg = getMediaConfig();
  await supabaseFetch(
    `${cfg.supabaseUrl}/storage/v1/object/${encodeURIComponent(cfg.supabaseBucket)}`,
    {
      method: 'DELETE',
      headers: { ...supabaseHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: [storagePath] }),
    },
    [404]
  );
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
  const storagePath = buildStorageKey(args.productId, args.mediaType, args.mimeType);
  if (cfg.driver === 'supabase') {
    await supabasePut(storagePath, args.data, args.mimeType);
  } else {
    await localPut(storagePath, args.data);
  }
  return {
    driver: cfg.driver,
    storagePath,
    sizeBytes: args.data.length,
    mimeType: args.mimeType,
  };
}

export async function getObject(driver: MediaStorageDriverName, storagePath: string): Promise<Buffer> {
  if (driver === 'supabase') return supabaseGet(storagePath);
  return localGet(storagePath);
}

export async function deleteObject(driver: MediaStorageDriverName, storagePath: string): Promise<void> {
  try {
    if (driver === 'supabase') {
      await supabaseDelete(storagePath);
    } else {
      await localDelete(storagePath);
    }
  } catch {
    // Deletion is best-effort; DB metadata is the source of truth.
  }
}

/** Public URL for browser-renderable media (images, video). */
export function getPublicUrl(driver: MediaStorageDriverName, storagePath: string): string {
  if (driver === 'supabase') {
    return supabaseObjectUrl(storagePath);
  }
  // Local driver: streamed by the /api/media route (non-public directory).
  const encoded = storagePath.split('/').map(encodeURIComponent).join('/');
  return `/api/media/${encoded}`;
}

export const mediaStorage = {
  putObject,
  getObject,
  deleteObject,
  getPublicUrl,
  ensureSupabaseBucket,
  isPrivateMediaType,
  extensionForMime,
  buildStorageKey,
};
