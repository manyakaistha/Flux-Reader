// Account + cloud-library client for the Flux server (/api). The UI codes against this module only.
//
// Model: IndexedDB stays the source of truth on this device (local-first). When signed in, a sync engine
// mirrors it to the account: docs (meta + file), reading positions (last-write-wins by updatedAt), sessions
// (union by id), settings (last-write-wins) and deletes (server tombstones). Everything is offline-tolerant:
// failed requests flip the status to `offline` and the next trigger (timer / `online` / local change) retries.

import { local, syncHooks } from '../storage/local';
import { DEFAULT_SETTINGS, type DocMeta, type Position, type ReadingSession } from '../types';

export interface Account {
  id: string;
  email: string;
  name?: string;
}

export type SyncStatus =
  | { state: 'local' } // not signed in: library lives on this device only
  | { state: 'idle'; lastSyncedAt?: number }
  | { state: 'syncing' }
  | { state: 'offline' }
  | { state: 'error'; message: string };

type Listener = () => void;
const listeners = new Set<Listener>();
let current: { account: Account | null; status: SyncStatus } = { account: null, status: { state: 'local' } };

export const accountStore = {
  subscribe(fn: Listener) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  getSnapshot() {
    return current;
  },
};

export function _setAccountState(next: typeof current) {
  current = next;
  listeners.forEach((l) => l());
}

const setStatus = (status: SyncStatus) => _setAccountState({ account: current.account, status });

/**
 * Fired on `window` after a sync pulled something into IndexedDB. The UI should refresh its library list (and
 * settings) when it fires: `window.addEventListener('flux:synced', e => ...)`, detail = {docs, settings, sessions}.
 */
export const SYNCED_EVENT = 'flux:synced';
function emitSynced(detail: { docs?: boolean; settings?: boolean; sessions?: boolean }) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(SYNCED_EVENT, { detail }));
}

// ---- availability ------------------------------------------------------------------------------

const hasMarker = typeof document !== 'undefined' && !!document.querySelector('meta[name="flux-server"]');
let available = hasMarker || (import.meta.env.VITE_FLUX_API as string | undefined) === '1';
let probe: Promise<void> | null = null;

/** Dev (vite proxy) or unknown hosting: ask the server once whether it is a Flux server. */
function probeServer(): Promise<void> {
  probe ??= (async () => {
    if (available || typeof fetch === 'undefined') return;
    try {
      const res = await fetch('/api/health', { signal: AbortSignal.timeout(4000), headers: { Accept: 'application/json' } });
      const body = res.ok && (res.headers.get('content-type') ?? '').includes('json') ? await res.json() : null;
      if (body?.ok === true && body?.service === 'flux') {
        available = true;
        _setAccountState({ ...current }); // wake subscribers: accountsAvailable() flipped
      }
    } catch {
      /* not a Flux host */
    }
  })();
  return probe;
}

/** True when this build can reach an account server (web build served by the server, or a configured API base). */
export function accountsAvailable(): boolean {
  return available;
}

// ---- http --------------------------------------------------------------------------------------

class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
class NetworkError extends Error {}

async function api(method: string, path: string, body?: unknown, opts: { timeoutMs?: number } = {}): Promise<Response> {
  const headers: Record<string, string> = { 'X-Flux': '1' };
  let payload: BodyInit | undefined;
  if (body instanceof Blob) {
    payload = body;
    headers['Content-Type'] = 'application/octet-stream';
  } else if (body !== undefined) {
    payload = JSON.stringify(body);
    headers['Content-Type'] = 'application/json';
  }
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: payload,
      credentials: 'same-origin',
      signal: opts.timeoutMs ? AbortSignal.timeout(opts.timeoutMs) : undefined,
    });
  } catch {
    throw new NetworkError('network');
  }
  if (!res.ok) {
    let code = 'error';
    let message = `Request failed (${res.status})`;
    try {
      const j = await res.json();
      code = j.error ?? code;
      message = j.message ?? message;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, code, message);
  }
  return res;
}
const getJson = async <T>(path: string): Promise<T> => (await api('GET', path, undefined, { timeoutMs: 30_000 })).json();

// ---- persisted sync state ----------------------------------------------------------------------

