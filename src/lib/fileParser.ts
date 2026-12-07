import { Unzip, UnzipInflate } from 'fflate';

export const MAX_INPUT_WORDS = 20_000;
export const MAX_EXTRACTED_CHARS = 150_000;
export const MAX_PDF_PAGES = 200;
export const MAX_DOCX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024; // 50 MB zip-bomb cap
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB
const PARSE_TIMEOUT_MS = 30_000;

export interface ParsedDocument {
  text: string;
  wordCount: number;
  truncated: boolean;
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function capToWordLimit(text: string, maxWords = MAX_INPUT_WORDS): ParsedDocument {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  const words = normalized ? normalized.split(/\s+/) : [];
  if (words.length <= maxWords) {
    return { text: normalized, wordCount: words.length, truncated: false };
  }
  return {
    text: words.slice(0, maxWords).join(' '),
    wordCount: maxWords,
    truncated: true,
  };
}

export function hasPdfMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 5) return false;
  return (
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  );
}

export function hasZipMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  return (
    bytes[0] === 0x50 && // P
    bytes[1] === 0x4b && // K
    ((bytes[2] === 0x03 && bytes[3] === 0x04) || (bytes[2] === 0x05 && bytes[3] === 0x06))
  );
}

/**
 * Streaming ZIP inflation byte-counter: counts actual decompressed bytes
 * produced by fflate's UnzipInflate rather than trusting central directory headers.
 */
export function verifyZipStreamUncompressedLimit(
  data: Uint8Array,
  limitBytes: number = MAX_DOCX_UNCOMPRESSED_BYTES
): number {
  let totalInflated = 0;
  let exceeded = false;

  const unzipper = new Unzip((file) => {
    file.ondata = (err, chunk) => {
      if (err) throw err;
      if (exceeded) return;
      if (chunk) {
        totalInflated += chunk.byteLength;
        if (totalInflated > limitBytes) {
          exceeded = true;
          throw new Error(
            `DOCX archive exceeds the ${Math.round(limitBytes / (1024 * 1024))} MB uncompressed size safety limit.`
          );
        }
      }
    };
    file.start();
  });
  unzipper.register(UnzipInflate);

  const chunkSize = 64 * 1024;
  for (let offset = 0; offset < data.byteLength; offset += chunkSize) {
    unzipper.push(data.subarray(offset, offset + chunkSize), offset + chunkSize >= data.byteLength);
    if (exceeded) {
      throw new Error(
        `DOCX archive exceeds the ${Math.round(limitBytes / (1024 * 1024))} MB uncompressed size safety limit.`
      );
    }
  }

  return totalInflated;
}

function runWorkerParse(
  kind: 'docx' | 'pdf',
  buffer: ArrayBuffer,
  timeoutMs: number = PARSE_TIMEOUT_MS
): Promise<{ text: string; charCapped: boolean }> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./fileParserWorker.ts', import.meta.url), {
      type: 'module',
    });

    const timer = setTimeout(() => {
      worker.terminate();
      reject(new Error(`${kind.toUpperCase()} parsing timed out.`));
    }, timeoutMs);

    worker.onmessage = (
      event: MessageEvent<{ ok: boolean; text?: string; charCapped?: boolean; error?: string }>
    ) => {
      clearTimeout(timer);
      worker.terminate();
      if (event.data.ok) {
        resolve({ text: event.data.text ?? '', charCapped: Boolean(event.data.charCapped) });
      } else {
        reject(new Error(event.data.error || `${kind.toUpperCase()} parsing failed.`));
      }
    };

    worker.onerror = (err) => {
      clearTimeout(timer);
      worker.terminate();
      reject(new Error(err.message || `${kind.toUpperCase()} worker error.`));
    };

    worker.postMessage({ kind, buffer }, [buffer]);
  });
}

export async function extractDocumentText(file: File): Promise<ParsedDocument> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('File is larger than 15 MB. Please upload a smaller document.');
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  let rawText = '';
  let charCapped = false;

  if (ext === 'txt' || ext === 'md' || ext === 'markdown') {
    const text = await file.text();
    if (text.includes('\u0000')) {
      throw new Error('Invalid text file: binary bytes detected.');
    }
    charCapped = text.length > MAX_EXTRACTED_CHARS;
    rawText = text.slice(0, MAX_EXTRACTED_CHARS);
  } else if (ext === 'docx') {
    const buffer = await file.arrayBuffer();
    if (!hasZipMagicBytes(new Uint8Array(buffer))) {
      throw new Error('Invalid .docx file: magic bytes do not match a ZIP/DOCX archive.');
    }
    const result = await runWorkerParse('docx', buffer);
    rawText = result.text;
    charCapped = result.charCapped;
  } else if (ext === 'pdf') {
    const buffer = await file.arrayBuffer();
    if (!hasPdfMagicBytes(new Uint8Array(buffer))) {
      throw new Error('Invalid .pdf file: magic bytes do not start with %PDF-.');
    }
    const result = await runWorkerParse('pdf', buffer);
    rawText = result.text;
    charCapped = result.charCapped;
  } else {
    throw new Error('Unsupported file type. Please upload a .txt, .md, .docx, or .pdf file.');
  }

  if (!rawText.trim()) {
    throw new Error('No readable text could be extracted from this file.');
  }

  const capped = capToWordLimit(rawText, MAX_INPUT_WORDS);
  return {
    ...capped,
    truncated: capped.truncated || charCapped,
  };
}
