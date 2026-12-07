import ePub from 'epubjs';
import type { Book } from 'epubjs';
import { segmentsToTokens } from '../text/segments';
import type { ExtractResult, TocEntry, Token } from '../types';
import { sectionSegments, segmentIndexForId } from './walk';

export function openEpub(data: ArrayBuffer): Book {
  return ePub(data.slice(0));
}

interface NavItem {
  label: string;
  href: string;
  subitems?: NavItem[];
}

export async function extractEpub(
  data: ArrayBuffer,
  onProgress?: (fraction: number) => void,
): Promise<ExtractResult> {
  const book = openEpub(data);
  try {
    await book.ready;
    const spine = book.spine as unknown as { length: number; get(i: number | string): any; spineItems: any[] };
    const items = spine.spineItems;
    const tokens: Token[] = [];
    const state = { sentence: true };
    // per spine index: first token index, and id -> first token index
    const firstToken: number[] = [];
    const idToToken: Map<string, number>[] = [];
    const nav = (await book.loaded.navigation) as unknown as { toc: NavItem[] };
    // only resolve the element ids the TOC actually points at
    const wanted = new Map<number, Set<string>>();
    const collect = (list: NavItem[]) => {
      for (const item of list) {
        const [path, frag] = item.href.split('#');
        const sec = spine.get(path) ?? spine.get(item.href);
        if (sec && frag) {
          if (!wanted.has(sec.index)) wanted.set(sec.index, new Set());
          wanted.get(sec.index)!.add(frag);
        }
        if (item.subitems?.length) collect(item.subitems);
      }
    };
    collect(nav?.toc ?? []);

    for (let sp = 0; sp < items.length; sp++) {
      const section = items[sp];
      firstToken[sp] = tokens.length;
      idToToken[sp] = new Map();
      if (section.linear === 'no' || section.linear === false) {
        // still extract: some books mark real content non-linear; cheap to keep
      }
      try {
        await section.load(book.load.bind(book));
        const doc: Document = section.document;
        const { nodes, segs } = sectionSegments(doc);
        const before = tokens.length;
        segmentsToTokens('epub', sp, segs, tokens, state);
        // map element ids used by the TOC to token indices
        wanted.get(sp)?.forEach((id) => {
          const segIdx = segmentIndexForId(doc, nodes, id);
          let ti = before;
          while (ti < tokens.length && tokens[ti].a.i < segIdx) ti++;
          idToToken[sp].set(id, Math.min(ti, Math.max(tokens.length - 1, 0)));
        });
        section.unload();
      } catch (err) {
        console.warn('[epub] failed to load section', sp, err);
      }
      onProgress?.((sp + 1) / items.length);
    }

    const toc: TocEntry[] = [];
    const walk = (list: NavItem[], depth: number) => {
      for (const item of list) {
        const [path, frag] = item.href.split('#');
        const section = spine.get(path) ?? spine.get(item.href);
        if (section) {
          const sp = section.index as number;
          let ti = frag ? idToToken[sp]?.get(frag) : undefined;
          if (ti === undefined) ti = firstToken[sp];
          // skip forward past empty sections
          if (ti !== undefined && ti < tokens.length) {
            toc.push({ title: item.label.trim(), tokenIndex: ti, depth });
          }
        }
        if (item.subitems?.length && depth < 3) walk(item.subitems, depth + 1);
      }
    };
    walk(nav?.toc ?? [], 0);

    const meta = (await book.loaded.metadata) as unknown as { title?: string; creator?: string };
    let cover: Blob | undefined;
    try {
      const url = await book.coverUrl();
      if (url) cover = await (await fetch(url)).blob();
    } catch {
      /* no cover */
    }

    return {
      tokens,
      toc,
      title: meta?.title?.trim() || undefined,
      author: meta?.creator?.trim() || undefined,
      pageCount: items.length,
      cover,
    };
  } finally {
    book.destroy();
  }
}
