import { expect, test } from '@playwright/test';
import path from 'node:path';
const FIX = path.join(import.meta.dirname, 'fixtures');
// Desktop layout must house content: framed library shell, chrome aligned with the page, one RSVP column.
// Screenshots go to AUDIT_OUT (or test-results/desktop-frame) for visual review.
const OUT = process.env.AUDIT_OUT ?? 'test-results/desktop-frame';
const box = (page: import('@playwright/test').Page, sel: string) =>
  page.locator(sel).first().evaluate((e) => {
    const r = e.getBoundingClientRect();
    return { l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width) };
  });
for (const vp of [{ w: 1440, h: 900 }, { w: 1920, h: 1080 }]) {
  test(`audit ${vp.w}`, async ({ page }) => {
    await page.setViewportSize({ width: vp.w, height: vp.h });
    await page.goto('/');
    await expect(page.getByTestId('empty')).toBeVisible();
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${OUT}/${vp.w}-empty.png` });
    await page.getByTestId('file-input').setInputFiles([path.join(FIX, 'pride-and-prejudice.epub'), path.join(FIX, 'attention.pdf')]);
    await expect(page.getByTestId('doc')).toHaveCount(2, { timeout: 90_000 });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${OUT}/${vp.w}-library.png` });
    const shell = await page.locator('.lib-scroll').evaluate((e) => {
      const cs = getComputedStyle(e);
      return { border: cs.borderTopWidth, radius: cs.borderTopLeftRadius, bg: cs.backgroundColor };
    });
    expect(shell.border, 'library shell has a visible border').toBe('1px');
    expect(parseFloat(shell.radius)).toBeGreaterThan(10);
    await expect(page.locator('.lib-footer')).toBeVisible();
    await page.screenshot({ path: `${OUT}/${vp.w}-library-full.png`, fullPage: true });
    await page.getByTestId('doc').filter({ hasText: /pride/i }).first().click();
    await expect(page.getByTestId('reader')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}/${vp.w}-reader-epub.png` });
    const sheet = await box(page, '.epubv-host');
    const top = await box(page, '.reader-top');
    expect(Math.abs(sheet.l - top.l), 'reader chrome left edge = page edge').toBeLessThanOrEqual(1);
    expect(Math.abs(sheet.r - top.r), 'reader chrome right edge = page edge').toBeLessThanOrEqual(1);
    await page.getByTestId('rsvp-open').click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/${vp.w}-rsvp.png` });
    const [rt, st, ft] = [await box(page, '.rsvp-top'), await box(page, '.rsvp-stage'), await box(page, '.rsvp-footer')];
    expect(new Set([rt.l, st.l, ft.l]).size, 'RSVP top/stage/footer share one column').toBe(1);
    if (vp.w !== 1440) {
      // PDF reader on the desk, scrolled into the document
      await page.goto('/');
      await page.getByTestId('doc').filter({ hasText: /attention/i }).first().click();
      await expect(page.getByTestId('reader')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
      await page.locator('.pdfv-scroller').evaluate((e) => e.scrollBy(0, 2400));
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${OUT}/${vp.w}-reader-pdf.png` });
      return;
    }
    await page.getByTestId('rsvp-close').click();
    await page.keyboard.press('Escape');
    await page.goto('/');
    for (const theme of ['Sepia', 'Paper']) {
      await page.getByTestId('open-settings').click();
      await page.getByTestId('setting-theme').getByText(theme, { exact: true }).click();
      await page.getByTestId('settings-sheet-close').click();
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${OUT}/${vp.w}-library-${theme}.png` });
      await page.getByTestId('doc').filter({ hasText: /pride/i }).first().click();
      await expect(page.getByTestId('reader')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${OUT}/${vp.w}-reader-${theme}.png` });
      await page.getByTestId('rsvp-open').click();
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${OUT}/${vp.w}-rsvp-${theme}.png` });
      await page.goto('/');
    }
  });
}

test('mobile keeps the full-bleed library (no desktop frame)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByTestId('empty')).toBeVisible();
  expect(await page.locator('.lib-scroll').evaluate((e) => getComputedStyle(e).borderTopWidth)).toBe('0px');
  await expect(page.locator('.lib-footer')).toBeHidden();
});

test('narrow desktop (1100px) keeps a gutter around the library frame', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.goto('/');
  await expect(page.getByTestId('empty')).toBeVisible();
  const r = await page.locator('.lib-scroll').evaluate((e) => e.getBoundingClientRect().toJSON());
  expect(r.left, 'left gutter').toBeGreaterThanOrEqual(16);
  expect(1100 - r.right, 'right gutter').toBeGreaterThanOrEqual(16);
});
