import type { Token } from './types';

/** A point in the source: unit, segment index, char offset. */
export interface SourcePoint {
  u: number;
  i: number;
  off: number;
}

function cmpStart(t: Token, p: SourcePoint): number {
  return t.a.u - p.u || t.a.i - p.i || t.a.s - p.off;
}

/**
 * Index of the token that contains `p`, or the first token after it.
 * Tokens are ordered by (u, i, s) because extraction walks sources in order.
 */
export function tokenAt(tokens: Token[], p: SourcePoint): number {
  let lo = 0;
  let hi = tokens.length - 1;
  let best = tokens.length - 1;
  // last token whose start <= p
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cmpStart(tokens[mid], p) <= 0) {
      best = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  if (best < 0) return 0;
  const t = tokens[best];
  if (cmpStart(t, p) > 0) return best; // p before the first token
  // inside token if p is before its end; otherwise it's whitespace -> next token
  const beforeEnd = p.u === t.a.u && (p.i < t.a.i2 || (p.i === t.a.i2 && p.off < t.a.e));
  return beforeEnd ? best : Math.min(best + 1, tokens.length - 1);
}

export function firstTokenOfUnit(tokens: Token[], u: number): number {
  return tokenAt(tokens, { u, i: 0, off: 0 });
}
