import { useCallback, useState } from 'react';
import { importFile, ImportError } from '../../lib/import';
import { notifyLocalChange } from '../../lib/sync/account';
import { toast, useToasts } from '../../ui/toast';
import { useApp } from '../store';

export interface ImportJob {
  key: string;
  name: string;
  progress: number;
}

/** Imports files one by one with live progress (skeleton cards + a progress toast) and friendly errors. */
export function useImporter() {
  const refreshDocs = useApp((s) => s.refreshDocs);
  const [jobs, setJobs] = useState<ImportJob[]>([]);

  const run = useCallback(
    async (files: File[]) => {
      if (!files.length) return;
      const queued = files.map((f, i) => ({ key: `${Date.now()}-${i}-${f.name}`, name: f.name, progress: 0 }));
      setJobs((j) => [...j, ...queued]);
      let ok = 0;
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const job = queued[i];
        const tid = toast({ id: `import-${job.key}`, kind: 'progress', title: `Importing ${f.name}`, progress: 0, testId: 'import-status' });
        try {
          const doc = await importFile(f, (p) => {
            setJobs((js) => js.map((j) => (j.key === job.key ? { ...j, progress: p } : j)));
            useToasts.getState().update(tid, { progress: p });
          });
          notifyLocalChange('doc', doc.id);
          ok++;
          useToasts.getState().dismiss(tid);
          await refreshDocs();
        } catch (e) {
          useToasts.getState().dismiss(tid);
          const msg = e instanceof ImportError ? e.message : `Something went wrong importing “${f.name}”.`;
          if (!(e instanceof ImportError)) console.error(e);
          toast({ kind: 'error', title: 'Couldn’t import', body: msg, testId: 'import-error' });
        } finally {
          setJobs((js) => js.filter((j) => j.key !== job.key));
        }
      }
      if (ok) toast({ kind: 'success', title: ok === 1 ? 'Added to your library' : `${ok} documents added` });
    },
    [refreshDocs],
  );

  return { jobs, importFiles: run };
}
