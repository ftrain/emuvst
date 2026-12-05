// One song from the Stellate band composer (ui/stellate.js) as a file, to listen to or measure (tools/pitch_check.cpp):
//   node tools/band_song.js GENRE SEED out.json [name]
// The presets are the factory's (ui/presets), as tools/make_songs.js builds the band's demo songs.
'use strict';
const fs = require('fs'), path = require('path');
const UI = path.join(__dirname, '..', 'ui');
const [genre, seed, out, name] = process.argv.slice(2);
if (!genre || !out) { console.log('usage: node tools/band_song.js GENRE SEED out.json [name]'); process.exit(1); }
global.window = {};
require(path.join(UI, 'model.js'));
const band = require(path.join(UI, 'stellate.js'));
const PRE = f => JSON.parse(fs.readFileSync(path.join(UI, 'presets', f)));
band.setGenres(JSON.parse(fs.readFileSync(path.join(UI, 'genres.json'))));
band.usePresets({ patches: PRE('patches.json'), kits: PRE('kits.json') });
const s = band.build(null, { genre, seed: +(seed || 1), name: name || genre });
s.tracks.forEach((t, i) => { t.midiCh = i + 1; });
fs.writeFileSync(out, JSON.stringify(s));
console.log(out, s.name, s.tracks.map(t => t.name + '=' + (t.sound || (t.patch && t.patch.name) || '') + (t.mode === 1 ? ' (MONO)' : t.mode === 0 ? ' (POLY)' : '')).join(', '));
