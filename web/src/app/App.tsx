import { useEffect, useLayoutEffect } from 'react';
import { onBackButton } from '../lib/platform';
import { local } from '../lib/storage/local';
import { restoreSession, SYNCED_EVENT } from '../lib/sync/account';
import { useEffectsEnabled } from '../ui/motion';
import { Toaster } from '../ui/toast';
import { Library } from './library/Library';
import { Reader } from './reader/Reader';
import { SettingsSheet } from './settings/SettingsSheet';
import { useApp } from './store';

const THEME_COLOR = { midnight: '#0b0d14', sepia: '#efe3cf', paper: '#f3f1ec' } as const;

export function App() {
  const route = useApp((s) => s.route);
  const theme = useApp((s) => s.settings.theme);
  const fx = useEffectsEnabled();

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.classList.toggle('fx', fx);
    root.classList.toggle('no-fx', !fx);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
  }, [theme, fx]);

  useEffect(() => {
    restoreSession().catch(() => undefined);
    // Pull from the account landed new docs / sessions / settings: refresh what the UI shows.
    const onSynced = (e: Event) => {
      const d = (e as CustomEvent<{ docs?: boolean; settings?: boolean; sessions?: boolean }>).detail ?? {};
      const app = useApp.getState();
      if (d.docs) void app.refreshDocs();
      if (d.sessions) void app.refreshSessions();
      if (d.settings) void local.getSettings().then((settings) => useApp.setState({ settings }));
    };
    window.addEventListener(SYNCED_EVENT, onSynced);
    const offBack = onBackButton(() => {
      const app = useApp.getState();
      if (!app.settingsOpen) return false;
      app.openSettings(false);
      return true;
    });
    return () => {
      window.removeEventListener(SYNCED_EVENT, onSynced);
      offBack();
    };
  }, []);

  return (
    <>
      {route.name === 'reader' ? <Reader key={route.id} id={route.id} startRsvp={route.rsvp} /> : <Library />}
      <SettingsSheet />
      <Toaster />
    </>
  );
}
