import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export const MAX_INPUT_WORDS = 20_000;
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB client-side guard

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

async function extractPdfText(arrayBuffer: ArrayBuffer): Promise<string> {
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const strings = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .filter(Boolean);
    pages.push(strings.join(' '));
  }
  return pages.join('\n\n');
}

export async function extractDocumentText(file: File): Promise<ParsedDocument> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('File is larger than 15 MB. Please upload a smaller document.');
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  let rawText = '';

  if (ext === 'txt' || ext === 'md' || ext === 'markdown') {
    rawText = await file.text();
  } else if (ext === 'docx') {
    const buffer = await file.arrayBuffer();
    const result = await mammoth.extractRawText({ arrayBuffer: buffer });
    rawText = result.value;
  } else if (ext === 'pdf') {
    const buffer = await file.arrayBuffer();
    rawText = await extractPdfText(buffer);
  } else {
    throw new Error('Unsupported file type. Please upload a .txt, .md, .docx, or .pdf file.');
  }

  if (!rawText.trim()) {
    throw new Error('No readable text could be extracted from this file.');
  }

  return capToWordLimit(rawText, MAX_INPUT_WORDS);
}
