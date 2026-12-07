import { useEffect, useRef, type CSSProperties } from 'react';
import { docProgress } from '../../lib/stats';
import type { DocMeta } from '../../lib/types';
import { Icon } from '../../ui/Icon';
import { haptic } from '../../ui/motion';
import { Cover } from './Cover';

const LONG_PRESS_MS = 480;

export function DocCard({
  doc,
  onOpen,
  onMenu,
  style,
}: {
  doc: DocMeta;
  onOpen(): void;
  onMenu(x: number, y: number): void;
  style?: CSSProperties;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const longPressed = useRef(false);
  const p = docProgress(doc);

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  return (
    <div className="doc-card" style={style}>
      <button
        className="doc-hit pressable"
        data-testid="doc"
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse') return;
          longPressed.current = false;
          start.current = { x: e.clientX, y: e.clientY };
          timer.current = setTimeout(() => {
            longPressed.current = true;
            haptic(15);
            onMenu(start.current!.x, start.current!.y);
          }, LONG_PRESS_MS);
        }}
        onPointerMove={(e) => {
          if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) cancel();
        }}
        onPointerUp={cancel}
        onPointerCancel={cancel}
        onContextMenu={(e) => {
          e.preventDefault();
          cancel();
          onMenu(e.clientX, e.clientY);
        }}
        onClick={(e) => {
          if (longPressed.current) {
            e.preventDefault();
            longPressed.current = false;
            return;
          }
          onOpen();
        }}
      >
        <div className="doc-cover-wrap">
          <Cover doc={doc} />
          {p > 0 && (
            <div className="doc-progress" aria-hidden="true">
              <i style={{ width: `${p * 100}%` }} />
            </div>
          )}
          {p >= 1 && (
            <span className="doc-done">
              <Icon name="check" size={14} stroke={2.4} />
            </span>
          )}
        </div>
        <span className="doc-title">{doc.title}</span>
        <span className="doc-meta">
          <span className={`fmt fmt-${doc.format}`}>{doc.format}</span>
          {p > 0 ? `${Math.floor(p * 100)}%` : 'New'}
          {doc.author ? ` · ${doc.author}` : ''}
        </span>
      </button>
      <button
        className="doc-more icon-btn sm glass"
        aria-label={`More actions for ${doc.title}`}
        data-testid="doc-more"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          onMenu(r.right, r.bottom);
        }}
      >
        <Icon name="more" size={18} stroke={3} />
      </button>
    </div>
  );
}

export function DocCardSkeleton({ label, progress }: { label?: string; progress?: number }) {
  return (
    <div className="doc-card doc-skeleton" aria-busy="true">
      <div className="doc-cover-wrap skel">
        {progress != null && (
          <div className="skel-progress">
            <span className="spinner" />
            <strong>{Math.round(progress * 100)}%</strong>
          </div>
        )}
      </div>
      {label ? <span className="doc-title muted">{label}</span> : <span className="skel skel-line" />}
      <span className="skel skel-line short" />
    </div>
  );
}
