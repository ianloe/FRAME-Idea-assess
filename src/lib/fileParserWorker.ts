import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Unzip, UnzipInflate } from 'fflate';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

const MAX_EXTRACTED_CHARS = 150_000;
const MAX_PDF_PAGES = 200;
const MAX_DOCX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024; // 50 MB

function verifyDocxStreamingSize(data: Uint8Array, limitBytes = MAX_DOCX_UNCOMPRESSED_BYTES): void {
  let totalInflated = 0;
  let exceeded = false;

  const unzipper = new Unzip((file) => {
    file.ondata = (_err, chunk) => {
      if (exceeded) return;
      if (chunk) {
        totalInflated += chunk.byteLength;
        if (totalInflated > limitBytes) {
          exceeded = true;
          throw new Error('DOCX archive exceeds the 50 MB uncompressed size safety limit.');
        }
      }
    };
    file.start();
  });
  unzipper.register(UnzipInflate);

  // Feed in 64 KB chunks so inflation aborts mid-stream without exhausting memory
  const chunkSize = 64 * 1024;
  for (let offset = 0; offset < data.byteLength; offset += chunkSize) {
    unzipper.push(data.subarray(offset, offset + chunkSize), offset + chunkSize >= data.byteLength);
    if (exceeded) {
      throw new Error('DOCX archive exceeds the 50 MB uncompressed size safety limit.');
    }
  }
}

async function extractPdfText(buffer: ArrayBuffer): Promise<{ text: string; charCapped: boolean }> {
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    isEvalSupported: false,
    disableFontFace: true,
    maxImageSize: 1024 * 1024,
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

  return {
    text: pages.join('\n\n').slice(0, MAX_EXTRACTED_CHARS),
    charCapped,
  };
}

self.onmessage = async (event: MessageEvent<{ kind: 'docx' | 'pdf'; buffer: ArrayBuffer }>) => {
  try {
    const { kind, buffer } = event.data;
    if (kind === 'docx') {
      verifyDocxStreamingSize(new Uint8Array(buffer));
      const result = await mammoth.extractRawText({ arrayBuffer: buffer });
      const charCapped = result.value.length > MAX_EXTRACTED_CHARS;
      self.postMessage({
        ok: true,
        text: result.value.slice(0, MAX_EXTRACTED_CHARS),
        charCapped,
      });
      return;
    }

    if (kind === 'pdf') {
      const res = await extractPdfText(buffer);
      self.postMessage({ ok: true, text: res.text, charCapped: res.charCapped });
      return;
    }

    self.postMessage({ ok: false, error: 'Unsupported worker parse kind.' });
  } catch (err) {
    self.postMessage({
      ok: false,
      error: err instanceof Error ? err.message : 'Document parsing failed.',
    });
  }
};
