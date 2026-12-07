import { useEffect, useRef, useState } from 'react';
import { importFile, ImportError } from '../lib/import';
import { useApp } from './store';

export function Library() {
  const { docs, refreshDocs, navigate } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void refreshDocs();
  }, [refreshDocs]);

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    for (const f of Array.from(files)) {
      try {
        setBusy(`Importing ${f.name}… 0%`);
        await importFile(f, (p) => setBusy(`Importing ${f.name}… ${Math.round(p * 100)}%`));
      } catch (e) {
        setError(e instanceof ImportError ? e.message : `Import failed: ${String(e)}`);
      }
    }
    setBusy(null);
    if (input.current) input.current.value = '';
    await refreshDocs();
  };

  return (
    <main className="library">
      <header className="lib-head">
        <h1>Flux</h1>
        <button data-testid="import" onClick={() => input.current?.click()}>Import PDF or EPUB</button>
        <input ref={input} data-testid="file-input" type="file" multiple hidden onChange={(e) => void onFiles(e.target.files)} />
      </header>
      {busy && <p data-testid="import-status">{busy}</p>}
      {error && <p role="alert" data-testid="import-error">{error}</p>}
      <ul className="lib-list">
        {docs.map((d) => (
          <li key={d.id}>
            <button data-testid="doc" onClick={() => navigate({ name: 'reader', id: d.id })}>
              {d.cover && <img src={d.cover} alt="" width={48} />}
              <span>{d.title}</span>
              <small>{d.format.toUpperCase()} · {Math.round(((d.position?.tokenIndex ?? 0) / Math.max(1, d.position?.total ?? 1)) * 100)}%</small>
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
