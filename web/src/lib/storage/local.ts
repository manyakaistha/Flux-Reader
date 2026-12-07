import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { DEFAULT_SETTINGS, type DocMeta, type Position, type ReadingSession, type Settings, type TocEntry, type Token } from '../types';

export interface StoredExtract {
  id: string;
  version: number;
  tokens: Token[];
  toc: TocEntry[];
}

interface FluxDB extends DBSchema {
  docs: { key: string; value: DocMeta };
  files: { key: string; value: { id: string; blob: Blob } };
  extracts: { key: string; value: StoredExtract };
  sessions: { key: string; value: ReadingSession; indexes: { byDoc: string; byStart: number } };
  kv: { key: string; value: { key: string; value: unknown } };
}

let dbp: Promise<IDBPDatabase<FluxDB>> | null = null;

export function db() {
  dbp ??= openDB<FluxDB>('flux-reader', 1, {
    upgrade(d) {
      d.createObjectStore('docs', { keyPath: 'id' });
      d.createObjectStore('files', { keyPath: 'id' });
      d.createObjectStore('extracts', { keyPath: 'id' });
      const s = d.createObjectStore('sessions', { keyPath: 'id' });
      s.createIndex('byDoc', 'docId');
      s.createIndex('byStart', 'startedAt');
      d.createObjectStore('kv', { keyPath: 'key' });
    },
  });
  return dbp;
}

/** Sync layer hook: installed by lib/sync/account.ts (kept here so storage never imports sync). */
export const syncHooks: { onChange: (kind: 'doc' | 'position' | 'session' | 'settings' | 'delete', docId?: string) => void } = {
  onChange: () => {},
};
/** Pass `{ silent: true }` for writes that come *from* the server so they aren't echoed back. */
export interface WriteOpts {
  silent?: boolean;
}

/** Local (on-device) persistence. The account sync layer mirrors these calls to the server. */
export const local = {
  async listDocs(): Promise<DocMeta[]> {
    return (await db()).getAll('docs');
  },
  async getDoc(id: string) {
    return (await db()).get('docs', id);
  },
  async putDoc(doc: DocMeta, o?: WriteOpts) {
    await (await db()).put('docs', doc);
    if (!o?.silent) syncHooks.onChange('doc', doc.id);
  },
  async hasFile(id: string) {
    return (await (await db()).getKey('files', id)) !== undefined;
  },
  async getFile(id: string): Promise<Blob | undefined> {
    return (await (await db()).get('files', id))?.blob;
  },
  async putFile(id: string, blob: Blob) {
    await (await db()).put('files', { id, blob });
  },
  async getExtract(id: string) {
    return (await db()).get('extracts', id);
  },
  async putExtract(x: StoredExtract) {
    await (await db()).put('extracts', x);
  },
  async setPosition(id: string, pos: Position, o?: WriteOpts) {
    const d = await db();
    const tx = d.transaction('docs', 'readwrite');
    const doc = await tx.store.get(id);
    if (doc) {
      doc.position = pos;
      await tx.store.put(doc);
    }
    await tx.done;
    if (doc && !o?.silent) syncHooks.onChange('position', id);
    return doc;
  },
  async deleteDoc(id: string, o?: WriteOpts) {
    const d = await db();
    const tx = d.transaction(['docs', 'files', 'extracts', 'sessions'], 'readwrite');
    await tx.objectStore('docs').delete(id);
    await tx.objectStore('files').delete(id);
    await tx.objectStore('extracts').delete(id);
    const sessions = tx.objectStore('sessions');
    for (const key of await sessions.index('byDoc').getAllKeys(id)) await sessions.delete(key);
    await tx.done;
    if (!o?.silent) syncHooks.onChange('delete', id);
  },
  async addSession(s: ReadingSession, o?: WriteOpts) {
    await (await db()).put('sessions', s);
    if (!o?.silent) syncHooks.onChange('session', s.docId);
  },
  async listSessions(sinceMs = 0): Promise<ReadingSession[]> {
    return (await db()).getAllFromIndex('sessions', 'byStart', IDBKeyRange.lowerBound(sinceMs));
  },
  async getSettings(): Promise<Settings> {
    const row = await (await db()).get('kv', 'settings');
    return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<Settings>) ?? {}) };
  },
  /** Non-silent writes stamp `settingsUpdatedAt` (kv) so settings can be merged last-write-wins across devices. */
  async putSettings(s: Settings, o?: WriteOpts & { updatedAt?: number }) {
    const d = await db();
    const tx = d.transaction('kv', 'readwrite');
    await tx.store.put({ key: 'settings', value: s });
    await tx.store.put({ key: 'settingsUpdatedAt', value: o?.updatedAt ?? Date.now() });
    await tx.done;
    if (!o?.silent) syncHooks.onChange('settings');
  },
  async getSettingsUpdatedAt(): Promise<number> {
    return ((await (await db()).get('kv', 'settingsUpdatedAt'))?.value as number | undefined) ?? 0;
  },
  async getKv<T>(key: string): Promise<T | undefined> {
    return (await (await db()).get('kv', key))?.value as T | undefined;
  },
  async putKv(key: string, value: unknown) {
    await (await db()).put('kv', { key, value });
  },
  /** Wipe the library (docs, files, extracts, sessions, settings) — used when a different account signs in on this device. */
  async clearLibrary() {
    const d = await db();
    const tx = d.transaction(['docs', 'files', 'extracts', 'sessions', 'kv'], 'readwrite');
    await Promise.all([
      tx.objectStore('docs').clear(),
      tx.objectStore('files').clear(),
      tx.objectStore('extracts').clear(),
      tx.objectStore('sessions').clear(),
      tx.objectStore('kv').delete('settings'),
      tx.objectStore('kv').delete('settingsUpdatedAt'),
    ]);
    await tx.done;
  },
};
