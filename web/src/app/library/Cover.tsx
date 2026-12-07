import type { DocMeta } from '../../lib/types';

const PALETTES = [
  ['#ff5a36', '#7a2bff'],
  ['#ffb547', '#ff5a36'],
  ['#3b82f6', '#8b6cff'],
  ['#14b8a6', '#2563eb'],
  ['#f472b6', '#8b5cf6'],
  ['#f59e0b', '#be123c'],
  ['#22c55e', '#0e7490'],
];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Real cover when we have one; otherwise a generated, typographic cover. */
export function Cover({ doc, className = '' }: { doc: Pick<DocMeta, 'title' | 'author' | 'cover' | 'format' | 'id'>; className?: string }) {
  if (doc.cover) {
    return (
      <div className={`cover ${className}`}>
        <img src={doc.cover} alt="" loading="lazy" decoding="async" />
        <span className="cover-sheen" />
      </div>
    );
  }
  const h = hash(doc.id + doc.title);
  const [a, b] = PALETTES[h % PALETTES.length];
  const angle = 120 + (h % 90);
  return (
    <div className={`cover cover-gen ${className}`} style={{ background: `linear-gradient(${angle}deg, ${a}, ${b})` }}>
      <span className="cover-gen-title">{doc.title}</span>
      {doc.author && <span className="cover-gen-author">{doc.author}</span>}
      <span className="cover-gen-fmt">{doc.format}</span>
      <span className="cover-sheen" />
    </div>
  );
}
