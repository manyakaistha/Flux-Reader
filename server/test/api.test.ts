import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { serve } from '@hono/node-server';
import { createApp, type FluxApp } from '../src/app.ts';
import { loadConfig, type Config } from '../src/config.ts';

const EPUB = readFileSync(join(import.meta.dirname, '../../web/e2e/fixtures/pride-and-prejudice.epub'));
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

interface Harness {
  app: FluxApp;
  base: string;
  dir: string;
  web: string;
  stop(): Promise<void>;
}

async function boot(over: Partial<Config> = {}): Promise<Harness> {
  const dir = mkdtempSync(join(tmpdir(), 'flux-test-'));
  const web = join(dir, 'web');
  mkdirSync(join(web, 'assets'), { recursive: true });
  writeFileSync(join(web, 'index.html'), '<!doctype html><html><head><title>t</title></head><body>app</body></html>');
  writeFileSync(join(web, 'assets', 'a.js'), 'console.log(1)');
  writeFileSync(join(dir, 'secret.txt'), 'top secret');
  const config = loadConfig({}, { dataDir: join(dir, 'data'), webDir: web, scryptN: 1024, ...over });
  const app = createApp(config);
  const server = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' });
  await new Promise((r) => server.once('listening', r));
  const addr = server.address() as { port: number };
  return {
    app,
    base: `http://127.0.0.1:${addr.port}`,
    dir,
    web,
    stop: async () => {
      server.closeAllConnections?.();
      await new Promise((r) => server.close(r));
      app.close();
    },
  };
}

/** Minimal client with a cookie jar. */
class Client {
  cookie = '';
  base: string;
  constructor(base: string) {
    this.base = base;
  }
  async req(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const h: Record<string, string> = { 'X-Flux': '1', ...headers };
    if (this.cookie) h.Cookie = this.cookie;
    let payload: BodyInit | undefined;
    if (body instanceof Uint8Array) payload = body as BodyInit;
    else if (body !== undefined) {
      payload = JSON.stringify(body);
      h['Content-Type'] = 'application/json';
    }
    const res = await fetch(this.base + path, { method, headers: h, body: payload });
    const set = res.headers.getSetCookie();
    for (const c of set) {
      const pair = c.split(';')[0];
      this.cookie = pair.endsWith('=') ? '' : pair;
    }
    return res;
  }
  async json(method: string, path: string, body?: unknown, headers?: Record<string, string>) {
    const res = await this.req(method, path, body, headers);
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null, res };
  }
}

let n = 0;
async function signup(h: Harness, email = `user${++n}@example.com`) {
  const c = new Client(h.base);
  const r = await c.json('POST', '/api/auth/signup', { email, password: 'correct horse battery', name: 'Test' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return { c, account: r.body.account as { id: string; email: string }, email };
}

const meta = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  title: 'Pride and Prejudice',
  format: 'epub',
  fileName: 'pp.epub',
  size: EPUB.length,
  addedAt: 1000,
  position: { tokenIndex: 0, total: 100, updatedAt: 1000 },
  ...over,
});

