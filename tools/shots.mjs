// The design sweep: every page, HI-RES and LO-RES (and each page's views where it has them), drawn by the real
// screen in a real browser, saved as PNGs, with the toolkit's lints read off each frame: controls over controls
// (K.overlapCheck), text that does not fit its box (K.lint), text over text and text across a control's edge
// (K.textCheck), controls off the screen or out of their panel (K.boundsCheck).
//   node tools/shots.mjs [URL] [OUT_DIR] [SONG]     (a server on ui/: .claude/launch.json's stellate-web, port 8088)
// Writes OUT_DIR/<mode>-<page>[-<view>].png and OUT_DIR/report.txt; exits 1 when there are faults.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require(join(homedir(), 'node_modules', 'playwright'))); }
const URL = process.argv[2] || 'http://localhost:8088/';
const OUT = process.argv[3] || 'build/shots';
const SONG = process.argv[4] || 'songs/river.json';
const LORES = process.env.LORES !== '0';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 640 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', e => errors.push(String(e)));
await page.goto(URL);
await page.waitForFunction(() => window.S88Boot && window.S88Boot.lines && window.S88Boot.lines.length && window.S88Boot.lines.every(l => l.state !== 'busy'), null, { timeout: 60000 });
// past the start-up screen: a key (or a click) once it says READY, until it is gone
for (let i = 0; i < 40 && await page.evaluate(() => window.S88BootScreen.showing()); ++i) { await page.waitForTimeout(500); await page.keyboard.press('Space'); }
await page.waitForTimeout(800);
await page.evaluate(async song => { const M = window.S88; M.loadSong(JSON.parse(await (await fetch(song)).text())); }, SONG);
await page.waitForTimeout(800);

// one frame drawn with the text record on; the lints read off it; the mouse off the screen (no tooltips)
const check = () => page.evaluate(() => {
  const G = window.S88G, K = window.S88K, V = window.S88V;
  K.mouse.x = -100; K.mouse.y = -100;
  K.overlaps.clear(); K.lint.clear(); if (K.bounds) K.bounds.clear();
  G.texts = []; G.clips = [];
  V.draw();
  const texts = G.texts; G.texts = null;
  const out = [];
  for (const o of K.overlapCheck()) out.push('controls overlap: ' + o);
  for (const [, l] of K.lint) out.push('text does not fit: "' + l.text + '" in ' + l.id + ' (' + l.need + ' > ' + l.have + ')');
  if (K.boundsCheck) for (const b of K.boundsCheck()) out.push('out of bounds: ' + b);
  for (const t of K.textCheck(texts, K.hits)) out.push(t);
  return out;
});
const shot = async name => { await page.waitForTimeout(250); await page.screenshot({ path: join(OUT, name + '.png') }); };

const report = [];
const run = async (mode, list, go) => {
  for (const it of list) {
    await page.evaluate(go, it);
    await page.waitForTimeout(500);
    const name = mode + '-' + it.key + (it.view ? '-' + it.view : '');
    const faults = await check();
    await shot(name);
    report.push([name, faults]);
    process.stdout.write(name + ': ' + faults.length + '\n');
  }
};
// HI-RES: every page, and every view of a page that has views (its V.views list, where it keeps one)
const hi = await page.evaluate(() => window.S88V.pages.map(p => ({ key: p.key, views: (p.views || []).map(v => v.key || v) })));
// each page's views (by the command that picks them), and SOUND and NOTES for every track (each its own kind of sound)
const VIEWS = { arrange: ['arrange.view', 'v', [0, 1]], notes: ['notes.view', 'v', [0, 1]], table: ['table.view', 'v', [0, 1, 2, 3]],
  files: ['files.tab', 'v', [1, 2, 3]], vid: ['vid.view', 'value', [0, 1, 2, 3, 4, 5]], memory: ['memory.view', 'value', [0, 1, 2]] };
const nTracks = await page.evaluate(() => window.S88.song.tracks.length);
const hiList = [];
for (const p of hi) {
  const v = VIEWS[p.key];
  if (v) for (const x of v[2]) hiList.push({ key: p.key, view: String(x), cmd: v[0], arg: v[1], value: x });
  else if (p.key === 'sound' || p.key === 'notes') for (let t = 0; t < nTracks; ++t) hiList.push({ key: p.key, view: 't' + (t + 1), track: t });
  else hiList.push({ key: p.key });
}
await run('hi', hiList, it => { const V = window.S88V, C = window.S88C; if (it.track != null) V.U.track = it.track; V.go(it.key); if (it.cmd) C.exec(it.cmd, { [it.arg]: it.value }); });
// LO-RES: every page, and its views
if (LORES) {
await page.evaluate(() => window.S88C.exec('view.lores', { on: 1 }));
const lo = await page.evaluate(() => window.S88V.lo ? window.S88V.lo.pages.map(p => ({ key: p.key, views: (p.views || []).map(v => v.key) })) : []);
const loList = [];
for (const p of lo) { loList.push({ key: p.key }); for (const v of p.views) loList.push({ key: p.key, view: v }); }
await run('lo', loList, it => { const LO = window.S88V.lo; LO.go(it.key); if (it.view) window.S88C.exec('lo.view', { page: it.key, v: it.view }); });
await page.evaluate(() => window.S88C.exec('view.lores', { on: 0 }));
}

const lines = [];
let n = 0;
for (const [name, faults] of report) { if (!faults.length) continue; n += faults.length; lines.push(name + ' (' + faults.length + ')'); for (const f of faults) lines.push('  ' + f); }
if (errors.length) { lines.push('page errors'); for (const e of errors) lines.push('  ' + e); }
lines.unshift(report.length + ' screens, ' + n + ' faults');
writeFileSync(join(OUT, 'report.txt'), lines.join('\n') + '\n');
console.log(lines.slice(0, 1).join('\n'), '->', join(OUT, 'report.txt'));
await browser.close();
process.exit(n || errors.length ? 1 : 0);
