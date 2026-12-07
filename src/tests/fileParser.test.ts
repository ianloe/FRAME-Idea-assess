import { zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  hasPdfMagicBytes,
  hasZipMagicBytes,
  verifyZipStreamUncompressedLimit,
} from '../lib/fileParser';

describe('File parser magic bytes & streaming zip-bomb guard', () => {
  it('validates PDF and ZIP magic bytes', () => {
    expect(hasPdfMagicBytes(new TextEncoder().encode('%PDF-1.7'))).toBe(true);
    expect(hasPdfMagicBytes(new TextEncoder().encode('<html>'))).toBe(false);
    expect(hasZipMagicBytes(new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBe(true);
    expect(hasZipMagicBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46]))).toBe(false);
  });

  it('aborts streaming inflation when actual decompressed bytes exceed limit', () => {
    // 200 KB of repetitive zeros compresses down to a few hundred bytes
    const payload = new Uint8Array(200 * 1024);
    const zipped = zipSync({ 'word/document.xml': payload });
    expect(zipped.byteLength).toBeLessThan(5_000);

    expect(verifyZipStreamUncompressedLimit(zipped, 250 * 1024)).toBe(200 * 1024);
    expect(() => verifyZipStreamUncompressedLimit(zipped, 100 * 1024)).toThrow(
      'uncompressed size safety limit'
    );
  });
});