describe('auth', () => {
  let h: Harness;
  before(async () => (h = await boot({ loginMaxFailures: 1000 })));
  after(() => h.stop());

  test('health', async () => {
    const r = await new Client(h.base).json('GET', '/api/health');
    assert.deepEqual(r.body, { ok: true, service: 'flux' });
  });

  test('signup, me, logout, login', async () => {
    const { c, account, email } = await signup(h);
    assert.equal(account.email, email);
    const me = await c.json('GET', '/api/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.account.id, account.id);
    assert.equal((await c.json('POST', '/api/auth/logout', {})).status, 200);
    assert.equal((await c.json('GET', '/api/auth/me')).status, 401);
    const li = await c.json('POST', '/api/auth/login', { email: email.toUpperCase(), password: 'correct horse battery' });
    assert.equal(li.status, 200);
    assert.equal((await c.json('GET', '/api/auth/me')).status, 200);
  });

  test('password is not stored in the clear; sessions tokens are hashed', async () => {
    const { c } = await signup(h);
    const token = c.cookie.split('=')[1];
    const rows = h.app.db.prepare('SELECT token_hash FROM auth_sessions').all() as { token_hash: string }[];
    assert.ok(rows.length > 0 && rows.every((r) => r.token_hash !== token && r.token_hash.length === 64));
    const users = h.app.db.prepare('SELECT pw_hash, pw_salt FROM users').all() as { pw_hash: Uint8Array; pw_salt: Uint8Array }[];
    assert.ok(users.every((u) => u.pw_hash.length === 64 && u.pw_salt.length === 16));
  });

  test('cookie flags; Secure only behind https', async () => {
    const c = new Client(h.base);
    const r1 = await c.req('POST', '/api/auth/signup', { email: 'flags1@example.com', password: 'longenough1' });
    const sc1 = r1.headers.getSetCookie()[0];
    assert.match(sc1, /HttpOnly/i);
    assert.match(sc1, /SameSite=Lax/i);
    assert.doesNotMatch(sc1, /Secure/i);
    const r2 = await c.req('POST', '/api/auth/signup', { email: 'flags2@example.com', password: 'longenough1' }, { 'X-Forwarded-Proto': 'https' });
    assert.match(r2.headers.getSetCookie()[0], /Secure/i);
  });

  test('validation + duplicate + wrong password', async () => {
    const { email } = await signup(h);
    const c = new Client(h.base);
    assert.equal((await c.json('POST', '/api/auth/signup', { email, password: 'correct horse battery' })).status, 409);
    assert.equal((await c.json('POST', '/api/auth/signup', { email: 'nope', password: 'correct horse battery' })).status, 400);
    assert.equal((await c.json('POST', '/api/auth/signup', { email: 'short@example.com', password: 'short' })).status, 400);
    assert.equal((await c.json('POST', '/api/auth/login', { email, password: 'wrong password' })).status, 401);
    assert.equal((await c.json('POST', '/api/auth/login', { email: 'ghost@example.com', password: 'wrong password' })).status, 401);
  });

  test('login rate limiting', async () => {
    const h2 = await boot({ loginMaxFailures: 3 }); // own server: the limiter is per-IP and 127.0.0.1 is shared above
    try {
      const { email } = await signup(h2);
      const c = new Client(h2.base);
      for (let i = 0; i < 3; i++) assert.equal((await c.json('POST', '/api/auth/login', { email, password: 'bad password 1' })).status, 401);
      const blocked = await c.json('POST', '/api/auth/login', { email, password: 'correct horse battery' });
      assert.equal(blocked.status, 429);
      assert.ok(blocked.res.headers.get('retry-after'));
    } finally {
      await h2.stop();
    }
  });

  test('CSRF: mutating requests need X-Flux and same-origin Origin', async () => {
    const { c } = await signup(h);
    const noHeader = await fetch(h.base + '/api/settings', {
      method: 'PUT',
      headers: { Cookie: c.cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ settings: { wpm: 1 }, updatedAt: 5 }),
    });
    assert.equal(noHeader.status, 403);
    const evil = await c.json('PUT', '/api/settings', { settings: { wpm: 1 }, updatedAt: 5 }, { Origin: 'https://evil.example' });
    assert.equal(evil.status, 403);
    const same = await c.json('PUT', '/api/settings', { settings: { wpm: 1 }, updatedAt: 5 }, { Origin: h.base });
    assert.equal(same.status, 200);
  });

  test('unauthenticated library access is 401', async () => {
    const c = new Client(h.base);
    for (const [m, p] of [['GET', '/api/docs'], ['PUT', '/api/docs/abcdef12'], ['GET', '/api/docs/abcdef12/file'], ['GET', '/api/sessions'], ['GET', '/api/settings']])
      assert.equal((await c.json(m, p, m === 'PUT' ? {} : undefined)).status, 401, `${m} ${p}`);
  });

  test('signup can be disabled', async () => {
    const h2 = await boot({ allowSignup: false });
    try {
      const r = await new Client(h2.base).json('POST', '/api/auth/signup', { email: 'a@example.com', password: 'longenough1' });
      assert.equal(r.status, 403);
    } finally {
      await h2.stop();
    }
  });
});

