import { create } from 'zustand';
import { local } from '../lib/storage/local';
import { notifyLocalChange } from '../lib/sync/account';
import { DEFAULT_SETTINGS, type DocMeta, type ReadingSession, type Settings } from '../lib/types';

export type Route = { name: 'library' } | { name: 'reader'; id: string; rsvp?: boolean };

function parseHash(): Route {
  const m = location.hash.match(/^#\/read\/([^/?]+)(\?rsvp)?/);
  return m ? { name: 'reader', id: decodeURIComponent(m[1]), rsvp: !!m[2] } : { name: 'library' };
}

interface AppState {
  route: Route;
  docs: DocMeta[];
  docsLoaded: boolean;
  sessions: ReadingSession[];
  settings: Settings;
  settingsOpen: boolean;
  navigate(r: Route): void;
  refreshDocs(): Promise<void>;
  refreshSessions(): Promise<void>;
  deleteDoc(id: string): Promise<void>;
  updateSettings(patch: Partial<Settings>): void;
  openSettings(open: boolean): void;
}

const STATS_WINDOW_MS = 120 * 86_400_000;

export const useApp = create<AppState>((set, get) => ({
  route: parseHash(),
  docs: [],
  docsLoaded: false,
  sessions: [],
  settings: DEFAULT_SETTINGS,
  settingsOpen: false,
  navigate(r) {
    const hash = r.name === 'reader' ? `#/read/${encodeURIComponent(r.id)}${r.rsvp ? '?rsvp' : ''}` : '#/';
    if (location.hash !== hash) history.pushState(null, '', hash);
    set({ route: r, settingsOpen: false });
  },
  async refreshDocs() {
    const docs = await local.listDocs();
    docs.sort((a, b) => (b.lastOpenedAt ?? b.addedAt) - (a.lastOpenedAt ?? a.addedAt));
    set({ docs, docsLoaded: true });
  },
  async refreshSessions() {
    set({ sessions: await local.listSessions(Date.now() - STATS_WINDOW_MS) });
  },
  async deleteDoc(id) {
    await local.deleteDoc(id);
    notifyLocalChange('delete', id);
    await Promise.all([get().refreshDocs(), get().refreshSessions()]);
  },
  updateSettings(patch) {
    const settings = { ...get().settings, ...patch };
    set({ settings });
    void local.putSettings(settings).then(() => notifyLocalChange('settings'));
  },
  openSettings(open) {
    set({ settingsOpen: open });
  },
}));

window.addEventListener('popstate', () => useApp.setState({ route: parseHash() }));
void local.getSettings().then((settings) => useApp.setState({ settings }));
