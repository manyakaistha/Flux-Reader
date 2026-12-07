import literataUrl from '@fontsource-variable/literata/files/literata-latin-wght-normal.woff2?url';
import literataItalicUrl from '@fontsource-variable/literata/files/literata-latin-wght-italic.woff2?url';
import type { Contents, Rendition } from 'epubjs';
import { openEpub } from '../epub/extract';
import { textNodes } from '../epub/walk';
import type { Anchor, Settings } from '../types';
import { caretFromPoint } from './dom';
import type { DocViewHandle, DocViewOptions } from './types';

export const EPUB_THEMES: Record<Settings['theme'], { bg: string; fg: string; link: string; mark: string }> = {
  midnight: { bg: '#10131d', fg: '#e9eaf0', link: '#ffb08f', mark: 'rgba(255,90,54,0.34)' },
  sepia: { bg: '#f4ead8', fg: '#3a2d1f', link: '#9c3d12', mark: 'rgba(214,92,40,0.28)' },
  paper: { bg: '#fbfaf6', fg: '#17181d', link: '#b8341a', mark: 'rgba(255,90,54,0.24)' },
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

  // Bundled Literata inside the sandboxed content iframes (offline-safe; parent @font-face doesn't cross frames).
  rendition.hooks.content.register((contents: AnyContents) => {
    const style = contents.document.createElement('style');
    style.textContent =
      `@font-face{font-family:'Literata Variable';font-style:normal;font-weight:200 900;font-display:swap;src:url(${new URL(literataUrl, location.href)}) format('woff2')}` +
      `@font-face{font-family:'Literata Variable';font-style:italic;font-weight:200 900;font-display:swap;src:url(${new URL(literataItalicUrl, location.href)}) format('woff2')}`;
    contents.document.head.appendChild(style);
  });

  const applyTheme = (name: Settings['theme']) => {
    const t = EPUB_THEMES[name];
    rendition.themes.register(name, {
      'html, body': { background: `${t.bg} !important`, color: `${t.fg} !important` },
      body: { 'font-family': "'Literata Variable', 'Iowan Old Style', Georgia, serif !important", 'line-height': '1.66 !important', padding: '0 6px !important', 'font-size': '1.06em' },
      'p, li, blockquote, div': { color: `${t.fg} !important` },
      'a[href], a[href]:link, a[href]:visited, a[href] *': { color: `${t.link} !important`, background: 'transparent !important', 'background-color': 'transparent !important' },
      'a:not([href])': { color: 'inherit !important', 'text-decoration': 'none !important' },
      '::selection': { background: `${t.mark} !important`, color: 'inherit' },
      'h1, h2, h3, h4': { color: `${t.fg} !important`, 'font-weight': '600' },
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
    setTheme(name) {
      applyTheme(name);
    },
    destroy() {
      rendition.destroy();
      book.destroy();
      host.remove();
    },
  };
}
