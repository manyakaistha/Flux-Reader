import type { PDFPageProxy } from 'pdfjs-dist';
import { openPdf, pdfjs, TEXT_CONTENT_PARAMS } from '../pdf/pdfjs';
import type { Anchor } from '../types';
import type { DocViewHandle, DocViewOptions } from './types';
import { caretFromPoint, markRange } from './dom';

interface PageSlot {
  n: number;
  el: HTMLDivElement;
  canvasHost: HTMLDivElement;
  textHost: HTMLDivElement;
  markHost: HTMLDivElement;
  width: number; // css px at scale 1
  height: number;
  rendered: Promise<void> | null;
  textDivs: HTMLElement[] | null;
  task: { cancel(): void } | null;
}

const MAX_WIDTH = 920;

/** Continuous-scroll PDF view: canvas + pdf.js text layer per page, rendered lazily. */
export async function createPdfView(opts: DocViewOptions): Promise<DocViewHandle> {
  const { container } = opts;
  const { pdf, close } = await openPdf(opts.data);
  const scroller = document.createElement('div');
  scroller.className = 'pdfv-scroller';
  scroller.dataset.theme = opts.theme;
  const column = document.createElement('div');
  column.className = 'pdfv-column';
  scroller.appendChild(column);
  container.appendChild(scroller);

  const first = await pdf.getPage(1);
  const base = first.getViewport({ scale: 1 });
  const slots: PageSlot[] = [];
  const spanIndex = new WeakMap<Node, { page: number; i: number }>();
  let destroyed = false;

  const fitScale = (w: number) => Math.min(MAX_WIDTH, scroller.clientWidth - 24) / w;

  for (let n = 1; n <= pdf.numPages; n++) {
    const el = document.createElement('div');
    el.className = 'pdfv-page';
    el.dataset.page = String(n);
    const canvasHost = document.createElement('div');
    canvasHost.className = 'pdfv-canvas';
    const textHost = document.createElement('div');
    textHost.className = 'textLayer';
    const markHost = document.createElement('div');
    markHost.className = 'pdfv-marks';
    el.append(canvasHost, markHost, textHost);
    column.appendChild(el);
    slots.push({ n, el, canvasHost, textHost, markHost, width: base.width, height: base.height, rendered: null, textDivs: null, task: null });
  }

  const layoutSlot = (s: PageSlot) => {
    const scale = fitScale(s.width);
    s.el.style.width = `${Math.floor(s.width * scale)}px`;
    s.el.style.height = `${Math.floor(s.height * scale)}px`;
    s.el.style.setProperty('--scale-factor', String(scale));
    s.el.style.setProperty('--total-scale-factor', String(scale));
    s.el.style.setProperty('--user-unit', '1');
    s.el.style.setProperty('--scale-round-x', '1px');
    s.el.style.setProperty('--scale-round-y', '1px');
  };
  slots.forEach(layoutSlot);

  const renderSlot = (s: PageSlot): Promise<void> => {
    if (s.rendered) return s.rendered;
    s.rendered = (async () => {
      const page: PDFPageProxy = await pdf.getPage(s.n);
      const vp1 = page.getViewport({ scale: 1 });
      s.width = vp1.width;
      s.height = vp1.height;
      layoutSlot(s);
      const scale = fitScale(s.width);
      const viewport = page.getViewport({ scale });
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;
      const task = page.render({ canvasContext: canvas.getContext('2d')!, viewport, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined });
      s.task = task;
      s.textHost.replaceChildren();
      const textLayer = new pdfjs.TextLayer({
        textContentSource: page.streamTextContent(TEXT_CONTENT_PARAMS),
        container: s.textHost,
        viewport,
      });
      await Promise.all([task.promise.catch(() => undefined), textLayer.render()]);
      if (destroyed) return;
      s.canvasHost.replaceChildren(canvas);
      s.textDivs = textLayer.textDivs as HTMLElement[];
      s.textDivs.forEach((d, i) => {
        spanIndex.set(d, { page: s.n, i });
        if (d.firstChild) spanIndex.set(d.firstChild, { page: s.n, i });
      });
      s.task = null;
    })();
    return s.rendered;
  };

  const unrenderSlot = (s: PageSlot) => {
    if (!s.rendered) return;
    s.task?.cancel();
    s.canvasHost.replaceChildren();
    s.textHost.replaceChildren();
    s.markHost.replaceChildren();
    s.textDivs = null;
    s.rendered = null;
  };

  // Lazy render near the viewport, free far-away pages.
  const visible = new Set<number>();
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const n = Number((e.target as HTMLElement).dataset.page);
        if (e.isIntersecting) visible.add(n);
        else visible.delete(n);
      }
      const near = [...visible];
      const lo = Math.min(...near) - 2;
      const hi = Math.max(...near) + 2;
      for (const s of slots) {
        if (s.n >= lo && s.n <= hi) void renderSlot(s);
        else if (s.rendered && (s.n < lo - 4 || s.n > hi + 4)) unrenderSlot(s);
      }
    },
    { root: scroller, rootMargin: '100% 0px' },
  );
  slots.forEach((s) => io.observe(s.el));

  // Report reading location: first text item at the top of the viewport.
  let locTimer: ReturnType<typeof setTimeout> | null = null;
  let suppressLocation = false;
  const reportLocation = () => {
    if (suppressLocation) return;
    const top = scroller.getBoundingClientRect().top + 8;
    const slot = slots.find((s) => s.el.getBoundingClientRect().bottom > top + 40);
    if (!slot) return;
    let i = 0;
    if (slot.textDivs) {
      const idx = slot.textDivs.findIndex((d) => d.textContent && d.getBoundingClientRect().top >= top);
      i = Math.max(0, idx);
    }
    opts.onLocation({ u: slot.n, i, off: 0 });
  };
  scroller.addEventListener('scroll', () => {
    if (locTimer) clearTimeout(locTimer);
    locTimer = setTimeout(reportLocation, 250);
  }, { passive: true });

  // Tap a word -> source point. Tap elsewhere -> chrome toggle.
  let downAt: { x: number; y: number; t: number } | null = null;
  scroller.addEventListener('pointerdown', (e) => (downAt = { x: e.clientX, y: e.clientY, t: Date.now() }));
  scroller.addEventListener('pointerup', (e) => {
    if (!downAt) return;
    const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8;
    const long = Date.now() - downAt.t > 600;
    downAt = null;
    if (moved || long) return;
    if (window.getSelection()?.toString().length) return; // user is selecting text
    const hit = caretFromPoint(document, e.clientX, e.clientY);
    const info = hit && (spanIndex.get(hit.node) ?? (hit.node.parentNode && spanIndex.get(hit.node.parentNode)));
    if (hit && info && /\S/.test(hit.node.textContent ?? '')) {
      const r = document.createRange();
      r.setStart(hit.node, Math.min(hit.offset, hit.node.textContent!.length));
      opts.onWordTap({ u: info.page, i: info.i, off: Math.min(hit.offset, hit.node.textContent!.length - 1) }, r.getBoundingClientRect());
    } else {
      opts.onBackgroundTap();
    }
  });

  let lastWidth = scroller.clientWidth;
  const ro = new ResizeObserver(() => {
    if (Math.abs(scroller.clientWidth - lastWidth) < 2) return;
    lastWidth = scroller.clientWidth;
    slots.forEach((s) => {
      layoutSlot(s);
      if (s.rendered) {
        unrenderSlot(s);
      }
    });
    // re-trigger rendering of visible pages
    visible.forEach((n) => void renderSlot(slots[n - 1]));
  });
  ro.observe(scroller);

  let lastMarked: Range | null = null;

  const handle: DocViewHandle = {
    async goTo(a: Anchor, mark: boolean) {
      const s = slots[a.u - 1];
      if (!s) return;
      suppressLocation = true;
      // jump close first so the page renders, then refine
      s.el.scrollIntoView({ block: 'start' });
      await renderSlot(s);
      if (destroyed) return;
      const divs = s.textDivs;
      if (!divs?.length) return;
      const startDiv = divs[Math.min(a.i, divs.length - 1)];
      const endDiv = divs[Math.min(a.i2, divs.length - 1)];
      const sNode = startDiv.firstChild ?? startDiv;
      const eNode = endDiv.firstChild ?? endDiv;
      const range = document.createRange();
      range.setStart(sNode, Math.min(a.s, sNode.textContent?.length ?? 0));
      range.setEnd(eNode, Math.min(a.e, eNode.textContent?.length ?? 0));
      const rect = range.getBoundingClientRect();
      const sr = scroller.getBoundingClientRect();
      scroller.scrollTop += rect.top - sr.top - sr.height * 0.38;
      if (mark) {
        lastMarked = range;
        markRange(s.markHost, s.el, range);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
      }
      setTimeout(() => (suppressLocation = false), 400);
    },
    selectedText() {
      return window.getSelection()?.toString() ?? lastMarked?.toString() ?? '';
    },
    page(delta) {
      scroller.scrollBy({ top: delta * scroller.clientHeight * 0.9, behavior: 'smooth' });
    },
    setTheme(name) {
      // Page canvases are recoloured with CSS filters keyed on this attribute (see styles/reader.css).
      scroller.dataset.theme = name;
    },
    destroy() {
      destroyed = true;
      io.disconnect();
      ro.disconnect();
      slots.forEach(unrenderSlot);
      scroller.remove();
      void close();
    },
  };
  opts.onReady?.();
  return handle;
}
