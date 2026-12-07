import { useEffect, useState } from 'react';
import { extract } from '../../lib/import';
import { local, type StoredExtract } from '../../lib/storage/local';
import { ensureFile } from '../../lib/sync/account';
import { EXTRACT_VERSION, type DocMeta } from '../../lib/types';

export interface LoadedDoc {
  meta: DocMeta;
  data: ArrayBuffer;
  extract: StoredExtract;
}

/** Load a document's bytes + token stream, re-extracting when the cache is stale or missing. */
export function useDocument(id: string) {
  const [doc, setDoc] = useState<LoadedDoc | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setDoc(null);
    setError(null);
    (async () => {
      const meta = await local.getDoc(id);
      const blob = (await local.getFile(id)) ?? (await ensureFile(id));
      if (!meta || !blob) throw new Error('This document is no longer in your library.');
      const data = await blob.arrayBuffer();
      let x = await local.getExtract(id);
      if (!x || x.version !== EXTRACT_VERSION) {
        setProgress(0);
        const r = await extract(meta.format, data, (p) => !cancelled && setProgress(p));
        x = { id, version: EXTRACT_VERSION, tokens: r.tokens, toc: r.toc };
        await local.putExtract(x);
        setProgress(null);
      }
      meta.lastOpenedAt = Date.now();
      await local.putDoc(meta);
      if (!cancelled) setDoc({ meta, data, extract: x });
    })().catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
    };
  }, [id]);

  return { doc, error, progress };
}
