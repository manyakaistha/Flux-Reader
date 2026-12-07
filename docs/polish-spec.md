# Flux Reader v2 Polish Spec

Visual polish spec for Flux Reader (`web/src`). Colors, themes (`midnight`, `sepia`, `paper`), and `--accent` (`#ff5a36`) stay intact; this spec replaces glowing AI-styled chrome, bloated radii, and muddy glass with crisp borders, light-source bevels, and clear control hierarchy learned from `amber-computer`.

---

## 1. Principles Borrowed from `amber-computer`

- **Single upper-left light source & physical differentiation** (`apps/mission_control/src/design.css:54-77`, `.claude/skills/black-glass-workspaces/references/design-language.md:5-7`): Every raised element combines a `1px solid` edge, a `1px` top inset highlight (`--bevel`), and a tight grounding shadow. Never use wide colored neon halos.
- **Raised vs. recessed polarity** (`design.css:59-76`, `chat.css:26-39`): Inputs, tracks, and wells sit recessed (`--recess` top-inset shadow on `--field`). Actionable buttons, cards, and active segment thumbs sit raised (`--surface-depth`, `--raised-compact`) with `1px` edges.
- **Tactile flat controls, not gradient pills** (`design.css:116-175`, `black-glass.css:6-9`): Primary CTAs use solid `--accent` with a darker `1px` edge and tight inner bevel; active press translates `1px` down (`120ms`) instead of bouncy `scale(0.94)` over `450ms`.
- **Concentric corner scale** (`design.css:44-51`, `shell.css:404-413`, `design-language.md:9`): Outer shells use `20px` (`--r-lg`), nested cards `14px` (`--r-md`), fields and compact controls `10px` (`--r-sm`), inner items `6px` (`--r-xs`). Reserve `999px` pills for compact toolbars, switches, and segmented tracks.
- **One circular icon-button pattern** (`conversation/CircleButton.tsx`, `chat.css:77-144`, `shell.css:209-246`): Every icon-only control shares explicit sizes (`40px` desktop / `44px` touch, `34px` compact), `1px` border, centered `18–20px` icon, and `outline-offset: 2–3px` focus ring.
- **Material honesty & shallow nesting** (`black-glass-workspaces/SKILL.md:23-26`, `design-language.md:7`, `settings/settings.css:43-54`): Use backdrop blur only where content scrolls behind chrome (Reader bars, Sheets, Menus). Use solid layered surfaces for opaque screens (RSVP dock, Settings cards). Replace separate pastel icon-badge cards with `1px` hairline dividers.
- **Unslop copy & restraint** (`.claude/skills/unslop/SKILL.md`, `design-language.md:11,17`): Sentence-case labels, tabular numerals (`font-variant-numeric: tabular-nums`) on telemetry, no marketing greetings, no decorative radial blobs, no `sparkles` icons.

---

## 2. Token Updates for `web/src/styles/tokens.css`

Keep all existing `--bg*`, `--surface*`, `--text*`, `--accent*`, `--danger`, `--success`, and `--page-*` colors. Replace radii and add border, elevation, height, and focus tokens.

### `:root` (replace `--r-*` and add layout/motion tokens)
```css
  --r-xs: 6px;
  --r-sm: 10px;
  --r-md: 14px;
  --r-lg: 20px;
  --r-xl: 26px;
  --r-pill: 999px;

  --ctl-h: 40px;
  --ctl-h-sm: 34px;
  --ctl-h-lg: 46px;
  --touch-min: 44px;

  --focus-ring: 2px solid var(--accent);
  --focus-offset: 2px;
  --tactile: background-color 140ms ease, border-color 140ms ease, box-shadow 140ms ease, transform 120ms ease;
```

