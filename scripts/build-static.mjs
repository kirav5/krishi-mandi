// Builds dist/: a copy of the app that runs entirely in the browser, for static
// hosts such as GitHub Pages. The server's API code is shipped as-is and runs
// in the page against SQLite-in-WebAssembly (see static/). Run: npm run build:static
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const at = (...p) => join(root, ...p);

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

// 1. The frontend, minus files the app does not load.
const skip = [/designs\.html$/, /css\/app\.css$/, /anek-devanagari/i, /LICENSE-AnekDevanagari/, /\.DS_Store$/];
cpSync(at('public'), dist, { recursive: true, filter: (src) => !skip.some((re) => re.test(src)) });

// 2. The server's API code, unchanged, plus the browser stand-ins for what it takes from Node.
mkdirSync(join(dist, 'server'));
for (const f of ['api.js', 'seed.js', 'kyc.js', 'crops.js', 'agronomy.js', 'locations.js', 'schema.js']) {
  cpSync(at('server', f), join(dist, 'server', f));
}
cpSync(at('static', 'db.js'), join(dist, 'server', 'db.js'));
mkdirSync(join(dist, 'shim'));
cpSync(at('static', 'crypto.js'), join(dist, 'shim', 'crypto.js'));
cpSync(at('static', 'local-api.js'), join(dist, 'js', 'local-api.js'));
cpSync(at('static', 'vendor'), join(dist, 'vendor'), { recursive: true });

// 3. index.html: relative paths (the site may live under a sub-folder) and the in-browser boot.
let html = readFileSync(at('public', 'index.html'), 'utf8');
html = html.replaceAll('href="/css/', 'href="css/').replaceAll('href="/fonts/', 'href="fonts/');
const appTag = '<script type="module" src="/js/app.js"></script>';
if (!html.includes(appTag)) throw new Error('index.html no longer has the app script tag this build expects');
html = html.replace(appTag, `<script type="importmap">{ "imports": { "node:crypto": "./shim/crypto.js" } }</script>
  <script>
    // The API code expects two Node globals; these are just enough for it.
    window.process = window.process || { env: {} };
    window.Buffer = window.Buffer || { concat: function (chunks) {
      var n = 0; chunks.forEach(function (c) { n += c.length; });
      var all = new Uint8Array(n), o = 0; chunks.forEach(function (c) { all.set(c, o); o += c.length; });
      return { toString: function () { return new TextDecoder().decode(all); } };
    } };
  </script>
  <script src="vendor/sql-wasm.js"></script>
  <script type="module">
    import { localFetch } from './js/local-api.js';
    globalThis.krishiLocalFetch = localFetch;
    await import('./js/app.js');
  </script>`);
writeFileSync(join(dist, 'index.html'), html);
writeFileSync(join(dist, '.nojekyll'), '');
console.log('Static build written to dist/');
