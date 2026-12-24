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
  supabaseBucket: string;
  maxBytes: Record<ProductMediaType, number>;
}

const DEFAULT_BUCKET = 'product-media';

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
    supabaseBucket: (process.env.SUPABASE_STORAGE_BUCKET || '').trim() || DEFAULT_BUCKET,
    maxBytes: {
      main_image: Math.round(imageMb * mb),
      gallery_image: Math.round(imageMb * mb),
      demo_video: Math.round(videoMb * mb),
      manual_pdf: Math.round(pdfMb * mb),
      template_zip: Math.round(zipMb * mb),
    },
  };
}

/** Largest configured limit — used as the multer hard stop before per-type checks. */
export function getAbsoluteMaxUploadBytes(): number {
  const { maxBytes } = getMediaConfig();
  return Math.max(...Object.values(maxBytes));
}

/** Safe, non-secret storage info for diagnostics / admin UI. */
export function getMediaStorageInfo(): {
  driver: MediaStorageDriverName;
  bucket: string | null;
  persistent: boolean;
} {
  const cfg = getMediaConfig();
  return {
    driver: cfg.driver,
    bucket: cfg.driver === 'supabase' ? cfg.supabaseBucket : null,
    persistent: cfg.driver === 'supabase',
  };
}
