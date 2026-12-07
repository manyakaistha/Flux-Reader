import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { docProgress, formatDuration, timeLeftMs } from '../../lib/stats';
import type { DocMeta } from '../../lib/types';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { useApp } from '../store';
import { Cover } from './Cover';

export function DocMenu({
  doc,
  x,
  y,
  onClose,
  onDetails,
  onDelete,
}: {
  doc: DocMeta;
  x: number;
  y: number;
  onClose(): void;
  onDetails(): void;
  onDelete(): void;
}) {
  const navigate = useApp((s) => s.navigate);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const el = ref.current!;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    setPos({ left: Math.max(12, Math.min(x - w + 20, innerWidth - w - 12)), top: Math.max(12, Math.min(y + 6, innerHeight - h - 12)) });
    el.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }, [x, y]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div className="menu-root" onClick={onClose} onContextMenu={(e) => (e.preventDefault(), onClose())}>
      <div ref={ref} className="menu glass glass-strong" role="menu" style={pos} onClick={(e) => e.stopPropagation()} data-testid="doc-menu">
        <p className="menu-title">{doc.title}</p>
        <button role="menuitem" onClick={() => navigate({ name: 'reader', id: doc.id })}>
          <Icon name="book" size={16} /> Open
        </button>
        <button role="menuitem" onClick={() => navigate({ name: 'reader', id: doc.id, rsvp: true })}>
          <Icon name="bolt" size={16} /> Flux read
        </button>
        <button role="menuitem" onClick={onDetails} data-testid="doc-details">
          <Icon name="info" size={16} /> Details
        </button>
        <hr />
        <button role="menuitem" className="danger" onClick={onDelete} data-testid="doc-delete">
          <Icon name="trash" size={16} /> Delete
        </button>
      </div>
    </div>,
    document.body,
  );
}

function fmtSize(n: number) {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
const fmtDate = (t?: number) => (t ? new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

export function DetailsSheet({ doc, onClose }: { doc: DocMeta | null; onClose(): void }) {
  const { wpm, smartPacing } = useApp((s) => s.settings);
  const [last, setLast] = useState(doc);
  if (doc && doc !== last) setLast(doc);
  const d = doc ?? last;
  if (!d) return null;
  const total = d.position?.total || d.wordCount || 0;
  const rows: [string, string][] = [
    ['Format', d.format.toUpperCase()],
    ['Size', fmtSize(d.size)],
    [d.format === 'pdf' ? 'Pages' : 'Sections', String(d.pageCount ?? '—')],
    ['Words', total ? total.toLocaleString() : '—'],
    ['Progress', `${Math.floor(docProgress(d) * 100)}%`],
    ['Full read at ' + wpm + ' wpm', formatDuration(timeLeftMs(0, total, wpm, smartPacing))],
    ['Added', fmtDate(d.addedAt)],
    ['Last opened', fmtDate(d.lastOpenedAt)],
    ['File', d.fileName],
  ];
  return (
    <Sheet open={!!doc} onClose={onClose} title="Details" testId="details-sheet">
      <div className="details-head">
        <Cover doc={d} className="details-cover" />
        <div>
          <h3 className="display">{d.title}</h3>
          {d.author && <p className="muted">{d.author}</p>}
        </div>
      </div>
      <dl className="details-list">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </Sheet>
  );
}

export function DeleteDialog({ doc, onCancel, onConfirm }: { doc: DocMeta | null; onCancel(): void; onConfirm(): void }) {
  const [last, setLast] = useState(doc);
  if (doc && doc !== last) setLast(doc);
  const d = doc ?? last;
  if (!d) return null;
  return (
    <Sheet
      open={!!doc}
      onClose={onCancel}
      variant="dialog"
      title="Delete document?"
      testId="delete-dialog"
      footer={
        <>
          <button className="btn btn-secondary btn-sm" onClick={onCancel} data-autofocus>
            Cancel
          </button>
          <button className="btn btn-danger btn-sm" onClick={onConfirm} data-testid="confirm-delete">
            <Icon name="trash" size={16} /> Delete
          </button>
        </>
      }
    >
      <p className="muted">
        “<strong style={{ color: 'var(--text)' }}>{d.title}</strong>” and its reading position and stats will be removed from this device. This can’t be undone.
      </p>
    </Sheet>
  );
}