### `[data-theme='midnight']` (add/update)
```css
  --glass-tint: rgba(18, 22, 36, 0.72);
  --glass-strong: rgba(16, 20, 34, 0.92);
  --glass-border: rgba(255, 255, 255, 0.12);
  --glass-hi: rgba(255, 255, 255, 0.09);
  --edge: rgba(255, 255, 255, 0.12);
  --edge-strong: rgba(255, 255, 255, 0.22);
  --hairline: rgba(255, 255, 255, 0.08);
  --accent-edge: #c93818;
  --bevel: inset 0 1px 0 rgba(255, 255, 255, 0.08);
  --surface-depth: var(--bevel), 0 1px 2px rgba(2, 3, 10, 0.45), 0 10px 28px -10px rgba(2, 3, 10, 0.65);
  --raised-compact: var(--bevel), 0 2px 5px rgba(2, 3, 10, 0.45);
  --overlay-depth: var(--bevel), 0 18px 44px -10px rgba(2, 3, 10, 0.78), 0 2px 8px rgba(2, 3, 10, 0.5);
  --recess: inset 0 1px 3px rgba(2, 3, 10, 0.55), inset 0 -1px 0 rgba(255, 255, 255, 0.05);
  --pressed: inset 0 2px 4px rgba(2, 3, 10, 0.65);
  --primary-depth: inset 0 1px 0 rgba(255, 255, 255, 0.24), 0 1px 3px rgba(2, 3, 10, 0.45);
  --primary-pressed: inset 0 2px 5px rgba(27, 10, 4, 0.45);
  --field: rgba(8, 10, 18, 0.52);
  --field-hover: rgba(255, 255, 255, 0.09);
```

### `[data-theme='sepia']` (add/update)
```css
  --glass-tint: rgba(251, 245, 234, 0.78);
  --glass-strong: rgba(251, 245, 234, 0.95);
  --glass-border: rgba(90, 60, 30, 0.16);
  --glass-hi: rgba(255, 255, 255, 0.75);
  --edge: rgba(90, 60, 30, 0.16);
  --edge-strong: rgba(90, 60, 30, 0.28);
  --hairline: rgba(90, 60, 30, 0.11);
  --accent-edge: #c93818;
  --bevel: inset 0 1px 0 rgba(255, 255, 255, 0.75);
  --surface-depth: var(--bevel), 0 1px 2px rgba(70, 45, 20, 0.12), 0 10px 24px -10px rgba(70, 45, 20, 0.22);
  --raised-compact: var(--bevel), 0 2px 5px rgba(70, 45, 20, 0.16);
  --overlay-depth: var(--bevel), 0 18px 44px -12px rgba(70, 45, 20, 0.28);
  --recess: inset 0 1px 3px rgba(70, 45, 20, 0.16), inset 0 -1px 0 rgba(255, 255, 255, 0.65);
  --pressed: inset 0 2px 4px rgba(70, 45, 20, 0.24);
  --primary-depth: inset 0 1px 0 rgba(255, 255, 255, 0.32), 0 1px 3px rgba(70, 45, 20, 0.25);
  --primary-pressed: inset 0 2px 5px rgba(27, 10, 4, 0.38);
  --field: rgba(90, 60, 30, 0.08);
  --field-hover: rgba(90, 60, 30, 0.13);
```

### `[data-theme='paper']` (add/update)
```css
  --glass-tint: rgba(255, 255, 255, 0.8);
  --glass-strong: rgba(255, 255, 255, 0.95);
  --glass-border: rgba(25, 20, 50, 0.12);
  --glass-hi: rgba(255, 255, 255, 0.9);
  --edge: rgba(25, 20, 50, 0.12);
  --edge-strong: rgba(25, 20, 50, 0.22);
  --hairline: rgba(25, 20, 50, 0.08);
  --accent-edge: #c93818;
  --bevel: inset 0 1px 0 rgba(255, 255, 255, 0.9);
  --surface-depth: var(--bevel), 0 1px 2px rgba(20, 18, 40, 0.08), 0 10px 24px -10px rgba(20, 18, 40, 0.16);
  --raised-compact: var(--bevel), 0 2px 5px rgba(20, 18, 40, 0.12);
  --overlay-depth: var(--bevel), 0 18px 44px -12px rgba(20, 18, 40, 0.22);
  --recess: inset 0 1px 3px rgba(20, 18, 40, 0.12), inset 0 -1px 0 rgba(255, 255, 255, 0.85);
  --pressed: inset 0 2px 4px rgba(20, 18, 40, 0.18);
  --primary-depth: inset 0 1px 0 rgba(255, 255, 255, 0.32), 0 1px 3px rgba(20, 18, 40, 0.22);
  --primary-pressed: inset 0 2px 5px rgba(27, 10, 4, 0.38);
  --field: rgba(25, 20, 50, 0.06);
  --field-hover: rgba(25, 20, 50, 0.1);
```

---

## 3. Exact CSS for Controls (`web/src/styles/ui.css`)

Note: `web/src/styles/index.css` imports `base.css` then `ui.css`, so rules placed in `ui.css` override `base.css` cleanly without editing `base.css`.

