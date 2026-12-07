import { FLAG_PARAGRAPH, FLAG_SENTENCE, type DocFormat, type Token } from '../types';
import { endsSentence } from './words';

/**
 * A run of source text (a PDF text item or an EPUB text node).
 * `brk` says what separates it from the previous segment:
 *  - 'none'  : a word may continue across the boundary (split glyph runs, inline tags)
 *  - 'space' : hard word boundary
 *  - 'line'  : line break; a trailing hyphen + lowercase continuation is joined
 *  - 'para'  : paragraph break
 */
export interface Segment {
  str: string;
  brk: 'none' | 'space' | 'line' | 'para';
}

interface Pending {
  text: string;
  i: number;
  s: number;
  i2: number;
  e: number;
  para: boolean;
}

/**
 * Turn the segments of one unit (page / spine section) into tokens, appending to `out`.
 * `state.sentence` carries "next word starts a sentence" across units.
 */
export function segmentsToTokens(
  k: DocFormat,
  u: number,
  segs: Segment[],
  out: Token[],
  state: { sentence: boolean },
): void {
  let pend: Pending | null = null;
  let paraNext = true; // first word of a unit starts a paragraph

  const flush = () => {
    if (!pend) return;
    let f = 0;
    if (state.sentence || pend.para) f |= FLAG_SENTENCE;
    if (pend.para) f |= FLAG_PARAGRAPH;
    out.push({ t: pend.text, a: { k, u, i: pend.i, s: pend.s, i2: pend.i2, e: pend.e }, f });
    state.sentence = endsSentence(pend.text);
    pend = null;
  };

  for (let idx = 0; idx < segs.length; idx++) {
    const { str, brk } = segs[idx];
    if (brk === 'para') {
      flush();
      paraNext = true;
    } else if (brk === 'space') {
      flush();
    } else if (brk === 'line') {
      const p = pend as Pending | null;
      const hyphenJoin = p && /\p{L}-$/u.test(p.text) && /^\p{Ll}/u.test(str);
      if (hyphenJoin && p) {
        // drop the soft line-break hyphen, unless the continuation is itself a hyphenated
        // compound ("English-" + "to-German" stays "English-to-German")
        if (!/^\S*-/.test(str)) p.text = p.text.slice(0, -1);
      } else {
        flush();
      }
    }

    let pos = 0;
    const n = str.length;
    while (pos < n) {
      // whitespace => boundary
      if (/\s/.test(str[pos])) {
        flush();
        while (pos < n && /\s/.test(str[pos])) pos++;
        continue;
      }
      let end = pos;
      while (end < n && !/\s/.test(str[end])) end++;
      const piece = str.slice(pos, end);
      if (pend && pos === 0) {
        // continues the pending word across the segment boundary
        pend.text += piece;
        pend.i2 = idx;
        pend.e = end;
      } else {
        flush();
        pend = { text: piece, i: idx, s: pos, i2: idx, e: end, para: paraNext };
        paraNext = false;
      }
      pos = end;
    }
  }
  flush();
}
