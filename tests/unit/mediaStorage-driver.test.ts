import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';

const configMock = {
  port: 3001,
  nodeEnv: 'test',
  databaseUrl: 'postgresql://postgres@localhost:5432/hood',
  sessionSecret: 'test-secret',
  supabaseUrl: null,
  supabaseServiceRoleKey: null,
  supabaseBucket: 'hood-media',
  uploadDir: './server/media',
};

vi.mock('../../server/config/index.js', () => ({
  config: configMock,
  getMediaConfig: vi.fn(() => configMock),
}));

import { mediaStorage } from '../../server/services/mediaStorage.js';

const TEST_DIR = path.join('C:', 'Users', 'lenovo', 'Desktop', 'hood', 'server', 'media', '__kilo_test__');

beforeEach(() => {
  vi.clearAllMocks();
  if (fs.existsSync(TEST_DIR)) fs.rmSync(TEST_DIR, { recursive: true });
  fs.mkdirSync(TEST_DIR, { recursive: true });
});

afterEach(() => {
  if (fs.existsSync(TEST_DIR)) fs.rmSync(TEST_DIR, { recursive: true });
});

describe('mediaStorage (local driver)', () => {
  it('getSignedUploadUrl returns null for local driver', async () => {
    const signed = await mediaStorage.getSignedUploadUrl({
      storagePath: 'products/x/template_zip/x.zip',
      mimeType: 'application/zip',
      mediaType: 'template_zip',
    });
    expect(signed).toBeNull();
  });

  it('putObject/getObject round-trips bytes; objectExists tracks presence', async () => {
    const data = Buffer.from('local media round-trip');
    const stored = await mediaStorage.putObject({
      productId: 'prod-1',
      mediaType: 'template_zip',
      mimeType: 'application/zip',
      data,
    });
    expect(stored.driver).toBe('local');
    expect(stored.sizeBytes).toBe(data.length);
    expect(stored.storagePath).toContain('products/prod-1/template_zip/');
    const back = await mediaStorage.getObject('local', stored.storagePath);
    expect(back.equals(data)).toBe(true);
    expect(await mediaStorage.objectExists('local', stored.storagePath)).toBe(true);
    await mediaStorage.deleteObject('local', stored.storagePath);
    expect(await mediaStorage.objectExists('local', stored.storagePath)).toBe(false);
  });
});