```css
:is(button, input, select, textarea, a):focus-visible {
  outline: var(--focus-ring);
  outline-offset: var(--focus-offset);
}

/* ---------- buttons ---------- */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: var(--ctl-h);
  padding: 0 15px;
  border: 1px solid var(--edge);
  border-radius: var(--r-sm);
  background: var(--surface-2);
  color: var(--text);
  box-shadow: var(--raised-compact);
  font-size: 13.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
  white-space: nowrap;
  transition: var(--tactile);
}
.btn:hover:not(:disabled) { border-color: var(--edge-strong); background: var(--surface-3); }
.btn:active:not(:disabled) { transform: translateY(1px); box-shadow: var(--pressed); }
.btn:disabled { opacity: 0.48; cursor: not-allowed; pointer-events: none; }

.btn-primary {
  border-color: var(--accent-edge);
  background: var(--accent);
  color: var(--accent-ink);
  box-shadow: var(--primary-depth);
}
.btn-primary:hover:not(:disabled) { border-color: var(--accent-edge); background: color-mix(in srgb, var(--accent) 90%, #fff); }
.btn-primary:active:not(:disabled) { background: color-mix(in srgb, var(--accent) 92%, #000); box-shadow: var(--primary-pressed); }

.btn-secondary {
  border-color: var(--edge-strong);
  background: var(--surface-2);
  color: var(--text);
  box-shadow: var(--raised-compact);
}
.btn-secondary:hover:not(:disabled) { background: var(--surface-3); border-color: var(--edge-strong); }

.btn-ghost {
  border-color: transparent;
  background: transparent;
  color: var(--text-2);
  box-shadow: none;
}
.btn-ghost:hover:not(:disabled) { background: var(--field-hover); color: var(--text); border-color: var(--hairline); }
.btn-ghost:active:not(:disabled) { box-shadow: var(--recess); }

.btn-danger {
  border-color: color-mix(in srgb, var(--danger) 65%, #000);
  background: var(--danger);
  color: #fff;
  box-shadow: var(--primary-depth);
}
.btn-sm { height: var(--ctl-h-sm); padding: 0 12px; font-size: 13px; border-radius: var(--r-sm); }
.btn-lg { height: var(--ctl-h-lg); padding: 0 20px; font-size: 14.5px; border-radius: var(--r-md); }

/* ---------- circular icon button ---------- */
.icon-btn {
  position: relative;
  display: inline-grid;
  place-items: center;
  width: var(--ctl-h);
  height: var(--ctl-h);
  flex: none;
  border: 1px solid var(--edge);
  border-radius: 50%;
  background: var(--surface-2);
  color: var(--text);
  box-shadow: var(--raised-compact);
  transition: var(--tactile);
}
.icon-btn:hover:not(:disabled) { border-color: var(--edge-strong); background: var(--surface-3); }
.icon-btn:active:not(:disabled) { transform: translateY(1px); box-shadow: var(--pressed); }
.icon-btn:focus-visible { outline-offset: 3px; }
.icon-btn:disabled { opacity: 0.48; cursor: not-allowed; pointer-events: none; }
.icon-btn.sm { width: var(--ctl-h-sm); height: var(--ctl-h-sm); }
.icon-btn.ghost { border-color: transparent; background: transparent; box-shadow: none; color: var(--text-2); }
.icon-btn.ghost:hover:not(:disabled) { background: var(--field-hover); border-color: var(--hairline); color: var(--text); }
.icon-btn.glass { background: var(--glass-strong); border-color: var(--edge); box-shadow: var(--raised-compact); }
.icon-btn.glass:hover:not(:disabled) { filter: none; border-color: var(--edge-strong); background: var(--surface-3); }

/* ---------- segmented / chip ---------- */
.segmented {
  padding: 3px;
  border: 1px solid var(--edge);
  border-radius: var(--r-sm);
  background: var(--field);
  box-shadow: var(--recess);
  min-height: var(--ctl-h);
}
.segmented-thumb {
  border-radius: calc(var(--r-sm) - 3px);
  border: 1px solid var(--edge-strong);
  background: var(--surface-3);
  box-shadow: var(--raised-compact);
  transition: transform 220ms var(--ease-out);
}
.segmented button { height: calc(var(--ctl-h) - 8px); border-radius: calc(var(--r-sm) - 3px); font-size: 13px; }

.chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: var(--ctl-h-sm);
  padding: 0 12px;
  border: 1px solid var(--edge);
  border-radius: var(--r-pill);
  background: var(--surface-2);
  color: var(--text-2);
  box-shadow: var(--raised-compact);
  font-size: 12.5px;
  font-weight: 600;
  transition: var(--tactile);
}
.chip:hover:not(:disabled) { color: var(--text); border-color: var(--edge-strong); }
.chip.on, .chip[aria-pressed='true'] {
  background: var(--accent-soft);
  border-color: color-mix(in srgb, var(--accent) 45%, var(--edge));
  color: var(--accent-text);
  box-shadow: var(--recess);
}

/* ---------- recessed fields & search ---------- */
.field {
  height: var(--ctl-h);
  padding: 0 12px;
  border: 1px solid var(--edge);
  border-radius: var(--r-sm);
  background: var(--field);
  box-shadow: var(--recess);
  color: var(--text-2);
  transition: var(--tactile);
}
.field:focus-within { border-color: var(--accent); box-shadow: var(--recess), 0 0 0 1px var(--accent); background: var(--surface); }
.field input::placeholder { color: var(--text-2); opacity: 0.72; }
.text-input {
  height: var(--ctl-h);
  padding: 0 12px;
  border: 1px solid var(--edge);
  border-radius: var(--r-sm);
  background: var(--field);
  box-shadow: var(--recess);
}
.text-input:focus { border-color: var(--accent); box-shadow: var(--recess), 0 0 0 1px var(--accent); }

@media (max-width: 720px), (pointer: coarse) {
  .btn, .icon-btn, .field, .text-input { min-height: var(--touch-min); }
  .icon-btn { width: var(--touch-min); height: var(--touch-min); }
  .btn-sm { min-height: 38px; }
}
```

