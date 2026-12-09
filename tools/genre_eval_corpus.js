// The genre evaluation's corpus (docs/STELLATE88.md 25): BAND's song for each genre, two fixed seeds, as BUILD makes
// it (the composer, the producer, the genre's mix profile, the budget), with the SMART MIX options BUILD hands the
// engine (B.smartMixOpts, or the profile's roleDb as v-band.js did before it). build/s88genreeval renders and measures them;
// tools/genre_eval.js scores them against tools/genre_targets.json.
//   node tools/genre_eval_corpus.js DIR [--genres A,B,..] [--every N] [--seeds 7,11] [--ui UIDIR]
// Writes DIR/songs/*.json and DIR/corpus.json: [{ file, genre, family, seed, bpm, startBar, tracks: [{ role, sound }], smart }]
'use strict';
const fs = require('fs'), path = require('path');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const dir = args[0] && !args[0].startsWith('--') ? args[0] : null;
if (!dir) { console.error('usage: node tools/genre_eval_corpus.js DIR [--genres A,B] [--every N] [--seeds 7,11] [--ui UIDIR]'); process.exit(1); }
const UI = path.resolve(opt('--ui', path.join(__dirname, '..', 'ui')));
global.window = {};
require(path.join(UI, 'model.js'));
const band = require(path.join(UI, 'stellate.js'));
band.setGenres(JSON.parse(fs.readFileSync(path.join(UI, 'genres.json'))));
const P = f => JSON.parse(fs.readFileSync(path.join(UI, 'presets', f)));
band.usePresets({ patches: P('patches.json'), kits: P('kits.json') });
const seeds = opt('--seeds', '7,11').split(',').map(Number);
const every = +opt('--every', 1);
let names = band.genres().map(g => g.name);
if (opt('--genres')) names = opt('--genres').split(',').map(s => s.trim().toUpperCase());
else if (every > 1) names = names.filter((_, i) => i % every === 0);
fs.mkdirSync(path.join(dir, 'songs'), { recursive: true });
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// what BUILD hands SMART MIX (ui/os/hires/pages/v-band.js smartMixBuilt)
const smartOf = name => {
  if (band.smartMixOpts) return band.smartMixOpts(name);
  if (band.smartProfile) { const p = band.smartProfile(band.genre(name)); return p ? { profile: p } : {}; }
  const p = band.mixProfile ? band.mixProfile(band.genre(name)) : null;
  return p ? { profile: { roleDb: p.roleDb } } : {};
};
const corpus = [];
for (const name of names) {
  const g = band.genre(name);
  if (!g) { console.error('no genre ' + name); continue; }
  for (const seed of seeds) {
    let s;
    try { s = band.build(null, { genre: name, seed }); } catch (e) { console.error(name, seed, e.message); continue; }
    s.tracks.forEach((t, i) => { t.midiCh = i + 1; });
    const file = slug(name) + '-' + seed + '.json';
    fs.writeFileSync(path.join(dir, 'songs', file), JSON.stringify(s));
    const form = (s.band && s.band.form) || [];
    const body = form.find(f => !/INTRO/.test(f.role || '')) || form[0];
    const members = (s.band && s.band.members) || [];
    const tracks = s.tracks.map((tr, t) => {
      const m = members.indexOf(t), dbl = tr.band && tr.band.layer;
      const role = m >= 0 ? band.roleOfMember(tr, m) : dbl ? dbl.role : 'other';
      return { role, sound: tr.sound || (tr.patch && tr.patch.name) || '', voice: !!((tr.patch && tr.patch.ops) || []).some(o => o && o.type === 'VOICE') };
    });
    corpus.push({ file, genre: name, family: g.family, seed, bpm: s.bpm, startBar: body ? body.start | 0 : 0, tracks, smart: smartOf(name),
      budget: band.budget(s).peak });
  }
}
fs.writeFileSync(path.join(dir, 'corpus.json'), JSON.stringify(corpus));
console.log(corpus.length + ' songs, ' + names.length + ' genres x ' + seeds.length + ' seeds -> ' + dir);
