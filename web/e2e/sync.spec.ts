import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

const FIX = path.join(import.meta.dirname, 'fixtures');

async function importAndOpen(page: Page, file: string) {
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles(path.join(FIX, file));
  await expect(page.getByTestId('doc').first()).toBeVisible({ timeout: 90_000 });
  await page.getByTestId('doc').first().click();
  await expect(page.getByTestId('reader')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
}

async function readSomeWords(page: Page, ms: number) {
  await page.getByTestId('rsvp-open').click();
  await page.getByTestId('rsvp-toggle').click();
  await page.waitForTimeout(ms);
  await page.getByTestId('rsvp-toggle').click();
  const word = page.getByTestId('rsvp-word');
  const text = (await word.textContent())!.trim();
  const index = Number(await word.getAttribute('data-index'));
  expect(index).toBeGreaterThan(5);
  await page.getByTestId('rsvp-close').click();
  return { text, index };
}

const norm = (s: string) => s.replace(/[\s­-]/g, '');

for (const file of ['pride-and-prejudice.epub', 'attention.pdf']) {
  test(`RSVP word is selected in the document view: ${file}`, async ({ page }) => {
    await importAndOpen(page, file);
    const { text, index } = await readSomeWords(page, 2500);
    await expect.poll(async () => norm(await page.evaluate(() => (window as any).__flux.selectedText()))).toBe(norm(text));
    await page.screenshot({ path: `test-results/sync-${file}.png` });

    // survives reload: RSVP resumes at the same word
    await page.reload();
    await expect(page.getByTestId('reader')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
    await page.getByTestId('rsvp-open').click();
    await expect(page.getByTestId('rsvp-word')).toHaveAttribute('data-index', String(index));
  });
}