---

## 4. Border & Surface Recipes

- **Elevated solid card** (`.settings-card`, `.details-list`, `.rsvp-dock`, `.stats-row`): `background: var(--surface); border: 1px solid var(--edge); border-radius: var(--r-md); box-shadow: var(--surface-depth);` — never stack backdrop blur on opaque backgrounds.
- **Floating glass bar** (`.reader-top`, `.reader-bottom`, `.menu`, `.toast`): `background: var(--glass-strong); backdrop-filter: blur(20px) saturate(140%); border: 1px solid var(--edge); box-shadow: var(--overlay-depth);`. Remove `.glass::after` grain from `.glass` chrome so borders and type stay crisp.
- **Sheet & dialog** (`.sheet`): `background: var(--glass-strong); border: 1px solid var(--edge-strong); box-shadow: var(--overlay-depth);`. On desktop `.sheet-side .sheet` uses `border-radius: var(--r-lg)` (`20px`); headers/footers use `1px solid var(--hairline)`.
- **Recessed surface** (`.rsvp-preview`, `.wpm-stepper`, `.segmented`): `background: var(--field); border: 1px solid var(--edge); box-shadow: var(--recess);`.
- **Accessibility fallback**: Under `@media (prefers-reduced-transparency: reduce)` set `--glass-tint: var(--surface); --glass-strong: var(--surface);` and `backdrop-filter: none;`. Under `@media (forced-colors: active)` set `border: 1px solid ButtonText; box-shadow: none;`.

---

## 5. Per-Screen Change List (Disjoint Implementer Sets)

### SET A: `web/src/styles/tokens.css`, `web/src/styles/ui.css`, `web/src/ui/**`, `web/src/styles/library.css`, `web/src/app/library/**`

- **`tokens.css` & `ui.css` + `web/src/ui/*`**:
  - Apply Section 2 tokens (`tokens.css`) and Section 3 control CSS (`ui.css`).
  - `ui.css`: Remove `.glass::after` noise on chrome; tighten `.switch` (`width: 44px; height: 26px; border: 1px solid var(--edge); box-shadow: var(--recess)` and remove orange `box-shadow` glow on `.switch[aria-checked='true']`); make `.slider` track `4px` tall solid `var(--accent)` fill and thumb `16px` crisp circle with `1px solid var(--edge-strong)` (no 2px orange border); remove `.logo-orb` `box-shadow` glow.
  - `ui.css` + `controls.tsx`: Replace `ProgressRing` `<linearGradient id="ring-grad">` with solid `stroke="var(--accent)"` and `strokeWidth={4}`.
  - `ui.css` + `Sheet.tsx`: Tighten `.sheet-head` (`padding: 14px 18px`), `.sheet-body` (`padding: 16px 18px`), make `.sheet-close` `icon-btn sm ghost`.
  - `ui.css` + `LiquidGlass.tsx`: Reduce default `radius` prop in `HeroCard` from `26` to `20`, keep crisp `1px solid var(--edge)` border on `.liquid-host .liquid-glass` instead of wide shadow.