interface SyncState {
  /** Account this device's library was last bound to. A different account signing in wipes local data first. */
  accountId?: string;
  /** Local deletes not yet confirmed by the server. */
  pendingDeletes: string[];
  /** startedAt of the newest session pushed. */
  sessionWatermark: number;
}
const loadState = async (): Promise<SyncState> => ({
  pendingDeletes: [],
  sessionWatermark: 0,
  ...(await local.getKv<Partial<SyncState>>('syncState')),
});
const saveState = (s: SyncState) => local.putKv('syncState', s);

const ACCOUNT_CACHE = 'flux.account';
const cacheAccount = (a: Account | null) => {
  try {
    if (a) localStorage.setItem(ACCOUNT_CACHE, JSON.stringify(a));
    else localStorage.removeItem(ACCOUNT_CACHE);
  } catch {
    /* storage unavailable */
  }
};
const cachedAccount = (): Account | null => {
  try {
    return JSON.parse(localStorage.getItem(ACCOUNT_CACHE) ?? 'null');
  } catch {
    return null;
  }
};

// ---- account lifecycle -------------------------------------------------------------------------

let restoring: Promise<Account | null> | null = null;

function adopt(account: Account) {
  cacheAccount(account);
  _setAccountState({ account, status: { state: 'syncing' } });
  startTriggers();
}

/** Bind this device's library to the account (wipe it first if it belonged to somebody else). */
async function bindLibrary(account: Account) {
  const st = await loadState();
  if (st.accountId && st.accountId !== account.id) {
    await local.clearLibrary();
    await saveState({ accountId: account.id, pendingDeletes: [], sessionWatermark: 0 });
    emitSynced({ docs: true, settings: true, sessions: true });
  } else if (st.accountId !== account.id) {
    await saveState({ ...st, accountId: account.id });
  }
}

function dropAccount() {
  stopTriggers();
  cacheAccount(null);
  _setAccountState({ account: null, status: { state: 'local' } });
}

/** Restore a session on startup (cookie). Resolves to the account or null. */
export function restoreSession(): Promise<Account | null> {
  restoring ??= (async () => {
    try {
      await probeServer();
      if (!available) return null;
      try {
        const body = await (await api('GET', '/api/auth/me', undefined, { timeoutMs: 8000 })).json();
        const account = body.account as Account;
        await bindLibrary(account);
        adopt(account);
        void syncNow();
        return account;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          dropAccount();
          return null;
        }
        // Offline / server down: stay signed-in-looking from the cached account and retry later.
        const cached = cachedAccount();
        if (cached) {
          _setAccountState({ account: cached, status: { state: 'offline' } });
          startTriggers();
          return cached;
        }
        return null;
      }
    } finally {
      restoring = null;
    }
  })();
  return restoring;
}

async function authenticate(path: string, body: Record<string, unknown>): Promise<Account> {
  await probeServer();
  if (!available) throw new Error('Accounts are not available in this build.');
  let account: Account;
  try {
    account = (await (await api('POST', path, body, { timeoutMs: 20_000 })).json()).account;
  } catch (e) {
    if (e instanceof ApiError) throw new Error(e.message);
    throw new Error('Can’t reach the server. Check your connection and try again.');
  }
  await bindLibrary(account);
  adopt(account);
  void syncNow();
  return account;
}

export async function signUp(email: string, password: string, name?: string): Promise<Account> {
  return authenticate('/api/auth/signup', { email, password, ...(name ? { name } : {}) });
}

export async function signIn(email: string, password: string): Promise<Account> {
  return authenticate('/api/auth/login', { email, password });
}

/** Signs out of the server. Local data is kept; sync stops until the next sign-in. */
export async function signOut(): Promise<void> {
  try {
    await flushNow(); // best effort: don't lose the last position
  } catch {
    /* ignore */
  }
  try {
    await api('POST', '/api/auth/logout', {}, { timeoutMs: 8000 });
  } catch {
    /* offline: the cookie is cleared server-side on expiry */
  }
  dropAccount();
}

// ---- sync engine -------------------------------------------------------------------------------

type RemoteDoc = DocMeta & { hasFile: boolean };
const permanentUploadFailures = new Set<string>();

let lock: Promise<unknown> = Promise.resolve();
/** All server mirroring runs one-at-a-time so targeted flushes can't interleave with a full sync. */
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const p = lock.then(fn, fn);
  lock = p.catch(() => {});
  return p;
}

