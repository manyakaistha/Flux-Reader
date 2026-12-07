/**
 * Platform helpers (Android/Capacitor shell vs plain web). Safe to import on the web: every function
 * degrades to a no-op / web behaviour when not running inside the native shell.
 *
 * Owned by the Android workstream. UI code calls these; it should not import @capacitor/* directly.
 */
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { App } from '@capacitor/app';

// ---- Old-WebView polyfills ---------------------------------------------------------------------
// Android System WebView auto-updates via Play, but stale devices/emulators (Chromium < 128) lack
// Promise.try, which pdf.js 6 calls at runtime -> PDF import hangs at 0%. Defensive polyfill (main
// thread only; pdf.js then falls back to its in-thread "fake worker"). Better long-term: ship
// pdfjs-dist's /legacy build for the native shell.
if (typeof (Promise as { try?: unknown }).try !== 'function') {
  Object.defineProperty(Promise, 'try', {
    configurable: true,
    writable: true,
    value: function <T>(fn: (...a: unknown[]) => T | PromiseLike<T>, ...args: unknown[]): Promise<T> {
      return new Promise<T>((resolve) => resolve(fn(...args)));
    },
  });
}

export const isNative = (): boolean => Capacitor.isNativePlatform();
export const platform = (): 'android' | 'ios' | 'web' => Capacitor.getPlatform() as 'android' | 'ios' | 'web';

/**
 * `accept` value for the "Import" <input type=file>. The Android document picker greys out EPUBs when
 * an accept filter is set (EPUB MIME is often reported as application/octet-stream / unknown), so on
 * native we return undefined (= all files). Import sniffs the format by magic bytes anyway
 * (lib/import.ts), so nothing is lost. On web we pass the given filter through.
 *   <input type="file" accept={pickerAccept('.pdf,.epub,application/pdf,application/epub+zip')} />
 */
export function pickerAccept(webAccept?: string): string | undefined {
  return isNative() ? undefined : webAccept;
}

// ---- Hardware back button -------------------------------------------------------------------
// Handlers are tried newest-first; a handler returns true if it consumed the press (e.g. closed RSVP
// or a sheet). If none consume it: history.back() when there is history (reader -> library, since
// routes are hash/pushState), otherwise exit the app (back at the library root).
type BackHandler = () => boolean | void;
const backHandlers: BackHandler[] = [];
let backInstalled = false;

function installBack(): void {
  if (backInstalled || !isNative()) return;
  backInstalled = true;
  void App.addListener('backButton', ({ canGoBack }) => {
    for (let i = backHandlers.length - 1; i >= 0; i--) if (backHandlers[i]() === true) return;
    if (canGoBack) window.history.back();
    else void App.exitApp();
  });
}

/** Register a back-button handler (returns unsubscribe). No-op on web. */
export function onBackButton(cb: BackHandler): () => void {
  installBack();
  backHandlers.push(cb);
  return () => {
    const i = backHandlers.lastIndexOf(cb);
    if (i >= 0) backHandlers.splice(i, 1);
  };
}

// ---- System bars / edge-to-edge -------------------------------------------------------------
/**
 * Style system bar icons for the current reader theme: 'dark' = dark UI (light icons),
 * 'light' = light UI (dark icons).
 */
export async function setSystemBars(theme: 'dark' | 'light'): Promise<void> {
  if (!isNative()) return;
  await SystemBars.setStyle({ style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
}

/**
 * Opt in to true edge-to-edge (content under the status/nav bars). By default the shell insets the
 * WebView so nothing is hidden. After calling this, use CSS `env(safe-area-inset-*)` (the shell also
 * injects `--safe-area-inset-*` as a fallback) for padding on fixed bars. Idempotent; web no-op.
 */
export function enableEdgeToEdge(): void {
  if (!isNative()) return;
  let m = document.querySelector<HTMLMetaElement>('meta[name=viewport]');
  if (!m) {
    m = document.createElement('meta');
    m.name = 'viewport';
    document.head.appendChild(m);
  }
  if (!/viewport-fit=cover/.test(m.content)) m.content = `${m.content || 'width=device-width, initial-scale=1'}, viewport-fit=cover`;
}

// ---- Keep screen awake while RSVP plays (optional) ------------------------------------------
let wake: WakeLockSentinel | null = null;
/** Best-effort screen wake lock (Chromium WebView supports it). Safe on web too. */
export async function keepAwake(on: boolean): Promise<void> {
  try {
    if (on) {
      if (!wake && 'wakeLock' in navigator) {
        wake = await navigator.wakeLock.request('screen');
        wake.addEventListener('release', () => { wake = null; });
      }
    } else {
      await wake?.release();
      wake = null;
    }
  } catch {
    /* denied / unsupported: ignore */
  }
}

/** Called once at startup (main.tsx). Marks <html> and installs the default back behaviour. */
export function initPlatform(): void {
  if (!isNative()) return;
  document.documentElement.classList.add('native', `native-${platform()}`);
  installBack();
}
