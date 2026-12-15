// @ts-nocheck -- plain Node script; its import only exists after a build.
// The storefront's rendering service: turns a page request into finished HTML
// (src/entry-server.tsx does the rendering). In production nginx sits in
// front, serves /assets and /api itself, and falls back to the plain app shell
// when this service is down or slow, so a fault here costs speed, not sales.
//
// SERVE_ALL=1 also serves the built files and proxies /api, to try or measure
// the production build locally without nginx: `pnpm build && pnpm start:local`.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { renderPage, warmUp } from '../dist-ssr/entry-server.js';

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const API_URL = process.env.API_SERVICE_URL || 'http://127.0.0.1:4001';
const SERVE_ALL = process.env.SERVE_ALL === '1';
const API_TIMEOUT_MS = 2500;
const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');

const shell = fs.readFileSync(path.join(DIST, 'index.html'), 'utf-8');
const themeChunks = JSON.parse(fs.readFileSync(path.join(DIST, 'theme-chunks.json'), 'utf-8'));

// One warm connection pool to the API instead of a new connection per call.
const agent = new http.Agent({ keepAlive: true, maxSockets: 128 });

function callApi(apiPath, forwardedFor) {
  return new Promise((resolve, reject) => {
    const req = http.get(new URL(API_URL + encodeURI(decodeURI(apiPath))), { agent, timeout: API_TIMEOUT_MS, headers: { 'x-forwarded-for': forwardedFor, accept: 'application/json' } }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('error', reject);
      res.on('end', () => {
        let body = null;
        try {
          body = JSON.parse(Buffer.concat(chunks).toString('utf-8'));
        } catch {
          /* not JSON: the status is what counts */
        }
        resolve({ status: res.statusCode ?? 502, body });
      });
    });
    req.on('timeout', () => req.destroy(new Error(`API timed out: ${apiPath}`)));
    req.on('error', reject);
  });
}

const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

function send(req, res, status, headers, body) {
  const gzip = SERVE_ALL && body.length > 1000 && /text|javascript|json|svg/.test(headers['Content-Type'] ?? '') && /gzip/.test(req.headers['accept-encoding'] ?? '');
  const payload = gzip ? zlib.gzipSync(body) : body;
  res.writeHead(status, { ...headers, ...(gzip ? { 'Content-Encoding': 'gzip' } : {}), 'Content-Length': Buffer.byteLength(payload) });
  res.end(req.method === 'HEAD' ? undefined : payload);
}

function serveLocally(req, res, url) {
  if (url.pathname.startsWith('/api/')) {
    const upstream = http.request(new URL(API_URL + req.url), { method: req.method, headers: req.headers, agent }, (r) => {
      res.writeHead(r.statusCode ?? 502, r.headers);
      r.pipe(res);
    });
    upstream.on('error', () => res.writeHead(502).end());
    req.pipe(upstream);
    return true;
  }
  const file = path.join(DIST, path.normalize(url.pathname));
  if (file.startsWith(DIST + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
    const immutable = url.pathname.startsWith('/assets/');
    send(req, res, 200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache' }, fs.readFileSync(file));
    return true;
  }
  return false;
}

const VISITOR_COOKIE = 'zetsite_visitor_id';

const server = http.createServer(async (req, res) => {
  const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' };
  try {
    const url = new URL(req.url, 'http://storefront');
    if (url.pathname === '/__health') return void res.writeHead(200).end('ok');
    if (SERVE_ALL && serveLocally(req, res, url)) return;
    // A missing file (favicon, robots.txt, old asset) is not a page.
    if (/\.[a-z0-9]{2,5}$/i.test(url.pathname)) return void res.writeHead(404).end();
    if (req.method !== 'GET' && req.method !== 'HEAD') return void res.writeHead(405).end();

    const host = String(req.headers.host ?? 'localhost');
    const known = String(req.headers.cookie ?? '').match(new RegExp(`(?:^|; )${VISITOR_COOKIE}=([\\w-]+)`))?.[1];
    const visitorId = known ?? randomUUID();
    const forwardedFor = [req.headers['x-forwarded-for'], req.socket.remoteAddress].filter(Boolean).join(', ');
    const result = await renderPage(
      {
        host,
        hostname: host.replace(/:\d+$/, ''),
        protocol: SERVE_ALL ? 'http' : 'https',
        path: url.pathname,
        search: url.search,
        visitorId,
        api: (p) => callApi(p, forwardedFor),
      },
      shell,
      themeChunks,
    );

    if ('redirect' in result) {
      res.writeHead(302, { Location: result.redirect, 'Cache-Control': 'no-cache' }).end();
      return;
    }
    if (result.html === null) {
      send(req, res, result.status, { ...headers, 'X-Rendered': 'browser' }, shell);
      return;
    }
    // Only landing pages can be split-tested; other pages don't need the cookie.
    if (!known && url.pathname.startsWith('/pages/')) {
      headers['Set-Cookie'] = `${VISITOR_COOKIE}=${visitorId}; Path=/; Max-Age=31536000; SameSite=Lax${SERVE_ALL ? '' : '; Secure'}`;
    }
    if (result.privatePage) headers['Cache-Control'] = 'private, no-store';
    send(req, res, result.status, { ...headers, 'X-Rendered': 'server' }, result.html);
  } catch (err) {
    console.error(`[render] ${req.headers.host}${req.url}:`, err);
    if (!res.headersSent) send(req, res, 200, { ...headers, 'X-Rendered': 'browser' }, shell);
    else res.end();
  }
});

// A bug in one page must not take every store's rendering down with it.
process.on('unhandledRejection', (err) => console.error('[render] unhandled rejection:', err));
process.on('SIGTERM', () => server.close(() => process.exit(0)));

const cssFile = shell.match(/href="\/(assets\/[^"]+\.css)"/)?.[1];
await warmUp(cssFile ? fs.readFileSync(path.join(DIST, cssFile), 'utf-8') : '');
server.listen(PORT, HOST, () => console.log(`storefront renderer on http://${HOST}:${PORT}`));
