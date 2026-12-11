// STELLATE 88 as an installable web app: a deployable copy of ui/ for a site of its own (GitHub Pages; see
// docs/IPHONE.md and .github/workflows/pages.yml).
//   node tools/build_pwa.mjs [outDir=build/pages]
// Copies ui/ (but the icon sheet, a tool) and writes the service worker's list of files and its version into the
// copy's sw.js: every file in the tree, and a hash of all their bytes, so each deployment that changes anything is a
// new version the phones fetch whole. ui/ itself is not touched (its sw.js is the 'dev' one, network first).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const UI = path.join(ROOT, 'ui');
const OUT = path.resolve(ROOT, process.argv[2] || 'build/pages');
const SKIP = new Set(['sheet.html', 'sw.js']); // the icon sheet is a tool; sw.js is written below
const NEEDED = ['index.html', 'manifest.webmanifest', 's88engine.wasm', 's88engine.js', 'worklet.js', 'web-backend.js', 'compute.js', 'samples.wav', 'tables.wav', 'icons/icon-192.png', 'icons/icon-512.png'];

const files = [];
const walk = d => { for (const f of fs.readdirSync(path.join(UI, d)).sort()) { if (f.startsWith('.')) continue; const rel = d ? d + '/' + f : f; if (fs.statSync(path.join(UI, rel)).isDirectory()) walk(rel); else if (!SKIP.has(rel)) files.push(rel); } };
walk('');
const missing = NEEDED.filter(f => !files.includes(f));
if (missing.length) { console.error('build_pwa: ui/ is missing ' + missing.join(', ') + (missing.some(f => f.startsWith('s88engine')) ? ' (wasm/build.sh makes the engine)' : '')); process.exit(1); }

const hash = crypto.createHash('sha256');
fs.rmSync(OUT, { recursive: true, force: true });
let bytes = 0;
for (const rel of files) {
  const data = fs.readFileSync(path.join(UI, rel));
  hash.update(rel + '\0' + data.length + '\0'); hash.update(data); bytes += data.length;
  fs.mkdirSync(path.dirname(path.join(OUT, rel)), { recursive: true });
  fs.writeFileSync(path.join(OUT, rel), data);
}
const sw = fs.readFileSync(path.join(UI, 'sw.js'), 'utf8');
hash.update(sw);
const version = hash.digest('hex').slice(0, 16);
const assets = ['./', ...files.filter(f => !f.startsWith('cards/'))]; // (a card, THE GM CARD's 9 MB, is fetched when it is put in, then kept: not installed with the rest)
const out = sw.replace(/const VERSION = 'dev'; \/\* @VERSION \*\//, `const VERSION = '${version}'; /* @VERSION */`)
  .replace(/const ASSETS = \[\]; \/\* @ASSETS \*\//, `const ASSETS = ${JSON.stringify(assets)}; /* @ASSETS */`);
if (out === sw || !out.includes(version) || !out.includes('"index.html"')) { console.error('build_pwa: the markers in ui/sw.js were not found'); process.exit(1); }
fs.writeFileSync(path.join(OUT, 'sw.js'), out);
fs.writeFileSync(path.join(OUT, '.nojekyll'), ''); // GitHub Pages: serve the files as they are
console.log(`build_pwa: ${files.length + 1} files, ${(bytes / 1048576).toFixed(1)} MB, version ${version} -> ${path.relative(ROOT, OUT) || OUT}`);
