// Account + cloud-library contract. The UI codes against this module only.
// This file ships as a local-only stub; the server workstream replaces the implementation
// (keeping every exported name and signature) with a real client for /api.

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

/** True when this build can reach an account server (web build served by the server, or a configured API base). */
export function accountsAvailable(): boolean {
  return false;
}

/** Restore a session on startup (cookie). Resolves to the account or null. */
export async function restoreSession(): Promise<Account | null> {
  return null;
}

export async function signUp(_email: string, _password: string, _name?: string): Promise<Account> {
  throw new Error('Accounts are not available in this build.');
}

export async function signIn(_email: string, _password: string): Promise<Account> {
  throw new Error('Accounts are not available in this build.');
}

export async function signOut(): Promise<void> {}

/** Two-way sync of documents, files, positions, sessions and settings. Safe to call often. */
export async function syncNow(): Promise<void> {}

/** Called after local writes so the sync layer can push them (debounced). */
export function notifyLocalChange(_kind: 'doc' | 'position' | 'session' | 'settings' | 'delete', _docId?: string): void {}

/** Get a document's file, downloading it from the account if it isn't on this device yet. */
export async function ensureFile(_docId: string): Promise<Blob | undefined> {
  return undefined;
}
