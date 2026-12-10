import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { fileURLToPath } from 'node:url';
import { logTool } from '../services/audit.js';
import { HttpError } from '../utils/http.js';

const maxBytes = Number(process.env.MAX_UPLOAD_BYTES) || 10 * 1024 * 1024;
const maxPages = 30;
const maxTextLength = 100000;
const standardFontDataUrl = fileURLToPath(new URL('../../../node_modules/pdfjs-dist/standard_fonts/', import.meta.url)).replace(/\\/g, '/');

export async function readResumePDF({ buffer, actor }) {
  if (!actor?.id) throw new HttpError(403, 'An authenticated user is required to read resumes.', 'TOOL_PERMISSION_DENIED');
  if (!Buffer.isBuffer(buffer) || buffer.length < 8 || buffer.length > maxBytes || buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new HttpError(400, 'The resume must be a valid PDF smaller than the upload limit.', 'INVALID_PDF');
  }
  let loadingTask;
  try {
    loadingTask = getDocument({
      data: new Uint8Array(buffer),
      useWorkerFetch: false,
      isEvalSupported: false,
      disableFontFace: true,
      standardFontDataUrl,
    });
    const document = await loadingTask.promise;
    if (document.numPages > maxPages) throw new HttpError(400, `PDF resumes are limited to ${maxPages} pages.`, 'PDF_TOO_LONG');
    const pages = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '));
    }
    const text = pages.join('\n').replace(/\s+/g, ' ').trim().slice(0, maxTextLength);
    if (!text) throw new HttpError(422, 'No selectable text was found in the PDF. Scanned-image resumes need OCR, which is not enabled.', 'PDF_TEXT_EMPTY');
    await logTool({ actorId: actor.id, action: 'extracted resume text', toolName: 'readResumePDF', status: 'SUCCEEDED', inputSummary: `PDF file, ${document.numPages} pages`, outputSummary: 'Text extracted; resume contents withheld from logs' });
    return { text, pages: document.numPages, characterCount: text.length };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(422, 'This PDF could not be read. Verify that it is not encrypted or damaged.', 'PDF_PARSE_FAILED');
  } finally {
    await loadingTask?.destroy();
  }
}
