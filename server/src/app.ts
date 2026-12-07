import { randomBytes, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream, renameSync } from 'node:fs';
import { mkdir, rm, stat } from 'node:fs/promises';
import type { IncomingMessage } from 'node:http';
import { join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { getConnInfo } from '@hono/node-server/conninfo';
import type { HttpBindings } from '@hono/node-server';
import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { FailureLimiter, hashPassword, hashToken, newToken, verifyPassword } from './auth.ts';
import type { Config } from './config.ts';
import { openDb, type Db } from './db.ts';
import { createStaticHandler } from './static.ts';

const COOKIE = 'flux_session';
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{5,63}$/;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const JSON_LIMIT = 1024 * 1024;
const MAX_DOCS_PER_USER = 5000;
const MAX_SESSIONS_PER_USER = 200_000;

class HttpError extends Error {
  status: 400 | 401 | 403 | 404 | 409 | 410 | 413 | 415 | 429;
  code: string;
  constructor(status: 400 | 401 | 403 | 404 | 409 | 410 | 413 | 415 | 429, code: string, message?: string) {
    super(message ?? code);
    this.status = status;
    this.code = code;
  }
}

type Env = { Bindings: HttpBindings; Variables: { userId: string } };
type Ctx = Context<Env>;

interface DocRow {
  id: string;
  meta: string;
  format: string;
  pos_index: number | null;
  pos_total: number | null;
  pos_updated: number | null;
  file_size: number | null;
  deleted_at: number | null;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isInt = (v: unknown, min = 0): v is number => isNum(v) && Number.isInteger(v) && v >= min && v <= Number.MAX_SAFE_INTEGER;
const isTimestamp = (v: unknown): v is number => isNum(v) && v >= 0 && v <= Number.MAX_SAFE_INTEGER;
const isStr = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;

async function readJson(req: IncomingMessage, limit = JSON_LIMIT): Promise<unknown> {
  const declared = Number(req.headers['content-length']);
  if (Number.isFinite(declared) && declared > limit) throw new HttpError(413, 'too_large');
  const chunks: Buffer[] = [];
  let n = 0;
  for await (const c of req) {
    n += (c as Buffer).length;
    if (n > limit) throw new HttpError(413, 'too_large');
    chunks.push(c as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'bad_json');
  }
}

function validPosition(p: unknown) {
  if (!isObj(p) || !isInt(p.tokenIndex) || !isInt(p.total) || !isInt(p.updatedAt)) throw new HttpError(400, 'bad_position');
  return { tokenIndex: p.tokenIndex, total: p.total, updatedAt: p.updatedAt };
}

/** Whitelist-validate DocMeta; unknown scalar keys are kept so additive client fields survive. */
function validMeta(id: string, b: unknown) {
  if (!isObj(b)) throw new HttpError(400, 'bad_meta');
  if (b.id !== undefined && b.id !== id) throw new HttpError(400, 'id_mismatch');
  if (b.format !== 'pdf' && b.format !== 'epub') throw new HttpError(400, 'bad_format');
  if (!isStr(b.title, 500) || !isStr(b.fileName, 500)) throw new HttpError(400, 'bad_meta');
  if (!isNum(b.size) || !isNum(b.addedAt)) throw new HttpError(400, 'bad_meta');
  if (b.author !== undefined && !isStr(b.author, 500)) throw new HttpError(400, 'bad_meta');
  if (b.cover !== undefined && !(isStr(b.cover, 700_000) && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]*$/.test(b.cover)))
    throw new HttpError(400, 'bad_cover');
  const meta: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(b)) {
    if (k === 'id' || k === 'position' || k === 'hasFile' || k === '__proto__' || k === 'constructor') continue;
    if (typeof v === 'string' && (v.length <= 2000 || k === 'cover')) meta[k] = v;
    else if (isNum(v) || typeof v === 'boolean') meta[k] = v;
  }
  meta.title = (b.title as string).trim() || 'Untitled';
  return { meta, format: b.format as 'pdf' | 'epub', position: b.position === undefined ? undefined : validPosition(b.position) };
}

