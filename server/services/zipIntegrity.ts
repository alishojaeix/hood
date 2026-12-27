import { createHash } from 'crypto';

/** SHA-256 digest (lowercase hex) of a buffer. */
export function sha256Hex(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

const EOCD_SIG = Buffer.from([0x50, 0x4b, 0x05, 0x06]); // End of Central Directory
const LFH_SIG = Buffer.from([0x50, 0x4b, 0x03, 0x04]);  // Local File Header

export interface ZipValidationResult {
  ok: boolean;
  size: number;
  sha256: string;
  entryCount?: number;
  error?: string;
}

/**
 * Validates that a buffer is a well-formed ZIP archive.
 *
 * Checks:
 * 1. Begins with a local-file-header signature (or is an empty EOCD-only archive).
 * 2. Locates the End of Central Directory record at the end of the file.
 * 3. Verifies central-directory offset/size and comment length are consistent with
 *    the file length.
 * 4. Computes the SHA-256 digest of the entire buffer.
 *
 * Does NOT decompress entries. Sufficient to confirm the archive is structurally
 * readable and byte-addressable.
 */
export function validateZipBuffer(buffer: Buffer): ZipValidationResult {
  const size = buffer.length;
  const sha256 = sha256Hex(buffer);

  if (size < 4) {
    return { ok: false, size, sha256, error: 'فایل ZIP خالی یا ناقص است.' };
  }

  const head = buffer.subarray(0, 4);
  const startsWithLFH = head.equals(LFH_SIG);
  const startsWithEOCD = head.equals(EOCD_SIG);
  if (!startsWithLFH && !startsWithEOCD) {
    return { ok: false, size, sha256, error: 'فایل ZIP معتبر نیست.' };
  }

  // The EOCD record lives at the end of the file. Search backwards for its
  // signature within the maximum comment range (EOCD fixed 22 bytes + up to 64 KiB comment).
  const searchStart = Math.max(0, size - (22 + 65535));
  let eocd = -1;
  for (let i = size - 4; i >= searchStart; i--) {
    if (
      buffer[i] === 0x50 &&
      buffer[i + 1] === 0x4b &&
      buffer[i + 2] === 0x05 &&
      buffer[i + 3] === 0x06
    ) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0 || eocd + 22 > size) {
    return { ok: false, size, sha256, error: 'دانشگاه مرکزی فایل ZIP یافت نشد.' };
  }

  // EOCD (little-endian): sig, disk, cdDisk, entriesThisDisk, totalEntries,
  // cdSize, cdOffset, commentLength
  const totalEntries = buffer.readUInt16LE(eocd + 10);
  const cdSize = buffer.readUInt32LE(eocd + 12);
  const cdOffset = buffer.readUInt32LE(eocd + 16);
  const commentLength = buffer.readUInt16LE(eocd + 20);

  const expectedEnd = eocd + 22 + commentLength;
  if (expectedEnd !== size) {
    return { ok: false, size, sha256, error: 'ساختار فایل ZIP نامعتبر است.' };
  }
  if (cdOffset + cdSize !== eocd) {
    return { ok: false, size, sha256, error: 'دانشگاه مرکزی فایل ZIP نامعتبر است.' };
  }
  if (cdOffset > size || cdOffset + cdSize > size) {
    return { ok: false, size, sha256, error: 'دانشگاه مرکزی فایل ZIP خارج از محدوده فایل است.' };
  }

  return { ok: true, size, sha256, entryCount: totalEntries };
}