- **Library (`library.css`, `Library.tsx`)**:
  - `Library.tsx`: Remove `.greeting` (`"Good afternoon"`) completely so the hero + stats sit immediately below the header. In `EmptyState`, remove `<ul className="empty-features">` (3 glass pill feature badges) and replace `"Read faster. Remember more."` copy with concise two-line utility copy (`"Drop a PDF or EPUB to read one word at a time."`).
  - `library.css` & `Library.tsx`: Replace `label.field.search.glass` with `label.field.search` (drop `.glass` so the search bar is a clean recessed well, not a translucent pink box). Match `.lib-header` height (`min-height: 48px`) and swap `.import-btn` to crisp `.btn.btn-primary`. Set `.count` badge to `border: 1px solid var(--hairline); border-radius: var(--r-xs);`.
- **Hero card (`library.css`, `HeroCard.tsx`)**:
  - `HeroCard.tsx`: Remove `<div className="hero-glow" />`. Change `Open` button from `btn-ghost` to `btn-secondary`. Use sentence-case eyebrow (`Continue reading`, not CSS `text-transform: uppercase`).
  - `library.css`: `.hero` uses `border-radius: var(--r-lg)` (`20px`), `padding: 16px 18px`, `.hero-cover` uses `border-radius: var(--r-sm)` (`10px`) with `border: 1px solid var(--edge)` and tight `--surface-depth`. `.hero-actions .btn` uses `height: var(--ctl-h-sm)`. `.bar > i` uses solid `var(--accent)` (no gradient).
- **Stats strip (`library.css`, `StatsStrip.tsx`)**:
  - `StatsStrip.tsx` & `library.css`: Replace the 3 separate `.stat.glass` KPI cards and their 3 colorful `.stat-icon` rounded squares (`.flame`, `.words`, `.speed`) with one `.stats-panel` (`background: var(--glass-strong); border: 1px solid var(--edge); border-radius: var(--r-lg); box-shadow: var(--surface-depth);`) containing `.stat-goal` on top and a 3-column hairline-divided `.stats-metrics` row below (`border-top: 1px solid var(--hairline)`, `border-left: 1px solid var(--hairline)` between items), using small `14px` monochrome icons next to muted `12px` labels. Set `.week-bars > span > i.hit` to solid `var(--accent)`.
- **Doc cards (`library.css`, `DocCard.tsx`, `Cover.tsx`)**:
  - `library.css`: `.doc-cover-wrap` uses `border-radius: var(--r-sm)` (`10px`), `border: 1px solid var(--edge)`, tight `--surface-depth`; hover shifts `translateY(-2px)` (`150ms`) instead of `-4px` spring. `.doc-more` stays `opacity: 0` until `.doc-card:hover` / `:focus-within` on pointer devices (always visible at `@media (hover: none)`), styled with solid `var(--glass-strong)` + `1px solid var(--edge)`. `.doc-progress > i` uses solid `var(--accent)` (no gradient). Reduce `.cover-sheen` opacity to `0.35`.
  - `Cover.tsx`: Muted editorial bookcloth gradient pairs instead of neon pink/purple/orange stops.

### SET B: `web/src/styles/reader.css`, `web/src/styles/rsvp.css`, `web/src/app/reader/**`, `web/src/app/settings/**`

- **Reader chrome (`reader.css`, `Reader.tsx`)**:
  - `Reader.tsx` & `reader.css`: Keep `.reader-top` compact (`height: 50px`, `padding: 5px 6px`, `border-radius: var(--r-lg)`, `border: 1px solid var(--edge)`, `box-shadow: var(--overlay-depth)`). Give the back, TOC, and font `.icon-btn` elements class `icon-btn sm ghost` so only the `.flux-btn` primary action (`btn btn-primary btn-sm`) carries accent fill.
  - `reader.css`: `.reader-bottom` uses `padding: 8px 14px`, `border-radius: var(--r-md)`, `border: 1px solid var(--edge)`, `box-shadow: var(--overlay-depth)`. Change `.rp-track` to `4px` height with recessed `var(--field)` background and solid `var(--accent)` fill (no gradient).
  - `reader.css`: Replace `.read-here` gradient + neon shadow with solid `var(--accent)`, `border: 1px solid var(--accent-edge)`, `border-radius: var(--r-sm)`, and `--raised-compact` shadow. Tone down `.flux-mark` box-shadow to `0 0 0 1px var(--accent)`.