function handleSyncError(e: unknown) {
  if (e instanceof NetworkError) setStatus({ state: 'offline' });
  else if (e instanceof ApiError && e.status === 401) dropAccount();
  else setStatus({ state: 'error', message: e instanceof Error ? e.message : String(e) });
}

const stripRemote = ({ hasFile: _hasFile, ...meta }: RemoteDoc): DocMeta => meta;

async function pushMeta(d: DocMeta): Promise<'ok' | 'gone'> {
  try {
    await api('PUT', `/api/docs/${encodeURIComponent(d.id)}`, d, { timeoutMs: 30_000 });
    return 'ok';
  } catch (e) {
    if (e instanceof ApiError && e.status === 410) return 'gone';
    throw e;
  }
}

async function pushFile(id: string) {
  if (permanentUploadFailures.has(id)) return;
  const blob = await local.getFile(id);
  if (!blob) return;
  try {
    await api('PUT', `/api/docs/${encodeURIComponent(id)}/file`, blob);
  } catch (e) {
    if (e instanceof ApiError && [404, 410, 413, 415].includes(e.status)) {
      if (e.status !== 404) permanentUploadFailures.add(id);
      if (e.status === 413 || e.status === 415) throw new SoftError(e.message);
      return;
    }
    throw e;
  }
}
/** A problem with one item (e.g. file rejected as too big) that shouldn't abort the whole sync. */
class SoftError extends Error {}

async function flushDeletes(st: SyncState) {
  for (const id of [...st.pendingDeletes]) {
    try {
      await api('DELETE', `/api/docs/${encodeURIComponent(id)}`, undefined, { timeoutMs: 30_000 });
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 404)) throw e;
    }
    st.pendingDeletes = st.pendingDeletes.filter((x) => x !== id);
    await saveState(st);
  }
}

const normalizeSession = (s: ReadingSession): ReadingSession => ({
  ...s,
  startedAt: Math.round(s.startedAt),
  endedAt: Math.round(s.endedAt),
  words: Math.round(s.words),
});

async function pushSessionsSince(st: SyncState, since: number) {
  const mine = await local.listSessions(since);
  for (let i = 0; i < mine.length; i += 500) {
    await api('POST', '/api/sessions', { sessions: mine.slice(i, i + 500).map(normalizeSession) }, { timeoutMs: 30_000 });
  }
  if (mine.length) {
    st.sessionWatermark = mine.reduce((m, s) => Math.max(m, s.startedAt), st.sessionWatermark);
    await saveState(st);
  }
}

