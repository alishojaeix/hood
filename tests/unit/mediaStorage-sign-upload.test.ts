import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getSignedUploadUrl, StorageError } from '../../server/services/mediaStorage.js';

const SUPABASE_URL = 'https://proj-ref.supabase.co';
const PUBLIC_BUCKET = 'hood-public-media';
const PRIVATE_BUCKET = 'hood-private-media';
const STORAGE_PATH = 'products/prod-1/gallery_image/550e8400-e29b-41d4-a716-446655440000.webp';
const SERVICE_ROLE_KEY = 'test-service-role-key-do-not-commit';

type CapturedCall = {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
};

function bucketUrl(bucket: string): string {
  return `${SUPABASE_URL}/storage/v1/bucket/${encodeURIComponent(bucket)}`;
}

const SIGN_UPLOAD_PREFIX = `/storage/v1/object/upload/sign/${PUBLIC_BUCKET}/`;

// Supabase returns a RELATIVE url like
// /object/upload/sign/<bucket>/<path>?token=<token>
function signedUrlFor(objectPath: string): string {
  return `/object/upload/sign/${PUBLIC_BUCKET}/${encodeURIComponent(objectPath)}?token=mocked-token`;
}

function absoluteUrlFor(objectPath: string): string {
  return `/storage/v1${signedUrlFor(objectPath)}`;
}

