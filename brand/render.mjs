import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { Resvg } from '@resvg/resvg-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const webBrandDir = path.join(rootDir, 'web/public/brand');
const androidDir = path.join(__dirname, 'android');

fs.mkdirSync(webBrandDir, { recursive: true });
fs.mkdirSync(androidDir, { recursive: true });

// Canonical mark geometry on 64x64 viewBox (bounds: x=12..52.5, y=12..52)
function renderMarkSvg({ mode = 'metal', size = 512, paddingRatio = 0 } = {}) {
  // Default mark occupies 12..52 in 64x64 (~62.5%).
  // Optional extra paddingRatio shrinks the mark inward cleanly via viewBox expansion.
  const pad = (64 * paddingRatio) / (1 - 2 * paddingRatio);
  const vbMin = -pad;
  const vbSpan = 64 + 2 * pad;

  if (mode === 'white-silhouette') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbMin} ${vbMin} ${vbSpan} ${vbSpan}" width="${size}" height="${size}" fill="none">
      <path fill="#FFFFFF" d="M 14 12 H 51.2 A 1.4 1.4 0 0 1 52.5 13.9 L 50.1 19.1 A 1.5 1.5 0 0 1 48.7 20 H 40 V 22.8 A 2 2 0 0 1 36 22.8 V 20 H 21 V 50 A 2 2 0 0 1 19 52 H 14 A 2 2 0 0 1 12 50 V 14 A 2 2 0 0 1 14 12 Z"/>
      <path fill="#FFFFFF" d="M 19.5 28 H 32.25 A 7 7 0 0 0 32.25 36 H 19.5 Z"/>
      <rect x="36" y="39.5" width="4" height="12.5" rx="2" fill="#FFFFFF"/>
      <circle cx="38" cy="32" r="4.4" fill="#FFFFFF"/>
    </svg>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vbMin} ${vbMin} ${vbSpan} ${vbSpan}" width="${size}" height="${size}" fill="none">
    <defs>
      <linearGradient id="m" x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#FFFFFF"/>
        <stop offset="28%" stop-color="#E2E7F3"/>
        <stop offset="56%" stop-color="#9BA5BE"/>
        <stop offset="82%" stop-color="#CFD6E6"/>
        <stop offset="100%" stop-color="#F1F4FA"/>
      </linearGradient>
      <linearGradient id="rim" x1="12" y1="12" x2="50" y2="50" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.85"/>
        <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.1"/>
      </linearGradient>
      <linearGradient id="tick" x1="36" y1="39.5" x2="40" y2="52" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#E8ECF6"/>
        <stop offset="50%" stop-color="#A5B0C9"/>
        <stop offset="100%" stop-color="#DCE2F0"/>
      </linearGradient>
      <radialGradient id="coral" cx="38%" cy="32%" r="68%">
        <stop offset="0%" stop-color="#FF9475"/>
        <stop offset="48%" stop-color="#FF5A36"/>
        <stop offset="100%" stop-color="#E03D1A"/>
      </radialGradient>
    </defs>
    <path fill="url(#m)" d="M 14 12 H 51.2 A 1.4 1.4 0 0 1 52.5 13.9 L 50.1 19.1 A 1.5 1.5 0 0 1 48.7 20 H 40 V 22.8 A 2 2 0 0 1 36 22.8 V 20 H 21 V 50 A 2 2 0 0 1 19 52 H 14 A 2 2 0 0 1 12 50 V 14 A 2 2 0 0 1 14 12 Z"/>
    <path fill="url(#m)" d="M 19.5 28 H 32.25 A 7 7 0 0 0 32.25 36 H 19.5 Z"/>
    <path fill="none" stroke="url(#rim)" stroke-width="0.65" stroke-linecap="round" d="M 12.45 49.5 V 14.2 A 1.75 1.75 0 0 1 14.2 12.45 H 50.8"/>
    <rect x="36" y="39.5" width="4" height="12.5" rx="2" fill="url(#tick)"/>
    <circle cx="38" cy="32" r="4.4" fill="url(#coral)"/>
  </svg>`;
}

function rasterizeSvg(svgString, width, height = width) {
  const resvg = new Resvg(svgString, {
    fitTo: { mode: 'width', value: width },
    background: 'rgba(0,0,0,0)',
  });
  const rendered = resvg.render();
  return sharp(rendered.asPng()).resize(width, height).png().toBuffer();
}

// Deterministic xorshift32 PRNG for reproducible fine film grain
function addFineGrain(rgbaBuffer, width, height, amplitude = 5) {
  let state = 0x464c5558; // "FLUX"
  const out = Buffer.from(rgbaBuffer);
  for (let i = 0; i < width * height; i++) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    // Triangular-ish distribution in [-amplitude, +amplitude]
    const n1 = ((state & 0xff) / 255) - 0.5;
    const n2 = (((state >>> 8) & 0xff) / 255) - 0.5;
    const delta = Math.round((n1 + n2) * amplitude);
    const idx = i * 4;
    if (out[idx + 3] === 0) continue;
    out[idx] = Math.max(0, Math.min(255, out[idx] + delta));
    out[idx + 1] = Math.max(0, Math.min(255, out[idx + 1] + delta));
    out[idx + 2] = Math.max(0, Math.min(255, out[idx + 2] + delta));
  }
  return out;
}

// Builds atmospheric obsidian -> indigo -> plum backdrop with subtle warm-violet radial glow + organic grain
async function buildAppBackdrop(size, { shape = 'square', border = false, grainAmplitude = 5 } = {}) {
  const inset = shape === 'circle' ? Math.round(size * 0.015) : 0;
  const rectSize = size - inset * 2;
  const rx = shape === 'squircle' ? Math.round(size * 0.225) : shape === 'circle' ? Math.round(rectSize / 2) : 0;

  const bgSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
    <defs>
      <linearGradient id="bg-base" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#0B0D14"/>
        <stop offset="48%" stop-color="#161B2E"/>
        <stop offset="100%" stop-color="#261C38"/>
      </linearGradient>
      <radialGradient id="bg-violet" cx="68%" cy="62%" r="62%">
        <stop offset="0%" stop-color="#4B2B72" stop-opacity="0.58"/>
        <stop offset="52%" stop-color="#261C38" stop-opacity="0.24"/>
        <stop offset="100%" stop-color="#0B0D14" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="bg-indigo" cx="22%" cy="20%" r="55%">
        <stop offset="0%" stop-color="#1F2948" stop-opacity="0.55"/>
        <stop offset="100%" stop-color="#0B0D14" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="bg-coral-kiss" cx="56%" cy="50%" r="36%">
        <stop offset="0%" stop-color="#FF5A36" stop-opacity="0.09"/>
        <stop offset="60%" stop-color="#7A2E4D" stop-opacity="0.04"/>
        <stop offset="100%" stop-color="#0B0D14" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect x="${inset}" y="${inset}" width="${rectSize}" height="${rectSize}" rx="${rx}" fill="url(#bg-base)"/>
    <rect x="${inset}" y="${inset}" width="${rectSize}" height="${rectSize}" rx="${rx}" fill="url(#bg-indigo)"/>
    <rect x="${inset}" y="${inset}" width="${rectSize}" height="${rectSize}" rx="${rx}" fill="url(#bg-violet)"/>
    <rect x="${inset}" y="${inset}" width="${rectSize}" height="${rectSize}" rx="${rx}" fill="url(#bg-coral-kiss)"/>
    ${border ? `<rect x="${inset + size * 0.006}" y="${inset + size * 0.006}" width="${rectSize - size * 0.012}" height="${rectSize - size * 0.012}" rx="${Math.max(0, rx - size * 0.006)}" fill="none" stroke="#FFFFFF" stroke-opacity="0.11" stroke-width="${Math.max(1, size * 0.004)}"/>` : ''}
  </svg>`;

  const rawBuf = await rasterizeSvg(bgSvg, size, size);
  const { data, info } = await sharp(rawBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

  // For huge splash (2732), tile a 683x683 grain or generate directly (2732^2 is 7.4M pixels -> ~60ms in V8)
  const grained = addFineGrain(data, info.width, info.height, grainAmplitude);
  return sharp(grained, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

// Enforce pure RGB=(255,255,255) on all non-transparent pixels for clean shader/monochrome masks
async function forcePureWhiteMask(pngBuffer) {
  const { data, info } = await sharp(pngBuffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 0) {
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
    } else {
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
    }
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

async function renderIcon({ outPath, size, shape = 'square', border = false, markScale = 1.0, grainAmplitude = 5 }) {
  const bg = await buildAppBackdrop(size, { shape, border, grainAmplitude });
  const markSize = Math.round(size * markScale);
  const markBuf = await rasterizeSvg(renderMarkSvg({ mode: 'metal', size: markSize }), markSize, markSize);
  const offset = Math.round((size - markSize) / 2);

  await sharp(bg)
    .composite([{ input: markBuf, left: offset, top: offset }])
    .png({ compressionLevel: 9 })
    .toFile(outPath);
}

async function verifyOutputs() {
  const checks = [];

  // 1. Verify logo-mask.png (1024x1024, pure white on transparent, generous padding)
  {
    const { data, info } = await sharp(path.join(webBrandDir, 'logo-mask.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    if (info.width !== 1024 || info.height !== 1024) throw new Error(`logo-mask size ${info.width}x${info.height}`);
    let nonWhite = 0;
    let edgeOpaque = 0;
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        const i = (y * info.width + x) * 4;
        const a = data[i + 3];
        if (a > 0) {
          if (data[i] !== 255 || data[i + 1] !== 255 || data[i + 2] !== 255) nonWhite++;
          if (x < 64 || x >= 960 || y < 64 || y >= 960) edgeOpaque++;
        }
      }
    }
    if (nonWhite > 0 || edgeOpaque > 0) {
      throw new Error(`logo-mask failed purity check: nonWhite=${nonWhite}, edgeOpaque=${edgeOpaque}`);
    }
    checks.push('logo-mask.png: 1024x1024 pure #FFFFFF on transparent, >64px edge padding OK');
  }

  // 2. Verify Android adaptive foreground & monochrome stay strictly inside 66% safe circle (r <= 142.56px of 432x432)
  for (const name of ['ic_launcher_foreground.png', 'ic_launcher_monochrome.png']) {
    const p = path.join(androidDir, name);
    const { data, info } = await sharp(p).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    if (info.width !== 432 || info.height !== 432) throw new Error(`${name} wrong size`);
    const cx = 216, cy = 216;
    const maxSafeR = 432 * 0.66 * 0.5; // 142.56px
    let maxDist = 0;
    let outsideCount = 0;
    let nonWhite = 0;
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        const i = (y * info.width + x) * 4;
        if (data[i + 3] > 5) {
          const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
          if (d > maxDist) maxDist = d;
          if (d > maxSafeR) outsideCount++;
          if (name.includes('monochrome') && (data[i] !== 255 || data[i + 1] !== 255 || data[i + 2] !== 255)) {
            nonWhite++;
          }
        }
      }
    }
    if (outsideCount > 0 || nonWhite > 0) {
      throw new Error(`${name} failed check: outsideCount=${outsideCount}, maxDist=${maxDist.toFixed(1)}, nonWhite=${nonWhite}`);
    }
    checks.push(`${name}: 432x432, maxDist=${maxDist.toFixed(1)}px <= ${maxSafeR.toFixed(1)}px (66% safe circle) OK`);
  }

  // 3. Verify dimensions of all other PNGs
  const expectedSizes = [
    [path.join(webBrandDir, 'favicon-32.png'), 32, 32],
    [path.join(webBrandDir, 'apple-touch-icon.png'), 180, 180],
    [path.join(webBrandDir, 'icon-192.png'), 192, 192],
    [path.join(webBrandDir, 'icon-512.png'), 512, 512],
    [path.join(webBrandDir, 'icon-maskable-512.png'), 512, 512],
    [path.join(androidDir, 'ic_launcher_background.png'), 432, 432],
    [path.join(androidDir, 'ic_launcher.png'), 512, 512],
    [path.join(androidDir, 'ic_launcher_round.png'), 512, 512],
    [path.join(androidDir, 'splash.png'), 2732, 2732],
  ];
  for (const [filePath, w, h] of expectedSizes) {
    const meta = await sharp(filePath).metadata();
    if (meta.width !== w || meta.height !== h) {
      throw new Error(`${path.relative(rootDir, filePath)} expected ${w}x${h}, got ${meta.width}x${meta.height}`);
    }
    checks.push(`${path.relative(rootDir, filePath)}: ${w}x${h} OK`);
  }

  return checks;
}

async function generatePreviewSheet() {
  const W = 1800;
  const H = 1660;

  // Checkerboard tile for transparent assets
  const checkerSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160">
    <defs>
      <pattern id="chk" width="16" height="16" patternUnits="userSpaceOnUse">
        <rect width="16" height="16" fill="#181C2B"/>
        <rect width="8" height="8" fill="#23283D"/>
        <rect x="8" y="8" width="8" height="8" fill="#23283D"/>
      </pattern>
    </defs>
    <rect width="160" height="160" rx="16" fill="url(#chk)"/>
  </svg>`;
  const checker160 = await rasterizeSvg(checkerSvg, 160, 160);
  const checker140 = await sharp(checker160).resize(140, 140).png().toBuffer();

  // Read SVG sources
  const markPrimary = fs.readFileSync(path.join(__dirname, 'logo-mark.svg'), 'utf8');
  const markDark = fs.readFileSync(path.join(__dirname, 'logo-mark-dark.svg'), 'utf8');
  const markLight = fs.readFileSync(path.join(__dirname, 'logo-mark-light.svg'), 'utf8');
  const wmPrimary = fs.readFileSync(path.join(__dirname, 'logo-wordmark.svg'), 'utf8');
  const wmDark = fs.readFileSync(path.join(__dirname, 'logo-wordmark-dark.svg'), 'utf8');
  const wmLight = fs.readFileSync(path.join(__dirname, 'logo-wordmark-light.svg'), 'utf8');
  const favSvg = fs.readFileSync(path.join(rootDir, 'web/public/favicon.svg'), 'utf8');

  const baseSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <linearGradient id="sheet-bg" x1="0" y1="0" x2="${W}" y2="${H}" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#090B12"/>
        <stop offset="55%" stop-color="#101423"/>
        <stop offset="100%" stop-color="#181226"/>
      </linearGradient>
      <linearGradient id="dark-wall" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0E1220"/>
        <stop offset="50%" stop-color="#1B1F36"/>
        <stop offset="100%" stop-color="#2A1D3D"/>
      </linearGradient>
      <linearGradient id="light-wall" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#E8EDF7"/>
        <stop offset="50%" stop-color="#DDE4F2"/>
        <stop offset="100%" stop-color="#EAE3F3"/>
      </linearGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#sheet-bg)"/>

    <!-- Header -->
    <text x="56" y="54" fill="#F4F6FC" font-family="system-ui, -apple-system, sans-serif" font-size="26" font-weight="700" letter-spacing="-0.5">FLUX READER v2 — BRAND &amp; ICON CONTACT SHEET</text>
    <text x="56" y="80" fill="#8D96B2" font-family="system-ui, -apple-system, sans-serif" font-size="14">Geometric F + Vertical ORP Crosshair Notch  |  Liquid-Metal Silver + Coral (#FF5A36)  |  Obsidian / Indigo / Plum (#0B0D14 · #161B2E · #261C38)</text>

    <!-- Section 1: Marks & Wordmarks -->
    <text x="56" y="122" fill="#9AA4C2" font-family="system-ui, sans-serif" font-size="13" font-weight="600" letter-spacing="1">01 · VECTOR MARKS &amp; WORDMARKS (DARK &amp; LIGHT VARIANTS)</text>
    <rect x="56" y="136" width="1120" height="230" rx="18" fill="#0B0D14" stroke="#232940"/>
    <text x="150" y="346" fill="#7D86A3" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">logo-mark.svg</text>
    <text x="320" y="346" fill="#7D86A3" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">logo-mark-dark.svg</text>
    <text x="595" y="346" fill="#7D86A3" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">logo-wordmark.svg</text>
    <text x="975" y="346" fill="#7D86A3" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">logo-wordmark-dark.svg</text>

    <rect x="1196" y="136" width="548" height="230" rx="18" fill="#F4F6FA" stroke="#D7DCE8"/>
    <text x="1292" y="346" fill="#4B5470" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">logo-mark-light.svg</text>
    <text x="1560" y="346" fill="#4B5470" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">logo-wordmark-light.svg</text>

    <!-- Section 2: LiquidMetal Mask & Favicon Readability -->
    <text x="56" y="408" fill="#9AA4C2" font-family="system-ui, sans-serif" font-size="13" font-weight="600" letter-spacing="1">02 · SHADER MASK (1024px) &amp; FAVICON LEGIBILITY (16px / 32px / 48px ON DARK &amp; LIGHT CHROME)</text>
    <rect x="56" y="422" width="380" height="240" rx="18" fill="#121624" stroke="#232940"/>
    <text x="246" y="644" fill="#8D96B2" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">logo-mask.png (1024x1024 pure #FFF on alpha)</text>

    <rect x="456" y="422" width="634" height="240" rx="18" fill="#141824" stroke="#252C44"/>
    <text x="484" y="452" fill="#8D96B2" font-family="system-ui, sans-serif" font-size="12" font-weight="600">DARK BROWSER TAB CHROME</text>
    <rect x="484" y="472" width="210" height="40" rx="10" fill="#202638" stroke="#303854"/>
    <text x="530" y="497" fill="#E6EAF4" font-family="system-ui, sans-serif" font-size="13">Flux Reader — 16px</text>
    <text x="534" y="616" fill="#7D86A3" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">16px (1:1)</text>
    <text x="640" y="616" fill="#7D86A3" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">16px (4x zoom)</text>
    <text x="774" y="616" fill="#7D86A3" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">32px PNG</text>
    <text x="890" y="616" fill="#7D86A3" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">48px SVG</text>
    <text x="1008" y="616" fill="#7D86A3" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">64px SVG</text>

    <rect x="1110" y="422" width="634" height="240" rx="18" fill="#E9EDF5" stroke="#CFD6E4"/>
    <text x="1138" y="452" fill="#4B5470" font-family="system-ui, sans-serif" font-size="12" font-weight="600">LIGHT BROWSER TAB CHROME</text>
    <rect x="1138" y="472" width="210" height="40" rx="10" fill="#FFFFFF" stroke="#D4DCEB"/>
    <text x="1184" y="497" fill="#181C2A" font-family="system-ui, sans-serif" font-size="13">Flux Reader — 16px</text>
    <text x="1188" y="616" fill="#4B5470" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">16px (1:1)</text>
    <text x="1294" y="616" fill="#4B5470" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">16px (4x zoom)</text>
    <text x="1428" y="616" fill="#4B5470" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">32px PNG</text>
    <text x="1544" y="616" fill="#4B5470" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">48px SVG</text>
    <text x="1662" y="616" fill="#4B5470" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">64px SVG</text>

    <!-- Section 3: Web / PWA Icons -->
    <text x="56" y="704" fill="#9AA4C2" font-family="system-ui, sans-serif" font-size="13" font-weight="600" letter-spacing="1">03 · WEB &amp; iOS APP ICONS (web/public/brand/*)</text>
    <rect x="56" y="718" width="1688" height="230" rx="18" fill="#121624" stroke="#232940"/>
    <text x="174" y="928" fill="#8D96B2" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">apple-touch-icon.png (180)</text>
    <text x="410" y="928" fill="#8D96B2" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">icon-192.png (192)</text>
    <text x="650" y="928" fill="#8D96B2" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">icon-512.png (512)</text>
    <text x="930" y="928" fill="#8D96B2" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">icon-maskable-512.png (80% safe circle)</text>
    <text x="1220" y="928" fill="#8D96B2" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">Maskable circle crop</text>
    <text x="1480" y="928" fill="#8D96B2" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">Maskable squircle crop</text>

    <!-- Section 4: Android Adaptive, Legacy & Splash -->
    <text x="56" y="990" fill="#9AA4C2" font-family="system-ui, sans-serif" font-size="13" font-weight="600" letter-spacing="1">04 · ANDROID ADAPTIVE (432px · 66% SAFE ZONE), LEGACY (512px) &amp; SPLASH (2732px)</text>
    <rect x="56" y="1004" width="1688" height="240" rx="18" fill="#121624" stroke="#232940"/>
    <text x="168" y="1224" fill="#8D96B2" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">ic_launcher_background</text>
    <text x="390" y="1224" fill="#8D96B2" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">foreground (66% safe circle)</text>
    <text x="615" y="1224" fill="#8D96B2" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">monochrome (432)</text>
    <text x="840" y="1224" fill="#8D96B2" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">adaptive composite</text>
    <text x="1065" y="1224" fill="#8D96B2" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">ic_launcher.png (512)</text>
    <text x="1290" y="1224" fill="#8D96B2" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">ic_launcher_round.png (512)</text>
    <text x="1555" y="1224" fill="#8D96B2" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">splash.png (2732)</text>

    <!-- Section 5: Home Screen Context Mockups -->
    <text x="56" y="1286" fill="#9AA4C2" font-family="system-ui, sans-serif" font-size="13" font-weight="600" letter-spacing="1">05 · HOME-SCREEN CONTEXT PREVIEW (DARK &amp; LIGHT WALLPAPERS)</text>
    <!-- Dark wallpaper card -->
    <rect x="56" y="1300" width="826" height="310" rx="22" fill="url(#dark-wall)" stroke="#2E3654"/>
    <text x="88" y="1334" fill="#A0AAC8" font-family="system-ui, sans-serif" font-size="12" font-weight="600">DARK HOME SCREEN</text>
    <!-- Sibling placeholder app icons -->
    <rect x="130" y="1378" width="96" height="96" rx="22" fill="#23283E" stroke="#363E5E"/>
    <rect x="156" y="1404" width="44" height="44" rx="10" fill="#465178" opacity="0.5"/>
    <text x="178" y="1496" fill="#B5BED8" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">Notes</text>

    <rect x="276" y="1378" width="96" height="96" rx="22" fill="#1E273B" stroke="#323F5C"/>
    <circle cx="324" cy="1426" r="22" fill="#3D7099" opacity="0.65"/>
    <text x="324" y="1496" fill="#B5BED8" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">Browser</text>

    <!-- Flux Icon goes at x=422, y=1378 -->
    <text x="470" y="1496" fill="#FFFFFF" font-family="system-ui, sans-serif" font-size="13" font-weight="600" text-anchor="middle">Flux</text>

    <rect x="568" y="1378" width="96" height="96" rx="22" fill="#272038" stroke="#3D3157"/>
    <rect x="594" y="1404" width="44" height="44" rx="22" fill="#7D56B8" opacity="0.55"/>
    <text x="616" y="1496" fill="#B5BED8" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">Music</text>

    <rect x="714" y="1378" width="96" height="96" rx="22" fill="#1D2233" stroke="#303854"/>
    <rect x="742" y="1406" width="40" height="40" rx="10" fill="#636D8E" opacity="0.5"/>
    <text x="762" y="1496" fill="#B5BED8" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">Files</text>

    <!-- Dock bar dark -->
    <rect x="214" y="1532" width="510" height="60" rx="20" fill="#FFFFFF" fill-opacity="0.06" stroke="#FFFFFF" stroke-opacity="0.1"/>
    <rect x="248" y="1544" width="36" height="36" rx="9" fill="#3B82F6" opacity="0.55"/>
    <rect x="330" y="1544" width="36" height="36" rx="9" fill="#10B981" opacity="0.55"/>
    <rect x="572" y="1544" width="36" height="36" rx="9" fill="#8B5CF6" opacity="0.55"/>
    <rect x="654" y="1544" width="36" height="36" rx="9" fill="#64748B" opacity="0.55"/>

    <!-- Light wallpaper card -->
    <rect x="918" y="1300" width="826" height="310" rx="22" fill="url(#light-wall)" stroke="#C8D0E2"/>
    <text x="950" y="1334" fill="#4D5670" font-family="system-ui, sans-serif" font-size="12" font-weight="600">LIGHT HOME SCREEN</text>

    <rect x="992" y="1378" width="96" height="96" rx="22" fill="#FFFFFF" stroke="#D5DCEB"/>
    <rect x="1018" y="1404" width="44" height="44" rx="10" fill="#CBD4E8"/>
    <text x="1040" y="1496" fill="#2A3147" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">Notes</text>

    <rect x="1138" y="1378" width="96" height="96" rx="22" fill="#F8FAFF" stroke="#D5DCEB"/>
    <circle cx="1186" cy="1426" r="22" fill="#6AA8E8"/>
    <text x="1186" y="1496" fill="#2A3147" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">Browser</text>

    <!-- Flux Icon goes at x=1284, y=1378 -->
    <text x="1332" y="1496" fill="#111422" font-family="system-ui, sans-serif" font-size="13" font-weight="700" text-anchor="middle">Flux</text>

    <rect x="1430" y="1378" width="96" height="96" rx="22" fill="#FAF6FF" stroke="#DED6EB"/>
    <rect x="1456" y="1404" width="44" height="44" rx="22" fill="#A682E8"/>
    <text x="1478" y="1496" fill="#2A3147" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">Music</text>

    <rect x="1576" y="1378" width="96" height="96" rx="22" fill="#FFFFFF" stroke="#D5DCEB"/>
    <rect x="1604" y="1406" width="40" height="40" rx="10" fill="#8B96B5"/>
    <text x="1624" y="1496" fill="#2A3147" font-family="system-ui, sans-serif" font-size="12" text-anchor="middle">Files</text>

    <!-- Dock bar light -->
    <rect x="1076" y="1532" width="510" height="60" rx="20" fill="#FFFFFF" fill-opacity="0.55" stroke="#FFFFFF" stroke-opacity="0.8"/>
    <rect x="1110" y="1544" width="36" height="36" rx="9" fill="#3B82F6" opacity="0.7"/>
    <rect x="1192" y="1544" width="36" height="36" rx="9" fill="#10B981" opacity="0.7"/>
    <rect x="1434" y="1544" width="36" height="36" rx="9" fill="#8B5CF6" opacity="0.7"/>
    <rect x="1516" y="1544" width="36" height="36" rx="9" fill="#64748B" opacity="0.7"/>
  </svg>`;

  const baseBuf = await rasterizeSvg(baseSvg, W, H);
  const comp = [];

  // Row 1 renders
  comp.push({ input: await rasterizeSvg(markPrimary, 140, 140), left: 80, top: 170 });
  comp.push({ input: await rasterizeSvg(markDark, 140, 140), left: 250, top: 170 });
  comp.push({ input: await rasterizeSvg(wmPrimary, 360, 125), left: 415, top: 178 });
  comp.push({ input: await rasterizeSvg(wmDark, 360, 125), left: 795, top: 178 });
  comp.push({ input: await rasterizeSvg(markLight, 140, 140), left: 1222, top: 170 });
  comp.push({ input: await rasterizeSvg(wmLight, 340, 118), left: 1388, top: 181 });

  // Row 2: Mask + Favicons
  comp.push({ input: checker160, left: 166, top: 446 });
  const maskThumb = await sharp(path.join(webBrandDir, 'logo-mask.png')).resize(160, 160).png().toBuffer();
  comp.push({ input: maskThumb, left: 166, top: 446 });

  const fav16 = await rasterizeSvg(favSvg, 16, 16);
  const fav16Zoom = await sharp(fav16).resize(64, 64, { kernel: 'nearest' }).png().toBuffer();
  const fav32 = await sharp(path.join(webBrandDir, 'favicon-32.png')).png().toBuffer();
  const fav48 = await rasterizeSvg(favSvg, 48, 48);
  const fav64 = await rasterizeSvg(favSvg, 64, 64);

  // Dark tab + scales
  comp.push({ input: fav16, left: 498, top: 484 });
  comp.push({ input: fav16, left: 526, top: 562 });
  comp.push({ input: fav16Zoom, left: 608, top: 534 });
  comp.push({ input: fav32, left: 758, top: 554 });
  comp.push({ input: fav48, left: 866, top: 546 });
  comp.push({ input: fav64, left: 976, top: 538 });

  // Light tab + scales
  comp.push({ input: fav16, left: 1152, top: 484 });
  comp.push({ input: fav16, left: 1180, top: 562 });
  comp.push({ input: fav16Zoom, left: 1262, top: 534 });
  comp.push({ input: fav32, left: 1412, top: 554 });
  comp.push({ input: fav48, left: 1520, top: 546 });
  comp.push({ input: fav64, left: 1630, top: 538 });

  // Row 3: Web & iOS Icons
  const appleThumb = await sharp(path.join(webBrandDir, 'apple-touch-icon.png')).resize(140, 140).png().toBuffer();
  const icon192Thumb = await sharp(path.join(webBrandDir, 'icon-192.png')).resize(140, 140).png().toBuffer();
  const icon512Thumb = await sharp(path.join(webBrandDir, 'icon-512.png')).resize(140, 140).png().toBuffer();
  const maskableThumb = await sharp(path.join(webBrandDir, 'icon-maskable-512.png')).resize(140, 140).png().toBuffer();

  const safe80Overlay = await rasterizeSvg(
    `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140">
      <circle cx="70" cy="70" r="56" fill="none" stroke="#FF5A36" stroke-width="1.5" stroke-dasharray="5 4"/>
    </svg>`,
    140,
    140
  );
  const circleMask140 = await rasterizeSvg(
    `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140"><circle cx="70" cy="70" r="70" fill="#fff"/></svg>`,
    140,
    140
  );
  const squircleMask140 = await rasterizeSvg(
    `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140"><rect width="140" height="140" rx="32" fill="#fff"/></svg>`,
    140,
    140
  );
  const maskableCircle = await sharp(maskableThumb).composite([{ input: circleMask140, blend: 'dest-in' }]).png().toBuffer();
  const maskableSquircle = await sharp(maskableThumb).composite([{ input: squircleMask140, blend: 'dest-in' }]).png().toBuffer();

  comp.push({ input: appleThumb, left: 104, top: 750 });
  comp.push({ input: icon192Thumb, left: 340, top: 750 });
  comp.push({ input: icon512Thumb, left: 580, top: 750 });
  comp.push({ input: maskableThumb, left: 860, top: 750 });
  comp.push({ input: safe80Overlay, left: 860, top: 750 });
  comp.push({ input: maskableCircle, left: 1150, top: 750 });
  comp.push({ input: maskableSquircle, left: 1410, top: 750 });

  // Row 4: Android Adaptive + Legacy + Splash
  const bgThumb = await sharp(path.join(androidDir, 'ic_launcher_background.png')).resize(140, 140).png().toBuffer();
  const fgThumb = await sharp(path.join(androidDir, 'ic_launcher_foreground.png')).resize(140, 140).png().toBuffer();
  const monoThumb = await sharp(path.join(androidDir, 'ic_launcher_monochrome.png')).resize(140, 140).png().toBuffer();
  const safe66Overlay = await rasterizeSvg(
    `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140">
      <circle cx="70" cy="70" r="46.2" fill="none" stroke="#FF5A36" stroke-width="1.5" stroke-dasharray="5 4"/>
    </svg>`,
    140,
    140
  );
  const adaptiveComposite = await sharp(bgThumb)
    .composite([{ input: fgThumb }, { input: squircleMask140, blend: 'dest-in' }])
    .png()
    .toBuffer();

  const legacySqThumb = await sharp(path.join(androidDir, 'ic_launcher.png')).resize(140, 140).png().toBuffer();
  const legacyRdThumb = await sharp(path.join(androidDir, 'ic_launcher_round.png')).resize(140, 140).png().toBuffer();
  const splashThumb = await sharp(path.join(androidDir, 'splash.png')).resize(140, 140).png().toBuffer();

  comp.push({ input: bgThumb, left: 98, top: 1034 });
  comp.push({ input: checker140, left: 320, top: 1034 });
  comp.push({ input: fgThumb, left: 320, top: 1034 });
  comp.push({ input: safe66Overlay, left: 320, top: 1034 });
  comp.push({ input: checker140, left: 545, top: 1034 });
  comp.push({ input: monoThumb, left: 545, top: 1034 });
  comp.push({ input: adaptiveComposite, left: 770, top: 1034 });
  comp.push({ input: legacySqThumb, left: 995, top: 1034 });
  comp.push({ input: legacyRdThumb, left: 1220, top: 1034 });
  comp.push({ input: splashThumb, left: 1485, top: 1034 });

  // Row 5: Home screen icons (96x96 + 36x36 dock)
  const fluxHome96 = await sharp(path.join(webBrandDir, 'icon-512.png')).resize(96, 96).png().toBuffer();
  const fluxDock36 = await sharp(path.join(webBrandDir, 'icon-192.png')).resize(36, 36).png().toBuffer();

  comp.push({ input: fluxHome96, left: 422, top: 1378 });
  comp.push({ input: fluxDock36, left: 451, top: 1544 });

  comp.push({ input: fluxHome96, left: 1284, top: 1378 });
  comp.push({ input: fluxDock36, left: 1313, top: 1544 });

  await sharp(baseBuf)
    .composite(comp)
    .png({ compressionLevel: 9 })
    .toFile(path.join(__dirname, 'preview.png'));
}

(async () => {
  console.log('Rendering Flux Reader brand PNG assets...');

  // 1. Web liquid-metal mask (1024x1024 pure white on transparent, centered with ~19% padding -> mark spans ~62.5%)
  const rawMask = await rasterizeSvg(renderMarkSvg({ mode: 'white-silhouette', size: 1024 }), 1024, 1024);
  const pureMask = await forcePureWhiteMask(rawMask);
  fs.writeFileSync(path.join(webBrandDir, 'logo-mask.png'), pureMask);

  // 2. Web favicon-32.png (rendered directly from web/public/favicon.svg for 1:1 parity)
  const faviconSvg = fs.readFileSync(path.join(rootDir, 'web/public/favicon.svg'), 'utf8');
  const fav32Buf = await rasterizeSvg(faviconSvg, 32, 32);
  await sharp(fav32Buf).png({ compressionLevel: 9 }).toFile(path.join(webBrandDir, 'favicon-32.png'));

  // 3. Apple Touch Icon (180x180 opaque full-bleed square)
  await renderIcon({
    outPath: path.join(webBrandDir, 'apple-touch-icon.png'),
    size: 180,
    shape: 'square',
    border: false,
    markScale: 0.85,
    grainAmplitude: 4,
  });

  // 4. Web App Icons (192, 512 squircle tiles + 512 maskable full-bleed with safe-zone scaling)
  await renderIcon({
    outPath: path.join(webBrandDir, 'icon-192.png'),
    size: 192,
    shape: 'squircle',
    border: true,
    markScale: 0.85,
    grainAmplitude: 4,
  });
  await renderIcon({
    outPath: path.join(webBrandDir, 'icon-512.png'),
    size: 512,
    shape: 'squircle',
    border: true,
    markScale: 0.85,
    grainAmplitude: 5,
  });
  await renderIcon({
    outPath: path.join(webBrandDir, 'icon-maskable-512.png'),
    size: 512,
    shape: 'square',
    border: false,
    markScale: 0.74, // Mark occupies ~46% of canvas -> well inside 80% & even 66% maskable safe circles
    grainAmplitude: 5,
  });

  // 5. Android Adaptive Icon layers (432x432)
  // Mark occupies 12..52 (62.5%) of SVG; scaling SVG to 264px inside 432x432 puts corner radius at ~116px < 132px (61%) & 142.5px (66%)
  const adaptiveBox = 264;
  const adaptiveOffset = Math.round((432 - adaptiveBox) / 2); // 84px

  const fgMark = await rasterizeSvg(renderMarkSvg({ mode: 'metal', size: adaptiveBox }), adaptiveBox, adaptiveBox);
  await sharp({
    create: { width: 432, height: 432, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: fgMark, left: adaptiveOffset, top: adaptiveOffset }])
    .png({ compressionLevel: 9 })
    .toFile(path.join(androidDir, 'ic_launcher_foreground.png'));

  const monoRaw = await rasterizeSvg(renderMarkSvg({ mode: 'white-silhouette', size: adaptiveBox }), adaptiveBox, adaptiveBox);
  const monoPure = await forcePureWhiteMask(monoRaw);
  await sharp({
    create: { width: 432, height: 432, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: monoPure, left: adaptiveOffset, top: adaptiveOffset }])
    .png({ compressionLevel: 9 })
    .toFile(path.join(androidDir, 'ic_launcher_monochrome.png'));

  const adaptiveBg = await buildAppBackdrop(432, { shape: 'square', border: false, grainAmplitude: 5 });
  await sharp(adaptiveBg).png({ compressionLevel: 9 }).toFile(path.join(androidDir, 'ic_launcher_background.png'));

  // 6. Android Legacy Icons (512x512 square & round)
  await renderIcon({
    outPath: path.join(androidDir, 'ic_launcher.png'),
    size: 512,
    shape: 'squircle',
    border: true,
    markScale: 0.85,
    grainAmplitude: 5,
  });
  await renderIcon({
    outPath: path.join(androidDir, 'ic_launcher_round.png'),
    size: 512,
    shape: 'circle',
    border: true,
    markScale: 0.80,
    grainAmplitude: 5,
  });

  // 7. Android / App Splash Screen (2732x2732)
  await renderIcon({
    outPath: path.join(androidDir, 'splash.png'),
    size: 2732,
    shape: 'square',
    border: false,
    markScale: 0.28, // Centered crisp hero mark (~480px mark inside 2732x2732 canvas)
    grainAmplitude: 4,
  });

  const checks = await verifyOutputs();
  await generatePreviewSheet();
  checks.push('brand/preview.png: 1800x1660 contact sheet OK');
  console.log('\nVerification passed:');
  for (const c of checks) console.log('  ✓', c);
})();
