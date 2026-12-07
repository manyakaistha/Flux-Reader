// Account-backed web flow driven through the real UI against a running Flux server:
//   FLUX_URL=http://localhost:8080 npx playwright test e2e/account.spec.ts
// Skipped when FLUX_URL is unset so the default `npm run test:e2e` (vite dev server, no API) stays green.
import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const FLUX_URL = process.env.FLUX_URL;
test.skip(!FLUX_URL, 'set FLUX_URL to a running Flux server to run the account e2e');
test.use({ baseURL: FLUX_URL });

const EPUB = path.join(import.meta.dirname, 'fixtures', 'pride-and-prejudice.epub');
const SHOTS = path.join(import.meta.dirname, 'screenshots');

test.beforeAll(() => {
  fs.mkdirSync(SHOTS, { recursive: true });
});

async function openSettings(page: Page) {
  await page.getByTestId('open-settings').click();
  await expect(page.getByTestId('settings-sheet')).toBeVisible();
  const acct = page.getByTestId('account-section');
  await acct.scrollIntoViewIfNeeded();
  return acct;
}

async function closeSettings(page: Page) {
  await page.getByTestId('settings-sheet-close').click();
  await expect(page.getByTestId('settings-sheet')).toBeHidden();
}

async function signUpInUi(page: Page, email: string, password: string) {
  const acct = await openSettings(page);
  await acct.getByRole('radio', { name: 'Create account' }).click();
  await acct.getByPlaceholder('Email address').fill(email);
  await acct.getByPlaceholder('Password').fill(password);
  await acct.locator('button[type="submit"]').click();
  await expect(acct.getByRole('button', { name: 'Sign out' })).toBeVisible({ timeout: 20_000 });
  await expect(acct).toContainText(email);
  await expect(acct).toContainText(/Synced/, { timeout: 30_000 });
  await closeSettings(page);
}

async function signInInUi(page: Page, email: string, password: string) {
  const acct = await openSettings(page);
  await acct.getByRole('radio', { name: 'Sign in' }).click();
  await acct.getByPlaceholder('Email address').fill(email);
  await acct.getByPlaceholder('Password').fill(password);
  await acct.locator('button[type="submit"]').click();
  await expect(acct.getByRole('button', { name: 'Sign out' })).toBeVisible({ timeout: 20_000 });
  await expect(acct).toContainText(email);
  await expect(acct).toContainText(/Synced/, { timeout: 30_000 });
  return acct;
}

async function syncNowInUi(page: Page) {
  const acct = await openSettings(page);
  const syncBtn = acct.getByRole('button', { name: 'Sync now' });
  await expect(syncBtn).toBeEnabled({ timeout: 30_000 });
  await syncBtn.click();
  await expect(page.getByText('Library synced')).toBeVisible({ timeout: 30_000 });
  await expect(acct).toContainText(/Synced/, { timeout: 30_000 });
  await closeSettings(page);
}

async function signOutInUi(page: Page) {
  const acct = await openSettings(page);
  await acct.getByRole('button', { name: 'Sign out' }).click();
  await expect(acct.getByRole('radio', { name: 'Sign in' })).toBeVisible({ timeout: 15_000 });
  await closeSettings(page);
}

