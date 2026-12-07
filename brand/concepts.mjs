import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { Resvg } from '@resvg/resvg-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function rasterizeSvg(svgString, width, height = width) {
  const resvg = new Resvg(svgString, {
    fitTo: { mode: 'width', value: width },
    background: 'rgba(0,0,0,0)',
  });
  const rendered = resvg.render();
  return sharp(rendered.asPng()).resize(width, height).png().toBuffer();
}

function defsFor(mode, uid) {
  if (mode === 'white') {
    return { defs: '', main: '#FFFFFF', sub: '#FFFFFF', coral: '#FFFFFF' };
  }
  if (mode === 'light') {
    return {
      defs: `<defs>
        <linearGradient id="${uid}-ink" x1="10" y1="12" x2="54" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#1D2236"/>
          <stop offset="55%" stop-color="#111422"/>
          <stop offset="100%" stop-color="#241B38"/>
        </linearGradient>
        <radialGradient id="${uid}-coral" cx="38%" cy="32%" r="68%">
          <stop offset="0%" stop-color="#FF8566"/>
          <stop offset="50%" stop-color="#FF5A36"/>
          <stop offset="100%" stop-color="#DB3916"/>
        </radialGradient>
      </defs>`,
      main: `url(#${uid}-ink)`,
      sub: `url(#${uid}-ink)`,
      coral: `url(#${uid}-coral)`,
    };
  }
  return {
    defs: `<defs>
      <linearGradient id="${uid}-metal" x1="10" y1="10" x2="54" y2="54" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#FFFFFF"/>
        <stop offset="28%" stop-color="#E2E7F3"/>
        <stop offset="56%" stop-color="#9BA5BE"/>
        <stop offset="82%" stop-color="#CFD6E6"/>
        <stop offset="100%" stop-color="#F1F4FA"/>
      </linearGradient>
      <radialGradient id="${uid}-coral" cx="38%" cy="32%" r="68%">
        <stop offset="0%" stop-color="#FF9475"/>
        <stop offset="48%" stop-color="#FF5A36"/>
        <stop offset="100%" stop-color="#E03D1A"/>
      </radialGradient>
    </defs>`,
    main: `url(#${uid}-metal)`,
    sub: `url(#${uid}-metal)`,
    coral: `url(#${uid}-coral)`,
  };
}

// Concept 1: Twin Flux Ribbons — 2 bold smooth S-wave strokes + coral crest orb
function concept1Svg(mode = 'dark', size = 256) {
  const { defs, main, coral } = defsFor(mode, `c1-${mode}`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}" fill="none">
    ${defs}
    <!-- Upper S-wave -->
    <path d="M 12 27.5 C 18 16.5, 26 16.5, 32 25.5 C 38 34.5, 46 34.5, 52 23.5" stroke="${main}" stroke-width="6.5" stroke-linecap="round"/>
    <!-- Lower S-wave -->
    <path d="M 12 41.5 C 18 30.5, 26 30.5, 32 39.5 C 38 48.5, 46 48.5, 52 37.5" stroke="${main}" stroke-width="6.5" stroke-linecap="round"/>
    <!-- Focal coral orb riding above the leading trough -->
    <circle cx="43" cy="17.5" r="3.8" fill="${coral}"/>
  </svg>`;
}

// Concept 2: Triple Surge — 3 clean parallel rhythmic waves rising forward, middle/top accent
function concept2Svg(mode = 'dark', size = 256) {
  const { defs, main, coral } = defsFor(mode, `c2-${mode}`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}" fill="none">
    ${defs}
    <!-- Top short crest wave -->
    <path d="M 17 20 C 23 13, 30 13, 36 19 C 41 24, 47 23, 51 18" stroke="${main}" stroke-width="5.6" stroke-linecap="round"/>
    <!-- Middle primary wave -->
    <path d="M 11 33 C 18 24, 26 24, 33 32 C 40 40, 47 40, 53 31" stroke="${main}" stroke-width="6.2" stroke-linecap="round"/>
    <!-- Bottom trailing wave -->
    <path d="M 13 46 C 19 39, 26 39, 32 45 C 38 51, 44 51, 49 45" stroke="${main}" stroke-width="5.6" stroke-linecap="round"/>
    <!-- Coral focal dot nestled at leading crest -->
    <circle cx="15" cy="21" r="3.8" fill="${coral}"/>
  </svg>`;
}