function docOut(r: DocRow) {
  const meta = JSON.parse(r.meta) as Record<string, unknown>;
  return {
    ...meta,
    id: r.id,
    format: r.format,
    ...(r.pos_updated != null ? { position: { tokenIndex: r.pos_index, total: r.pos_total, updatedAt: r.pos_updated } } : {}),
    hasFile: r.file_size != null,
  };
}

function validSession(s: unknown) {
  if (!isObj(s)) return null;
  if (!isStr(s.id, 64) || !ID_RE.test(s.id as string) || !isStr(s.docId, 64) || !ID_RE.test(s.docId as string)) return null;
  if (!isTimestamp(s.startedAt) || !isTimestamp(s.endedAt) || !isInt(s.words)) return null;
  if (s.mode !== 'rsvp' && s.mode !== 'page') return null;
  if (s.wpm !== undefined && !isNum(s.wpm)) return null;
  const startedAt = Math.round(s.startedAt);
  const endedAt = Math.round(s.endedAt);
  const out: Record<string, unknown> = { id: s.id, docId: s.docId, startedAt, endedAt, words: s.words, mode: s.mode };
  if (s.wpm !== undefined) out.wpm = s.wpm;
  return out as { id: string; docId: string; startedAt: number };
}

const SETTING_KEYS_LIMIT = 64;
function validSettings(s: unknown) {
  if (!isObj(s)) throw new HttpError(400, 'bad_settings');
  const out: Record<string, unknown> = {};
  const entries = Object.entries(s);
  if (entries.length > SETTING_KEYS_LIMIT) throw new HttpError(400, 'bad_settings');
  for (const [k, v] of entries) {
    if (k === '__proto__' || k.length > 64) continue;
    if (isNum(v) || typeof v === 'boolean' || (typeof v === 'string' && v.length <= 200)) out[k] = v;
  }
  return out;
}

export interface FluxApp {
  fetch: Hono<Env>['fetch'];
  config: Config;
  db: Db;
  close(): void;
}

