# Flux Reader v2 — architecture, contracts, ownership

Flux is an RSVP speed reader (one word at a time, ORP letter pinned) for PDF and EPUB, with a normal
page view. v2 replaces the old Expo/React Native app (still in git history) with ONE web app in `web/`
(Vite 8 + React 19 + TypeScript) that ships as:
1. **Web**: served by `server/` (Node) with accounts; the user's library (files, positions, stats,
   settings) is stored in their account. One Docker image, deployable to Render.
2. **Android**: Capacitor shell around the same build (`web/android`), local-first, no account needed.

## Working walking skeleton (commit ddc4a83) — keep it passing
`cd web && npm run test:e2e` imports `e2e/fixtures/pride-and-prejudice.epub` and a PDF, plays RSVP,
closes it, and asserts the document view **selects exactly the RSVP word** and that the position
survives reload. Every workstream must keep this green (update selectors/test ids if you redesign,
but keep the assertions).

## Frozen contracts (do not change shapes; you may ADD optional fields/methods)
- `web/src/lib/types.ts` — `Token {t, a: Anchor, f}`, `Anchor {k,u,i,s,i2,e}`, `DocMeta`, `Position`,
  `ReadingSession`, `Settings`, `TocEntry`.
  - PDF anchor: u = page (1-based), i/i2 = index into the page's text items that have `str`
    (identical to pdf.js `TextLayer.textDivs`), s/e = char offsets.
  - EPUB anchor: u = spine index, i/i2 = index of non-whitespace text nodes under <body>
    (`lib/epub/walk.ts#textNodes`), s/e = char offsets.
- One position per document: `DocMeta.position.tokenIndex`. RSVP and page view both read/write it.
- `web/src/lib/views/types.ts` — `DocViewHandle {goTo(anchor, mark), selectedText(), page(±1), destroy()}`
  implemented by `lib/views/pdfView.ts` (continuous scroll, canvas + text layer, lazy pages) and
  `lib/views/epubView.ts` (epub.js paginated, scripts disabled).
- `web/src/lib/rsvp/player.ts` — `RsvpPlayer` timing engine (smart pacing, ramp-in, sentence back/forward,
  skip, setWpm, timeLeftMs). React binds via `useSyncExternalStore(player.subscribe, player.getSnapshot)`.
- `web/src/lib/storage/local.ts` — IndexedDB (`docs`, `files`, `extracts`, `sessions`, `kv`).
- `web/src/lib/sync/account.ts` — account/sync API the UI uses (stub now; server workstream implements).
- `web/src/lib/import.ts` — `importFile(file, onProgress)`; format by magic bytes, never MIME.

## Council decisions (features for this release)
KEEP: (A) tap any word in page view → "Read from here" starts RSVP there; (G) smart pacing +
sentence rewind; (C) table of contents + chapter progress + time-left; (F) keyboard shortcuts on web
(space, ←/→ sentence, ↑/↓ WPM, Esc) + tap/swipe on mobile; (H) reader themes midnight/sepia/paper and
RSVP font/size; plus a "Continue reading" hero card and lightweight stats (today's minutes, words,
day streak, avg WPM) derived from `sessions`.
CUT this release: bookmarks/highlights, full-text search, URL import, PWA offline install, reminders.

## Design rules (from the council)
- Glass is for chrome only (bars, docks, sheets, cards in the library). Reading text never sits on
  animated or refractive layers: page view and RSVP use opaque theme surfaces with WCAG AA contrast.
- Animated shaders (shadergradient background, liquid-metal logo) pause/unmount while reading or
  during RSVP playback, and are replaced by static CSS gradients when `settings.reduceEffects` is on
  or `prefers-reduced-motion` is set. Cap DPR on mobile.
- Required libraries: `@shadergradient/react` (+ three, @react-three/fiber v9), `@paper-design/shaders-react`
  (`LiquidMetal` = the liquid-logo effect), and dashersw/liquid-glass-js (not on npm: vendor the MIT
  source into `web/src/vendor/liquid-glass/` with its license; it snapshots the page with html2canvas,
  so use it only on a few hero floating elements over static backdrops, with a CSS backdrop-filter fallback).
- All fonts and assets bundled locally (the Android app must work offline).

## Ownership (parallel workers write ONLY their paths; the orchestrator merges)
| Workstream | Owns |
|---|---|
| UI / design system | `web/src/app/**`, `web/src/ui/**`, `web/src/styles/**`, `web/src/vendor/**`, `web/index.html`, `web/public/fonts/**`, `web/e2e/**` (test ids), `web/src/lib/views/*` (theming/visual only), `web/src/lib/stats.ts` |
| Server / accounts / Docker | `server/**`, `Dockerfile`, `.dockerignore`, `render.yaml`, `docker-compose.yml`, `web/src/lib/sync/**`, `web/src/lib/storage/**` (add sync hooks), `web/vite.config.ts` (dev proxy only) |
| Brand (logo, icons) | `brand/**`, `web/public/brand/**`, `web/public/favicon.svg` |
| Android shell | `web/android/**`, `web/capacitor.config.ts`, `web/src/lib/platform.ts` |

Dependencies: add what you need to `web/package.json` (or `server/package.json`); the orchestrator
resolves merge conflicts there. Keep the Android `applicationId` = `com.anonymous.rsvp_doc_reader_final`.
