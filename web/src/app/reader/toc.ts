import type { TocEntry } from '../../lib/types';

/** Index into `toc` of the chapter containing token `index` (-1 when before the first entry / no toc). */
export function chapterIndexAt(toc: TocEntry[], index: number): number {
  let lo = 0;
  let hi = toc.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (toc[mid].tokenIndex <= index) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}

/** Sorted copy (extractors usually emit in order, but be safe). */
export function sortedToc(toc: TocEntry[]): TocEntry[] {
  return [...toc].sort((a, b) => a.tokenIndex - b.tokenIndex);
}

export interface ChapterInfo {
  title: string | null;
  start: number;
  end: number; // exclusive
}

export function chapterAt(toc: TocEntry[], index: number, total: number): ChapterInfo {
  const i = chapterIndexAt(toc, index);
  if (i < 0) return { title: null, start: 0, end: toc[0]?.tokenIndex ?? total };
  let j = i + 1;
  while (j < toc.length && toc[j].tokenIndex <= toc[i].tokenIndex) j++;
  return { title: toc[i].title, start: toc[i].tokenIndex, end: toc[j]?.tokenIndex ?? total };
}
