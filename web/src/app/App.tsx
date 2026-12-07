import { useEffect, useLayoutEffect } from 'react';
import { restoreSession } from '../lib/sync/account';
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
  }, []);

  return (
    <>
      {route.name === 'reader' ? <Reader key={route.id} id={route.id} startRsvp={route.rsvp} /> : <Library />}
      <SettingsSheet />
      <Toaster />
    </>
  );
}
