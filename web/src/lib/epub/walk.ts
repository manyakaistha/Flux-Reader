import type { Segment } from '../text/segments';

// Shared by extraction (parsed section XML) and the live view (rendered iframe document):
// both must enumerate exactly the same text nodes so anchors resolve to the same words.

const SKIP = new Set(['script', 'style', 'noscript', 'head', 'title', 'svg', 'math', 'rt', 'rp']);
const BLOCK = new Set([
  'p', 'div', 'section', 'article', 'aside', 'header', 'footer', 'nav', 'main', 'blockquote',
  'li', 'ul', 'ol', 'dl', 'dt', 'dd', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'pre', 'table', 'tr',
  'td', 'th', 'caption', 'figure', 'figcaption', 'hr', 'body', 'address', 'center',
]);

function lname(el: Element) {
  return (el.localName || el.nodeName).toLowerCase();
}

function skipped(node: Node, body: Element): boolean {
  for (let el = node.parentElement; el && el !== body; el = el.parentElement) {
    if (SKIP.has(lname(el))) return true;
  }
  return false;
}

function blockOf(node: Node, body: Element): Element {
  for (let el = node.parentElement; el; el = el.parentElement) {
    if (el === body || BLOCK.has(lname(el))) return el;
  }
  return body;
}

export function bodyOf(doc: Document): Element | null {
  return doc.body ?? doc.getElementsByTagName('body')[0] ?? doc.documentElement;
}

/** Non-whitespace-only text nodes under body, document order. */
export function textNodes(doc: Document): Text[] {
  const body = bodyOf(doc);
  if (!body) return [];
  const out: Text[] = [];
  const walker = doc.createTreeWalker(body, 4 /* NodeFilter.SHOW_TEXT */);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n as Text;
    if (!t.data || !/\S/.test(t.data)) continue;
    if (skipped(t, body)) continue;
    out.push(t);
  }
  return out;
}

/** Segments for the tokenizer, with word/paragraph boundaries inferred from the DOM. */
export function sectionSegments(doc: Document): { nodes: Text[]; segs: Segment[] } {
  const body = bodyOf(doc);
  const nodes = textNodes(doc);
  const segs: Segment[] = [];
  let prevNode: Text | null = null;
  let prevBlock: Element | null = null;
  for (const node of nodes) {
    const block = blockOf(node, body!);
    let brk: Segment['brk'] = 'none';
    if (prevNode) {
      if (block !== prevBlock) brk = 'para';
      else if (separatedByWhitespaceOrBreak(prevNode, node)) brk = 'space';
    }
    segs.push({ str: node.data, brk });
    prevNode = node;
    prevBlock = block;
  }
  return { nodes, segs };
}

/** True if a skipped whitespace-only text node or <br>/<img> sits between a and b. */
function separatedByWhitespaceOrBreak(a: Node, b: Node): boolean {
  const doc = a.ownerDocument!;
  const range = doc.createRange();
  range.setStartAfter(a);
  range.setEndBefore(b);
  const frag = range.cloneContents();
  if (frag.textContent && /\s/.test(frag.textContent)) return true;
  return !!(frag.querySelector && frag.querySelector('br,img,hr'));
}

/** Character offset of an element id's first following text node, for TOC fragments. */
export function segmentIndexForId(doc: Document, nodes: Text[], id: string): number {
  const el = doc.getElementById(id) ?? doc.querySelector(`[id="${CSS.escape(id)}"]`);
  if (!el) return 0;
  for (let i = 0; i < nodes.length; i++) {
    const pos = el.compareDocumentPosition(nodes[i]);
    if (pos & 16 /* CONTAINED_BY */ || pos & 4 /* FOLLOWING */) return i;
  }
  return 0;
}