async function fullSync() {
  const account = current.account;
  if (!account) return;
  setStatus({ state: 'syncing' });
  const changed = { docs: false, settings: false, sessions: false };
  let soft: string | null = null;
  try {
    const st = await loadState();
    await flushDeletes(st);

    const remote = await getJson<{ docs: RemoteDoc[]; deleted: { id: string }[] }>('/api/docs');
    const rMap = new Map(remote.docs.map((d) => [d.id, d]));
    const tomb = new Set(remote.deleted.map((d) => d.id));

    // 1. server tombstones remove local copies; local-only docs are uploaded; shared docs merge.
    for (const d of await local.listDocs()) {
      if (tomb.has(d.id)) {
        await local.deleteDoc(d.id, { silent: true });
        changed.docs = true;
        continue;
      }
      const r = rMap.get(d.id);
      try {
        if (!r) {
          if ((await pushMeta(d)) === 'gone') {
            await local.deleteDoc(d.id, { silent: true });
            changed.docs = true;
            continue;
          }
          await pushFile(d.id);
          continue;
        }
        if (!r.hasFile && (await local.hasFile(d.id))) await pushFile(d.id);
        const lp = d.position;
        const rp = r.position;
        if (lp && (!rp || lp.updatedAt > rp.updatedAt)) {
          await api('PUT', `/api/docs/${encodeURIComponent(d.id)}/position`, lp, { timeoutMs: 30_000 });
        } else if (rp && (!lp || rp.updatedAt > lp.updatedAt)) {
          await local.setPosition(d.id, rp as Position, { silent: true });
          changed.docs = true;
        }
        if ((d.lastOpenedAt ?? 0) > (r.lastOpenedAt ?? 0)) await pushMeta({ ...d, position: undefined });
        else if ((r.lastOpenedAt ?? 0) > (d.lastOpenedAt ?? 0)) {
          const fresh = await local.getDoc(d.id);
          if (fresh) {
            await local.putDoc({ ...fresh, lastOpenedAt: r.lastOpenedAt }, { silent: true });
            changed.docs = true;
          }
        }
      } catch (e) {
        if (!(e instanceof SoftError)) throw e;
        soft = e.message;
      }
    }

    // 2. server-only docs are pulled (metadata only; the file is fetched on demand by ensureFile).
    const localIds = new Set((await local.listDocs()).map((d) => d.id));
    for (const r of remote.docs) {
      if (localIds.has(r.id) || st.pendingDeletes.includes(r.id)) continue;
      await local.putDoc(stripRemote(r), { silent: true });
      changed.docs = true;
    }

    // 3. sessions: union by id.
    const rs = (await getJson<{ sessions: ReadingSession[] }>('/api/sessions')).sessions;
    const rIds = new Set(rs.map((s) => s.id));
    const mine = await local.listSessions(0);
    const mineIds = new Set(mine.map((s) => s.id));
    const toPush = mine.filter((s) => !rIds.has(s.id));
    for (let i = 0; i < toPush.length; i += 500)
      await api('POST', '/api/sessions', { sessions: toPush.slice(i, i + 500).map(normalizeSession) }, { timeoutMs: 30_000 });
    for (const s of rs) {
      if (mineIds.has(s.id)) continue;
      await local.addSession(s, { silent: true });
      changed.sessions = true;
    }
    if (mine.length) st.sessionWatermark = mine.reduce((m, s) => Math.max(m, s.startedAt), st.sessionWatermark);
    await saveState(st);

    // 4. settings: last write wins.
    const rSet = await getJson<{ settings: Record<string, unknown> | null; updatedAt: number }>('/api/settings');
    const lu = await local.getSettingsUpdatedAt();
    if (rSet.settings && rSet.updatedAt > lu) {
      await local.putSettings({ ...DEFAULT_SETTINGS, ...rSet.settings }, { silent: true, updatedAt: rSet.updatedAt });
      changed.settings = true;
    } else if (lu > rSet.updatedAt) {
      await api('PUT', '/api/settings', { settings: await local.getSettings(), updatedAt: lu }, { timeoutMs: 30_000 });
    }

    if (current.account?.id === account.id) setStatus(soft ? { state: 'error', message: soft } : { state: 'idle', lastSyncedAt: Date.now() });
    if (changed.docs || changed.settings || changed.sessions) emitSynced(changed);
  } catch (e) {
    handleSyncError(e);
  }
}

let inflight: Promise<void> | null = null;
let rerun = false;

