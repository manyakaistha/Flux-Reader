import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';

/**
 * Glass sheet: slides up from the bottom on phones, floats as a side panel (or centered dialog) on wide screens.
 * Keeps itself mounted during the exit animation.
 */
export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  variant = 'side',
  testId,
  footer,
}: {
  open: boolean;
  onClose(): void;
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  variant?: 'side' | 'dialog';
  testId?: string;
  footer?: ReactNode;
}) {
  const [mounted, setMounted] = useState(open);
  const panel = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<Element | null>(null);

  useEffect(() => {
    if (open) {
      setMounted(true);
      lastFocus.current = document.activeElement;
    }
  }, [open]);

  useEffect(() => {
    if (!open || !mounted) return;
    const t = setTimeout(() => panel.current?.querySelector<HTMLElement>('[data-autofocus], .sheet-close')?.focus({ preventScroll: true }), 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open, mounted, onClose]);

  if (!mounted) return null;
  const state = open ? 'open' : 'closed';
  return createPortal(
    <div className={`sheet-root sheet-${variant}`} data-state={state}>
      <div className="sheet-scrim" onClick={onClose} />
      <div
        ref={panel}
        className="sheet glass glass-strong"
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        data-testid={testId}
        onAnimationEnd={(e) => {
          if (e.target === panel.current && !open) {
            setMounted(false);
            (lastFocus.current as HTMLElement | null)?.focus?.({ preventScroll: true });
          }
        }}
      >
        <div className="sheet-grip" />
        <header className="sheet-head">
          <div>
            <h2 className="display">{title}</h2>
            {subtitle && <p className="muted">{subtitle}</p>}
          </div>
          <button className="icon-btn sm ghost sheet-close" aria-label="Close" onClick={onClose} data-testid={testId ? `${testId}-close` : undefined}>
            <Icon name="close" size={18} />
          </button>
        </header>
        <div className="sheet-body">{children}</div>
        {footer && <footer className="sheet-foot">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}
