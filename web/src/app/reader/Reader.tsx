import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { tokenAt, type SourcePoint } from '../../lib/anchors';
import { onBackButton } from '../../lib/platform';
import { RsvpPlayer } from '../../lib/rsvp/player';
import { formatDuration, timeLeftMs } from '../../lib/stats';
import { local } from '../../lib/storage/local';
import { createEpubView } from '../../lib/views/epubView';
import { createPdfView } from '../../lib/views/pdfView';
import type { DocViewHandle } from '../../lib/views/types';
import { Icon } from '../../ui/Icon';
import { LogoMark } from '../../ui/LogoMark';
import { haptic } from '../../ui/motion';
import { useApp } from '../store';
import { RsvpScreen } from './RsvpScreen';
import { chapterAt, chapterIndexAt, sortedToc } from './toc';
import { TocSheet } from './TocSheet';
import { useDocument, type LoadedDoc } from './useDocument';

export function Reader({ id, startRsvp }: { id: string; startRsvp?: boolean }) {
  const { doc, error, progress } = useDocument(id);
  const navigate = useApp((s) => s.navigate);
  if (error)
    return (
      <div className="screen reader-msg" role="alert" data-testid="reader-error">
        <span className="msg-icon">
          <Icon name="alert" size={28} />
        </span>
        <h2 className="display">Couldn’t open this document</h2>
        <p className="muted">{error}</p>
        <button className="btn btn-primary" onClick={() => navigate({ name: 'library' })}>
          <Icon name="back" size={18} /> Back to library
        </button>
      </div>
    );
  if (!doc)
    return (
      <div className="screen reader-msg reader-loading" aria-busy="true" data-testid="reader-loading">
        <LogoMark size={96} />
        <p className="display loading-title">{progress != null ? 'Preparing your book' : 'Opening…'}</p>
        <div className="bar loading-bar">
          <i style={{ width: `${progress != null ? Math.round(progress * 100) : 18}%` }} className={progress == null ? 'indeterminate' : ''} />
        </div>
        <p className="muted loading-sub">{progress != null ? `Indexing words · ${Math.round(progress * 100)}%` : ' '}</p>
      </div>
    );
  return <ReaderLoaded doc={doc} startRsvp={startRsvp} />;
}

