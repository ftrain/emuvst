// The band's per-sound level trims, measured (docs/STELLATE88.md 16.1): builds a spread of genres (seed 7), levels them
// with the MXA-88 leveller (build/s88level: each track's loudness against its role's target), takes away what the
// genre's mix profile asked for (its roleDb), and averages what is left per sound: a sound that comes out loud in its
// role, whatever the genre, is trimmed by most of that (85%, at most 8 dB). Writes them into ui/stellate.js
// (B.SOUND_TRIMS, between its TRIMS markers). Run after a preset's sound or a level rule changes:
//   node tools/band_trims.js [genres=200]
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
global.window = {};
require(path.join(ROOT, 'ui/model.js'));
const band = require(path.join(ROOT, 'ui/stellate.js'));
band.setGenres(JSON.parse(fs.readFileSync(path.join(ROOT, 'ui/genres.json'))));
const P = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'ui/presets', f)));
band.usePresets({ patches: P('patches.json'), kits: P('kits.json') });
band.useTrims({}); // (measured without the trims)
const N = +(process.argv[2] || 200);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bandtrims-'));
fs.mkdirSync(path.join(dir, 'songs'));
for (const f of ['samples.json', 'samples.wav', 'tables.json', 'tables.wav']) fs.symlinkSync(path.join(ROOT, 'ui', f), path.join(dir, f));
const all = band.genres().map(g => g.name).filter(n => !band.isChant(n));
const step = Math.max(1, Math.floor(all.length / N)), picked = all.filter((_, i) => i % step === 0).slice(0, N);
const songs = {};
for (const name of picked) {
  const s = band.build(null, { genre: name, seed: 7 });
  const f = name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.json';
  fs.writeFileSync(path.join(dir, 'songs', f), JSON.stringify(s));
  songs[f] = { s, g: band.genre(name) };
}
const out = cp.execFileSync(path.join(ROOT, 'build/s88level'), ['songs', dir], { encoding: 'utf8', maxBuffer: 1 << 26 });
const per = {};
for (const line of out.split('\n')) {
  const m = /^(\S+\.json)\s.*\(LU\): (.*?)(;| \[)/.exec(line);
  if (!m || !songs[m[1]]) continue;
  const { s, g } = songs[m[1]], prof = band.mixProfile(g);
  let rest = m[2];
  s.tracks.forEach((tr, t) => {
    if (!rest.startsWith(tr.name + ' ')) return;
    rest = rest.slice(tr.name.length + 1);
    const mm = /^(\S+) ([+-]?\d+\.\d)\s*/.exec(rest);
    if (!mm) return;
    rest = rest.slice(mm[0].length);
    const mi = (s.band.members || []).indexOf(t);
    const want = prof && mi >= 0 ? prof.roleDb[band.roleOfMember(tr, mi)] || 0 : 0;
    const key = mi === 0 ? 'KIT ' + tr.sound : tr.sound;
    (per[key] = per[key] || []).push(+mm[2] - want);
  });
}
const trims = {};
for (const [k, v] of Object.entries(per).sort()) {
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  if (v.length >= 2 && Math.abs(mean) >= 1) trims[k] = Math.round(Math.max(-8, Math.min(8, -mean * 0.85)) * 10) / 10;
}
const sj = path.join(ROOT, 'ui/stellate.js'), src = fs.readFileSync(sj, 'utf8');
const a = src.indexOf('// BEGIN TRIMS'), b = src.indexOf('// END TRIMS');
if (a < 0 || b < 0) throw new Error('no TRIMS markers in ui/stellate.js');
const body = '// BEGIN TRIMS (tools/band_trims.js: dB per sound, KIT <name> a kit; measured over ' + picked.length + ' genres)\nB.SOUND_TRIMS = ' + JSON.stringify(trims).replace(/,"/g, ', "') + ';\n';
fs.writeFileSync(sj, src.slice(0, a) + body + src.slice(b));
console.log(picked.length + ' genres, ' + Object.keys(per).length + ' sounds, ' + Object.keys(trims).length + ' trimmed:', JSON.stringify(trims));
fs.rmSync(dir, { recursive: true, force: true });
