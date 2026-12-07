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

/** Local (on-device) persistence. The account sync layer mirrors these calls to the server. */
export const local = {
  async listDocs(): Promise<DocMeta[]> {
    return (await db()).getAll('docs');
  },
  async getDoc(id: string) {
    return (await db()).get('docs', id);
  },
  async putDoc(doc: DocMeta) {
    await (await db()).put('docs', doc);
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
  async setPosition(id: string, pos: Position) {
    const d = await db();
    const tx = d.transaction('docs', 'readwrite');
    const doc = await tx.store.get(id);
    if (doc) {
      doc.position = pos;
      await tx.store.put(doc);
    }
    await tx.done;
    return doc;
  },
  async deleteDoc(id: string) {
    const d = await db();
    const tx = d.transaction(['docs', 'files', 'extracts', 'sessions'], 'readwrite');
    await tx.objectStore('docs').delete(id);
    await tx.objectStore('files').delete(id);
    await tx.objectStore('extracts').delete(id);
    const sessions = tx.objectStore('sessions');
    for (const key of await sessions.index('byDoc').getAllKeys(id)) await sessions.delete(key);
    await tx.done;
  },
  async addSession(s: ReadingSession) {
    await (await db()).put('sessions', s);
  },
  async listSessions(sinceMs = 0): Promise<ReadingSession[]> {
    return (await db()).getAllFromIndex('sessions', 'byStart', IDBKeyRange.lowerBound(sinceMs));
  },
  async getSettings(): Promise<Settings> {
    const row = await (await db()).get('kv', 'settings');
    return { ...DEFAULT_SETTINGS, ...((row?.value as Partial<Settings>) ?? {}) };
  },
  async putSettings(s: Settings) {
    await (await db()).put('kv', { key: 'settings', value: s });
  },
};
