import { useEffect, useMemo, useRef, useState } from 'react';
import { pickerAccept } from '../../lib/platform';
import { docProgress } from '../../lib/stats';
import type { DocMeta } from '../../lib/types';
import { Background } from '../../ui/Background';
import { Segmented } from '../../ui/controls';
import { Icon } from '../../ui/Icon';
import { LogoMark } from '../../ui/LogoMark';
import { Wordmark } from '../../ui/brand';
import { haptic, useEffectsEnabled } from '../../ui/motion';
import { toast } from '../../ui/toast';
import { useApp } from '../store';
import { DocCard, DocCardSkeleton } from './DocCard';
import { DeleteDialog, DetailsSheet, DocMenu } from './DocMenus';
import { HeroCard } from './HeroCard';
import { StatsStrip } from './StatsStrip';
import { useImporter } from './useImporter';

type Sort = 'recent' | 'title' | 'progress';

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Late-night reading' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export function Library() {
  const { docs, docsLoaded, refreshDocs, refreshSessions, navigate, settings, openSettings, deleteDoc } = useApp();
  const fx = useEffectsEnabled();
  const input = useRef<HTMLInputElement>(null);
  const { jobs, importFiles } = useImporter();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('recent');
  const [dragging, setDragging] = useState(false);
  const [menu, setMenu] = useState<{ doc: DocMeta; x: number; y: number } | null>(null);
  const [details, setDetails] = useState<DocMeta | null>(null);
  const [confirm, setConfirm] = useState<DocMeta | null>(null);

  useEffect(() => {
    void refreshDocs();
    void refreshSessions();
  }, [refreshDocs, refreshSessions]);

  // Drag & drop anywhere on the library.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files');
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth++;
      setDragging(true);
    };
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) setDragging(false);
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      void importFiles(Array.from(e.dataTransfer!.files));
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [importFiles]);

  const hero = useMemo(() => {
    const opened = docs.filter((d) => d.lastOpenedAt && docProgress(d) < 1);
    return opened[0] ?? docs.find((d) => docProgress(d) < 1) ?? docs[0];
  }, [docs]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? docs.filter((d) => `${d.title} ${d.author ?? ''} ${d.fileName}`.toLowerCase().includes(q)) : [...docs];
    if (sort === 'title') list.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
    else if (sort === 'progress') list.sort((a, b) => docProgress(b) - docProgress(a));
    return list;
  }, [docs, query, sort]);

  const pick = () => {
    haptic();
    input.current?.click();
  };
  const empty = docsLoaded && docs.length === 0 && jobs.length === 0;

  return (
    <div className="screen library" data-testid="library">
      <Background theme={settings.theme} animated={fx} />
      <div className="grain-overlay" aria-hidden="true" />

      <div className="lib-scroll">
        <header className="lib-header">
          <div className="brand-lockup">
            <LogoMark size={44} />
            <Wordmark height={22} />
          </div>
          <div className="lib-actions">
            <button className="icon-btn glass" aria-label="Settings" data-testid="open-settings" onClick={() => openSettings(true)}>
              <Icon name="sliders" size={20} />
            </button>
            <button className="btn btn-primary import-btn" data-testid="import" onClick={pick}>
              <Icon name="plus" size={18} stroke={2.2} />
              <span>Import</span>
            </button>
          </div>
          <input
            ref={input}
            data-testid="file-input"
            type="file"
            accept={pickerAccept('.pdf,.epub,application/pdf,application/epub+zip')}
            multiple
            hidden
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = '';
              void importFiles(files);
            }}
          />
        </header>

        {empty ? (
          <EmptyState onImport={pick} />
        ) : (
          <>
            <p className="greeting rise">{greeting()}</p>
            <section className="lib-top">
              {hero ? <HeroCard key={hero.id} doc={hero} /> : <HeroSkeleton />}
              <StatsStrip />
            </section>

            <section className="shelf">
              <div className="shelf-head">
                <h2 className="display">
                  Library <span className="count">{docs.length}</span>
                </h2>
                <div className="shelf-tools">
                  <label className="field search glass">
                    <Icon name="search" size={18} />
                    <input
                      type="search"
                      placeholder="Search titles & authors"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      aria-label="Search library"
                      data-testid="search"
                    />
                  </label>
                  <Segmented<Sort>
                    label="Sort"
                    value={sort}
                    onChange={setSort}
                    testId="sort"
                    options={[
                      { value: 'recent', label: 'Recent' },
                      { value: 'title', label: 'Title' },
                      { value: 'progress', label: 'Progress' },
                    ]}
                  />
                </div>
              </div>

              <div className="grid">
                {!docsLoaded && Array.from({ length: 4 }, (_, i) => <DocCardSkeleton key={i} />)}
                {jobs.map((j) => (
                  <DocCardSkeleton key={j.key} label={j.name} progress={j.progress} />
                ))}
                {shown.map((d, i) => (
                  <DocCard
                    key={d.id}
                    doc={d}
                    style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}
                    onOpen={() => navigate({ name: 'reader', id: d.id })}
                    onMenu={(x, y) => setMenu({ doc: d, x, y })}
                  />
                ))}
              </div>
              {docsLoaded && docs.length > 0 && shown.length === 0 && (
                <p className="no-results muted">
                  Nothing matches “{query}”. <button onClick={() => setQuery('')}>Clear search</button>
                </p>
              )}
            </section>
          </>
        )}
      </div>

      {dragging && (
        <div className="drop-overlay" data-testid="drop-overlay">
          <div className="drop-card glass glass-strong">
            <span className="drop-icon">
              <Icon name="upload" size={34} />
            </span>
            <h2 className="display">Drop to import</h2>
            <p className="muted">PDF or EPUB · we’ll keep your place automatically</p>
          </div>
        </div>
      )}

      {menu && (
        <DocMenu
          doc={menu.doc}
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          onDetails={() => {
            setDetails(menu.doc);
            setMenu(null);
          }}
          onDelete={() => {
            setConfirm(menu.doc);
            setMenu(null);
          }}
        />
      )}
      <DetailsSheet doc={details} onClose={() => setDetails(null)} />
      <DeleteDialog
        doc={confirm}
        onCancel={() => setConfirm(null)}
        onConfirm={async () => {
          const d = confirm!;
          setConfirm(null);
          await deleteDoc(d.id);
          toast({ kind: 'info', title: 'Deleted', body: d.title });
        }}
      />
    </div>
  );
}

