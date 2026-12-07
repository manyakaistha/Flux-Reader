import { extractEpub } from './epub/extract';
import { extractPdf } from './pdf/extract';
import { local } from './storage/local';
import { EXTRACT_VERSION, type DocFormat, type DocMeta, type ExtractResult } from './types';

export class ImportError extends Error {}

/** Detect format from magic bytes first, file extension second. MIME is never trusted. */
export async function sniffFormat(file: Blob, name: string): Promise<DocFormat | null> {
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const ascii = String.fromCharCode(...head);
  if (ascii.includes('%PDF-')) return 'pdf';
  if (head[0] === 0x50 && head[1] === 0x4b) {
    // ZIP: EPUB stores "mimetypeapplication/epub+zip" uncompressed at offset 30
    if (ascii.slice(0, 64).includes('epub')) return 'epub';
    if (/\.epub$/i.test(name)) return 'epub';
  }
  if (/\.pdf$/i.test(name)) return 'pdf';
  if (/\.epub$/i.test(name)) return 'epub';
  return null;
}

export function newId(): string {
  return crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

async function blobToDataUrl(blob: Blob, maxW = 360): Promise<string> {
  const bmp = await createImageBitmap(blob);
  const scale = Math.min(1, maxW / bmp.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return canvas.toDataURL('image/jpeg', 0.82);
}

export async function extract(format: DocFormat, data: ArrayBuffer, onProgress?: (f: number) => void): Promise<ExtractResult> {
  return format === 'pdf' ? extractPdf(data, onProgress) : extractEpub(data, onProgress);
}

function titleFromFileName(name: string) {
  return name.replace(/\.(pdf|epub)$/i, '').replace(/[_]+/g, ' ').trim() || 'Untitled';
}

/** Import a user-chosen file: sniff, extract, persist file + tokens + metadata. */
export async function importFile(file: File, onProgress?: (f: number) => void): Promise<DocMeta> {
  const format = await sniffFormat(file, file.name);
  if (!format) throw new ImportError(`“${file.name}” isn’t a PDF or EPUB.`);
  const data = await file.arrayBuffer();
  let result: ExtractResult;
  try {
    result = await extract(format, data, onProgress);
  } catch (err) {
    console.error(err);
    throw new ImportError(`Couldn’t open “${file.name}”. The file may be damaged or DRM-protected.`);
  }
  if (result.tokens.length < 5) {
    throw new ImportError(
      format === 'pdf'
        ? `“${file.name}” has no selectable text (it may be a scanned PDF).`
        : `“${file.name}” has no readable text.`,
    );
  }
  const id = newId();
  const doc: DocMeta = {
    id,
    title: result.title || titleFromFileName(file.name),
    author: result.author,
    format,
    fileName: file.name,
    size: file.size,
    addedAt: Date.now(),
    pageCount: result.pageCount,
    wordCount: result.tokens.length,
    cover: result.cover ? await blobToDataUrl(result.cover).catch(() => undefined) : undefined,
    position: { tokenIndex: 0, total: result.tokens.length, updatedAt: Date.now() },
    extractVersion: EXTRACT_VERSION,
  };
  await local.putFile(id, new Blob([data], { type: format === 'pdf' ? 'application/pdf' : 'application/epub+zip' }));
  await local.putExtract({ id, version: EXTRACT_VERSION, tokens: result.tokens, toc: result.toc });
  await local.putDoc(doc);
  return doc;
}
