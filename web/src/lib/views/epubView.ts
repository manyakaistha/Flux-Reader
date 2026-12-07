import type { Contents, Rendition } from 'epubjs';
import { openEpub } from '../epub/extract';
import { textNodes } from '../epub/walk';
import type { Anchor, Settings } from '../types';
import { caretFromPoint } from './dom';
import type { DocViewHandle, DocViewOptions } from './types';

export const EPUB_THEMES: Record<Settings['theme'], { bg: string; fg: string; link: string; mark: string }> = {
  midnight: { bg: '#0d0f1a', fg: '#e6e3f0', link: '#ffb38a', mark: 'rgba(255,138,92,0.38)' },
  sepia: { bg: '#f3e9d8', fg: '#3b2f22', link: '#a8542c', mark: 'rgba(214,107,52,0.32)' },
  paper: { bg: '#fbfaf7', fg: '#1d1c22', link: '#3a4bd8', mark: 'rgba(255,120,60,0.3)' },
};

type AnyContents = Contents & { sectionIndex: number; document: Document; window: Window; cfiFromRange(r: Range): string; range(cfi: string): Range };

/** Paginated EPUB view built on epub.js (scripts disabled in content iframes). */
export async function createEpubView(opts: DocViewOptions): Promise<DocViewHandle> {
  const book = openEpub(opts.data);
  await book.ready;
  const host = document.createElement('div');
  host.className = 'epubv-host';
  opts.container.appendChild(host);

  const rendition: Rendition = book.renderTo(host, {
    width: '100%',
    height: '100%',
    flow: 'paginated',
    spread: 'none',
    allowScriptedContent: false,
  } as any);

  const applyTheme = (name: Settings['theme']) => {
    const t = EPUB_THEMES[name];
    rendition.themes.register(name, {
      'html, body': { background: `${t.bg} !important`, color: `${t.fg} !important` },
      body: { 'font-family': "'Literata', 'Iowan Old Style', Georgia, serif !important", 'line-height': '1.62 !important', padding: '0 6px !important' },
      'p, li, blockquote, div': { color: `${t.fg} !important` },
      a: { color: `${t.link} !important` },
      '::selection': { background: `${t.mark} !important` },
      '.flux-hl': { fill: `${t.mark}`, 'fill-opacity': '1', 'mix-blend-mode': 'normal' },
    });
    rendition.themes.select(name);
  };
  applyTheme(opts.theme);

  const spineItems = (book.spine as unknown as { spineItems: { href: string; index: number }[] }).spineItems;
  let currentHl: string | null = null;
  let suppressLocation = false;

  const contentsFor = (sp: number): AnyContents | undefined =>
    (rendition.getContents() as unknown as AnyContents[]).find((c) => c.sectionIndex === sp);

  rendition.on('relocated', (loc: any) => {
    if (suppressLocation) return;
    const sp = loc?.start?.index;
    const c = contentsFor(sp);
    if (!c || !loc.start.cfi) return;
    try {
      const r = c.range(loc.start.cfi);
      const nodes = textNodes(c.document);
      let i = nodes.indexOf(r.startContainer as Text);
      let off = r.startOffset;
      if (i < 0) {
        // start is an element boundary: first text node at/after it
        i = nodes.findIndex((n) => r.comparePoint(n, 0) >= 0);
        off = 0;
      }
      opts.onLocation({ u: sp, i: Math.max(0, i), off });
    } catch {
      /* ignore */
    }
  });

  // Tap handling inside the content iframe.
  rendition.on('click', (e: MouseEvent, contents: AnyContents) => {
    const doc = contents.document;
    if (doc.getSelection()?.toString()) return;
    const w = contents.window.innerWidth;
    const x = e.clientX % w;
    const hit = caretFromPoint(doc, e.clientX, e.clientY);
    if (hit && hit.node.nodeType === 3 && /\S/.test(hit.node.textContent ?? '')) {
      const nodes = textNodes(doc);
      const i = nodes.indexOf(hit.node as Text);
      if (i >= 0) {
        const off = Math.min(hit.offset, (hit.node.textContent?.length ?? 1) - 1);
        const frame = (contents.window.frameElement as HTMLElement).getBoundingClientRect();
        const r = doc.createRange();
        r.setStart(hit.node, off);
        const rr = r.getBoundingClientRect();
        opts.onWordTap({ u: contents.sectionIndex, i, off }, new DOMRect(rr.left + frame.left, rr.top + frame.top, rr.width, rr.height));
        return;
      }
    }
    // edge taps turn pages, the middle toggles chrome
    if (x < w * 0.2) void rendition.prev();
    else if (x > w * 0.8) void rendition.next();
    else opts.onBackgroundTap();
  });

  // Swipe to turn pages.
  let touchX: number | null = null;
  rendition.on('touchstart', (e: TouchEvent) => (touchX = e.changedTouches[0]?.clientX ?? null));
  rendition.on('touchend', (e: TouchEvent) => {
    if (touchX == null) return;
    const dx = (e.changedTouches[0]?.clientX ?? touchX) - touchX;
    touchX = null;
    if (Math.abs(dx) > 50) void (dx < 0 ? rendition.next() : rendition.prev());
  });
  rendition.on('keyup', (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') void rendition.next();
    if (e.key === 'ArrowLeft') void rendition.prev();
  });

  await rendition.display(spineItems[0]?.href);
  opts.onReady?.();

  return {
    async goTo(a: Anchor, mark: boolean) {
      const section = spineItems[a.u];
      if (!section) return;
      suppressLocation = true;
      try {
        let c = contentsFor(a.u);
        if (!c) {
          await rendition.display(section.href);
          c = contentsFor(a.u);
        }
        if (!c) return;
        const nodes = textNodes(c.document);
        const sNode = nodes[Math.min(a.i, nodes.length - 1)];
        const eNode = nodes[Math.min(a.i2, nodes.length - 1)];
        if (!sNode || !eNode) return;
        const range = c.document.createRange();
        range.setStart(sNode, Math.min(a.s, sNode.length));
        range.setEnd(eNode, Math.min(a.e, eNode.length));
        const cfi = c.cfiFromRange(range);
        await rendition.display(cfi);
        if (mark) {
          if (currentHl) rendition.annotations.remove(currentHl, 'highlight');
          currentHl = cfi;
          rendition.annotations.highlight(cfi, {}, () => undefined, 'flux-hl');
          const c2 = contentsFor(a.u) ?? c;
          const nodes2 = c2 === c ? nodes : textNodes(c2.document);
          const r2 = c2.document.createRange();
          r2.setStart(nodes2[Math.min(a.i, nodes2.length - 1)], Math.min(a.s, sNode.length));
          r2.setEnd(nodes2[Math.min(a.i2, nodes2.length - 1)], Math.min(a.e, eNode.length));
          const sel = c2.window.getSelection();
          sel?.removeAllRanges();
          sel?.addRange(r2);
        }
      } finally {
        setTimeout(() => (suppressLocation = false), 400);
      }
    },
    selectedText() {
      const c = rendition.getContents() as unknown as AnyContents[];
      for (const x of c) {
        const t = x.window.getSelection()?.toString();
        if (t) return t;
      }
      return '';
    },
    page(delta) {
      void (delta > 0 ? rendition.next() : rendition.prev());
    },
    destroy() {
      rendition.destroy();
      book.destroy();
      host.remove();
    },
  };
}
