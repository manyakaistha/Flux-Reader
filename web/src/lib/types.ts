// Frozen core contracts for Flux v2. UI, storage and sync code all depend on these.

export type DocFormat = 'pdf' | 'epub';

/**
 * Where a token lives in the source document. Format-agnostic shape:
 *   u  = unit (PDF page number, 1-based | EPUB spine index, 0-based)
 *   i  = index of the segment holding the first char, s = char offset in it
 *   i2 = index of the segment holding the last char,  e = exclusive end offset in it
 * PDF segments: page text items that have `str` (exactly pdf.js TextLayer `textDivs`),
 *   from getTextContent({ includeMarkedContent: true, disableNormalization: true }).
 * EPUB segments: non-whitespace-only text nodes under <body>, document order,
 *   skipping script/style (see epub/walk.ts).
 */
export interface Anchor {
  k: DocFormat;
  u: number;
  i: number;
  s: number;
  i2: number;
  e: number;
}

export interface Token {
  /** Display text (word with attached punctuation). */
  t: string;
  a: Anchor;
  /** Bit flags: 1 = sentence start, 2 = paragraph start. */
  f: number;
}

export const FLAG_SENTENCE = 1;
export const FLAG_PARAGRAPH = 2;

export interface TocEntry {
  title: string;
  /** Index of the first token of this entry. */
  tokenIndex: number;
  depth: number;
}

export interface ExtractResult {
  tokens: Token[];
  toc: TocEntry[];
  title?: string;
  author?: string;
  pageCount: number; // PDF pages or EPUB spine sections
  cover?: Blob;
}

export interface Position {
  tokenIndex: number;
  /** Total tokens at time of write, for progress fraction. */
  total: number;
  updatedAt: number;
}

export interface DocMeta {
  id: string;
  title: string;
  author?: string;
  format: DocFormat;
  fileName: string;
  size: number;
  addedAt: number;
  lastOpenedAt?: number;
  pageCount?: number;
  wordCount?: number;
  /** data: URL of a small cover / first-page thumbnail. */
  cover?: string;
  position?: Position;
  /** Extraction schema version so we can invalidate cached tokens. */
  extractVersion?: number;
}

export interface ReadingSession {
  id: string;
  docId: string;
  startedAt: number;
  endedAt: number;
  words: number;
  mode: 'rsvp' | 'page';
  wpm?: number;
}

export interface Settings {
  wpm: number;
  theme: 'midnight' | 'sepia' | 'paper';
  rsvpFont: 'sans' | 'serif' | 'mono';
  rsvpSize: number; // px
  smartPacing: boolean;
  reduceEffects: boolean;
  dailyGoalMinutes: number;
}

export const DEFAULT_SETTINGS: Settings = {
  wpm: 350,
  theme: 'midnight',
  rsvpFont: 'sans',
  rsvpSize: 48,
  smartPacing: true,
  reduceEffects: false,
  dailyGoalMinutes: 15,
};

export const EXTRACT_VERSION = 1;
