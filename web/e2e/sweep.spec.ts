import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

// Deep-position check for the core promise: wherever RSVP stops, the page view selects that exact word.
// Covers unrendered PDF pages, deep EPUB chapters and tokens that span text items (e.g. line-break hyphenation).
const FIX = path.join(import.meta.dirname, 'fixtures');
const norm = (s: string) => s.replace(/[\s­-]/g, '');

async function open(page: Page, file: string) {
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles(path.join(FIX, file));
  await expect(page.getByTestId('doc').first()).toBeVisible({ timeout: 90_000 });
  await page.getByTestId('doc').first().click();
  await expect(page.getByTestId('reader')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
}

async function checkIndex(page: Page, i: number) {
  await page.getByTestId('rsvp-open').click();
  await page.evaluate((i) => (window as any).__flux.seek(i), i);
  const want = await page.evaluate((i) => (window as any).__flux.token(i).t as string, i);
  await expect(page.getByTestId('rsvp-word')).toHaveAttribute('data-index', String(i));
  await page.getByTestId('rsvp-close').click();
  await expect
    .poll(async () => norm(await page.evaluate(() => (window as any).__flux.selectedText())), { timeout: 15_000, message: `token #${i} “${want}”` })
    .toBe(norm(want));
}

for (const file of ['attention.pdf', 'pride-and-prejudice.epub']) {
  test(`selection matches RSVP word across the whole document: ${file}`, async ({ page }) => {
    test.setTimeout(300_000);
    await open(page, file);
    const count: number = await page.evaluate(() => (window as any).__flux.count);
    const picks = new Set<number>();
    for (let k = 0; k < 20; k++) picks.add(Math.floor(((k + 0.5) / 20) * (count - 1)));
    // tokens whose anchor spans two source segments (hyphenation / split runs)
    const spanning: number[] = await page.evaluate(() => {
      const f = (window as any).__flux;
      const out: number[] = [];
      for (let i = 0; i < f.count && out.length < 3; i++) if (f.token(i).a.i2 !== f.token(i).a.i) out.push(i);
      return out;
    });
    spanning.forEach((i) => picks.add(i));
    const sample = await page.evaluate((ix) => ix.map((i) => { const t = (window as any).__flux.token(i); return `${i}:${t.t}@u${t.a.u}`; }), [...picks]);
    console.log(`[sweep] ${file} count=${count} spanning=${spanning.length}`, sample.join(" "));
    for (const i of [...picks]) await checkIndex(page, i);
  });
}
