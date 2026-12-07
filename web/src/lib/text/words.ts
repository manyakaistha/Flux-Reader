// Word segmentation + RSVP timing helpers shared by the PDF and EPUB extractors.

export interface Span {
  start: number;
  end: number;
}

const WORD_RE = /\S+/g;

/** Non-whitespace runs in `text` as [start, end) spans. */
export function wordSpans(text: string): Span[] {
  const out: Span[] = [];
  WORD_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = WORD_RE.exec(text))) out.push({ start: m.index, end: m.index + m[0].length });
  return out;
}

const SENTENCE_END = /[.!?…]["'”’)\]]*$/;

export function endsSentence(word: string): boolean {
  return SENTENCE_END.test(word);
}

/** Optimal recognition point: index of the letter to pin under the focus marker. */
export function orpIndex(word: string): number {
  const m = word.match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u);
  if (!m) return 0;
  const lead = m[1].length;
  const core = m[2].length;
  if (core <= 1) return lead;
  if (core <= 5) return lead + 1;
  if (core <= 9) return lead + 2;
  if (core <= 13) return lead + 3;
  return lead + 4;
}

/**
 * Duration multiplier for smart pacing. 1 = one beat at the chosen WPM.
 */
export function pacingMultiplier(word: string, paragraphStart: boolean): number {
  let m = 1;
  const core = word.replace(/[^\p{L}\p{N}]/gu, '');
  if (core.length > 8) m += (core.length - 8) * 0.06;
  if (/\d/.test(word)) m += 0.3;
  if (/[,;:—–]["'”’)]*$/.test(word)) m += 0.6;
  else if (SENTENCE_END.test(word)) m += 1.2;
  if (paragraphStart) m += 0.5;
  return Math.min(m, 3.2);
}