describe('supabase sign-upload endpoint (mediaStorage)', () => {
  const calls: CapturedCall[] = [];
  let signStatus = 200;
  // 'success' = return a well-formed relative url for the requested object path.
  let signBody: unknown = 'success';

  beforeEach(() => {
    calls.length = 0;
    signStatus = 200;
    signBody = 'success';
    process.env.SUPABASE_URL = SUPABASE_URL;
    process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE_ROLE_KEY;
    process.env.SUPABASE_STORAGE_BUCKET_PUBLIC = PUBLIC_BUCKET;
    process.env.SUPABASE_STORAGE_BUCKET_PRIVATE = PRIVATE_BUCKET;
    process.env.NODE_ENV = 'test';
    delete process.env.VERCEL;
    delete process.env.VERCEL_ENV;

    const okBucket = (id: string) =>
      new Response(JSON.stringify({ id, public: id === PUBLIC_BUCKET }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });

    vi.stubGlobal(
      'fetch',
      ((url: string, init: RequestInit) => {
        const u = new URL(url);
        const rawHeaders = init.headers
          ? init.headers instanceof Headers
            ? Object.fromEntries(init.headers.entries())
            : (init.headers as Record<string, string>)
          : {};
        const headers: Record<string, string> = {};
        for (const [key, value] of Object.entries(rawHeaders)) {
          if (value != null) headers[key] = String(value);
        }
        let body: unknown = null;
        if (init.body !== null && init.body !== undefined) {
          try {
            body = JSON.parse(String(init.body));
          } catch {
            body = String(init.body);
          }
        }
        calls.push({ url, method: init.method ?? 'GET', headers, body });

        if (u.href === bucketUrl(PUBLIC_BUCKET) || u.href === bucketUrl(PRIVATE_BUCKET)) {
          return okBucket(u.pathname.split('/').pop() ?? '');
        }
        if (u.pathname.startsWith(SIGN_UPLOAD_PREFIX) && init.method === 'POST') {
          const objectPath = u.pathname.slice(SIGN_UPLOAD_PREFIX.length);
          let responseBody: string;
          const responseStatus = signStatus;
          if (signBody === 'success') {
            responseBody = JSON.stringify({
              url: signedUrlFor(objectPath),
            });
          } else if (typeof signBody === 'string') {
            responseBody = signBody;
          } else {
            responseBody = JSON.stringify(signBody);
          }
          return new Response(responseBody, {
            status: responseStatus,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({ error: 'not found' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }) as unknown as typeof fetch
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.SUPABASE_STORAGE_BUCKET_PUBLIC;
    delete process.env.SUPABASE_STORAGE_BUCKET_PRIVATE;
  });

  function signCall(): CapturedCall | undefined {
    return calls.find((c) => c.method === 'POST' && c.url.includes('/object/upload/sign/'));
  }

  it('calls the documented signed-upload endpoint with path-encoded bucket and object path', async () => {
    const signed = await getSignedUploadUrl({
      storagePath: STORAGE_PATH,
      mimeType: 'image/webp',
      mediaType: 'gallery_image',
    });

    expect(signed).not.toBeNull();
    expect(signed!.url).toContain('/storage/v1/object/upload/sign/');
    expect(signed!.url).toContain('token=mocked-token');
    expect(signed!.method).toBe('PUT');
    expect(signed!.headers['Content-Type']).toBe('image/webp');
    expect(signed!.storagePath).toBe(STORAGE_PATH);
    expect(signed!.bucket).toBe(PUBLIC_BUCKET);

    const call = signCall();
    expect(call).toBeDefined();
    expect(call!.url).toBe(`${SUPABASE_URL}${SIGN_UPLOAD_PREFIX}${STORAGE_PATH}`);
    expect(call!.method).toBe('POST');
    expect(call!.headers.Authorization).toBe(`Bearer ${SERVICE_ROLE_KEY}`);
    expect(call!.headers.apikey).toBe(SERVICE_ROLE_KEY);
    expect(call!.headers['Content-Type']).toBe('application/json');
    expect(call!.body).toEqual({ contentType: 'image/webp' });
  });

  it('supports JPEG, JPG and PNG object paths with the same endpoint shape', async () => {
    for (const [mime, path] of [
      ['image/jpeg', 'products/prod-1/main_image/aaa.jpg'],
      ['image/jpeg', 'products/prod-1/gallery_image/bbb.jpeg'],
      ['image/png', 'products/prod-1/gallery_image/ccc.png'],
    ]) {
      const signed = await getSignedUploadUrl({ storagePath: path, mimeType: mime, mediaType: 'main_image' });
      expect(signed!.url).toContain('/storage/v1/object/upload/sign/');
      expect(signed!.url).toContain('token=mocked-token');
      expect(signed!.method).toBe('PUT');
      expect(signed!.headers['Content-Type']).toBe(mime);
      expect(signed!.storagePath).toBe(path);
    }
    const signedCalls = calls.filter((c) => c.method === 'POST' && c.url.includes('/object/upload/sign/'));
    expect(signedCalls.pop()!.body).toEqual({ contentType: 'image/png' });
  });

  it('normalizes a relative Supabase URL into an absolute URL preserving the token', async () => {
    const signed = await getSignedUploadUrl({
      storagePath: STORAGE_PATH,
      mimeType: 'image/png',
      mediaType: 'main_image',
    });
    expect(signed!.url).toContain(SUPABASE_URL);
    expect(signed!.url).toContain('token=mocked-token');
    expect(signed!.url).toContain(`/storage/v1/object/upload/sign/${PUBLIC_BUCKET}/`);
  });

  it('returns the signed URL and token without leaking the service-role key to the client', async () => {
    const signed = await getSignedUploadUrl({
      storagePath: STORAGE_PATH,
      mimeType: 'image/png',
      mediaType: 'main_image',
    });
    expect(signed!.url).toContain('token=mocked-token');
    expect(signed!.url).not.toContain(SERVICE_ROLE_KEY);
    expect(signed!.headers.Authorization).toBeUndefined();
  });

  it('selects the public bucket for image media types', async () => {
    const signed = await getSignedUploadUrl({
      storagePath: STORAGE_PATH,
      mimeType: 'image/webp',
      mediaType: 'gallery_image',
    });
    expect(signed!.bucket).toBe(PUBLIC_BUCKET);
    expect(signed!.url).toContain(PUBLIC_BUCKET);
  });

  it('propagates an upstream 400 as a StorageError (502)', async () => {
    signStatus = 400;
    await expect(
      getSignedUploadUrl({ storagePath: STORAGE_PATH, mimeType: 'image/webp', mediaType: 'gallery_image' })
    ).rejects.toMatchObject({ code: 'STORAGE_ERROR', statusCode: 502 });
  });

  it('propagates an upstream 401 as a StorageError (502)', async () => {
    signStatus = 401;
    await expect(
      getSignedUploadUrl({ storagePath: STORAGE_PATH, mimeType: 'image/webp', mediaType: 'gallery_image' })
    ).rejects.toMatchObject({ code: 'STORAGE_ERROR', statusCode: 502 });
  });

  it('propagates an upstream 403 as a StorageError (502)', async () => {
    signStatus = 403;
    await expect(
      getSignedUploadUrl({ storagePath: STORAGE_PATH, mimeType: 'image/webp', mediaType: 'gallery_image' })
    ).rejects.toMatchObject({ code: 'STORAGE_ERROR', statusCode: 502 });
  });

  it('propagates an upstream 404 as a StorageError (502)', async () => {
    signStatus = 404;
    await expect(
      getSignedUploadUrl({ storagePath: STORAGE_PATH, mimeType: 'image/webp', mediaType: 'gallery_image' })
    ).rejects.toMatchObject({ code: 'STORAGE_ERROR', statusCode: 502 });
  });

  it('throws StorageError when the signed response has no url field', async () => {
    signStatus = 200;
    signBody = { token: 'only-a-token' };
    await expect(
      getSignedUploadUrl({ storagePath: STORAGE_PATH, mimeType: 'image/webp', mediaType: 'gallery_image' })
    ).rejects.toMatchObject({ code: 'STORAGE_ERROR', statusCode: 502 });
  });

  it('throws StorageError when the url field is not a string', async () => {
    signStatus = 200;
    signBody = { url: 12345 };
    await expect(
      getSignedUploadUrl({ storagePath: STORAGE_PATH, mimeType: 'image/webp', mediaType: 'gallery_image' })
    ).rejects.toMatchObject({ code: 'STORAGE_ERROR', statusCode: 502 });
  });

  it('throws StorageError when the response body is malformed (not JSON)', async () => {
    signStatus = 200;
    signBody = 'not-json-at-all';
    await expect(
      getSignedUploadUrl({ storagePath: STORAGE_PATH, mimeType: 'image/webp', mediaType: 'gallery_image' })
    ).rejects.toMatchObject({ code: 'STORAGE_ERROR', statusCode: 502 });
  });

  it('throws StorageError when the returned URL has an unexpected host', async () => {
    signStatus = 200;
    signBody = { url: 'https://evil.example.com/storage/v1/object/sign/bucket/path?token=tok' };
    await expect(
      getSignedUploadUrl({ storagePath: STORAGE_PATH, mimeType: 'image/webp', mediaType: 'gallery_image' })
    ).rejects.toMatchObject({ code: 'STORAGE_ERROR', statusCode: 502 });
  });

  it('throws StorageError on network failure', async () => {
    const failingFetch = () => {
      throw new TypeError('network error');
    };
    vi.stubGlobal('fetch', failingFetch as unknown as typeof fetch);
    await expect(
      getSignedUploadUrl({ storagePath: STORAGE_PATH, mimeType: 'image/webp', mediaType: 'gallery_image' })
    ).rejects.toMatchObject({ code: 'STORAGE_UNAVAILABLE', statusCode: 503 });
    vi.unstubAllGlobals();
  });

  it('does not log the service-role key or the upload token on failure', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    signStatus = 404;
    signBody = { error: 'bucket missing' };
    try {
      await getSignedUploadUrl({ storagePath: STORAGE_PATH, mimeType: 'image/webp', mediaType: 'gallery_image' });
    } catch {
      // expected
    }
    const logged = errorSpy.mock.calls.map((args) => args.join(' ')).join(' | ');
    expect(logged).not.toContain(SERVICE_ROLE_KEY);
    errorSpy.mockRestore();
  });
});