describe('library, scoping, uploads', () => {
  let h: Harness;
  before(async () => (h = await boot({ maxUploadBytes: 5 * 1024 * 1024, userQuotaBytes: 6 * 1024 * 1024 })));
  after(() => h.stop());

  test('doc lifecycle: meta, file upload/download, position LWW, delete tombstone', async () => {
    const { c, account } = await signup(h);
    const id = 'doc-aaaa-0001';
    const put = await c.json('PUT', `/api/docs/${id}`, meta(id));
    assert.equal(put.status, 200);
    assert.equal(put.body.hasFile, false);
    assert.equal((await c.json('GET', `/api/docs/${id}/file`)).status, 404);

    const up = await c.json('PUT', `/api/docs/${id}/file`, new Uint8Array(EPUB));
    assert.equal(up.status, 200, JSON.stringify(up.body));
    const dl = await c.req('GET', `/api/docs/${id}/file`);
    assert.equal(dl.status, 200);
    assert.equal(dl.headers.get('content-type'), 'application/epub+zip');
    assert.equal(dl.headers.get('content-security-policy'), "default-src 'none'; sandbox");
    assert.equal(dl.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(Buffer.from(await dl.arrayBuffer()).equals(EPUB));

    const list = await c.json('GET', '/api/docs');
    assert.equal(list.body.docs.length, 1);
    assert.equal(list.body.docs[0].hasFile, true);
    assert.equal(list.body.docs[0].position.total, 100);

    // LWW: older write loses, newer wins
    const old = await c.json('PUT', `/api/docs/${id}/position`, { tokenIndex: 5, total: 100, updatedAt: 500 });
    assert.equal(old.body.applied, false);
    assert.equal(old.body.position.tokenIndex, 0);
    const neu = await c.json('PUT', `/api/docs/${id}/position`, { tokenIndex: 42, total: 100, updatedAt: 2000 });
    assert.equal(neu.body.applied, true);
    assert.equal((await c.json('GET', '/api/docs')).body.docs[0].position.tokenIndex, 42);
    // meta re-PUT with a stale position doesn't regress it
    await c.json('PUT', `/api/docs/${id}`, meta(id, { position: { tokenIndex: 1, total: 100, updatedAt: 1500 } }));
    assert.equal((await c.json('GET', '/api/docs')).body.docs[0].position.tokenIndex, 42);

    const onDisk = join(h.app.config.dataDir, 'files', account.id, id);
    assert.ok(existsSync(onDisk));
    assert.equal((await c.json('DELETE', `/api/docs/${id}`)).status, 200);
    assert.ok(!existsSync(onDisk));
    const after = await c.json('GET', '/api/docs');
    assert.equal(after.body.docs.length, 0);
    assert.equal(after.body.deleted[0].id, id);
    assert.equal((await c.json('PUT', `/api/docs/${id}`, meta(id))).status, 410, 'tombstone blocks resurrection');
    assert.equal((await c.json('GET', `/api/docs/${id}/file`)).status, 410);
  });

  test('user B cannot read, overwrite or delete user A’s documents', async () => {
    const a = await signup(h);
    const b = await signup(h);
    const id = 'doc-secret-001';
    await a.c.json('PUT', `/api/docs/${id}`, meta(id, { title: 'A private' }));
    await a.c.json('PUT', `/api/docs/${id}/file`, new Uint8Array(EPUB));
    await a.c.json('POST', '/api/sessions', [{ id: 'sess-a-0001', docId: id, startedAt: 1, endedAt: 2, words: 10, mode: 'rsvp' }]);
    await a.c.json('PUT', '/api/settings', { settings: { wpm: 999 }, updatedAt: 10 });

    assert.deepEqual((await b.c.json('GET', '/api/docs')).body.docs, []);
    assert.equal((await b.c.json('GET', `/api/docs/${id}/file`)).status, 404);
    assert.equal((await b.c.json('DELETE', `/api/docs/${id}`)).status, 404);
    assert.equal((await b.c.json('PUT', `/api/docs/${id}/position`, { tokenIndex: 9, total: 9, updatedAt: 9999 })).status, 404);
    assert.equal((await b.c.json('PUT', `/api/docs/${id}/file`, new Uint8Array(PDF))).status, 404);
    assert.deepEqual((await b.c.json('GET', '/api/sessions')).body.sessions, []);
    assert.equal((await b.c.json('GET', '/api/settings')).body.settings, null);

    // B PUTting the same id creates B's own row and leaves A's untouched
    assert.equal((await b.c.json('PUT', `/api/docs/${id}`, meta(id, { title: 'B copy' }))).status, 200);
    const aDocs = (await a.c.json('GET', '/api/docs')).body.docs;
    assert.equal(aDocs[0].title, 'A private');
    assert.equal(aDocs[0].hasFile, true);
    assert.equal((await b.c.json('GET', `/api/docs/${id}/file`)).status, 404, 'B has no file under that id');
    // A's file and data survive B's delete
    await b.c.json('DELETE', `/api/docs/${id}`);
    const dl = await a.c.req('GET', `/api/docs/${id}/file`);
    assert.equal(dl.status, 200);
    assert.ok(Buffer.from(await dl.arrayBuffer()).equals(EPUB));
    assert.equal((await a.c.json('GET', '/api/sessions')).body.sessions.length, 1);
  });

  test('ids are validated (no path traversal)', async () => {
    const { c, account } = await signup(h);
    for (const bad of ['..', '..%2F..%2Fetc%2Fpasswd', 'a%00b', 'x', '.hidden-file', 'a/b']) {
      const r = await c.json('PUT', `/api/docs/${bad}/file`, new Uint8Array(PDF));
      assert.ok([400, 404].includes(r.status), `${bad} -> ${r.status}`);
    }
    assert.equal((await c.json('PUT', '/api/docs/..%2F..%2Fevil', meta('..%2F..%2Fevil'))).status, 400);
    const root = join(h.app.config.dataDir, 'files');
    assert.ok(!readdirSync(root).includes('evil'));
    assert.ok(!existsSync(join(h.app.config.dataDir, 'evil')));
    assert.ok(!existsSync(join(root, account.id, '.hidden-file')));
  });

  test('upload validation: magic bytes, format match, empty, size cap, quota', async () => {
    const { c, account } = await signup(h);
    const mk = async (id: string, format: 'pdf' | 'epub') => c.json('PUT', `/api/docs/${id}`, meta(id, { format }));
    await mk('doc-val-pdf-1', 'pdf');
    await mk('doc-val-epub1', 'epub');

    assert.equal((await c.json('PUT', '/api/docs/doc-val-pdf-1/file', new Uint8Array(PDF))).status, 200);
    assert.equal((await c.json('PUT', '/api/docs/doc-val-pdf-1/file', new Uint8Array(Buffer.from('<html>not a pdf</html>')))).status, 415);
    assert.equal((await c.json('PUT', '/api/docs/doc-val-pdf-1/file', new Uint8Array(EPUB))).status, 415, 'epub bytes for a pdf doc');
    assert.equal((await c.json('PUT', '/api/docs/doc-val-epub1/file', new Uint8Array(PDF))).status, 415, 'pdf bytes for an epub doc');
    assert.equal((await c.json('PUT', '/api/docs/doc-val-epub1/file', new Uint8Array(Buffer.from('PK\x03\x04 just a zip, no epub mimetype')))).status, 415);
    assert.equal((await c.json('PUT', '/api/docs/doc-val-epub1/file', new Uint8Array(0))).status, 415);
    // failed uploads leave no temp files and don't clobber the existing file
    const dir = join(h.app.config.dataDir, 'files', account.id);
    assert.deepEqual(readdirSync(dir).filter((f) => f.startsWith('.tmp-')), []);
    const pdfDl = await c.req('GET', '/api/docs/doc-val-pdf-1/file');
    assert.equal(pdfDl.status, 200);
    assert.equal(pdfDl.headers.get('content-type'), 'application/pdf');
    assert.ok(Buffer.from(await pdfDl.arrayBuffer()).equals(PDF));

    // size cap (5 MB): header-declared and streamed
    const big = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(5 * 1024 * 1024 + 10, 0x20)]);
    const tooBig = await c.json('PUT', '/api/docs/doc-val-pdf-1/file', new Uint8Array(big));
    assert.equal(tooBig.status, 413);
    assert.deepEqual(readdirSync(dir).filter((f) => f.startsWith('.tmp-')), []);
    const chunked = await new Promise<number>((resolve, reject) => {
      const req = httpRequest(
        h.base + '/api/docs/doc-val-pdf-1/file',
        { method: 'PUT', headers: { 'X-Flux': '1', Cookie: c.cookie, 'Transfer-Encoding': 'chunked' } },
        (res) => {
          res.resume();
          resolve(res.statusCode!);
        },
      );
      req.on('error', (e) => ((e as { code?: string }).code === 'ECONNRESET' ? resolve(413) : reject(e)));
      req.write(Buffer.from('%PDF-1.4\n'));
      req.write(Buffer.alloc(5 * 1024 * 1024, 0x20));
      req.write(Buffer.alloc(1024 * 1024, 0x20));
      req.end();
    });
    assert.equal(chunked, 413);
    assert.deepEqual(readdirSync(dir).filter((f) => f.startsWith('.tmp-')), []);

    // quota (6 MB total): a second 4 MB file exceeds it
    const four = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(4 * 1024 * 1024, 0x20)]);
    await mk('doc-val-pdf-2', 'pdf');
    await mk('doc-val-pdf-3', 'pdf');
    assert.equal((await c.json('PUT', '/api/docs/doc-val-pdf-2/file', new Uint8Array(four))).status, 200);
    const q = await c.json('PUT', '/api/docs/doc-val-pdf-3/file', new Uint8Array(four));
    assert.equal(q.status, 413);
    assert.equal(q.body.error, 'quota_exceeded');
    // replacing a file counts only the delta
    assert.equal((await c.json('PUT', '/api/docs/doc-val-pdf-2/file', new Uint8Array(four))).status, 200);
  });

  test('meta validation', async () => {
    const { c } = await signup(h);
    assert.equal((await c.json('PUT', '/api/docs/doc-meta-0001', { ...meta('doc-meta-0001'), format: 'exe' })).status, 400);
    assert.equal((await c.json('PUT', '/api/docs/doc-meta-0001', { ...meta('doc-meta-0001'), id: 'other-id-0001' })).status, 400);
    assert.equal((await c.json('PUT', '/api/docs/doc-meta-0001', { ...meta('doc-meta-0001'), cover: 'javascript:alert(1)' })).status, 400);
    assert.equal((await c.json('PUT', '/api/docs/doc-meta-0001', { ...meta('doc-meta-0001'), title: 'x'.repeat(501) })).status, 400);
    const ok = await c.json('PUT', '/api/docs/doc-meta-0001', { ...meta('doc-meta-0001'), cover: 'data:image/jpeg;base64,AAAA', extra: { nested: 1 }, flag: true });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.extra, undefined);
    assert.equal(ok.body.flag, true);
  });

  test('sessions union by id; settings LWW', async () => {
    const { c } = await signup(h);
    const id = 'doc-sess-0001';
    await c.json('PUT', `/api/docs/${id}`, meta(id));
    const s1 = { id: 'sess-0000001', docId: id, startedAt: 100, endedAt: 200, words: 50, mode: 'rsvp', wpm: 300 };
    const s2 = { id: 'sess-0000002', docId: id, startedAt: 300, endedAt: 400, words: 70, mode: 'page' };
    const sFrac = { id: 'sess-0000003', docId: id, startedAt: 450.4, endedAt: 500.6, words: 11, mode: 'rsvp', wpm: 350 };
    await c.json('POST', '/api/sessions', [s1]);
    const r = await c.json('POST', '/api/sessions', { sessions: [s1, s2, sFrac, { id: 'bad' }, { id: 'sess-neg-1', docId: id, startedAt: -1, endedAt: 2, words: 1, mode: 'rsvp' }] });
    assert.deepEqual(r.body, { accepted: 3, rejected: 2 });
    const got = (await c.json('GET', '/api/sessions')).body.sessions;
    assert.deepEqual(got, [s1, s2, { ...sFrac, startedAt: 450, endedAt: 501 }]);
    assert.deepEqual((await c.json('GET', '/api/sessions?since=250')).body.sessions, [s2, { ...sFrac, startedAt: 450, endedAt: 501 }]);
    await c.json('DELETE', `/api/docs/${id}`);
    assert.deepEqual((await c.json('GET', '/api/sessions')).body.sessions, [], 'deleting a doc removes its sessions');
    assert.equal((await c.json('POST', '/api/sessions', [s1])).body.accepted, 0, 'no sessions for tombstoned docs');

    assert.equal((await c.json('GET', '/api/settings')).body.settings, null);
    const w1 = await c.json('PUT', '/api/settings', { settings: { wpm: 400, theme: 'sepia' }, updatedAt: 2000 });
    assert.equal(w1.body.applied, true);
    const w0 = await c.json('PUT', '/api/settings', { settings: { wpm: 100 }, updatedAt: 1000 });
    assert.equal(w0.body.applied, false);
    assert.deepEqual(w0.body.settings, { wpm: 400, theme: 'sepia' });
    assert.deepEqual((await c.json('GET', '/api/settings')).body, { settings: { wpm: 400, theme: 'sepia' }, updatedAt: 2000 });
  });
});

