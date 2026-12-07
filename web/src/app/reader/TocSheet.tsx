import { useEffect, useRef } from 'react';
import type { TocEntry } from '../../lib/types';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { haptic } from '../../ui/motion';

export function TocSheet({
  open,
  onClose,
  toc,
  current,
  total,
  title,
  onPick,
}: {
  open: boolean;
  onClose(): void;
  toc: TocEntry[];
  current: number;
  total: number;
  title: string;
  onPick(tokenIndex: number): void;
}) {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      listRef.current?.querySelector<HTMLElement>('.toc-item.active')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 120);
    return () => clearTimeout(t);
  }, [open, current]);

  return (
    <Sheet open={open} onClose={onClose} title="Contents" subtitle={title} testId="toc-sheet">
      {toc.length === 0 ? (
        <div className="toc-empty">
          <span className="toc-empty-icon">
            <Icon name="toc" size={26} />
          </span>
          <p className="display">No chapters detected</p>
          <p className="muted">This document doesn’t include a table of contents. You can still jump back to the beginning anytime.</p>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => {
              haptic();
              onPick(0);
            }}
          >
            Jump to beginning
          </button>
        </div>
      ) : (
        <nav className="toc-list" ref={listRef} aria-label="Table of contents">
          {toc.map((entry, idx) => {
            const active = idx === current;
            const pct = total > 1 ? Math.round((entry.tokenIndex / (total - 1)) * 100) : 0;
            const depth = Math.min(3, Math.max(0, entry.depth));
            return (
              <button
                key={`${idx}-${entry.tokenIndex}`}
                className={`toc-item pressable ${active ? 'active' : ''}`}
                style={{ ['--depth' as string]: depth }}
                aria-current={active ? 'location' : undefined}
                data-testid={`toc-item-${idx}`}
                onClick={() => {
                  haptic();
                  onPick(entry.tokenIndex);
                }}
              >
                <span className="toc-dot" aria-hidden="true" />
                <span className="toc-name">{entry.title}</span>
                <span className="toc-pct">{pct}%</span>
              </button>
            );
          })}
        </nav>
      )}
    </Sheet>
  );
}
