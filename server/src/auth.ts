import { createHash, randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

const KEYLEN = 64;

function scryptAsync(password: string, salt: Buffer, N: number): Promise<Buffer> {
  const opts: ScryptOptions = { N, r: 8, p: 1, maxmem: 128 * N * 8 * 2 };
  return new Promise((res, rej) => scrypt(password.normalize('NFKC'), salt, KEYLEN, opts, (e, k) => (e ? rej(e) : res(k))));
}

export async function hashPassword(password: string, N: number) {
  const salt = randomBytes(16);
  return { salt, hash: await scryptAsync(password, salt, N) };
}

export async function verifyPassword(password: string, salt: Buffer, hash: Buffer, N: number) {
  const got = await scryptAsync(password, salt, N);
  return got.length === hash.length && timingSafeEqual(got, hash);
}

/** Opaque session token: 256 random bits; only its SHA-256 is stored. */
export function newToken() {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}
export function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

/** Sliding-window failure counter. In-memory: resets on restart, fine for a single instance. */
export class FailureLimiter {
  private hits = new Map<string, number[]>();
  private max: number;
  private windowMs: number;
  constructor(max: number, windowMs: number) {
    this.max = max;
    this.windowMs = windowMs;
  }
  private prune(key: string, now: number) {
    const arr = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (arr.length) this.hits.set(key, arr);
    else this.hits.delete(key);
    return arr;
  }
  /** Milliseconds until another attempt is allowed, or 0. */
  blockedFor(key: string, now = Date.now()) {
    const arr = this.prune(key, now);
    return arr.length >= this.max ? this.windowMs - (now - arr[0]) : 0;
  }
  fail(key: string, now = Date.now()) {
    const arr = this.prune(key, now);
    arr.push(now);
    this.hits.set(key, arr);
    if (this.hits.size > 50_000) this.hits.delete(this.hits.keys().next().value!);
  }
  clear(key: string) {
    this.hits.delete(key);
  }
}
