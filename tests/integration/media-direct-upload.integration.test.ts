import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { validateZipBuffer } from '../../server/services/zipIntegrity.js';

let app: any;

const SESSION_SECRET = 'test-secret-key-for-testing-only';
beforeAll(() => {
  app = createApp();
});
const PRODUCT_ID = '11111111-1111-1111-1111-111111111111';

const zipBuffer = Buffer.from('PK\x05\x06' + Buffer.alloc(18));

const mediaStorageMock = vi.hoisted(() => ({
  getSignedUploadUrl: vi.fn(),
  getObject: vi.fn(),
  deleteObject: vi.fn().mockResolvedValue(undefined),
  putObject: vi.fn().mockResolvedValue(undefined),
  objectExists: vi.fn(),
  buildStorageKey: vi.fn((pid: string, type: string) => `products/${pid}/${type}/${crypto.randomUUID()}.zip`),
  isPrivateMediaType: vi.fn((t: string) => ['template_zip', 'manual_pdf'].includes(t)),
  getPublicUrl: vi.fn((driver: string, storagePath: string) =>
    driver === 'supabase' ? `https://storage.example.com/${storagePath}` : `/api/media/${storagePath}`
  ),
  StorageError: class StorageError extends Error {
    constructor(public code: string, public message: string, public statusCode: number) {
      super(message);
      this.name = 'StorageError';
    }
  },
}));

const productRepositoryMock = vi.hoisted(() => ({ findById: vi.fn() }));
const productMediaRepositoryMock = vi.hoisted(() => ({
  create: vi.fn(),
  replaceFile: vi.fn(),
  findByProduct: vi.fn(),
  findByProductAndType: vi.fn(),
  isSingleValue: vi.fn((t: string) => t === 'template_zip'),
  nextDisplayOrder: vi.fn(() => 0),
}));
const auditServiceMock = vi.hoisted(() => ({ log: vi.fn() }));
const queryMock = vi.hoisted(() => vi.fn());

vi.mock('../../server/config/index.js', () => ({
  config: {
    port: 3001,
    nodeEnv: 'test',
    databaseUrl: 'postgresql://test:test@localhost:5432/test',
    sessionSecret: 'test-secret-key-for-testing-only',
    supabaseUrl: 'https://example.supabase.co',
    supabaseServiceRoleKey: 'service-role-key',
    supabaseBucket: 'hood-media',
    uploadMaxSize: 50,
    uploadDir: './server/uploads',
  },
  getMediaConfig: vi.fn(() => ({
    port: 3001,
    nodeEnv: 'test',
    databaseUrl: 'postgresql://test:test@localhost:5432/test',
    sessionSecret: 'test-secret-key-for-testing-only',
    supabaseUrl: 'https://example.supabase.co',
    supabaseServiceRoleKey: 'service-role-key',
    supabaseBucket: 'hood-media',
    uploadMaxSize: 50,
    uploadDir: './server/uploads',
  })),
  getMediaStorageInfo: vi.fn(() => ({ driver: 'supabase', bucket: 'hood-media', persistent: true })),
}));
vi.mock('../../server/services/mediaStorage.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../server/services/mediaStorage.js')>();
  return {
    ...actual,
    mediaStorage: mediaStorageMock,
  };
});
vi.mock('../../server/services/zipIntegrity.js', () => ({
  validateZipBuffer: vi.fn(),
  sha256Hex: vi.fn(() => 'mocked-checksum'),
}));
vi.mock('../../server/repositories/productRepository.js', () => ({ productRepository: productRepositoryMock }));
vi.mock('../../server/repositories/productMediaRepository.js', () => ({ productMediaRepository: productMediaRepositoryMock }));
vi.mock('../../server/services/auditService.js', () => ({ auditService: auditServiceMock }));
vi.mock('../../server/utils/db.js', () => ({
  query: queryMock,
  getClient: vi.fn(),
  transaction: vi.fn(),
  closePool: vi.fn(),
  pool: { totalCount: 0, idleCount: 0, waitingCount: 0, end: vi.fn() },
  getPoolInfo: vi.fn(() => ({ totalCount: 0, idleCount: 0, waitingCount: 0 })),
}));

import { createApp } from '../../server/index.js';


function token(role = 'super_admin', email = 'admin@example.com', id = 'admin-1') {
  return jwt.sign({ id, email, role, sessionVersion: 1 }, SESSION_SECRET, { expiresIn: '1h' });
}

beforeEach(() => {
  vi.clearAllMocks();
  productRepositoryMock.findById.mockResolvedValue({ id: PRODUCT_ID, name: 'Test', status: 'published' });
  productMediaRepositoryMock.findByProductAndType.mockResolvedValue([]);
  productMediaRepositoryMock.findByProduct.mockResolvedValue([]);
  productMediaRepositoryMock.create.mockResolvedValue({
    id: 'media-1', productId: PRODUCT_ID, mediaType: 'template_zip',
    storageDriver: 'supabase', storagePath: 'products/p/template_zip/k.zip',
    originalFilename: 'x.zip', mimeType: 'application/zip', sizeBytes: 10, checksum: 'mocked-checksum',
    displayOrder: 0, altText: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  });
  mediaStorageMock.getSignedUploadUrl.mockResolvedValue({
    url: 'https://storage.example.com/upload',
    method: 'PUT',
    headers: {},
    fields: {},
    storagePath: 'products/p/template_zip/k.zip',
    expiresIn: 300,
  });
  mediaStorageMock.getObject.mockResolvedValue(zipBuffer);
  vi.mocked(validateZipBuffer).mockReturnValue({ ok: true, entryCount: 1, size: zipBuffer.length, sha256: 'mocked-sha256' });
  queryMock.mockImplementation(async (_sql: any, params?: any[]) => {
    const id = params?.[0];
    if (id === 'admin-1') {
      return { rows: [{ email: 'admin@example.com', role: 'super_admin', session_version: 1 }], rowCount: 1 };
    }
    return { rows: [{ email: 'customer@example.com', role: 'customer', session_version: 1 }], rowCount: 1 };
  });
});

