import { create } from 'zustand';
import { local } from '../lib/storage/local';
import { DEFAULT_SETTINGS, type DocMeta, type Settings } from '../lib/types';

export type Route = { name: 'library' } | { name: 'reader'; id: string; rsvp?: boolean };

function parseHash(): Route {
  const m = location.hash.match(/^#\/read\/([^/?]+)(\?rsvp)?/);
  return m ? { name: 'reader', id: decodeURIComponent(m[1]), rsvp: !!m[2] } : { name: 'library' };
}

interface AppState {
  route: Route;
  docs: DocMeta[];
  settings: Settings;
  navigate(r: Route): void;
  refreshDocs(): Promise<void>;
  updateSettings(patch: Partial<Settings>): void;
}

export const useApp = create<AppState>((set, get) => ({
  route: parseHash(),
  docs: [],
  settings: DEFAULT_SETTINGS,
  navigate(r) {
    const hash = r.name === 'reader' ? `#/read/${encodeURIComponent(r.id)}${r.rsvp ? '?rsvp' : ''}` : '#/';
    if (location.hash !== hash) history.pushState(null, '', hash);
    set({ route: r });
  },
  async refreshDocs() {
    const docs = await local.listDocs();
    docs.sort((a, b) => (b.lastOpenedAt ?? b.addedAt) - (a.lastOpenedAt ?? a.addedAt));
    set({ docs });
  },
  updateSettings(patch) {
    const settings = { ...get().settings, ...patch };
    set({ settings });
    void local.putSettings(settings);
  },
}));

window.addEventListener('popstate', () => useApp.setState({ route: parseHash() }));
void local.getSettings().then((settings) => useApp.setState({ settings }));