function HeroSkeleton() {
  return (
    <div className="hero glass hero-skel" aria-busy="true">
      <div className="hero-cover skel" />
      <div className="hero-body">
        <span className="skel skel-line short" />
        <span className="skel skel-line tall" />
        <span className="skel skel-line" />
      </div>
    </div>
  );
}

function EmptyState({ onImport }: { onImport(): void }) {
  return (
    <section className="empty rise" data-testid="empty">
      <div className="empty-mark">
        <LogoMark size={168} />
      </div>
      <h1 className="display empty-title">
        Read faster.
        <br />
        <em>Remember more.</em>
      </h1>
      <p className="empty-copy muted">Import a PDF or EPUB and Flux streams it one word at a time — your eyes stay still, the words come to you.</p>
      <button className="btn btn-primary btn-lg" onClick={onImport} data-testid="empty-import">
        <Icon name="plus" size={20} stroke={2.2} /> Import your first book
      </button>
      <p className="empty-hint muted">or drop files anywhere</p>
      <ul className="empty-features">
        <li className="glass">
          <Icon name="bolt" size={18} /> RSVP with smart pacing
        </li>
        <li className="glass">
          <Icon name="book" size={18} /> Tap any word to start there
        </li>
        <li className="glass">
          <Icon name="device" size={18} /> Stays on your device
        </li>
      </ul>
    </section>
  );
}
