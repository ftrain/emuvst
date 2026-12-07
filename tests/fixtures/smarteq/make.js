// Writes the fixtures of SMART MIX's EQ and dynamics test (tests/s88smarteq.cpp, docs/STELLATE88.md 17.3): BAND builds
// of a few genres (their strips as the producer leaves them) and each genre's profile as BUILD hands it to SMART MIX
// (B.smartProfile: the places, the EQ's lean, the dynamics).
//   node tests/fixtures/smarteq/make.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
global.window = global.window || {};
require(path.join(ROOT, 'ui/model.js'));
const B = require(path.join(ROOT, 'ui/stellate.js'));
B.setGenres(JSON.parse(fs.readFileSync(path.join(ROOT, 'ui/genres.json'))));
const P = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'ui/presets', f)));
B.usePresets({ patches: P('patches.json'), kits: P('kits.json') });
const GENRES = [['DUB', 3], ['ACID HOUSE', 7], ['JAZZ', 2], ['POST-ROCK', 5], ['GREGORIAN', 1], ['METAL', 4]];
const profiles = {};
for (const [genre, seed] of GENRES) {
  const name = genre.toLowerCase().replace(/ /g, '-');
  fs.writeFileSync(path.join(__dirname, name + '.json'), JSON.stringify(B.build(null, { genre, seed })) + '\n');
  profiles[genre] = B.smartProfile(genre) || {};
}
fs.writeFileSync(path.join(__dirname, 'profiles.json'), JSON.stringify(profiles, null, 1) + '\n');
