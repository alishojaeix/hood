import { describe, it, expect } from 'vitest';
import { createHash } from 'crypto';
import * as zlib from 'zlib';
import { validateZipBuffer, sha256Hex } from '../../server/services/zipIntegrity.js';

function sha256(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

function buildStoredZip(entries: { name: string; content: Buffer }[]): Buffer {
  let central = Buffer.alloc(0);
  let local = Buffer.alloc(0);
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const crc = zlib.crc32(entry.content);
    const csize = entry.content.length;

    const lh = Buffer.alloc(30);
    lh.write('PK\x03\x04', 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0, 6);
    lh.writeUInt16LE(0, 8);
    lh.writeUInt32LE(crc >>> 0, 14);
    lh.writeUInt32LE(csize, 18);
    lh.writeUInt32LE(csize, 22);
    lh.writeUInt16LE(name.length, 26);
    lh.writeUInt16LE(0, 28);

    local = Buffer.concat([local, lh, name, entry.content]);
    offset = local.length;

    const ch = Buffer.alloc(46);
    ch.write('PK\x01\x02', 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0, 8);
    ch.writeUInt16LE(0, 10);
    ch.writeUInt32LE(crc >>> 0, 16);
    ch.writeUInt32LE(csize, 20);
    ch.writeUInt32LE(csize, 24);
    ch.writeUInt16LE(name.length, 28);
    ch.writeUInt16LE(0, 30);
    ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34);
    ch.writeUInt16LE(0, 36);
    ch.writeUInt32LE(0, 38);
    ch.writeUInt32LE(offset - csize - 30 - name.length, 42);
    central = Buffer.concat([central, ch, name]);
  }

  const eocd = Buffer.alloc(22);
  eocd.write('PK\x05\x06', 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(central.length, 12);
  eocd.writeUInt32LE(local.length, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([local, central, eocd]);
}

describe('zipIntegrity', () => {
  describe('sha256Hex', () => {
    it('returns a deterministic lowercase hex digest', () => {
      const a = sha256Hex(Buffer.from('hello'));
      const b = sha256Hex(Buffer.from('hello'));
      expect(a).toBe(b);
      expect(a).toBe(sha256(Buffer.from('hello')));
      expect(/^[0-9a-f]{64}$/.test(a)).toBe(true);
    });
  });

  describe('validateZipBuffer', () => {
    it('rejects an empty buffer', () => {
      const r = validateZipBuffer(Buffer.alloc(0));
      expect(r.ok).toBe(false);
      expect(r.size).toBe(0);
    });

    it('rejects non-ZIP bytes', () => {
      const r = validateZipBuffer(Buffer.from('not a zip file'));
      expect(r.ok).toBe(false);
      expect(r.error).toBeDefined();
    });

    it('rejects a buffer starting with a local header but missing EOCD', () => {
      const lh = Buffer.from('PK\x03\x04\x14\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00');
      const r = validateZipBuffer(lh);
      expect(r.ok).toBe(false);
    });

    it('accepts an empty EOCD-only archive', () => {
      const eocd = Buffer.alloc(22);
      eocd.write('PK\x05\x06', 0);
      const r = validateZipBuffer(eocd);
      expect(r.ok).toBe(true);
      expect(r.entryCount).toBe(0);
    });

    it('validates a real stored ZIP with one file and returns size + sha256', () => {
      const content = Buffer.from('Hello ZIP');
      const zip = buildStoredZip([{ name: 'hello.txt', content }]);
      const r = validateZipBuffer(zip);
      expect(r.ok).toBe(true);
      expect(r.size).toBe(zip.length);
      expect(r.entryCount).toBe(1);
      expect(r.sha256).toBe(sha256(zip));
    });

    it('detects a truncated ZIP (EOCD cut off)', () => {
      const content = Buffer.from('Hello ZIP');
      const zip = buildStoredZip([{ name: 'hello.txt', content }]);
      const r = validateZipBuffer(zip.subarray(0, zip.length - 5));
      expect(r.ok).toBe(false);
    });
  });
});
