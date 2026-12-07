import { expect, test } from '@playwright/test';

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
  await page.waitForTimeout(4000);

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
