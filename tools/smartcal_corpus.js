// SMART MIX's calibration corpus (docs/STELLATE88.md 17.2): the songs build/s88smartcal measures against SMART MIX's
// estimate. Writes DIR/songs/*.json and DIR/corpus.json ([{file, kind, genre}]):
//   band      BAND builds over a spread of genres (the chants included), two seeds each
//   demo      the demo songs (ui/songs)
//   morelike  MORE LIKE moves of the demo songs to a spread of genres (50% and 100%)
//   lanes     BAND builds with LEVEL and VELOCITY lanes (JOURNEYs were removed: docs/STELLATE88.md 34)
//   node tools/smartcal_corpus.js DIR [genres=100]
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
global.window = {};
require(path.join(ROOT, 'ui/model.js'));
const band = require(path.join(ROOT, 'ui/stellate.js'));
band.setGenres(JSON.parse(fs.readFileSync(path.join(ROOT, 'ui/genres.json'))));
const P = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'ui/presets', f)));
band.usePresets({ patches: P('patches.json'), kits: P('kits.json') });
const dir = process.argv[2];
if (!dir) { console.error('usage: node tools/smartcal_corpus.js DIR [genres=100]'); process.exit(1); }
const N = +(process.argv[3] || 100);
fs.mkdirSync(path.join(dir, 'songs'), { recursive: true });
const corpus = [];
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const put = (file, song, kind, genre) => { fs.writeFileSync(path.join(dir, 'songs', file), JSON.stringify(song)); corpus.push({ file, kind, genre }); };
const all = band.genres().map(g => g.name), step = Math.max(1, Math.floor(all.length / N));
const picked = all.filter((_, i) => i % step === 0).slice(0, N);
for (const c of all.filter(n => band.isChant(n))) if (!picked.includes(c)) picked.push(c);
for (const name of picked) for (const seed of [7, 11]) {
  try { put('band-' + slug(name) + '-' + seed + '.json', band.build(null, { genre: name, seed }), 'band', name); } catch (e) { console.error(name, seed, e.message); }
}
const demos = fs.readdirSync(path.join(ROOT, 'ui/songs')).filter(f => f.endsWith('.json') && f !== 'index.json' && f !== 'init.json').sort();
const demo = {};
for (const f of demos) { demo[f] = JSON.parse(fs.readFileSync(path.join(ROOT, 'ui/songs', f))); put('demo-' + f, demo[f], 'demo', ''); }
const targets = all.filter((_, i) => i % Math.max(1, Math.floor(all.length / 8)) === 3).slice(0, 8);
for (const f of ['river.json', 'band-jazz.json', 'choir.json', 'chant-beat.json']) for (const [k, genre] of targets.entries()) {
  const amount = k % 2 ? 50 : 100;
  try { put('more-' + slug(f) + '-' + slug(genre) + '-' + amount + '.json', band.moreLike(demo[f], { genre, amount, seed: 5 }), 'morelike', genre); } catch (e) { console.error(f, genre, e.message); }
}
// BAND builds with a LEVEL lane (a swell) and a VELOCITY lane (an accent) on their patterns
(async () => {
  let k = 0;
  for (const name of picked.filter((_, i) => i % 10 === 5).slice(0, 12)) {
    const s = band.build(null, { genre: name, seed: 13 });
    s.tracks.forEach((tr, t) => (tr.patterns || []).forEach((p, pi) => {
      const len = Math.min(64, p.len || 16);
      p.lanes = (p.lanes || []).filter(l => l.dst !== 'LEVEL' && l.dst !== 'VELOCITY');
      if ((t + pi + k) % 2 === 0) p.lanes.push({ dst: 'LEVEL', vals: Array.from({ length: len }, (_, i) => Math.round(127 * (0.25 + 0.6 * i / len))), play: 'LOOP', on: 1 });
      else p.lanes.push({ dst: 'VELOCITY', vals: Array.from({ length: len }, (_, i) => i % 4 === 0 ? 100 : 35), play: 'LOOP', on: 1 });
    }));
    ++k;
    put('laned-band-' + slug(name) + '.json', s, 'lanes', name);
  }
  finish();
})();
function finish() {
fs.writeFileSync(path.join(dir, 'corpus.json'), JSON.stringify(corpus, null, 0));
const by = {};
corpus.forEach(c => { by[c.kind] = (by[c.kind] || 0) + 1; });
console.log(corpus.length + ' songs: ' + Object.entries(by).map(([k, v]) => v + ' ' + k).join(', '));
}
