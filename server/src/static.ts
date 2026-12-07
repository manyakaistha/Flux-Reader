import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import { gzipSync } from 'node:zlib';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
  '.map': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.webmanifest', '.svg', '.map', '.txt', '.wasm']);

/** Marker the web client reads synchronously to know it is served by a Flux server (accounts available). */
const SERVER_META = '<meta name="flux-server" content="1">';

const gzCache = new Map<string, Buffer>();

async function exists(p: string) {
  try {
    const s = await stat(p);
    return s.isFile() ? s : null;
  } catch {
    return null;
  }
}

/** Serve files from webDir with SPA fallback. Returns null when webDir has no index.html. */
export function createStaticHandler(webDir: string) {
  const root = resolve(webDir);
  const indexPath = join(root, 'index.html');

  async function sendFile(path: string, ext: string, acceptEncoding: string, immutable: boolean): Promise<Response> {
    const s = (await exists(path))!;
    const headers: Record<string, string> = {
      'Content-Type': TYPES[ext] ?? 'application/octet-stream',
      'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
      'Last-Modified': s.mtime.toUTCString(),
      Vary: 'Accept-Encoding',
    };
    if (COMPRESSIBLE.has(ext) && s.size < 8 * 1024 * 1024 && /\bgzip\b/.test(acceptEncoding)) {
      const key = `${path}:${s.mtimeMs}:${s.size}`;
      let gz = gzCache.get(key);
      if (!gz) {
        gz = gzipSync(await readFile(path));
        if (gzCache.size >= 200) gzCache.clear();
        gzCache.set(key, gz);
      }
      headers['Content-Encoding'] = 'gzip';
      headers['Content-Length'] = String(gz.length);
      return new Response(new Uint8Array(gz), { headers });
    }
    headers['Content-Length'] = String(s.size);
    return new Response(Readable.toWeb(createReadStream(path)) as ReadableStream, { headers });
  }

  async function sendIndex(): Promise<Response> {
    let html = await readFile(indexPath, 'utf8');
    html = html.includes('name="flux-server"') ? html : html.replace(/<\/head>/i, `${SERVER_META}</head>`);
    return new Response(html, { headers: { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' } });
  }

  return async function serve(pathname: string, acceptEncoding: string): Promise<Response | null> {
    if (!(await exists(indexPath))) return null;
    let rel: string;
    try {
      rel = decodeURIComponent(pathname);
    } catch {
      return new Response('Bad request', { status: 400 });
    }
    if (rel.includes('\0')) return new Response('Bad request', { status: 400 });
    if (rel === '/' || rel === '/index.html') return sendIndex();
    const full = resolve(root, '.' + rel);
    if (full !== root && !full.startsWith(root + sep)) return new Response('Not found', { status: 404 });
    const ext = extname(full).toLowerCase();
    if (await exists(full)) return sendFile(full, ext, acceptEncoding, /^\/assets\//.test(rel));
    // A path with an extension that doesn't exist is a real 404; extensionless paths are SPA routes.
    if (ext) return new Response('Not found', { status: 404 });
    return sendIndex();
  };
}
