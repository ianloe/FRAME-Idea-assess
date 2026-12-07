import { describe, expect, it } from 'vitest';
import {
  MAX_DOCX_UNCOMPRESSED_BYTES,
  getZipUncompressedSize,
  hasPdfMagicBytes,
  hasZipMagicBytes,
} from '../lib/fileParser';

function makeMinimalZipWithUncompressedSize(uncompressedSize: number): ArrayBuffer {
  // 1 Central Directory header (46 bytes) + 1 EOCD (22 bytes)
  const buf = new ArrayBuffer(46 + 22);
  const view = new DataView(buf);
  // Central directory signature
  view.setUint32(0, 0x02014b50, true);
  view.setUint32(24, uncompressedSize, true);
  // EOCD at offset 46
  view.setUint32(46, 0x06054b50, true);
  view.setUint16(46 + 10, 1, true); // 1 entry
  view.setUint32(46 + 16, 0, true); // CD offset 0
  return buf;
}

describe('File parser magic bytes & zip-bomb guards', () => {
  it('validates PDF and ZIP magic bytes', () => {
    expect(hasPdfMagicBytes(new TextEncoder().encode('%PDF-1.7'))).toBe(true);
    expect(hasPdfMagicBytes(new TextEncoder().encode('<html>'))).toBe(false);
    expect(hasZipMagicBytes(new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBe(true);
    expect(hasZipMagicBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBe(false);
  });

  it('detects zip-bomb uncompressed size exceeding 50 MB', () => {
    const safeZip = makeMinimalZipWithUncompressedSize(1024 * 1024);
    expect(getZipUncompressedSize(safeZip)).toBe(1024 * 1024);

    const bombZip = makeMinimalZipWithUncompressedSize(MAX_DOCX_UNCOMPRESSED_BYTES + 1024);
    expect(getZipUncompressedSize(bombZip)).toBeGreaterThan(MAX_DOCX_UNCOMPRESSED_BYTES);
  });
});
