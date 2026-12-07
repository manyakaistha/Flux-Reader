import { create } from 'zustand';
import { Icon } from './Icon';

export interface Toast {
  id: string;
  kind: 'info' | 'success' | 'error' | 'progress';
  title: string;
  body?: string;
  /** 0..1 for kind=progress */
  progress?: number;
  testId?: string;
}

interface ToastState {
  toasts: Toast[];
  show(t: Omit<Toast, 'id'> & { id?: string }, ttl?: number): string;
  update(id: string, patch: Partial<Toast>): void;
  dismiss(id: string): void;
}

let seq = 0;
const timers = new Map<string, ReturnType<typeof setTimeout>>();

export const useToasts = create<ToastState>((set, get) => ({
  toasts: [],
  show(t, ttl = t.kind === 'progress' ? 0 : t.kind === 'error' ? 7000 : 3200) {
    const id = t.id ?? `t${++seq}`;
    set({ toasts: [...get().toasts.filter((x) => x.id !== id), { ...t, id }] });
    clearTimeout(timers.get(id));
    if (ttl) timers.set(id, setTimeout(() => get().dismiss(id), ttl));
    return id;
  },
  update(id, patch) {
    set({ toasts: get().toasts.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  },
  dismiss(id) {
    clearTimeout(timers.get(id));
    timers.delete(id);
    set({ toasts: get().toasts.filter((x) => x.id !== id) });
  },
}));

export const toast = (t: Omit<Toast, 'id'> & { id?: string }, ttl?: number) => useToasts.getState().show(t, ttl);

const ICON = { info: 'info', success: 'check', error: 'alert', progress: 'upload' } as const;

export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  return (
    <div className="toaster" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`toast glass glass-strong toast-${t.kind}`}
          role={t.kind === 'error' ? 'alert' : 'status'}
          data-testid={t.testId}
          onClick={() => t.kind !== 'progress' && dismiss(t.id)}
        >
          <span className="toast-icon">{t.kind === 'progress' ? <span className="spinner" /> : <Icon name={ICON[t.kind]} size={18} />}</span>
          <div className="toast-text">
            <strong>{t.title}</strong>
            {t.body && <span>{t.body}</span>}
            {t.kind === 'progress' && (
              <div className="bar toast-bar">
                <i style={{ width: `${Math.round((t.progress ?? 0) * 100)}%` }} />
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
