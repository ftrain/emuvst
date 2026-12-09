// Writes the band fixtures the engine's tests play (tests/s88arrange.cpp): built songs (following the chords) and the same
// songs written as they sound (o.literal: follow OFF), which must play the same notes under their own chords.
//   node tests/fixtures/band/make.js
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..');
const B = require(path.join(ROOT, 'ui/stellate.js'));
B.setGenres(JSON.parse(fs.readFileSync(path.join(ROOT, 'ui/genres.json'))));
const P = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'ui/presets', f)));
B.usePresets({ patches: P('patches.json'), kits: P('kits.json') });
for (const [genre, seed] of [['ACID HOUSE', 7], ['BOSSA', 2], ['DUB', 3], ['METAL', 4], ['GREGORIAN', 1]]) {
  const name = genre.toLowerCase().replace(/ /g, '-');
  const a = B.build(null, { genre, seed }), b = B.build(null, { genre, seed, literal: true });
  fs.writeFileSync(path.join(__dirname, name + '.json'), JSON.stringify(a) + '\n');
  fs.writeFileSync(path.join(__dirname, name + '.literal.json'), JSON.stringify(b) + '\n');
}