export function createApp(config: Config): FluxApp {
  const db = openDb(config.dataDir);
  const filesRoot = join(config.dataDir, 'files');
  const app = new Hono<Env>();
  const loginLimiter = new FailureLimiter(config.loginMaxFailures, config.loginWindowMs);
  const signupLimiter = new FailureLimiter(config.signupMaxPerHour, 3_600_000);
  const serveStatic = createStaticHandler(config.webDir);
  let dummy: Promise<{ salt: Buffer; hash: Buffer }> | null = null;

  const q = {
    userByEmail: db.prepare('SELECT id, email, name, pw_salt, pw_hash FROM users WHERE email = ?'),
    insertUser: db.prepare('INSERT INTO users (id, email, name, pw_salt, pw_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)'),
    insertAuth: db.prepare('INSERT INTO auth_sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'),
    authByHash: db.prepare(
      'SELECT s.user_id AS id, s.expires_at AS expires_at, u.email AS email, u.name AS name FROM auth_sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?',
    ),
    extendAuth: db.prepare('UPDATE auth_sessions SET expires_at = ? WHERE token_hash = ?'),
    deleteAuth: db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?'),
    purgeAuth: db.prepare('DELETE FROM auth_sessions WHERE expires_at < ?'),
    docs: db.prepare('SELECT id, meta, format, pos_index, pos_total, pos_updated, file_size, deleted_at FROM docs WHERE user_id = ?'),
    doc: db.prepare('SELECT id, meta, format, pos_index, pos_total, pos_updated, file_size, deleted_at FROM docs WHERE user_id = ? AND id = ?'),
    docCount: db.prepare('SELECT COUNT(*) AS n FROM docs WHERE user_id = ?'),
    insertDoc: db.prepare(
      'INSERT INTO docs (user_id, id, meta, format, pos_index, pos_total, pos_updated) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ),
    updateMeta: db.prepare('UPDATE docs SET meta = ? WHERE user_id = ? AND id = ?'),
    setPos: db.prepare('UPDATE docs SET pos_index = ?, pos_total = ?, pos_updated = ? WHERE user_id = ? AND id = ?'),
    setFile: db.prepare('UPDATE docs SET file_size = ? WHERE user_id = ? AND id = ?'),
    tombstone: db.prepare(
      "UPDATE docs SET deleted_at = ?, meta = '{}', file_size = NULL, pos_index = NULL, pos_total = NULL, pos_updated = NULL WHERE user_id = ? AND id = ?",
    ),
    used: db.prepare('SELECT COALESCE(SUM(file_size), 0) AS n FROM docs WHERE user_id = ? AND deleted_at IS NULL AND id != ?'),
    delSessionsForDoc: db.prepare('DELETE FROM reading_sessions WHERE user_id = ? AND doc_id = ?'),
    sessions: db.prepare('SELECT data FROM reading_sessions WHERE user_id = ? AND started_at >= ? ORDER BY started_at'),
    sessionCount: db.prepare('SELECT COUNT(*) AS n FROM reading_sessions WHERE user_id = ?'),
    insertSession: db.prepare('INSERT OR IGNORE INTO reading_sessions (user_id, id, doc_id, started_at, data) VALUES (?, ?, ?, ?, ?)'),
    getSettings: db.prepare('SELECT data, updated_at FROM settings WHERE user_id = ?'),
    putSettings: db.prepare(
      'INSERT INTO settings (user_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at',
    ),
  };

  const purge = () => q.purgeAuth.run(Date.now());
  purge();
  const purgeTimer = setInterval(purge, 3_600_000);
  purgeTimer.unref();

  const tx = <T>(fn: () => T): T => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const r = fn();
      db.exec('COMMIT');
      return r;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  };

  const clientIp = (c: Ctx) => {
    if (config.trustProxy) {
      const xff = c.req.header('x-forwarded-for');
      if (xff) return xff.split(',').at(-1)!.trim();
    }
    try {
      return getConnInfo(c).remote.address ?? 'unknown';
    } catch {
      return 'unknown';
    }
  };
  const isHttps = (c: Ctx) =>
    (c.req.header('x-forwarded-proto') ?? '').split(',')[0].trim().toLowerCase() === 'https' || c.req.url.startsWith('https:');

  const setSessionCookie = (c: Ctx, token: string, expiresAt: number) =>
    setCookie(c, COOKIE, token, {
      httpOnly: true,
      sameSite: 'Lax',
      secure: isHttps(c),
      path: '/',
      expires: new Date(expiresAt),
    });

  function startSession(c: Ctx, userId: string) {
    const { token, hash } = newToken();
    const now = Date.now();
    const expiresAt = now + config.sessionDays * 86_400_000;
    q.insertAuth.run(hash, userId, now, expiresAt);
    setSessionCookie(c, token, expiresAt);
  }

  function currentUser(c: Ctx) {
    const token = getCookie(c, COOKIE);
    if (!token || token.length > 128) return null;
    const hash = hashToken(token);
    const row = q.authByHash.get(hash) as { id: string; expires_at: number; email: string; name: string | null } | undefined;
    if (!row) return null;
    const now = Date.now();
    if (row.expires_at < now) {
      q.deleteAuth.run(hash);
      return null;
    }
    const full = config.sessionDays * 86_400_000;
    if (row.expires_at - now < full / 2) {
      const exp = now + full;
      q.extendAuth.run(exp, hash);
      setSessionCookie(c, token, exp);
    }
    return { id: row.id, email: row.email, name: row.name ?? undefined };
  }

  // ---- middleware ---------------------------------------------------------------------------
  app.use('*', async (c, next) => {
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'same-origin');
    c.header('X-Frame-Options', 'SAMEORIGIN');
  });

  app.use('/api/*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    const m = c.req.method;
    if (m !== 'GET' && m !== 'HEAD' && m !== 'OPTIONS') {
      // CSRF: custom header can't be set cross-site without a CORS preflight (which we never grant).
      if (c.req.header('x-flux') !== '1') return c.json({ error: 'csrf', message: 'Missing X-Flux header' }, 403);
      const origin = c.req.header('origin');
      if (origin) {
        const host = (c.req.header('x-forwarded-host') ?? c.req.header('host') ?? '').split(',')[0].trim();
        let oh = '';
        try {
          oh = new URL(origin).host;
        } catch {}
        if (!host || oh !== host) return c.json({ error: 'csrf', message: 'Cross-origin request blocked' }, 403);
      }
    }
    await next();
  });

  const requireAuth = async (c: Ctx, next: () => Promise<void>) => {
    const u = currentUser(c);
    if (!u) return c.json({ error: 'unauthorized' }, 401);
    c.set('userId', u.id);
    await next();
  };
  app.use('/api/docs', requireAuth);
  app.use('/api/docs/*', requireAuth);
  app.use('/api/sessions', requireAuth);
  app.use('/api/settings', requireAuth);

  app.onError((err, c) => {
    if (err instanceof HttpError) {
      return c.json({ error: err.code, message: err.message }, err.status);
    }
    console.error('[flux] unhandled', err);
    return c.json({ error: 'internal' }, 500);
  });

  // ---- health + auth ------------------------------------------------------------------------
  app.get('/api/health', (c) => c.json({ ok: true, service: 'flux' }));

  const cleanName = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 100) : null);

  app.post('/api/auth/signup', async (c) => {
    if (!config.allowSignup) throw new HttpError(403, 'signup_disabled', 'Sign-ups are disabled on this server.');
    const ip = clientIp(c);
    const wait = signupLimiter.blockedFor(ip);
    if (wait) throw new HttpError(429, 'rate_limited', 'Too many sign-ups, try again later.');
    const b = await readJson(c.env.incoming, 8192);
    if (!isObj(b) || typeof b.email !== 'string' || typeof b.password !== 'string') throw new HttpError(400, 'bad_request');
    const email = b.email.trim().toLowerCase();
    if (email.length > 254 || !EMAIL_RE.test(email)) throw new HttpError(400, 'bad_email', 'Enter a valid email address.');
    if (b.password.length < 8 || b.password.length > 200) throw new HttpError(400, 'bad_password', 'Password must be 8–200 characters.');
    signupLimiter.fail(ip);
    const { salt, hash } = await hashPassword(b.password, config.scryptN);
    const id = randomUUID();
    const name = cleanName(b.name);
    try {
      q.insertUser.run(id, email, name, salt, hash, Date.now());
    } catch (e) {
      if (String((e as Error).message).includes('UNIQUE')) throw new HttpError(409, 'email_taken', 'An account with that email already exists.');
      throw e;
    }
    startSession(c, id);
    return c.json({ account: { id, email, ...(name ? { name } : {}) } }, 201);
  });

  app.post('/api/auth/login', async (c) => {
    const ip = clientIp(c);
    const b = await readJson(c.env.incoming, 8192);
    if (!isObj(b) || typeof b.email !== 'string' || typeof b.password !== 'string' || b.password.length > 200) throw new HttpError(400, 'bad_request');
    const email = b.email.trim().toLowerCase().slice(0, 254);
    const kIp = `ip:${ip}`;
    const kEm = `em:${email}`;
    const wait = Math.max(loginLimiter.blockedFor(kIp), loginLimiter.blockedFor(kEm));
    if (wait) {
      c.header('Retry-After', String(Math.ceil(wait / 1000)));
      throw new HttpError(429, 'rate_limited', 'Too many failed attempts. Try again later.');
    }
    const row = q.userByEmail.get(email) as { id: string; email: string; name: string | null; pw_salt: Buffer; pw_hash: Buffer } | undefined;
    // Always run scrypt so unknown emails cost the same as wrong passwords.
    dummy ??= hashPassword(randomBytes(12).toString('hex'), config.scryptN);
    const ref = row ? { salt: row.pw_salt, hash: row.pw_hash } : await dummy;
    const ok = (await verifyPassword(b.password, Buffer.from(ref.salt), Buffer.from(ref.hash), config.scryptN)) && !!row;
    if (!ok) {
      loginLimiter.fail(kIp);
      loginLimiter.fail(kEm);
      throw new HttpError(401, 'invalid_credentials', 'Incorrect email or password.');
    }
    loginLimiter.clear(kEm);
    startSession(c, row!.id);
    return c.json({ account: { id: row!.id, email: row!.email, ...(row!.name ? { name: row!.name } : {}) } });
  });

  app.post('/api/auth/logout', (c) => {
    const token = getCookie(c, COOKIE);
    if (token && token.length <= 128) q.deleteAuth.run(hashToken(token));
    deleteCookie(c, COOKIE, { path: '/', httpOnly: true, sameSite: 'Lax', secure: isHttps(c) });
    return c.json({ ok: true });
  });

  app.get('/api/auth/me', (c) => {
    const u = currentUser(c);
    if (!u) return c.json({ error: 'unauthorized' }, 401);
    return c.json({ account: u });
  });

  // ---- library ------------------------------------------------------------------------------
  const docId = (c: Ctx) => {
    const id = c.req.param('id') ?? '';
    if (!ID_RE.test(id)) throw new HttpError(400, 'bad_id');
    return id;
  };
  const getDoc = (userId: string, id: string) => q.doc.get(userId, id) as DocRow | undefined;
  const liveDoc = (userId: string, id: string) => {
    const r = getDoc(userId, id);
    if (!r) throw new HttpError(404, 'not_found');
    if (r.deleted_at != null) throw new HttpError(410, 'deleted');
    return r;
  };
  const filePath = (userId: string, id: string) => join(filesRoot, userId, id);

  app.get('/api/docs', (c) => {
    const rows = q.docs.all(c.get('userId')) as unknown as DocRow[];
    return c.json({
      docs: rows.filter((r) => r.deleted_at == null).map(docOut),
      deleted: rows.filter((r) => r.deleted_at != null).map((r) => ({ id: r.id, deletedAt: r.deleted_at })),
    });
  });

  app.put('/api/docs/:id', async (c) => {
    const userId = c.get('userId');
    const id = docId(c);
    const { meta, format, position } = validMeta(id, await readJson(c.env.incoming));
    const out = tx(() => {
      const ex = getDoc(userId, id);
      if (ex?.deleted_at != null) throw new HttpError(410, 'deleted');
      if (!ex) {
        if ((q.docCount.get(userId) as { n: number }).n >= MAX_DOCS_PER_USER) throw new HttpError(413, 'too_many_docs');
        q.insertDoc.run(userId, id, JSON.stringify(meta), format, position?.tokenIndex ?? null, position?.total ?? null, position?.updatedAt ?? null);
      } else {
        if (ex.file_size != null && ex.format !== format) throw new HttpError(409, 'format_mismatch');
        const old = JSON.parse(ex.meta) as Record<string, unknown>;
        if (isNum(old.lastOpenedAt) && (!isNum(meta.lastOpenedAt) || old.lastOpenedAt > meta.lastOpenedAt)) meta.lastOpenedAt = old.lastOpenedAt;
        db.prepare('UPDATE docs SET meta = ?, format = ? WHERE user_id = ? AND id = ?').run(JSON.stringify(meta), format, userId, id);
        if (position && (ex.pos_updated == null || position.updatedAt > ex.pos_updated))
          q.setPos.run(position.tokenIndex, position.total, position.updatedAt, userId, id);
      }
      return getDoc(userId, id)!;
    });
    return c.json(docOut(out));
  });

  async function removeFile(userId: string, id: string) {
    await rm(filePath(userId, id), { force: true });
  }

  app.delete('/api/docs/:id', async (c) => {
    const userId = c.get('userId');
    const id = docId(c);
    const ex = getDoc(userId, id);
    if (!ex) throw new HttpError(404, 'not_found');
    if (ex.deleted_at == null)
      tx(() => {
        q.tombstone.run(Date.now(), userId, id);
        q.delSessionsForDoc.run(userId, id);
      });
    await removeFile(userId, id);
    return c.json({ ok: true });
  });

  app.put('/api/docs/:id/file', async (c) => {
    const userId = c.get('userId');
    const id = docId(c);
    const ex = liveDoc(userId, id);
    const incoming = c.env.incoming;
    const declared = Number(incoming.headers['content-length']);
    const used = (q.used.get(userId, id) as { n: number }).n;
    const room = config.userQuotaBytes - used;
    if (Number.isFinite(declared) && declared > config.maxUploadBytes) throw new HttpError(413, 'too_large', 'File exceeds the upload limit.');
    if (Number.isFinite(declared) && declared > room) throw new HttpError(413, 'quota_exceeded', 'Storage quota exceeded.');
    const limit = Math.min(config.maxUploadBytes, room);

    const dir = join(filesRoot, userId);
    await mkdir(dir, { recursive: true });
    const tmp = join(dir, `.tmp-${randomBytes(8).toString('hex')}`);
    let size = 0;
    let head = Buffer.alloc(0);
    let checked = false;
    const check = () => {
      checked = true;
      if (!matchesFormat(head, ex.format)) throw new HttpError(415, 'bad_file', `File is not a valid ${ex.format.toUpperCase()}.`);
    };
    const gate = new Transform({
      transform(chunk: Buffer, _enc, cb) {
        try {
          size += chunk.length;
          if (size > limit)
            throw new HttpError(413, size > config.maxUploadBytes ? 'too_large' : 'quota_exceeded', size > config.maxUploadBytes ? 'File exceeds the upload limit.' : 'Storage quota exceeded.');
          if (!checked) {
            head = Buffer.concat([head, chunk.subarray(0, Math.max(0, 1024 - head.length))]);
            if (head.length >= 1024) check();
          }
          cb(null, chunk);
        } catch (e) {
          cb(e as Error);
        }
      },
      flush(cb) {
        try {
          if (!checked) check();
          cb();
        } catch (e) {
          cb(e as Error);
        }
      },
    });
    try {
      // Manual pipe (not stream.pipeline): on a validation failure we must keep reading and discard the rest of the
      // body instead of destroying the socket, otherwise the client sees ECONNRESET instead of our 4xx.
      const ws = createWriteStream(tmp, { flags: 'wx', mode: 0o600 });
      await new Promise<void>((resolve, reject) => {
        let failed = false;
        const fail = (e: Error) => {
          if (failed) return;
          failed = true;
          incoming.unpipe(gate);
          gate.destroy();
          ws.destroy();
          if (!incoming.destroyed) incoming.resume();
          reject(e);
        };
        gate.on('error', fail);
        ws.on('error', fail);
        incoming.on('error', fail);
        incoming.on('close', () => {
          if (!incoming.complete) fail(Object.assign(new Error('aborted'), { code: 'ERR_STREAM_PREMATURE_CLOSE' }));
        });
        ws.on('finish', resolve);
        incoming.pipe(gate).pipe(ws);
      });
      tx(() => {
        const stillThere = getDoc(userId, id);
        if (!stillThere || stillThere.deleted_at != null) throw new HttpError(410, 'deleted');
        const usedNow = (q.used.get(userId, id) as { n: number }).n;
        if (usedNow + size > config.userQuotaBytes) throw new HttpError(413, 'quota_exceeded', 'Storage quota exceeded.');
        renameSync(tmp, filePath(userId, id));
        q.setFile.run(size, userId, id);
      });
    } catch (e) {
      await rm(tmp, { force: true });
      if (e instanceof HttpError) throw e;
      if ((e as { code?: string }).code === 'ERR_STREAM_PREMATURE_CLOSE') throw new HttpError(400, 'aborted');
      throw e;
    }
    return c.json({ ok: true, size });
  });

  app.get('/api/docs/:id/file', async (c) => {
    const userId = c.get('userId');
    const id = docId(c);
    const ex = liveDoc(userId, id);
    if (ex.file_size == null) throw new HttpError(404, 'no_file');
    const p = filePath(userId, id);
    let size: number;
    try {
      size = (await stat(p)).size;
    } catch {
      q.setFile.run(null, userId, id);
      throw new HttpError(404, 'no_file');
    }
    return new Response(Readable.toWeb(createReadStream(p)) as ReadableStream, {
      headers: {
        'Content-Type': ex.format === 'pdf' ? 'application/pdf' : 'application/epub+zip',
        'Content-Length': String(size),
        'Content-Disposition': 'attachment',
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cache-Control': 'private, no-store',
      },
    });
  });

  app.put('/api/docs/:id/position', async (c) => {
    const userId = c.get('userId');
    const id = docId(c);
    const pos = validPosition(await readJson(c.env.incoming, 4096));
    const out = tx(() => {
      const ex = liveDoc(userId, id);
      const applied = ex.pos_updated == null || pos.updatedAt > ex.pos_updated;
      if (applied) q.setPos.run(pos.tokenIndex, pos.total, pos.updatedAt, userId, id);
      const cur = applied ? pos : { tokenIndex: ex.pos_index!, total: ex.pos_total!, updatedAt: ex.pos_updated! };
      return { position: cur, applied };
    });
    return c.json(out);
  });

  // ---- reading sessions (union by id) -------------------------------------------------------
  app.get('/api/sessions', (c) => {
    const since = Number(c.req.query('since') ?? 0);
    const rows = q.sessions.all(c.get('userId'), Number.isFinite(since) ? since : 0) as { data: string }[];
    return c.json({ sessions: rows.map((r) => JSON.parse(r.data)) });
  });

  app.post('/api/sessions', async (c) => {
    const userId = c.get('userId');
    const b = await readJson(c.env.incoming);
    const list = isObj(b) ? b.sessions : b;
    if (!Array.isArray(list) || list.length > 1000) throw new HttpError(400, 'bad_sessions');
    const res = tx(() => {
      let accepted = 0;
      let rejected = 0;
      let count = (q.sessionCount.get(userId) as { n: number }).n;
      for (const raw of list) {
        const s = validSession(raw);
        const d = s && getDoc(userId, s.docId);
        // Sessions for deleted docs are dropped; sessions for docs not yet synced are kept.
        if (!s || d?.deleted_at != null || count >= MAX_SESSIONS_PER_USER) {
          rejected++;
          continue;
        }
        const r = q.insertSession.run(userId, s.id, s.docId, s.startedAt, JSON.stringify(s));
        if (r.changes) count++;
        accepted++;
      }
      return { accepted, rejected };
    });
    return c.json(res);
  });

  // ---- settings (last-write-wins) -----------------------------------------------------------
  app.get('/api/settings', (c) => {
    const r = q.getSettings.get(c.get('userId')) as { data: string; updated_at: number } | undefined;
    return c.json(r ? { settings: JSON.parse(r.data), updatedAt: r.updated_at } : { settings: null, updatedAt: 0 });
  });

  app.put('/api/settings', async (c) => {
    const userId = c.get('userId');
    const b = await readJson(c.env.incoming, 16_384);
    if (!isObj(b) || !isInt(b.updatedAt)) throw new HttpError(400, 'bad_settings');
    const settings = validSettings(b.settings);
    const updatedAt = b.updatedAt;
    const out = tx(() => {
      const r = q.getSettings.get(userId) as { data: string; updated_at: number } | undefined;
      if (!r || updatedAt > r.updated_at) {
        q.putSettings.run(userId, JSON.stringify(settings), updatedAt);
        return { settings, updatedAt, applied: true };
      }
      return { settings: JSON.parse(r.data), updatedAt: r.updated_at, applied: false };
    });
    return c.json(out);
  });

  app.all('/api/*', (c) => c.json({ error: 'not_found' }, 404));

  // ---- static web app + SPA fallback --------------------------------------------------------
  app.all('*', async (c) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') return c.text('Method not allowed', 405);
    const res = await serveStatic(new URL(c.req.url).pathname, c.req.header('accept-encoding') ?? '');
    return res ?? c.json({ error: 'web_app_not_built', message: `No web build found at ${config.webDir}` }, 404);
  });

  return {
    fetch: app.fetch,
    config,
    db,
    close() {
      clearInterval(purgeTimer);
      db.close();
    },
  };
}

/** Content sniffing by magic bytes: PDFs carry %PDF- near the start; EPUBs are ZIPs whose first entry is the epub mimetype. */
export function matchesFormat(head: Buffer, format: string): boolean {
  if (format === 'pdf') return head.subarray(0, 1024).includes('%PDF-');
  if (format === 'epub') {
    return head.length >= 4 && head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04 && head.subarray(0, 256).includes('application/epub+zip');
  }
  return false;
}