describe('static web app', () => {
  let h: Harness;
  before(async () => (h = await boot()));
  after(() => h.stop());

  test('serves index with flux-server marker, assets, SPA fallback, 404s', async () => {
    const idx = await (await fetch(h.base + '/')).text();
    assert.match(idx, /<meta name="flux-server" content="1">/);
    const spa = await fetch(h.base + '/some/route');
    assert.equal(spa.status, 200);
    assert.match(await spa.text(), /flux-server/);
    const js = await fetch(h.base + '/assets/a.js');
    assert.equal(js.status, 200);
    assert.match(js.headers.get('cache-control')!, /immutable/);
    assert.equal((await fetch(h.base + '/assets/missing.js')).status, 404);
    assert.equal((await fetch(h.base + '/api/nope')).status, 404);
  });

  test('path traversal cannot escape the web dir', async () => {
    for (const p of ['/..%2Fsecret.txt', '/%2e%2e/secret.txt', '/assets/..%2F..%2Fsecret.txt', '/..%5Csecret.txt']) {
      const r = await fetch(h.base + p);
      const t = await r.text();
      assert.ok(!t.includes('top secret'), p);
    }
    // raw (non-normalised) request line
    const raw = await new Promise<string>((resolve) => {
      const req = httpRequest({ host: '127.0.0.1', port: Number(new URL(h.base).port), path: '/../secret.txt', method: 'GET' }, (res) => {
        let d = '';
        res.on('data', (c) => (d += c));
        res.on('end', () => resolve(d));
      });
      req.end();
    });
    assert.ok(!raw.includes('top secret'));
  });
});
