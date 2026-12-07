// Legacy build (pdf.js 4): the modern builds call JS APIs (Math.sumPrecise, Map#getOrInsertComputed,
// Promise.withResolvers) that many Android System WebViews don't have yet.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

// Bundled locally: works offline in the Android shell.
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export { pdfjs };

/** Options shared by extraction and the text layer so item indices line up exactly. */
export const TEXT_CONTENT_PARAMS = { includeMarkedContent: true, disableNormalization: true } as const;

export async function openPdf(data: ArrayBuffer) {
  // pdf.js transfers the buffer to the worker: give it a copy so callers keep theirs.
  const task = pdfjs.getDocument({ data: new Uint8Array(data.slice(0)) });
  const pdf = await task.promise;
  return { pdf, close: () => task.destroy() };
}
