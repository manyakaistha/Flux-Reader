import { expect, test } from '@playwright/test';
import { fileURLToPath } from 'node:url';

// The library screen must actually run its visual stack: the shadergradient background,
// the paper-design LiquidMetal logo, the liquid-glass hero, and a visible grain layer.
test('library effects render live canvases with no console errors', async ({ page }) => {
  const errors: string[] = [];
  // No backend runs behind the Vite dev server, so the /api session probe 502s; that is expected here.
  let apiFailures = 0;
  page.on('response', (r) => {
    if (new URL(r.url()).pathname.startsWith('/api/') && r.status() >= 500) apiFailures++;
  });
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    if (/Failed to load resource.*50\d/.test(m.text()) && apiFailures-- > 0) return;
    errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto('/');
  // The brand mark must show the wave silhouette right away (not just the orb) while the shader warms up.
  await page.getByTestId('empty').waitFor();
  await page.waitForTimeout(800);
  const shot = await page.locator('.empty-mark .logo-mark').screenshot();
  const lightPx = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 1] > 150 && d[i + 2] > 150) n++; // silver, not coral
    return n / (d.length / 4);
  }, shot.toString('base64'));
  console.log('[effects] early mark light-pixel share', lightPx.toFixed(3));
  expect(lightPx, 'wave silhouette visible 0.8s after load').toBeGreaterThan(0.03);
  await page.waitForTimeout(3200);

  const report = await page.evaluate(() => {
    const canvases = [...document.querySelectorAll('canvas')].map((c) => {
      const r = c.getBoundingClientRect();
      const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
      return { w: Math.round(r.width), h: Math.round(r.height), gl: !!gl, cls: c.className || c.parentElement?.className || '' };
    });
    const grain = document.querySelector('.grain-overlay');
    const gs = grain ? getComputedStyle(grain) : null;
    return {
      canvases,
      grain: gs ? { opacity: Number(gs.opacity), bg: gs.backgroundImage.slice(0, 30), display: gs.display } : null,
    };
  });
  console.log('[effects]', JSON.stringify(report));

  const live = report.canvases.filter((c) => c.w > 0 && c.h > 0);
  expect(live.length, 'shader canvases on the library screen').toBeGreaterThanOrEqual(2);
  expect(report.grain, 'grain overlay present').not.toBeNull();
  expect(report.grain!.opacity).toBeGreaterThanOrEqual(0.15);
  expect(report.grain!.bg).toContain('url(');
  expect(errors, errors.join('\n')).toEqual([]);

  await page.screenshot({ path: 'test-results/effects-full.png' });
  await page.screenshot({ path: 'test-results/effects-crop.png', clip: { x: 0, y: 0, width: 400, height: 300 } });
});

test('library hero uses the liquid-glass WebGL container once a book exists', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles(fileURLToPath(new URL('./fixtures/pride-and-prejudice.epub', import.meta.url)));
  await expect(page.getByTestId('hero')).toBeVisible({ timeout: 90_000 });
  await page.waitForTimeout(2000);
  const glass = await page.evaluate(() => {
    const el = document.querySelector('.liquid-glass');
    const c = el?.querySelector('canvas');
    const r = c?.getBoundingClientRect();
    return el && c && r ? { w: Math.round(r.width), h: Math.round(r.height) } : null;
  });
  console.log('[effects] hero glass', JSON.stringify(glass));
  expect(glass, 'liquid-glass canvas behind the hero').not.toBeNull();
  expect(glass!.w).toBeGreaterThan(200);
  expect(errors, errors.join('\n')).toEqual([]);
  await page.screenshot({ path: 'test-results/effects-hero.png' });
});