test('sign up, import, read via real UI; fresh browser signs in and resumes at same progress and word', async ({ browser }) => {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const password = 'correct horse battery staple';

  // ---- device A: sign up via settings UI, import EPUB, read RSVP, close & sync ----------------
  const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const a = await ctxA.newPage();
  await a.goto('/');
  await expect(a.getByTestId('empty')).toBeVisible();

  await signUpInUi(a, email, password);

  await a.getByTestId('file-input').setInputFiles(EPUB);
  await expect(a.getByTestId('doc').first()).toBeVisible({ timeout: 90_000 });
  await a.getByTestId('doc').first().click();
  await expect(a.getByTestId('reader')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });

  // Jump past the cover into an early chapter so library progress is visibly > 0%
  await a.getByTestId('toc-open').click();
  await expect(a.getByTestId('toc-sheet')).toBeVisible();
  const tocItems = a.getByTestId('toc-sheet').locator('.toc-item');
  const tocCount = await tocItems.count();
  await tocItems.nth(Math.min(4, Math.max(0, tocCount - 1))).click();
  await expect(a.getByTestId('toc-sheet')).toBeHidden();

  await a.getByTestId('rsvp-open').click();
  await expect(a.getByTestId('rsvp')).toBeVisible();
  await a.getByTestId('rsvp-toggle').click();
  await a.waitForTimeout(2500);
  await a.getByTestId('rsvp-toggle').click();
  const index = Number(await a.getByTestId('rsvp-word').getAttribute('data-index'));
  expect(index).toBeGreaterThan(50);
  await a.getByTestId('rsvp-close').click();
  await expect(a.getByTestId('rsvp')).toBeHidden();

  await a.getByTestId('back').click();
  await expect(a.getByTestId('library')).toBeVisible();
  await expect(a.getByTestId('hero')).toContainText('Continue reading');
  const progressTextA = (await a.getByTestId('doc').first().locator('.doc-meta').textContent())!.trim();
  const heroProgressA = (await a.getByTestId('hero').locator('.hero-meta').textContent())!.trim();
  const statsTextA = (await a.getByTestId('stats').textContent())!.trim();
  expect(progressTextA).toMatch(/\d+%/);
  expect(statsTextA).not.toContain('Avg speed—');

  await syncNowInUi(a);

  // ---- device B: fresh browser context signs in through settings UI ---------------------------
  const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const b = await ctxB.newPage();
  const fileGets: string[] = [];
  b.on('request', (r) => {
    if (r.method() === 'GET' && /\/api\/docs\/[^/]+\/file$/.test(r.url())) fileGets.push(r.url());
  });

  await b.goto('/');
  await expect(b.getByTestId('empty')).toBeVisible();
  await expect(b.getByTestId('doc')).toHaveCount(0);

  // Wrong password shows server rejection in the UI
  const acctB = await openSettings(b);
  await acctB.getByRole('radio', { name: 'Sign in' }).click();
  await acctB.getByPlaceholder('Email address').fill(email);
  await acctB.getByPlaceholder('Password').fill('not the password');
  await acctB.locator('button[type="submit"]').click();
  await expect(acctB.getByRole('alert')).toContainText(/incorrect/i, { timeout: 15_000 });
  await closeSettings(b);

  // Sign in with real credentials via Settings UI
  const signedInAcct = await signInInUi(b, email, password);
  await signedInAcct.scrollIntoViewIfNeeded();
  await b.waitForTimeout(350);
  await b.screenshot({ path: path.join(SHOTS, 'web-account-settings.png') });
  await closeSettings(b);

  // Library shows the synced book with the same progress (file not downloaded yet)
  await expect(b.getByTestId('doc')).toHaveCount(1, { timeout: 20_000 });
  await expect(b.getByTestId('hero')).toContainText('Continue reading');
  await expect(b.getByTestId('doc').first().locator('.doc-meta')).toHaveText(progressTextA);
  await expect(b.getByTestId('hero').locator('.hero-meta')).toHaveText(heroProgressA);
  await expect(b.getByTestId('stats')).toHaveText(statsTextA);
  expect(fileGets).toHaveLength(0);
  await b.waitForTimeout(350);
  await b.screenshot({ path: path.join(SHOTS, 'web-account-library.png') });

  // Opening the book downloads the file from the account and RSVP resumes at the exact word index
  await b.getByTestId('doc').first().click();
  await expect(b.getByTestId('reader')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  expect(fileGets).toHaveLength(1);
  await b.getByTestId('rsvp-open').click();
  await expect(b.getByTestId('rsvp-word')).toHaveAttribute('data-index', String(index));

  // Reload preserves session & word index
  await b.reload();
  await expect(b.getByTestId('reader')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await b.getByTestId('rsvp-open').click();
  await expect(b.getByTestId('rsvp-word')).toHaveAttribute('data-index', String(index));

  await ctxA.close();
  await ctxB.close();
});

test('a second user cannot see the first user’s book', async ({ browser }) => {
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const email1 = `one-${stamp}@example.com`;
  const email2 = `two-${stamp}@example.com`;
  const password = 'correct horse battery staple';

  // User 1 signs up via UI, imports EPUB, syncs, then signs out via UI
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  await p.goto('/');
  await signUpInUi(p, email1, password);
  await p.getByTestId('file-input').setInputFiles(EPUB);
  await expect(p.getByTestId('doc')).toHaveCount(1, { timeout: 90_000 });
  await syncNowInUi(p);
  await signOutInUi(p);

  // User 2 signs up in the same browser via UI -> must not see User 1's book
  await signUpInUi(p, email2, password);
  await expect(p.getByTestId('doc')).toHaveCount(0);
  await expect(p.getByTestId('empty')).toBeVisible();

  // User 2 in a completely fresh browser context -> also sees 0 books
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p2 = await ctx2.newPage();
  await p2.goto('/');
  await signInInUi(p2, email2, password);
  await closeSettings(p2);
  await expect(p2.getByTestId('doc')).toHaveCount(0);
  await expect(p2.getByTestId('empty')).toBeVisible();

  await ctx.close();
  await ctx2.close();
});
