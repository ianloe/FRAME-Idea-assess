import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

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
 * Sums uncompressed sizes declared in the ZIP central directory (or local headers)
 * to reject zip-bomb .docx archives before passing them to mammoth.
 */
export function getZipUncompressedSize(buffer: ArrayBuffer): number {
  const view = new DataView(buffer);
  const len = buffer.byteLength;

  // Locate End of Central Directory record (signature 0x06054b50)
  const minOffset = Math.max(0, len - 65_557);
  let eocdOffset = -1;
  for (let i = len - 22; i >= minOffset; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }

  if (eocdOffset === -1) {
    throw new Error('Invalid .docx archive: missing ZIP central directory.');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  let cursor = cdOffset;
  let totalUncompressed = 0;

  for (let idx = 0; idx < totalEntries; idx += 1) {
    if (cursor + 46 > len || view.getUint32(cursor, true) !== 0x02014b50) {
      throw new Error('Invalid .docx archive: corrupt ZIP central directory entry.');
    }
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const fileNameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > MAX_DOCX_UNCOMPRESSED_BYTES) {
      return totalUncompressed;
    }
    cursor += 46 + fileNameLen + extraLen + commentLen;
  }

  return totalUncompressed;
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out.`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function extractPdfText(arrayBuffer: ArrayBuffer): Promise<{ text: string; charCapped: boolean }> {
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(arrayBuffer),
    isEvalSupported: false,
  });
  const pdf = await loadingTask.promise;
  if (pdf.numPages > MAX_PDF_PAGES) {
    throw new Error(`PDF exceeds the ${MAX_PDF_PAGES}-page limit (found ${pdf.numPages} pages).`);
  }

  const pages: string[] = [];
  let totalChars = 0;
  let charCapped = false;

  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const strings = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .filter(Boolean);
    const pageText = strings.join(' ');
    pages.push(pageText);
    totalChars += pageText.length;
    if (totalChars >= MAX_EXTRACTED_CHARS) {
      charCapped = true;
      break;
    }
  }

  const combined = pages.join('\n\n');
  return {
    text: combined.slice(0, MAX_EXTRACTED_CHARS),
    charCapped,
  };
}

export async function extractDocumentText(file: File): Promise<ParsedDocument> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('File is larger than 15 MB. Please upload a smaller document.');
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  let rawText = '';
  let charCapped = false;

  if (ext === 'txt' || ext === 'md' || ext === 'markdown') {
    const text = await withTimeout(file.text(), PARSE_TIMEOUT_MS, 'Text file parsing');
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
    const uncompressed = getZipUncompressedSize(buffer);
    if (uncompressed > MAX_DOCX_UNCOMPRESSED_BYTES) {
      throw new Error('DOCX archive exceeds the 50 MB uncompressed size safety limit.');
    }
    const result = await withTimeout(
      mammoth.extractRawText({ arrayBuffer: buffer }),
      PARSE_TIMEOUT_MS,
      'DOCX parsing'
    );
    charCapped = result.value.length > MAX_EXTRACTED_CHARS;
    rawText = result.value.slice(0, MAX_EXTRACTED_CHARS);
  } else if (ext === 'pdf') {
    const buffer = await file.arrayBuffer();
    if (!hasPdfMagicBytes(new Uint8Array(buffer))) {
      throw new Error('Invalid .pdf file: magic bytes do not start with %PDF-.');
    }
    const pdfResult = await withTimeout(extractPdfText(buffer), PARSE_TIMEOUT_MS, 'PDF parsing');
    rawText = pdfResult.text;
    charCapped = pdfResult.charCapped;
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