/** Two-way sync of documents, files, positions, sessions and settings. Safe to call often. */
export function syncNow(): Promise<void> {
  if (!current.account) return Promise.resolve();
  if (inflight) {
    rerun = true; // pick up anything written since the running pass started
    return inflight;
  }
  inflight = (async () => {
    do {
      rerun = false;
      await exclusive(fullSync);
    } while (rerun && current.account && current.status.state !== 'offline');
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

// ---- debounced pushes of local writes ----------------------------------------------------------

const dirty = { full: false, deletes: false, positions: new Set<string>(), sessions: false, settings: false };
let flushTimer: ReturnType<typeof setTimeout> | null = null;
const FLUSH_MS = 2000;

function schedule(delay = FLUSH_MS) {
  if (!current.account || flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flushNow().catch(() => {});
  }, delay);
}

async function flushNow() {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (!current.account) return;
  const work = { ...dirty, positions: [...dirty.positions] };
  dirty.full = dirty.deletes = dirty.sessions = dirty.settings = false;
  dirty.positions.clear();
  if (work.full) return syncNow();
  if (!work.positions.length && !work.sessions && !work.settings && !work.deletes) return;
  await exclusive(async () => {
    try {
      const st = await loadState();
      await flushDeletes(st);
      for (const id of work.positions) {
        const d = await local.getDoc(id);
        if (!d?.position) continue;
        try {
          const r = await (await api('PUT', `/api/docs/${encodeURIComponent(id)}/position`, d.position, { timeoutMs: 30_000 })).json();
          if (!r.applied) {
            await local.setPosition(id, r.position, { silent: true });
            emitSynced({ docs: true });
          }
        } catch (e) {
          if (e instanceof ApiError && (e.status === 404 || e.status === 410)) dirty.full = true; // not on server yet / deleted elsewhere
          else throw e;
        }
      }
      if (work.sessions) await pushSessionsSince(st, Math.max(0, st.sessionWatermark - 1));
      if (work.settings) {
        const updatedAt = await local.getSettingsUpdatedAt();
        await api('PUT', '/api/settings', { settings: await local.getSettings(), updatedAt }, { timeoutMs: 30_000 });
      }
      if (current.status.state === 'offline') setStatus({ state: 'idle', lastSyncedAt: Date.now() });
    } catch (e) {
      // Put the work back; the periodic/online full sync reconciles anyway.
      for (const id of work.positions) dirty.positions.add(id);
      dirty.sessions ||= work.sessions;
      dirty.settings ||= work.settings;
      dirty.deletes ||= work.deletes;
      handleSyncError(e);
    }
  });
  if (dirty.full) void syncNow();
}

/** Called after local writes so the sync layer can push them (debounced). */
export function notifyLocalChange(kind: 'doc' | 'position' | 'session' | 'settings' | 'delete', docId?: string): void {
  void (async () => {
    if (kind === 'delete' && docId) {
      const st = await loadState();
      if (!st.accountId) return; // never bound to an account: nothing to tombstone
      if (!st.pendingDeletes.includes(docId)) st.pendingDeletes.push(docId);
      await saveState(st);
      dirty.positions.delete(docId);
      dirty.deletes = true;
    }
    if (!current.account) return;
    if (kind === 'doc') dirty.full = true;
    else if (kind === 'position' && docId) dirty.positions.add(docId);
    else if (kind === 'session') dirty.sessions = true;
    else if (kind === 'settings') dirty.settings = true;
    schedule();
  })();
}
syncHooks.onChange = notifyLocalChange;

// ---- triggers: periodic, online, tab visibility ------------------------------------------------

let triggersOn = false;
let timer: ReturnType<typeof setInterval> | null = null;
const onOnline = () => void syncNow();
const onVisibility = () => {
  if (document.visibilityState === 'hidden') void flushNow().catch(() => {});
  else {
    const last = current.status.state === 'idle' ? (current.status.lastSyncedAt ?? 0) : 0;
    if (Date.now() - last > 15_000) void syncNow();
  }
};
function startTriggers() {
  if (triggersOn || typeof window === 'undefined') return;
  triggersOn = true;
  window.addEventListener('online', onOnline);
  document.addEventListener('visibilitychange', onVisibility);
  timer = setInterval(() => {
    if (document.visibilityState === 'visible') void syncNow();
  }, 60_000);
}
function stopTriggers() {
  if (!triggersOn) return;
  triggersOn = false;
  window.removeEventListener('online', onOnline);
  document.removeEventListener('visibilitychange', onVisibility);
  if (timer) clearInterval(timer);
  timer = null;
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = null;
  dirty.full = dirty.deletes = dirty.sessions = dirty.settings = false;
  dirty.positions.clear();
}

// ---- files -------------------------------------------------------------------------------------

const downloads = new Map<string, Promise<Blob | undefined>>();

/** Get a document's file, downloading it from the account if it isn't on this device yet. */
export function ensureFile(docId: string): Promise<Blob | undefined> {
  const existing = downloads.get(docId);
  if (existing) return existing;
  const p = (async () => {
    const have = await local.getFile(docId);
    if (have || !current.account) return have;
    try {
      const res = await api('GET', `/api/docs/${encodeURIComponent(docId)}/file`);
      const blob = await res.blob();
      await local.putFile(docId, blob);
      return blob;
    } catch (e) {
      if (e instanceof NetworkError) setStatus({ state: 'offline' });
      else if (e instanceof ApiError && e.status === 401) dropAccount();
      return undefined;
    }
  })().finally(() => downloads.delete(docId));
  downloads.set(docId, p);
  return p;
}

// ---- bootstrap ---------------------------------------------------------------------------------

if (typeof window !== 'undefined') {
  // Debug/e2e handle (same surface the UI uses; nothing privileged).
  (window as unknown as { __fluxAccount?: unknown }).__fluxAccount = { accountStore, signUp, signIn, signOut, syncNow, restoreSession, ensureFile, local };
  void restoreSession();
}
