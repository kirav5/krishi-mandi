// Serves dist/ on http://127.0.0.1:4190 under /krishi-mandi-demo/, the way GitHub
// Pages serves a project site, to try the static build before publishing it.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const BASE = '/krishi-mandi-demo';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8' };

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/' || path === BASE) { res.writeHead(302, { Location: `${BASE}/` }).end(); return; }
  if (!path.startsWith(`${BASE}/`)) { res.writeHead(404).end('Not found'); return; }
  let rel = path.slice(BASE.length);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = normalize(join(dist, rel));
  if (!file.startsWith(dist + sep)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(body);
  } catch { res.writeHead(404).end('Not found'); }
}).listen(4190, '127.0.0.1', () => console.log(`Static build at http://127.0.0.1:4190${BASE}/`));
