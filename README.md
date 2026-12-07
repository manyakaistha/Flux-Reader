# Flux Reader

Flux is a speed reader for **PDF** and **EPUB**. It shows one word at a time at a fixed focal point
(RSVP), with the optimal-recognition letter pinned so your eyes never move. You can switch between
Flux mode and the normal page view at any moment, and you never lose your place. Close Flux mode and
the page view jumps to the exact word you were on, already selected.

It ships as two versions built from one codebase:

- **Android app**: local-first and offline. Your library stays on the device.
- **Web app with accounts**: sign in and your library goes with you to any browser. That covers
  files, reading positions, stats and settings. One Docker image, ready for Render.

## Download

Get the Android APK from the [latest release](https://github.com/manyakaistha/Flux-Reader/releases/latest).

> **Upgrading from v0.0.01?** v2 is signed with a new key, because the old build's signing key is no
> longer available. Uninstall the old app first, then install v2. Your old on-device library does not
> carry over.

## Screenshots

| Library | Flux mode | Back in the page, word selected |
|---|---|---|
| <img src="web/e2e/screenshots/android/02-library.png" width="240"> | <img src="web/e2e/screenshots/android/04-rsvp.png" width="240"> | <img src="web/e2e/screenshots/android/05-epub-highlighted.png" width="240"> |

<img src="web/e2e/screenshots/desktop-library.png" width="760">

## Features

- **Reliable imports**: the format is detected from the file's bytes, not its name or MIME type. EPUBs
  are no longer mistaken for PDFs. Parsing is bundled, so it works offline. You get clear messages for
  scanned or DRM-protected files.
- **Flux mode (RSVP)**: the focal letter is pinned in place. Smart pacing slows down for punctuation,
  long words and numbers, and eases in when you start. You can jump back or forward a sentence,
  change WPM live, and see surrounding words when paused.
- **One position, both modes**: every word carries its exact location in the PDF text layer or EPUB
  text. Flux mode and the page view share one saved position.
- **Read from here**: tap any word in the page view and Flux mode starts there.
- **Contents and time left**: chapter navigation from the PDF outline or EPUB table of contents, with
  chapter progress and time left at your speed.
- **Stats**: today's minutes against a daily goal, day streak, words this week and average WPM.
- **Themes**: Midnight, Sepia and Paper for the page view and Flux mode, plus the Flux-mode font and size.
- **Keyboard and gestures**:
  - Page view: `Space` or `Enter` starts Flux, `←` and `→` turn pages, `Esc` returns to the library.
  - Flux mode: `Space` plays or pauses, `←` and `→` move by sentence, `↑` and `↓` change WPM, `Esc` closes.
  - Touch: swipe for sentences in Flux mode, edge taps and swipes turn EPUB pages, and the Android back button works throughout.
- **Design**: floating glass chrome over an animated shader gradient (`@shadergradient/react`), a
  liquid-metal logo (`@paper-design/shaders-react`) and a liquid-glass hero card (vendored
  `liquid-glass-js`). The shaders pause while you read. Turn on *Reduce effects* in Settings, or
  set reduced motion on your device, to swap them for static gradients.

## Repository layout

| Path | What |
|---|---|
| `web/` | Vite + React 19 + TypeScript app (UI, PDF/EPUB engine, RSVP player, IndexedDB storage, sync client) |
| `web/android/` | Capacitor 9 Android shell. See [`web/android/README-flux.md`](web/android/README-flux.md) |
| `server/` | Node 24 server: accounts, library API and static hosting (SQLite via `node:sqlite`) |
| `brand/` | Logo, wordmark and icon sources. See [`brand/README.md`](brand/README.md) |
| `docs/` | Architecture, contracts and the UI polish spec |

## Develop

```sh
cd web && npm install && npm run dev                 # local-only app at http://localhost:5173
cd server && npm install && npm run dev              # optional: accounts API on :8080 (Vite proxies /api)
```

Tests:

```sh
cd web && npm run typecheck && npm run test:e2e      # Playwright: import, RSVP ↔ page sync, deep-position sweep, effects, screenshots
cd server && npm test                                # API, auth and per-user isolation
FLUX_URL=http://localhost:8080 npm run test:e2e:account   # (in web/) account flow against a running server
```

## Self-host (Docker)

```sh
docker build -t flux-reader .
docker run -d -p 8080:8080 -v fluxdata:/data flux-reader
# or: docker compose up --build
```

Open http://localhost:8080 and create an account in **Settings → Account**. All data (SQLite database
and uploaded files) lives in the `/data` volume.

| Env var | Default | Meaning |
|---|---|---|
| `PORT` | `8080` | Listen port (binds `0.0.0.0`) |
| `DATA_DIR` | `/data` (Docker) | Database and files |
| `MAX_UPLOAD_MB` | `200` | Per-file upload cap |
| `USER_QUOTA_MB` | `2048` | Per-user storage quota |
| `ALLOW_SIGNUP` | `true` | Set `false` to close registration |
| `TRUST_PROXY` | `false` | Set `1` behind a TLS-terminating proxy (Render, Fly, nginx) |

### Deploy to Render

The repo includes a [`render.yaml`](render.yaml) Blueprint: a Docker web service with a persistent disk at
`/data`. In Render, choose **New → Blueprint** and point it at this repo. Persistent disks need a
paid instance type. On the free plan, the filesystem is wiped on every deploy or restart, and all
accounts and books go with it.

## Build the Android APK

```sh
cd web && npm install && npm run android:apk
```

This needs the Android SDK and JDK 21+. Release signing reads `~/.flux-release/keystore.properties`,
which is never committed. Details are in [`web/android/README-flux.md`](web/android/README-flux.md).

## History

v1 (Expo / React Native) lives in git history up to `45055f7`. v2 replaces it with the web and
Capacitor architecture described in [`docs/v2-architecture.md`](docs/v2-architecture.md).
