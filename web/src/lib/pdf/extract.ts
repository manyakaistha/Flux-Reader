import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import { segmentsToTokens, type Segment } from '../text/segments';
import type { ExtractResult, TocEntry, Token } from '../types';
import { openPdf, TEXT_CONTENT_PARAMS } from './pdfjs';

/** Text items in the exact order/indexing pdf.js TextLayer uses for textDivs. */
export function textItemsOf(items: unknown[]): TextItem[] {
  return items.filter((it): it is TextItem => (it as TextItem).str !== undefined);
}

export function pageSegments(items: TextItem[]): Segment[] {
  const segs: Segment[] = [];
  let prev: TextItem | null = null;
  for (const it of items) {
    let brk: Segment['brk'] = 'none';
    if (prev) {
      const y = it.transform[5];
      const py = prev.transform[5];
      const h = Math.max(Math.abs(it.transform[3]) || it.height || 0, 1);
      const ph = Math.max(Math.abs(prev.transform[3]) || prev.height || 0, 1);
      const sameLine = Math.abs(y - py) < Math.min(h, ph) * 0.5;
      if (prev.hasEOL || !sameLine) {
        brk = py - y > Math.max(h, ph) * 1.9 || y > py + ph ? 'para' : 'line';
      } else {
        const prevEnd = prev.transform[4] + prev.width;
        if (it.str && prev.str && it.transform[4] - prevEnd > h * 0.18) brk = 'space';
      }
    }
    segs.push({ str: it.str, brk });
    // empty EOL markers carry no geometry worth tracking
    if (it.str || !prev) prev = it;
    else if (it.hasEOL) prev = { ...(prev as TextItem), hasEOL: true };
  }
  return segs;
}

async function outlineToToc(pdf: PDFDocumentProxy, tokens: Token[]): Promise<TocEntry[]> {
  const outline = await pdf.getOutline().catch(() => null);
  if (!outline?.length) return [];
  const firstTokenOfPage = new Map<number, number>();
  tokens.forEach((t, idx) => {
    if (!firstTokenOfPage.has(t.a.u)) firstTokenOfPage.set(t.a.u, idx);
  });
  const tokenForPage = (page: number) => {
    for (let p = page; p <= pdf.numPages; p++) {
      const idx = firstTokenOfPage.get(p);
      if (idx !== undefined) return idx;
    }
    return Math.max(0, tokens.length - 1);
  };
  const out: TocEntry[] = [];
  const walk = async (nodes: typeof outline, depth: number) => {
    for (const n of nodes) {
      try {
        const dest = typeof n.dest === 'string' ? await pdf.getDestination(n.dest) : n.dest;
        if (dest && dest[0]) {
          const ref = dest[0];
          const pageIndex = typeof ref === 'number' ? ref : await pdf.getPageIndex(ref);
          out.push({ title: n.title, tokenIndex: tokenForPage(pageIndex + 1), depth });
        }
      } catch {
        /* unresolved destination: skip */
      }
      if (n.items?.length && depth < 3) await walk(n.items, depth + 1);
    }
  };
  await walk(outline, 0);
  return out;
}

async function renderCover(pdf: PDFDocumentProxy): Promise<Blob | undefined> {
  try {
    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: 360 / base.width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
    return await new Promise<Blob | undefined>((res) => canvas.toBlob((b) => res(b ?? undefined), 'image/jpeg', 0.8));
  } catch {
    return undefined;
  }
}

export async function extractPdf(
  data: ArrayBuffer,
  onProgress?: (fraction: number) => void,
): Promise<ExtractResult> {
  const { pdf, close } = await openPdf(data);
  try {
    const tokens: Token[] = [];
    const state = { sentence: true };
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent(TEXT_CONTENT_PARAMS);
      segmentsToTokens('pdf', p, pageSegments(textItemsOf(content.items)), tokens, state);
      page.cleanup();
      onProgress?.(p / pdf.numPages);
    }
    const meta = await pdf.getMetadata().catch(() => null);
    const info = (meta?.info ?? {}) as { Title?: string; Author?: string };
    return {
      tokens,
      toc: await outlineToToc(pdf, tokens),
      title: info.Title?.trim() || undefined,
      author: info.Author?.trim() || undefined,
      pageCount: pdf.numPages,
      cover: await renderCover(pdf),
    };
  } finally {
    await close();
  }
}