describe('direct-to-storage media upload', () => {
  it('issues a signed upload URL for a template ZIP', async () => {
    const res = await request(app)
      .post(`/api/products/${PRODUCT_ID}/media/upload-url`)
      .set('Cookie', [`sessionToken=${token()}`, `csrfToken=test-csrf-token`])
      .set('X-CSRF-Token', 'test-csrf-token')
      .send({ mediaType: 'template_zip', fileName: 'x.zip', mimeType: 'application/zip', sizeBytes: 100 });

    expect(res.status).toBe(200);
    expect(res.body.data.uploadUrl).toBe('https://storage.example.com/upload');
    expect(res.body.data.storagePath).toContain(`products/${PRODUCT_ID}/template_zip/`);
    expect(res.body.data.storagePath).toMatch(/\.zip$/);
    expect(mediaStorageMock.getSignedUploadUrl).toHaveBeenCalled();
  });

  it('rejects upload URL for a non-admin', async () => {
    const res = await request(app)
      .post(`/api/products/${PRODUCT_ID}/media/upload-url`)
      .set('Cookie', [`sessionToken=${token('customer', 'buyer@example.com', 'customer-1')}`, `csrfToken=test-csrf-token`])
      .set('X-CSRF-Token', 'test-csrf-token')
      .send({ mediaType: 'template_zip', fileName: 'x.zip', mimeType: 'application/zip', sizeBytes: 100 });
    expect(res.status).toBe(403);
  });

  it('completes a valid ZIP upload and stores the checksum', async () => {
    const res = await request(app)
      .post(`/api/products/${PRODUCT_ID}/media/complete`)
      .set('Cookie', [`sessionToken=${token()}`, `csrfToken=test-csrf-token`])
      .set('X-CSRF-Token', 'test-csrf-token')
      .send({
        storagePath: 'products/p/template_zip/k.zip',
        checksum: 'mocked-checksum',
        originalFilename: 'x.zip',
        mimeType: 'application/zip',
        sizeBytes: zipBuffer.length,
        mediaType: 'template_zip',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.checksum).toBe('mocked-checksum');
    expect(productMediaRepositoryMock.create).toHaveBeenCalled();
    const createArgs = productMediaRepositoryMock.create.mock.calls[0][0];
    expect(createArgs.checksum).toBe('mocked-checksum');
    expect(createArgs.sizeBytes).toBe(zipBuffer.length);
  });

  it('rejects an invalid ZIP on complete', async () => {
    vi.mocked(validateZipBuffer).mockReturnValue({ ok: false, error: 'bad zip', size: 0, sha256: '' });
    const res = await request(app)
      .post(`/api/products/${PRODUCT_ID}/media/complete`)
      .set('Cookie', [`sessionToken=${token()}`, `csrfToken=test-csrf-token`])
      .set('X-CSRF-Token', 'test-csrf-token')
      .send({
        storagePath: 'products/p/template_zip/k.zip',
        checksum: 'mocked-checksum',
        originalFilename: 'x.zip',
        mimeType: 'application/zip',
        sizeBytes: zipBuffer.length,
        mediaType: 'template_zip',
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_ZIP');
    expect(mediaStorageMock.deleteObject).toHaveBeenCalled();
  });

  it('rejects a checksum mismatch on complete', async () => {
    const res = await request(app)
      .post(`/api/products/${PRODUCT_ID}/media/complete`)
      .set('Cookie', [`sessionToken=${token()}`, `csrfToken=test-csrf-token`])
      .set('X-CSRF-Token', 'test-csrf-token')
      .send({
        storagePath: 'products/p/template_zip/k.zip',
        checksum: 'wrong-checksum',
        originalFilename: 'x.zip',
        mimeType: 'application/zip',
        sizeBytes: zipBuffer.length,
        mediaType: 'template_zip',
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('CHECKSUM_MISMATCH');
  });

  it('rejects a duplicate template_zip (409) on complete', async () => {
    productMediaRepositoryMock.findByProductAndType.mockResolvedValue([{ id: 'old' }]);
    const res = await request(app)
      .post(`/api/products/${PRODUCT_ID}/media/complete`)
      .set('Cookie', [`sessionToken=${token()}`, `csrfToken=test-csrf-token`])
      .set('X-CSRF-Token', 'test-csrf-token')
      .send({
        storagePath: 'products/p/template_zip/k.zip',
        checksum: 'mocked-checksum',
        originalFilename: 'x.zip',
        mimeType: 'application/zip',
        sizeBytes: zipBuffer.length,
        mediaType: 'template_zip',
      });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('MEDIA_ALREADY_EXISTS');
    expect(mediaStorageMock.deleteObject).toHaveBeenCalled();
  });
});
