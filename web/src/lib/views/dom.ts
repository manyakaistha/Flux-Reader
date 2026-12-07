/** Cross-browser caret hit-test. */
export function caretFromPoint(doc: Document, x: number, y: number): { node: Node; offset: number } | null {
  const d = doc as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  if (d.caretPositionFromPoint) {
    const p = d.caretPositionFromPoint(x, y);
    if (p) return { node: p.offsetNode, offset: p.offset };
  }
  if (d.caretRangeFromPoint) {
    const r = d.caretRangeFromPoint(x, y);
    if (r) return { node: r.startContainer, offset: r.startOffset };
  }
  return null;
}

/** Draw persistent highlight boxes for `range` inside `host` (positioned relative to `frame`). */
export function markRange(host: HTMLElement, frame: HTMLElement, range: Range) {
  document.querySelectorAll('.flux-mark').forEach((m) => m.remove());
  const fr = frame.getBoundingClientRect();
  for (const r of Array.from(range.getClientRects())) {
    const m = document.createElement('div');
    m.className = 'flux-mark';
    m.style.left = `${r.left - fr.left - 2}px`;
    m.style.top = `${r.top - fr.top - 2}px`;
    m.style.width = `${r.width + 4}px`;
    m.style.height = `${r.height + 4}px`;
    host.appendChild(m);
  }
}
