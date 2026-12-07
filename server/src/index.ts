import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const config = loadConfig();
const app = createApp(config);
const server = serve({ fetch: app.fetch, port: config.port, hostname: '0.0.0.0' }, (info) => {
  console.log(`[flux] listening on http://0.0.0.0:${info.port}  data=${config.dataDir}  web=${config.webDir}`);
});
// Large uploads can take a while on slow links; don't let Node's defaults cut them off.
const http1 = server as unknown as import('node:http').Server;
http1.requestTimeout = 0;
http1.headersTimeout = 30_000;

let closing = false;
function shutdown(sig: string) {
  if (closing) return;
  closing = true;
  console.log(`[flux] ${sig}: shutting down`);
  server.close(() => {
    app.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
