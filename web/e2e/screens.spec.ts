import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const FIX = path.join(import.meta.dirname, 'fixtures');
const SHOTS = path.join(import.meta.dirname, 'screenshots');

const VIEWPORTS = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'desktop', width: 1440, height: 900 },
] as const;

test.beforeAll(() => {
  fs.mkdirSync(SHOTS, { recursive: true });
});

for (const vp of VIEWPORTS) {
  test(`screens & interactions (${vp.name} ${vp.width}x${vp.height})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('/');

    // Empty state is visible before importing
    await expect(page.getByTestId('empty')).toBeVisible();

    // Import both fixtures
    await page.getByTestId('file-input').setInputFiles([
      path.join(FIX, 'pride-and-prejudice.epub'),
      path.join(FIX, 'attention.pdf'),
    ]);
    await expect(page.getByTestId('doc')).toHaveCount(2, { timeout: 90_000 });
    await expect(page.getByTestId('hero')).toBeVisible();
    await expect(page.getByTestId('stats')).toBeVisible();

    // Open PDF first (Attention Is All You Need)
    await page.getByTestId('doc').filter({ hasText: /attention/i }).first().click();
    await expect(page.getByTestId('reader')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
    await page.waitForTimeout(600);

    // Open RSVP, play briefly so we land on a rich word + record a reading session, then pause
    await page.getByTestId('rsvp-open').click();
    await expect(page.getByTestId('rsvp')).toBeVisible();
    await page.getByTestId('rsvp-toggle').click();
    await page.waitForTimeout(1600);
    await page.getByTestId('rsvp-toggle').click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS, `${vp.name}-rsvp.png`) });

    // Close RSVP -> back to PDF page view with word highlighted
    await page.getByTestId('rsvp-close').click();
    await expect(page.getByTestId('rsvp')).toBeHidden();
    await page.waitForTimeout(450);
    await page.screenshot({ path: path.join(SHOTS, `${vp.name}-reader-pdf.png`) });

    // Open TOC sheet on PDF (or fallback)
    await page.getByTestId('toc-open').click();
    await expect(page.getByTestId('toc-sheet')).toBeVisible();
    await page.waitForTimeout(380);
    await page.screenshot({ path: path.join(SHOTS, `${vp.name}-toc.png`) });
    await page.getByTestId('toc-sheet-close').click();
    await expect(page.getByTestId('toc-sheet')).toBeHidden();

    // Return to library, open EPUB
    await page.getByTestId('back').click();
    await expect(page.getByTestId('library')).toBeVisible();
    await page.getByTestId('doc').filter({ hasText: /pride/i }).first().click();
    await expect(page.getByTestId('reader')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
    await page.waitForTimeout(500);

    // Jump into Chapter 1 via TOC so EPUB view shows rich body prose rather than cover
    await page.getByTestId('toc-open').click();
    await expect(page.getByTestId('toc-sheet')).toBeVisible();
    const ch1 = page.getByTestId('toc-sheet').locator('.toc-item').nth(1);
    if (await ch1.count()) {
      await ch1.click();
      await page.waitForTimeout(600);
    } else {
      await page.getByTestId('toc-sheet-close').click();
    }
    await page.screenshot({ path: path.join(SHOTS, `${vp.name}-reader-epub.png`) });

    // Open Settings sheet from reader & verify local-only account copy
    await page.getByTestId('reader-settings').click();
    await expect(page.getByTestId('settings-sheet')).toBeVisible();
    await expect(page.getByTestId('account-section')).toContainText('Your library is stored on this device');
    await page.waitForTimeout(380);
    await page.screenshot({ path: path.join(SHOTS, `${vp.name}-settings.png`) });
    await page.getByTestId('settings-sheet-close').click();
    await expect(page.getByTestId('settings-sheet')).toBeHidden();

    // Back to Library (now populated with 2 docs, hero progress, and session stats)
    await page.getByTestId('back').click();
    await expect(page.getByTestId('library')).toBeVisible();
    await page.waitForTimeout(650);
    await page.screenshot({ path: path.join(SHOTS, `${vp.name}-library.png`) });
  });
}
