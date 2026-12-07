// Account-backed web flow. Runs against a real Flux server (Docker image or `node server/dist/index.js`):
//   FLUX_URL=http://localhost:8080 npm run test:e2e:account
// Skipped when FLUX_URL is unset so the default `npm run test:e2e` (vite dev server, no API) stays green.
import { expect, test, type Page } from '@playwright/test';
import path from 'node:path';

const FLUX_URL = process.env.FLUX_URL;
test.skip(!FLUX_URL, 'set FLUX_URL to a running Flux server to run the account e2e');
test.use({ baseURL: FLUX_URL });

const EPUB = path.join(import.meta.dirname, 'fixtures', 'pride-and-prejudice.epub');

type FluxAccountHandle = {
  signUp(e: string, p: string): Promise<{ id: string; email: string }>;
  signIn(e: string, p: string): Promise<{ id: string; email: string }>;
  signOut(): Promise<void>;
  syncNow(): Promise<void>;
  accountStore: { getSnapshot(): { account: unknown; status: { state: string } } };
  local: { listDocs(): Promise<{ id: string; position?: { tokenIndex: number } }[]>; deleteDoc(id: string): Promise<void>; getFile(id: string): Promise<Blob | undefined>; putSettings(s: object): Promise<void>; getSettings(): Promise<{ wpm: number }> };
};
declare global {
  interface Window {
    __fluxAccount: FluxAccountHandle;
  }
}

const acct = (page: Page) => page.evaluate(() => window.__fluxAccount.accountStore.getSnapshot());

test('sign up, import, read; a fresh browser signs in and gets the library, position and file', async ({ browser }) => {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const password = 'correct horse battery staple';

  // ---- device A: sign up, import, read some words --------------------------------------------
  const ctxA = await browser.newContext();
  const a = await ctxA.newPage();
  await a.goto('/');
  expect(await a.evaluate(() => !!document.querySelector('meta[name="flux-server"]'))).toBe(true);
  await a.evaluate(([e, p]) => window.__fluxAccount.signUp(e, p), [email, password]);
  await a.getByTestId('file-input').setInputFiles(EPUB);
  await expect(a.getByTestId('doc').first()).toBeVisible({ timeout: 90_000 });
  await a.getByTestId('doc').first().click();
  await expect(a.getByTestId('reader')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  await a.getByTestId('rsvp-open').click();
  await a.getByTestId('rsvp-toggle').click();
  await a.waitForTimeout(2500);
  await a.getByTestId('rsvp-toggle').click();
  const index = Number(await a.getByTestId('rsvp-word').getAttribute('data-index'));
  expect(index).toBeGreaterThan(5);
  await a.getByTestId('rsvp-close').click();
  await a.evaluate(() => window.__fluxAccount.local.putSettings({ wpm: 421, theme: 'sepia', rsvpFont: 'sans', rsvpSize: 48, smartPacing: true, reduceEffects: false, dailyGoalMinutes: 15 }));

  await a.evaluate(() => window.__fluxAccount.syncNow());
  expect((await acct(a)).status.state).toBe('idle');
  const server = await (await a.request.get('/api/docs')).json();
  expect(server.docs).toHaveLength(1);
  expect(server.docs[0]).toMatchObject({ format: 'epub', hasFile: true });
  expect(server.docs[0].position.tokenIndex).toBe(index);
  const docId: string = server.docs[0].id;

  // ---- device B: brand-new browser profile ----------------------------------------------------
  const ctxB = await browser.newContext();
  const b = await ctxB.newPage();
  const fileGets: string[] = [];
  b.on('request', (r) => {
    if (r.method() === 'GET' && /\/api\/docs\/[^/]+\/file$/.test(r.url())) fileGets.push(r.url());
  });
  await b.goto('/');
  expect((await acct(b)).account).toBeNull();
  await expect(b.getByTestId('doc')).toHaveCount(0);
  // wrong password is rejected with the server's message
  await expect(b.evaluate(([e]) => window.__fluxAccount.signIn(e, 'not the password'), [email])).rejects.toThrow(/incorrect/i);
  await b.evaluate(([e, p]) => window.__fluxAccount.signIn(e, p), [email, password]);
  await b.evaluate(() => window.__fluxAccount.syncNow());
  expect((await acct(b)).status.state).toBe('idle');
  // metadata + position are local now, the file is not
  expect(await b.evaluate(async (id) => !!(await window.__fluxAccount.local.getFile(id)), docId)).toBe(false);
  expect(await b.evaluate(() => window.__fluxAccount.local.getSettings().then((s) => s.wpm))).toBe(421);

  await b.reload(); // session cookie restores the account on a cold start
  await expect(b.getByTestId('doc')).toHaveCount(1);
  await expect.poll(async () => (await acct(b)).account).not.toBeNull();
  expect(fileGets).toHaveLength(0);
  await b.getByTestId('doc').first().click();
  await expect(b.getByTestId('reader')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  expect(fileGets).toHaveLength(1); // fetched lazily by ensureFile
  await b.getByTestId('rsvp-open').click();
  await expect(b.getByTestId('rsvp-word')).toHaveAttribute('data-index', String(index));
  expect(await b.evaluate(async (id) => !!(await window.__fluxAccount.local.getFile(id)), docId)).toBe(true);

  // ---- delete on B propagates to A; signing out keeps local data ------------------------------
  await b.evaluate((id) => window.__fluxAccount.local.deleteDoc(id), docId);
  await expect
    .poll(async () => (await (await b.request.get('/api/docs')).json()).deleted.map((d: { id: string }) => d.id), { timeout: 15_000 })
    .toContain(docId);
  await a.evaluate(() => window.__fluxAccount.syncNow());
  expect(await a.evaluate(() => window.__fluxAccount.local.listDocs().then((d) => d.length))).toBe(0);

  await b.evaluate(() => window.__fluxAccount.signOut());
  expect((await acct(b)).account).toBeNull();
  expect((await b.request.get('/api/auth/me')).status()).toBe(401);
  await ctxA.close();
  await ctxB.close();
});

test('a second account on the same browser never receives the first account’s library', async ({ browser }) => {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.goto('/');
  const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  await p.evaluate(([e, pw]) => window.__fluxAccount.signUp(e, pw), [`one-${stamp}@example.com`, 'correct horse battery staple']);
  await p.getByTestId('file-input').setInputFiles(EPUB);
  await expect(p.getByTestId('doc').first()).toBeVisible({ timeout: 90_000 });
  await p.evaluate(() => window.__fluxAccount.syncNow());
  await p.evaluate(() => window.__fluxAccount.signOut());
  await p.evaluate(([e, pw]) => window.__fluxAccount.signUp(e, pw), [`two-${stamp}@example.com`, 'correct horse battery staple']);
  await p.evaluate(() => window.__fluxAccount.syncNow());
  expect(await p.evaluate(() => window.__fluxAccount.local.listDocs().then((d) => d.length))).toBe(0);
  expect((await (await p.request.get('/api/docs')).json()).docs).toHaveLength(0);
  await ctx.close();
});
