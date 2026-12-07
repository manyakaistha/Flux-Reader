import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { tokenAt, type SourcePoint } from '../../lib/anchors';
import { RsvpPlayer } from '../../lib/rsvp/player';
import { local } from '../../lib/storage/local';
import { orpIndex } from '../../lib/text/words';
import { createEpubView } from '../../lib/views/epubView';
import { createPdfView } from '../../lib/views/pdfView';
import type { DocViewHandle } from '../../lib/views/types';
import { useApp } from '../store';
import { useDocument, type LoadedDoc } from './useDocument';

export function Reader({ id, startRsvp }: { id: string; startRsvp?: boolean }) {
  const { doc, error, progress } = useDocument(id);
  const navigate = useApp((s) => s.navigate);
  if (error) return <div className="reader-msg" role="alert">{error} <button onClick={() => navigate({ name: 'library' })}>Back</button></div>;
  if (!doc) return <div className="reader-msg">Preparing… {progress != null ? `${Math.round(progress * 100)}%` : ''}</div>;
  return <ReaderLoaded doc={doc} startRsvp={startRsvp} />;
}

function ReaderLoaded({ doc, startRsvp }: { doc: LoadedDoc; startRsvp?: boolean }) {
  const { navigate, settings, updateSettings } = useApp();
  const tokens = doc.extract.tokens;
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<DocViewHandle | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<'page' | 'rsvp'>(startRsvp ? 'rsvp' : 'page');
  const [tap, setTap] = useState<{ index: number; x: number; y: number } | null>(null);
  const posRef = useRef(doc.meta.position?.tokenIndex ?? 0);
  const player = useRef<RsvpPlayer | null>(null);
  player.current ??= new RsvpPlayer(tokens, posRef.current, settings.wpm, settings.smartPacing);
  const ps = useSyncExternalStore(player.current.subscribe, player.current.getSnapshot);

  const savePosition = useCallback(
    (index: number) => {
      posRef.current = index;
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
      theme: settings.theme,
      onWordTap: (p: SourcePoint, rect) => {
        const index = tokenAt(tokens, p);
        savePosition(index);
        void view.current?.goTo(tokens[index].a, true);
        setTap({ index, x: rect?.left ?? 0, y: rect?.bottom ?? 0 });
      },
      onLocation: (p) => {
        if (saveTimer) clearTimeout(saveTimer);
        saveTimer = setTimeout(() => savePosition(tokenAt(tokens, p)), 600);
      },
      onBackgroundTap: () => setTap(null),
    }).then(async (h) => {
      if (disposed) return h.destroy();
      view.current = h;
      (window as any).__flux = { selectedText: () => view.current?.selectedText() ?? '' };
      const t = tokens[posRef.current];
      if (t) await h.goTo(t.a, false);
      setReady(true);
    });
    return () => {
      disposed = true;
      if (saveTimer) clearTimeout(saveTimer);
      view.current?.destroy();
      view.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc]);

  const openRsvp = (from?: number) => {
    setTap(null);
    player.current!.seek(from ?? posRef.current);
    setMode('rsvp');
  };

  const closeRsvp = useCallback(async () => {
    const p = player.current!;
    p.pause();
    const index = p.snapshot.index;
    savePosition(index);
    const words = p.takeWordsRead();
    if (words > 0) {
      void local.addSession({ id: crypto.randomUUID(), docId: doc.meta.id, startedAt: Date.now() - (words * 60000) / p.snapshot.wpm, endedAt: Date.now(), words, mode: 'rsvp', wpm: p.snapshot.wpm });
    }
    updateSettings({ wpm: p.snapshot.wpm });
    setMode('page');
    // jump the document view to the exact word and select it
    const t = tokens[index];
    if (t) await view.current?.goTo(t.a, true);
  }, [doc.meta.id, savePosition, tokens, updateSettings]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const p = player.current!;
      if (mode === 'rsvp') {
        if (e.key === ' ') { e.preventDefault(); p.toggle(); }
        else if (e.key === 'Escape') void closeRsvp();
        else if (e.key === 'ArrowLeft') p.sentenceBack();
        else if (e.key === 'ArrowRight') p.sentenceForward();
        else if (e.key === 'ArrowUp') p.setWpm(p.snapshot.wpm + 25);
        else if (e.key === 'ArrowDown') p.setWpm(p.snapshot.wpm - 25);
      } else {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openRsvp(); }
        else if (e.key === 'ArrowRight' || e.key === 'PageDown') view.current?.page(1);
        else if (e.key === 'ArrowLeft' || e.key === 'PageUp') view.current?.page(-1);
        else if (e.key === 'Escape') navigate({ name: 'library' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => () => player.current?.destroy(), []);

  const tok = tokens[ps.index];
  const orp = tok ? orpIndex(tok.t) : 0;

  return (
    <div className="reader" data-testid="reader" data-ready={ready}>
      <header className="reader-top">
        <button data-testid="back" onClick={() => navigate({ name: 'library' })}>← Library</button>
        <span className="reader-title">{doc.meta.title}</span>
        <button data-testid="rsvp-open" onClick={() => openRsvp()}>Flux ▶</button>
      </header>
      <div className="reader-view" ref={host} data-testid="doc-view" />
      {tap && mode === 'page' && (
        <button className="read-here" data-testid="read-here" style={{ left: tap.x, top: tap.y + 8 }} onClick={() => openRsvp(tap.index)}>
          ▶ Read from here
        </button>
      )}
      {mode === 'rsvp' && tok && (
        <div className="rsvp" data-testid="rsvp" onClick={() => player.current!.toggle()}>
          <div className="rsvp-word" data-testid="rsvp-word" data-index={ps.index}>
            <span className="l">{tok.t.slice(0, orp)}</span>
            <span className="o">{tok.t[orp]}</span>
            <span className="r">{tok.t.slice(orp + 1)}</span>
          </div>
          <div className="rsvp-bar" onClick={(e) => e.stopPropagation()}>
            <button data-testid="rsvp-back" onClick={() => player.current!.sentenceBack()}>⟲ Sentence</button>
            <button data-testid="rsvp-toggle" onClick={() => player.current!.toggle()}>{ps.playing ? 'Pause' : 'Play'}</button>
            <label>
              {ps.wpm} wpm
              <input type="range" min={100} max={1200} step={25} value={ps.wpm} onChange={(e) => player.current!.setWpm(+e.target.value)} />
            </label>
            <span>{ps.index + 1} / {tokens.length}</span>
            <button data-testid="rsvp-close" onClick={() => void closeRsvp()}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}
