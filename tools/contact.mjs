// A contact sheet of the design sweep's screenshots (tools/shots.mjs): every PNG in DIR matching PREFIX, in a grid
// with its name, as one PNG to look at.   node tools/contact.mjs DIR PREFIX OUT.png [COLS] [WIDTH]
import { createRequire } from 'node:module'; import { readdirSync, readFileSync } from 'node:fs'; import { join } from 'node:path'; import { homedir } from 'node:os';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require(join(homedir(), 'node_modules', 'playwright'))); }
const [dir, prefix, out, cols = 4, width = 400] = process.argv.slice(2);
const files = readdirSync(dir).filter(f => f.startsWith(prefix) && f.endsWith('.png')).sort();
const cells = files.map(f => `<figure><img src="data:image/png;base64,${readFileSync(join(dir, f)).toString('base64')}"><figcaption>${f.replace('.png', '')}</figcaption></figure>`).join('');
const html = `<style>body{margin:0;background:#222;display:grid;grid-template-columns:repeat(${cols},${width}px);gap:6px;padding:6px;font:12px monospace;color:#ddd}figure{margin:0}img{width:${width}px;image-rendering:pixelated;display:block}</style>${cells}`;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: cols * (+width + 6) + 6, height: 400 } });
await p.setContent(html); await p.screenshot({ path: out, fullPage: true }); await b.close();
console.log(out, files.length);