function ReaderLoaded({ doc, startRsvp }: { doc: LoadedDoc; startRsvp?: boolean }) {
  const { navigate, settings, updateSettings, settingsOpen, openSettings } = useApp();
  const tokens = doc.extract.tokens;
  const toc = useMemo(() => sortedToc(doc.extract.toc ?? []), [doc.extract.toc]);
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<DocViewHandle | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<'page' | 'rsvp'>(startRsvp ? 'rsvp' : 'page');
  const [tap, setTap] = useState<{ index: number; x: number; top: number; bottom: number } | null>(null);
  const [chrome, setChrome] = useState(true);
  const [tocOpen, setTocOpen] = useState(false);
  const posRef = useRef(doc.meta.position?.tokenIndex ?? 0);
  const [pos, setPos] = useState(posRef.current);
  const lastInput = useRef(0);
  const player = useRef<RsvpPlayer | null>(null);
  player.current ??= new RsvpPlayer(tokens, posRef.current, settings.wpm, settings.smartPacing);

  const savePosition = useCallback(
    (index: number) => {
      posRef.current = index;
      setPos(index);
      void local.setPosition(doc.meta.id, { tokenIndex: index, total: tokens.length, updatedAt: Date.now() });
    },
    [doc.meta.id, tokens.length],
  );

  // Mount the document view once.
  useEffect(() => {
    const container = host.current!;
    let disposed = false;
    let saveTimer: ReturnType<typeof setTimeout> | null = null;
    const create = doc.meta.format === 'pdf' ? createPdfView : createEpubView;
    void create({
      container,
      data: doc.data,
      theme: useApp.getState().settings.theme,
      onWordTap: (p: SourcePoint, rect) => {
        const index = tokenAt(tokens, p);
        savePosition(index);
        void view.current?.goTo(tokens[index].a, true);
        haptic();
        setTap({ index, x: rect?.left ?? 0, top: rect?.top ?? 0, bottom: rect?.bottom ?? 0 });
      },
      onLocation: (p) => {
        if (Date.now() - lastInput.current < 1500) {
          setChrome(false);
          setTap(null);
        }
        if (saveTimer) clearTimeout(saveTimer);
        saveTimer = setTimeout(() => savePosition(tokenAt(tokens, p)), 600);
      },
      onBackgroundTap: () => {
        setTap((t) => {
          if (!t) setChrome((c) => !c);
          return null;
        });
      },
    }).then(async (h) => {
      if (disposed) return h.destroy();
      view.current = h;
      // Test/debug hook (Playwright sweeps positions through the whole document).
      (window as any).__flux = {
        selectedText: () => view.current?.selectedText() ?? '',
        count: tokens.length,
        token: (i: number) => tokens[i],
        seek: (i: number) => player.current?.seek(i),
      };
      const t = tokens[posRef.current];
      if (t) await h.goTo(t.a, false);
      setReady(true);
    });
    const mark = () => (lastInput.current = Date.now());
    container.addEventListener('wheel', mark, { passive: true });
    container.addEventListener('touchmove', mark, { passive: true });
    return () => {
      disposed = true;
      container.removeEventListener('wheel', mark);
      container.removeEventListener('touchmove', mark);
      if (saveTimer) clearTimeout(saveTimer);
      view.current?.destroy();
      view.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc]);

  // Theme the rendered content (EPUB iframes / PDF canvases).
  useEffect(() => {
    view.current?.setTheme?.(settings.theme);
  }, [settings.theme, ready]);

  // Desktop: reveal chrome when the pointer nears the top or bottom edge.
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (e.clientY < 90 || e.clientY > innerHeight - 90) setChrome(true);
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, []);

  const openRsvp = (from?: number) => {
    haptic(12);
    setTap(null);
    player.current!.seek(from ?? posRef.current);
    setMode('rsvp');
  };

  const recordSession = useCallback(() => {
    const p = player.current!;
    const words = p.takeWordsRead();
    if (words > 0) {
      void local
        .addSession({ id: crypto.randomUUID(), docId: doc.meta.id, startedAt: Date.now() - (words * 60000) / p.snapshot.wpm, endedAt: Date.now(), words, mode: 'rsvp', wpm: p.snapshot.wpm })
        .then(() => useApp.getState().refreshSessions());
    }
  }, [doc.meta.id]);

  const closeRsvp = useCallback(async () => {
    const p = player.current!;
    p.pause();
    const index = p.snapshot.index;
    savePosition(index);
    recordSession();
    updateSettings({ wpm: p.snapshot.wpm });
    setMode('page');
    setChrome(true);
    // jump the document view to the exact word and select it
    const t = tokens[index];
    if (t) await view.current?.goTo(t.a, true);
  }, [recordSession, savePosition, tokens, updateSettings]);

  const goToToken = useCallback(
    async (index: number) => {
      setTocOpen(false);
      savePosition(index);
      const t = tokens[index];
      if (t) await view.current?.goTo(t.a, false);
    },
    [savePosition, tokens],
  );

  // Keyboard shortcuts
  // Android hardware back: close sheets / RSVP first, otherwise history.back (reader -> library).
  useEffect(
    () =>
      onBackButton(() => {
        if (tocOpen) return setTocOpen(false), true;
        if (mode === 'rsvp') return void closeRsvp(), true;
        return false;
      }),
    [tocOpen, mode, closeRsvp],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (settingsOpen || tocOpen) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) return;
      const p = player.current!;
      if (mode === 'rsvp') {
        if (e.key === ' ') {
          e.preventDefault();
          p.toggle();
        } else if (e.key === 'Escape') void closeRsvp();
        else if (e.key === 'ArrowLeft') p.sentenceBack();
        else if (e.key === 'ArrowRight') p.sentenceForward();
        else if (e.key === 'ArrowUp') {
          e.preventDefault();
          p.setWpm(p.snapshot.wpm + 25);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          p.setWpm(p.snapshot.wpm - 25);
        }
      } else {
        lastInput.current = Date.now();
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openRsvp(tap?.index);
        } else if (e.key === 'ArrowRight' || e.key === 'PageDown') view.current?.page(1);
        else if (e.key === 'ArrowLeft' || e.key === 'PageUp') view.current?.page(-1);
        else if (e.key === 'Escape') {
          if (tap) setTap(null);
          else navigate({ name: 'library' });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(
    () => () => {
      recordSession();
      player.current?.destroy();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const total = tokens.length;
  const chapter = chapterAt(toc, pos, total);
  const pct = total ? Math.min(100, Math.floor((pos / Math.max(1, total - 1)) * 100)) : 0;
  const chapterPct = chapter.end > chapter.start ? (pos - chapter.start) / (chapter.end - chapter.start) : 0;
  const left = timeLeftMs(pos, total, settings.wpm, settings.smartPacing);
  const chapterLeft = timeLeftMs(pos, chapter.end, settings.wpm, settings.smartPacing);
  const showChrome = chrome && mode === 'page';

  const pill = tap && mode === 'page' ? pillPosition(tap) : null;

  return (
    <div className={`screen reader fmt-${doc.meta.format}`} data-testid="reader" data-ready={ready} data-chrome={showChrome}>
      <div className="reader-view" ref={host} data-testid="doc-view" />

      <header className="reader-top glass" aria-hidden={!showChrome} inert={!showChrome || undefined}>
        <button className="icon-btn sm ghost" data-testid="back" aria-label="Back to library" onClick={() => navigate({ name: 'library' })}>
          <Icon name="back" size={20} />
        </button>
        <div className="reader-title">
          <strong title={doc.meta.title}>{doc.meta.title}</strong>
          <span>{chapter.title ?? (doc.meta.author || doc.meta.format.toUpperCase())}</span>
        </div>
        <button className="icon-btn sm ghost" aria-label="Table of contents" data-testid="toc-open" onClick={() => setTocOpen(true)}>
          <Icon name="toc" size={20} />
        </button>
        <button className="icon-btn sm ghost" aria-label="Reading settings" data-testid="reader-settings" onClick={() => openSettings(true)}>
          <Icon name="type" size={18} />
        </button>
        <button className="btn btn-primary btn-sm flux-btn" data-testid="rsvp-open" onClick={() => openRsvp()}>
          <Icon name="bolt" size={15} /> <span>Flux</span>
        </button>
      </header>

      <footer className="reader-bottom glass" aria-hidden={!showChrome} inert={!showChrome || undefined}>
        <button className="reader-progress" onClick={() => setTocOpen(true)} aria-label="Progress — open contents">
          <div className="rp-labels">
            <span className="rp-chapter">{chapter.title ?? 'Progress'}</span>
            <span className="rp-meta">
              <strong>{pct}%</strong> · {formatDuration(chapter.title ? chapterLeft : left)} left{chapter.title ? ' in chapter' : ''}
            </span>
          </div>
          <div className="rp-track">
            <i style={{ width: `${pct}%` }} />
            {toc.length > 1 &&
              toc
                .filter((t) => t.depth === 0 && t.tokenIndex > 0)
                .slice(0, 60)
                .map((t, i) => <b key={i} style={{ left: `${(t.tokenIndex / total) * 100}%` }} />)}
          </div>
          <span className="sr-only">{Math.round(chapterPct * 100)}% through this chapter</span>
        </button>
      </footer>

      {pill && (
        <button className="read-here" data-testid="read-here" style={{ left: pill.left, top: pill.top }} onClick={() => openRsvp(tap!.index)}>
          <Icon name="play" size={16} /> Read from here
        </button>
      )}

      {!ready && (
        <div className="reader-veil" aria-hidden="true">
          <div className="page-skel">
            {Array.from({ length: 9 }, (_, i) => (
              <span key={i} className="skel" style={{ width: `${70 + ((i * 37) % 30)}%` }} />
            ))}
          </div>
        </div>
      )}

      <TocSheet
        open={tocOpen}
        onClose={() => setTocOpen(false)}
        toc={toc}
        current={chapterIndexAt(toc, pos)}
        total={total}
        title={doc.meta.title}
        onPick={(i) => void goToToken(i)}
      />

      {mode === 'rsvp' && (
        <RsvpScreen
          player={player.current}
          tokens={tokens}
          toc={toc}
          title={doc.meta.title}
          onClose={() => void closeRsvp()}
        />
      )}
    </div>
  );
}

function pillPosition(t: { x: number; top: number; bottom: number }) {
  const W = 176;
  const left = Math.max(12, Math.min(t.x - 24, innerWidth - W - 12));
  const below = t.bottom + 12;
  const top = below > innerHeight - 140 ? Math.max(80, t.top - 56) : below;
  return { left, top };
}
