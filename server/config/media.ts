/**
 * Product media configuration (storage driver + per-type limits).
 *
 * Read directly from process.env (with safe defaults) so the media subsystem
 * stays decoupled from the main config object and from test mocks.
 *
 * Storage:
 * - If SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set, Supabase Storage is
 *   used (persistent, production-ready). The service-role key is read only on
 *   the server and must never be exposed through VITE_* variables.
 * - Otherwise a local disk fallback is used. That fallback is suitable for
 *   local development only; on serverless hosts (Vercel) local disk is
 *   ephemeral, so Supabase Storage must be configured in production.
 */

export type MediaStorageDriverName = 'local' | 'supabase';

export type ProductMediaType =
  | 'main_image'
  | 'gallery_image'
  | 'demo_video'
  | 'manual_pdf'
  | 'template_zip';

export const PRODUCT_MEDIA_TYPES: readonly ProductMediaType[] = [
  'main_image',
  'gallery_image',
  'demo_video',
  'manual_pdf',
  'template_zip',
];

export const SINGLE_VALUE_MEDIA_TYPES: readonly ProductMediaType[] = [
  'main_image',
  'demo_video',
  'manual_pdf',
  'template_zip',
];

/** Media types that must never be served from an unauthenticated public URL. */
export function isPrivateMediaType(mediaType: ProductMediaType): boolean {
  return mediaType === 'manual_pdf' || mediaType === 'template_zip';
}

function envNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function isServerlessRuntime(): boolean {
  return Boolean(process.env.VERCEL);
}

export interface MediaConfig {
  driver: MediaStorageDriverName;
  localDir: string;
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  supabasePublicBucket: string;
  supabasePrivateBucket: string;
  maxBytes: Record<ProductMediaType, number>;
}

const DEFAULT_PUBLIC_BUCKET = 'hood-public-media';
const DEFAULT_PRIVATE_BUCKET = 'hood-private-media';

export function getMediaConfig(): MediaConfig {
  const supabaseUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const supabaseServiceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const useSupabase = Boolean(supabaseUrl && supabaseServiceRoleKey);

  const imageMb = envNumber('MEDIA_IMAGE_MAX_SIZE_MB', envNumber('UPLOAD_MAX_SIZE_MB', 5));
  const videoMb = envNumber('MEDIA_VIDEO_MAX_SIZE_MB', 50);
  const pdfMb = envNumber('MEDIA_PDF_MAX_SIZE_MB', 20);
  const zipMb = envNumber('MEDIA_ZIP_MAX_SIZE_MB', 50);

  const mb = 1024 * 1024;
  return {
    driver: useSupabase ? 'supabase' : 'local',
    localDir:
      (process.env.MEDIA_DIR || '').trim() ||
      (isServerlessRuntime() ? '/tmp/hood-media' : './server/media'),
    supabaseUrl,
    supabaseServiceRoleKey,
    supabasePublicBucket:
      (process.env.SUPABASE_STORAGE_BUCKET_PUBLIC || '').trim() || DEFAULT_PUBLIC_BUCKET,
    supabasePrivateBucket:
      (process.env.SUPABASE_STORAGE_BUCKET_PRIVATE || '').trim() || DEFAULT_PRIVATE_BUCKET,
    maxBytes: {
      main_image: Math.round(imageMb * mb),
      gallery_image: Math.round(imageMb * mb),
      demo_video: Math.round(videoMb * mb),
      manual_pdf: Math.round(pdfMb * mb),
      template_zip: Math.round(zipMb * mb),
    },
  };
}

/**
 * Asserts that production is not silently using ephemeral local disk storage.
 * Called lazily by storage operations (not at module/route load time) so that
 * test suites can import the app without a configured Supabase project.
 */
export function assertPersistentStorage(driver: MediaStorageDriverName): void {
  const isProduction = process.env.NODE_ENV === 'production';
  const isVercelDeployment =
    Boolean(process.env.VERCEL) ||
    process.env.VERCEL_ENV === 'preview' ||
    process.env.VERCEL_ENV === 'production';
  if (
    driver === 'local' &&
    (isProduction || isVercelDeployment)
  ) {
    throw new Error(
      'Production runtime requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. ' +
      'Local disk storage is ephemeral on Vercel and must not be used in production.',
    );
  }
}

/** Largest configured limit — used as the multer hard stop before per-type checks. */
export function getAbsoluteMaxUploadBytes(): number {
  const { maxBytes } = getMediaConfig();
  return Math.max(...Object.values(maxBytes));
}

/** Safe, non-secret storage info for diagnostics / admin UI. */
export function getMediaStorageInfo(): {
  driver: MediaStorageDriverName;
  publicBucket: string | null;
  privateBucket: string | null;
  persistent: boolean;
} {
  const cfg = getMediaConfig();
  return {
    driver: cfg.driver,
    publicBucket: cfg.driver === 'supabase' ? cfg.supabasePublicBucket : null,
    privateBucket: cfg.driver === 'supabase' ? cfg.supabasePrivateBucket : null,
    persistent: cfg.driver === 'supabase',
  };
}

/** Selects the storage bucket for a media type: private bucket for ZIP/PDF,
 *  public bucket for images/video. Never mixes access classes. */
export function bucketForMediaType(mediaType: ProductMediaType): 'public' | 'private' {
  return isPrivateMediaType(mediaType) ? 'private' : 'public';
}

/** Returns the configured bucket name for a media type. */
export function bucketNameForMediaType(cfg: MediaConfig, mediaType: ProductMediaType): string {
  return bucketForMediaType(mediaType) === 'private'
    ? cfg.supabasePrivateBucket
    : cfg.supabasePublicBucket;
}
