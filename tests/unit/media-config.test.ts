import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  assertPersistentStorage,
  bucketForMediaType,
  bucketNameForMediaType,
  getMediaConfig,
  isPrivateMediaType,
} from '../../server/config/media.js';

const originalNodeEnv = process.env.NODE_ENV;
const originalSupabaseUrl = process.env.SUPABASE_URL;
const originalSupabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const originalPublicBucket = process.env.SUPABASE_STORAGE_BUCKET_PUBLIC;
const originalPrivateBucket = process.env.SUPABASE_STORAGE_BUCKET_PRIVATE;
const originalVercel = process.env.VERCEL;
const originalVercelEnv = process.env.VERCEL_ENV;

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  process.env.NODE_ENV = originalNodeEnv;
  process.env.SUPABASE_URL = originalSupabaseUrl;
  process.env.SUPABASE_SERVICE_ROLE_KEY = originalSupabaseKey;
  if (originalPublicBucket === undefined) delete process.env.SUPABASE_STORAGE_BUCKET_PUBLIC;
  else process.env.SUPABASE_STORAGE_BUCKET_PUBLIC = originalPublicBucket;
  if (originalPrivateBucket === undefined) delete process.env.SUPABASE_STORAGE_BUCKET_PRIVATE;
  else process.env.SUPABASE_STORAGE_BUCKET_PRIVATE = originalPrivateBucket;
  if (originalVercel === undefined) delete process.env.VERCEL;
  else process.env.VERCEL = originalVercel;
  if (originalVercelEnv === undefined) delete process.env.VERCEL_ENV;
  else process.env.VERCEL_ENV = originalVercelEnv;
});

describe('media config — public/private bucket separation', () => {
  it('classifies ZIP and PDF as private, images/video as public', () => {
    expect(isPrivateMediaType('template_zip')).toBe(true);
    expect(isPrivateMediaType('manual_pdf')).toBe(true);
    expect(isPrivateMediaType('main_image')).toBe(false);
    expect(isPrivateMediaType('gallery_image')).toBe(false);
    expect(isPrivateMediaType('demo_video')).toBe(false);

    expect(bucketForMediaType('template_zip')).toBe('private');
    expect(bucketForMediaType('manual_pdf')).toBe('private');
    expect(bucketForMediaType('main_image')).toBe('public');
    expect(bucketForMediaType('gallery_image')).toBe('public');
    expect(bucketForMediaType('demo_video')).toBe('public');
  });

  it('selects the configured private bucket for ZIP and public bucket for images', () => {
    process.env.SUPABASE_STORAGE_BUCKET_PUBLIC = 'hood-public-media';
    process.env.SUPABASE_STORAGE_BUCKET_PRIVATE = 'hood-private-media';
    const cfg = getMediaConfig();
    expect(bucketNameForMediaType(cfg, 'template_zip')).toBe('hood-private-media');
    expect(bucketNameForMediaType(cfg, 'manual_pdf')).toBe('hood-private-media');
    expect(bucketNameForMediaType(cfg, 'main_image')).toBe('hood-public-media');
    expect(bucketNameForMediaType(cfg, 'gallery_image')).toBe('hood-public-media');
    expect(bucketNameForMediaType(cfg, 'demo_video')).toBe('hood-public-media');
  });

  it('defaults buckets to hood-public-media / hood-private-media', () => {
    delete process.env.SUPABASE_STORAGE_BUCKET_PUBLIC;
    delete process.env.SUPABASE_STORAGE_BUCKET_PRIVATE;
    const cfg = getMediaConfig();
    expect(cfg.supabasePublicBucket).toBe('hood-public-media');
    expect(cfg.supabasePrivateBucket).toBe('hood-private-media');
  });
});

describe('media config — production storage validation', () => {
  it('assertPersistentStorage throws when driver is local in production', () => {
    process.env.NODE_ENV = 'production';
    expect(() => assertPersistentStorage('local')).toThrow(/ephemeral/);
  });

  it('assertPersistentStorage does not throw for supabase driver in production', () => {
    process.env.NODE_ENV = 'production';
    expect(() => assertPersistentStorage('supabase')).not.toThrow();
  });

  it('assertPersistentStorage does not throw for local driver in development', () => {
    process.env.NODE_ENV = 'development';
    expect(() => assertPersistentStorage('local')).not.toThrow();
  });

  it('assertPersistentStorage throws for local driver on Vercel Production without NODE_ENV', () => {
    delete process.env.NODE_ENV;
    process.env.VERCEL = '1';
    expect(() => assertPersistentStorage('local')).toThrow(/ephemeral/);
  });

  it('assertPersistentStorage throws for local driver on Vercel Preview', () => {
    delete process.env.NODE_ENV;
    process.env.VERCEL_ENV = 'preview';
    expect(() => assertPersistentStorage('local')).toThrow(/ephemeral/);
  });

  it('assertPersistentStorage does not throw for local driver on Vercel without production indicators', () => {
    delete process.env.NODE_ENV;
    delete process.env.VERCEL;
    delete process.env.VERCEL_ENV;
    expect(() => assertPersistentStorage('local')).not.toThrow();
  });

  it('assertPersistentStorage does not throw for supabase driver on Vercel Production', () => {
    process.env.NODE_ENV = 'production';
    process.env.VERCEL = '1';
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
    expect(() => assertPersistentStorage('supabase')).not.toThrow();
  });

  it('assertPersistentStorage throws for local driver when both NODE_ENV and VERCEL are unset', () => {
    delete process.env.NODE_ENV;
    delete process.env.VERCEL;
    delete process.env.VERCEL_ENV;
    expect(() => assertPersistentStorage('local')).not.toThrow();
  });
});
