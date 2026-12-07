# Flux Reader v2 — Brand & Icon System

## Concept

Flux Reader is an RSVP (Rapid Serial Visual Presentation) speed reader where words stream continuously across a fixed focal axis and each word's Optimal Recognition Point (ORP) locks to a coral eye-point.

The Flux mark translates that cadence into **Twin Flux Ribbons** constructed on a `64×64` pixel-aligned grid (`4` units = `1px` at `16px`):

- **Twin Smooth Wave Ribbons**: Two parallel, rounded-cap S-wave strokes (`stroke-width: 6.5`) sweep left-to-right with a slight upward momentum, conveying continuous reading flow ("flux").
- **Coral Crest Orb**: A single `#FF5A36` focal orb (`r = 3.8`) rides cleanly above the leading upper trough at `(43, 17.5)`, bridging the wave motion with RSVP's coral focal point.
- **Wordmark**: `"Flux"` is hand-drawn as pure geometric SVG `<path>` primitives (no `<text>` / system-font dependency) paired cleanly beside the wave mark.

**Concept Selection (from [`brand/concepts.png`](concepts.png)):**
We evaluated three wave marks — *Concept A (Twin Flux Ribbons)*, *Concept B (Triple Surge)*, and *Concept C (Sculpted Crest & Current)* — across `256px` down to `16px` and as pure white silhouettes.
Concept A was chosen because its two bold, well-separated `6.5`-unit ribbons and clear orb gap stay crisp even at `16×16` px (where Concept B crowds vertically and Concept C squeezes the orb), while forming three clean, smooth islands with generous edge contours for the animated `LiquidMetal` shader.

## Color Palette

| Role | Hex | Usage |
|---|---|---|
| Coral Focal Accent | `#FF5A36` | ORP focal point (`#FF9475` specular → `#FF5A36` core → `#E03D1A` shadow) |
| Liquid-Metal Silver | `#FFFFFF` → `#E2E7F3` → `#9BA5BE` → `#F1F4FA` | Primary mark & wordmark on dark surfaces |
| Light-Mode Ink | `#111422` (`#1D2236` → `#241B38`) | Mark & wordmark on light surfaces |
| Obsidian Base | `#0B0D14` | Primary dark backdrop |
| Deep Indigo | `#161B2E` | Mid-stop gradient depth |
| Deep Plum | `#261C38` | Warm-violet gradient corner + `#4B2B72` soft radial glow + fine deterministic film grain |

## Asset Directory & Placement

### Vector Sources (`brand/`)

- [`brand/logo-mark.svg`](logo-mark.svg) — Primary liquid-metal silver + coral mark (`64×64` viewBox, transparent background).
- [`brand/logo-mark-dark.svg`](logo-mark-dark.svg) — Dark-background variant (silver + coral).
- [`brand/logo-mark-light.svg`](logo-mark-light.svg) — Light-background variant (obsidian ink `#111422` + coral `#FF5A36`).
- [`brand/logo-wordmark.svg`](logo-wordmark.svg) — Primary mark + pure-path `"Flux"` wordmark (`184×64` viewBox).
- [`brand/logo-wordmark-dark.svg`](logo-wordmark-dark.svg) — Dark-background wordmark variant.
- [`brand/logo-wordmark-light.svg`](logo-wordmark-light.svg) — Light-background wordmark variant.
- [`brand/preview.png`](preview.png) — Contact sheet verifying all marks, `16/32/48px` favicons, shader mask, Android safe zones, and light/dark home-screen contexts.
- [`brand/render.mjs`](render.mjs) — Deterministic SVG-to-PNG renderer (`@resvg/resvg-js` + `sharp`) with seeded film grain and automated purity/safe-zone verification.

### Web & PWA (`web/public/`)

- `web/public/favicon.svg` — Vector browser favicon (`<link rel="icon" type="image/svg+xml" href="/favicon.svg">`).
- `web/public/brand/logo-mask.png` — `256×256` pure `#FFFFFF` silhouette on fully transparent alpha with generous edge padding, consumed by `@paper-design/shaders-react` `LiquidMetal`.
- `web/public/brand/favicon-32.png` — `32×32` PNG fallback favicon.
- `web/public/brand/apple-touch-icon.png` — `180×180` opaque full-bleed iOS home-screen icon.
- `web/public/brand/icon-192.png` — `192×192` squircle web manifest icon (`purpose: "any"`).
- `web/public/brand/icon-512.png` — `512×512` squircle web manifest icon (`purpose: "any"`).
- `web/public/brand/icon-maskable-512.png` — `512×512` opaque full-bleed maskable icon (mark inside 80% safe circle).

### Android (`brand/android/` → `web/android/` resources)

- `brand/android/ic_launcher_foreground.png` — `432×432` adaptive foreground layer on transparent background (mark fits inside `r ≤ 116px` < `142.6px` 66% safe circle).
- `brand/android/ic_launcher_background.png` — `432×432` opaque obsidian/indigo/plum backdrop with warm-violet glow and subtle grain.
- `brand/android/ic_launcher_monochrome.png` — `432×432` pure `#FFFFFF` adaptive themed-icon silhouette (Android 13+).
- `brand/android/ic_launcher.png` — `512×512` legacy square/squircle launcher icon.
- `brand/android/ic_launcher_round.png` — `512×512` legacy round launcher icon.
- `brand/android/splash.png` — `2732×2732` splash screen with centered mark on grained obsidian-indigo-plum backdrop.

## Regenerating Assets

```sh
cd brand && npm install && node render.mjs
```