- **TOC sheet (`reader.css`, `TocSheet.tsx`)**:
  - `reader.css` & `TocSheet.tsx`: Remove glowing `.toc-dot` (`box-shadow: 0 0 8px`). Use `min-height: 40px`, `border-radius: var(--r-xs)`, and mark `.toc-item.active` with `border-inline-start: 2px solid var(--accent)`, `background: var(--accent-soft)`, and crisp tabular `.toc-pct`.
- **RSVP screen, scrubber & dock (`rsvp.css`, `RsvpScreen.tsx`)**:
  - `RsvpScreen.tsx` & `rsvp.css`: Delete `<span className="rsvp-glow" />` and `.rsvp-glow` radial fog behind the word.
  - `RsvpScreen.tsx`: Replace `.icon-btn.glass` on `.rsvp-top` (`rsvp-close`, `rsvp-settings`) with `.icon-btn.sm` (opaque `var(--surface-2)` + `1px solid var(--edge)` — no blur on flat `--page-bg`).
  - `RsvpScreen.tsx` & `rsvp.css`: Replace `.rsvp-dock.glass.glass-strong` with `.rsvp-dock` (`background: var(--surface); border: 1px solid var(--edge); border-radius: var(--r-lg); box-shadow: var(--surface-depth); padding: 12px 14px;`).
  - `rsvp.css`: Make `.rsvp-play` a crisp `48px × 48px` circle (`border-radius: 50%`, solid `var(--accent)`, `1px solid var(--accent-edge)`, `--primary-depth`). Give `.rsvp-prev` / `.rsvp-next` `icon-btn ghost`. Give `.wpm-stepper` `border: 1px solid var(--edge); box-shadow: var(--recess);` and `.wpm-stepper .icon-btn.sm` class `ghost`.
  - `RsvpScreen.tsx` & `rsvp.css`: Replace `<Icon name="sparkles" />` on `.smart-pill` with `<Icon name="sliders" size={14} />` and use `.chip` styling (`border: 1px solid var(--edge)`). Refine `.ctx-word.current` to `box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 45%, transparent)`.
- **Settings sheet (`SettingsSheet.tsx`)**:
  - `SettingsSheet.tsx`: Use sentence-case section headings (`Appearance`, `RSVP reader`, `Daily goal`, `Library & sync`) with `letter-spacing: 0.03em` instead of loud all-caps. Keep `.settings-card` flat and crisp (`--surface`, `1px solid var(--edge)` via `ui.css`), and use `.btn-secondary.btn-sm` for `Sync now` / `Sign out`.

---

## 6. AI-Slop Tells Removed

1. **Neon orange drop-shadow halos** on `.btn-primary`, `.switch[aria-checked='true']`, `.read-here`, `.toc-item.active .toc-dot`, and `.logo-orb`.
2. **Ambient radial fog blobs** (`.hero-glow` and `.rsvp-glow` behind the RSVP pivot word).
3. **Multi-stop linear gradients** on `.btn-primary`, `.bar > i`, `.doc-progress > i`, `.rp-track > i`, `.week-bars .hit`, and `ProgressRing`.
4. **Heavy uniform bubble rounding** (`26–34px` cards, `999px` search bar, `60×52` oval play button) replaced by concentric `6 / 10 / 14 / 20px` geometry.
5. **SaaS KPI card bloat & pastel icon tiles** (4 separate glass stat boxes + `.stat-icon.{flame,words,speed}` + 3 `.empty-features` glass pills).
6. **Generic AI greetings & landing-page copy** (`"Good afternoon"` greeting, `"Read faster. Remember more."`).
7. **`sparkles` icon cliché** on the RSVP Smart pacing toggle.
8. **Fake blur & SVG noise over opaque surfaces** (`.glass::after` grain on chrome, `.glass` on `.rsvp-dock` and `.search` causing muddy color bleed).
9. **Bouncy `scale(0.94)` `450ms` springs** on buttons, replaced by crisp `1px` tactile press (`120ms`).
