// Runs the server's own API code (server/api.js) inside the browser, for the
// static (GitHub Pages) build. The frontend calls localFetch() instead of the
// network; the request is handed to the same route handlers the Node server uses.
import { handleApi } from '../server/api.js';
import { seedIfEmpty } from '../server/seed.js';
import { persist } from '../server/db.js';

const COOKIE = 'krishi_static_cookie';

seedIfEmpty();
persist();

export async function localFetch(path, { method = 'GET', body } = {}) {
  const url = new URL(path, 'http://local');
  const chunks = body ? [new TextEncoder().encode(body)] : [];
  const req = {
    method,
    url: path,
    headers: { cookie: localStorage.getItem(COOKIE) || '' },
    async *[Symbol.asyncIterator]() { yield* chunks; },
  };
  let status = 200;
  let headers = {};
  let text = '';
  const res = {
    headersSent: false,
    writeHead(s, h = {}) { status = s; headers = h; this.headersSent = true; return this; },
    end(b = '') { text = b; },
  };
  await handleApi(req, res, url);

  const setCookie = headers['Set-Cookie'];
  if (setCookie) {
    if (/Max-Age=0/.test(setCookie)) localStorage.removeItem(COOKIE);
    else localStorage.setItem(COOKIE, setCookie.split(';')[0]);
  }
  if (method !== 'GET') persist();
  return { ok: status >= 200 && status < 300, status, json: async () => JSON.parse(text || '{}') };
}