// Concept 3: Sculpted Crest & Current — one bold tapered wave ribbon + sleek under-current + coral eye
function concept3Svg(mode = 'dark', size = 256) {
  const { defs, main, coral } = defsFor(mode, `c3-${mode}`);
  // Tapered sculptural wave: rises smoothly to a thick crest, flows down to a sleek tail
  const crestPath = `M 11 33
    C 14 20, 24 14, 34 19
    C 41 22.5, 45 26, 52 21.5
    C 53.6 20.4, 55.0 22.3, 53.5 24.1
    C 47.5 31.0, 39.5 31.8, 31.5 27.6
    C 24.5 24.0, 18.0 27.0, 14.8 34.8
    C 13.8 37.2, 10.3 36.2, 11 33 Z`;
  const currentPath = `M 14 44.5
    C 20 38.5, 27 38.5, 33.5 43.0
    C 40 47.5, 46.5 47.0, 52.5 40.5`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}" fill="none">
    ${defs}
    <path fill="${main}" d="${crestPath}"/>
    <path d="${currentPath}" stroke="${main}" stroke-width="5.6" stroke-linecap="round"/>
    <circle cx="33.5" cy="34.5" r="3.9" fill="${coral}"/>
  </svg>`;
}

const concepts = [
  { name: 'Concept A — Twin Flux Ribbons', desc: '2 bold smooth S-waves + coral crest orb', fn: concept1Svg },
  { name: 'Concept B — Triple Surge', desc: '3 rhythmic cascading wave strokes + coral orb', fn: concept2Svg },
  { name: 'Concept C — Sculpted Crest &amp; Current', desc: '1 tapered wave crest + under-current + coral eye', fn: concept3Svg },
];

(async () => {
  const W = 1600;
  const H = 1320;

  const bgSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <rect width="${W}" height="${H}" fill="#0A0C13"/>
    <text x="48" y="48" fill="#F4F6FC" font-family="system-ui, -apple-system, sans-serif" font-size="24" font-weight="700">FLUX READER — WAVE LOGO CONCEPTS (64x64 GRID)</text>
    <text x="48" y="74" fill="#8D96B2" font-family="system-ui, -apple-system, sans-serif" font-size="14">Each concept shown at 256px (dark &amp; light), 48px, 32px, 16px (1:1 &amp; 4x zoom), and pure white silhouette (LiquidMetal mask)</text>
    ${concepts.map((c, idx) => {
      const y = 100 + idx * 400;
      return `
        <rect x="48" y="${y}" width="1504" height="376" rx="18" fill="#111524" stroke="#242B42"/>
        <text x="72" y="${y + 34}" fill="#F4F6FC" font-family="system-ui, sans-serif" font-size="16" font-weight="700">${c.name}</text>
        <text x="72" y="${y + 56}" fill="#8D96B2" font-family="system-ui, sans-serif" font-size="13">${c.desc}</text>

        <!-- Dark 256 -->
        <rect x="72" y="${y + 74}" width="276" height="276" rx="14" fill="#0B0D14" stroke="#22283E"/>
        <text x="210" y="${y + 340}" fill="#7D86A3" font-family="system-ui, sans-serif" font-size="11" text-anchor="middle">256px Dark</text>

        <!-- Light 256 -->
        <rect x="368" y="${y + 74}" width="276" height="276" rx="14" fill="#F4F6FA" stroke="#D5DCEB"/>
        <text x="506" y="${y + 340}" fill="#4B5470" font-family="system-ui, sans-serif" font-size="11" text-anchor="middle">256px Light</text>

        <!-- White Silhouette 256 -->
        <rect x="664" y="${y + 74}" width="276" height="276" rx="14" fill="#1D2235" stroke="#2E3654"/>
        <text x="802" y="${y + 340}" fill="#9AA4C2" font-family="system-ui, sans-serif" font-size="11" text-anchor="middle">256px White Silhouette (Mask)</text>

        <!-- Small sizes Dark -->
        <rect x="960" y="${y + 74}" width="568" height="132" rx="14" fill="#0B0D14" stroke="#22283E"/>
        <text x="980" y="${y + 98}" fill="#7D86A3" font-family="system-ui, sans-serif" font-size="11" font-weight="600">DARK: 48px · 32px · 16px · 16px (4x)</text>

        <!-- Small sizes Light -->
        <rect x="960" y="${y + 218}" width="568" height="132" rx="14" fill="#F4F6FA" stroke="#D5DCEB"/>
        <text x="980" y="${y + 242}" fill="#4B5470" font-family="system-ui, sans-serif" font-size="11" font-weight="600">LIGHT: 48px · 32px · 16px · 16px (4x)</text>
      `;
    }).join('')}
  </svg>`;

  const comp = [];
  for (let idx = 0; idx < concepts.length; idx++) {
    const c = concepts[idx];
    const y = 100 + idx * 400;

    comp.push({ input: await rasterizeSvg(c.fn('dark', 256), 256, 256), left: 82, top: y + 78 });
    comp.push({ input: await rasterizeSvg(c.fn('light', 256), 256, 256), left: 378, top: y + 78 });
    comp.push({ input: await rasterizeSvg(c.fn('white', 256), 256, 256), left: 674, top: y + 78 });

    // Small dark
    const d48 = await rasterizeSvg(c.fn('dark', 48), 48, 48);
    const d32 = await rasterizeSvg(c.fn('dark', 32), 32, 32);
    const d16 = await rasterizeSvg(c.fn('dark', 16), 16, 16);
    const d16z = await sharp(d16).resize(64, 64, { kernel: 'nearest' }).png().toBuffer();
    comp.push({ input: d48, left: 1000, top: y + 126 });
    comp.push({ input: d32, left: 1110, top: y + 134 });
    comp.push({ input: d16, left: 1210, top: y + 142 });
    comp.push({ input: d16z, left: 1300, top: y + 118 });

    // Small light
    const l48 = await rasterizeSvg(c.fn('light', 48), 48, 48);
    const l32 = await rasterizeSvg(c.fn('light', 32), 32, 32);
    const l16 = await rasterizeSvg(c.fn('light', 16), 16, 16);
    const l16z = await sharp(l16).resize(64, 64, { kernel: 'nearest' }).png().toBuffer();
    comp.push({ input: l48, left: 1000, top: y + 270 });
    comp.push({ input: l32, left: 1110, top: y + 278 });
    comp.push({ input: l16, left: 1210, top: y + 286 });
    comp.push({ input: l16z, left: 1300, top: y + 262 });
  }

  const baseBuf = await rasterizeSvg(bgSvg, W, H);
  await sharp(baseBuf).composite(comp).png({ compressionLevel: 9 }).toFile(path.join(__dirname, 'concepts.png'));
  console.log('Generated brand/concepts.png');
})();
