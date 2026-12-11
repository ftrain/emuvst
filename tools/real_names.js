// Real names kept out of the STELLATE 88 (node tools/real_names.js; also run by node tools/check_copy.js): the
// instruments, makers, studios, people and products the machine was drawn from are described by technique, never
// named, on the screen, in a saved value, in the spec or in the code. NAMES is the one list of the ones taken out;
// a name back in any file of SCOPE fails, with its file and line. Bare model numbers players use as words for a sound
// (303, 808, 909) are not on it. An older song's old values are read under the new names by ui/os/doc/schema.js
// S.RENAMED, whose block is fenced off with "real-names: off" and "real-names: on".
'use strict';
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');

const NAMES = [
  // makers and their instruments
  'Moog', 'Roland', 'Yamaha', 'Korg', 'Casio', 'Oberheim', 'Buchla', 'Synclavier', 'Fairlight', 'Ensoniq', 'Kurzweil', 'Akai',
  'Elektron', 'Octatrack', 'Prophet(-5)?', 'Juno', 'Linn(Drum)?', 'CR-78', 'TR-808', 'TR-909', 'TB-303', 'DX7', 'PPG',
  'JP-8000', 'MPC60', 'SP-1200', 'S950', 'Emulator II', 'Solina', 'Hammond', 'Leslie', 'Rhodes', 'Wurlitzer', 'Steinway',
  'Lexicon 224', 'RMX16', 'Big Muff', 'Cry Baby', 'Mu-Tron', 'Brownface', 'DECtalk', 'Ableton', 'Strudel',
  // people, and techniques named for them
  'Szabo', 'Hubbard', 'Kraftwerk', 'Dilla', 'Prince-like', 'Gouraud', 'Catmull(-Rom)?', 'Bresenham', 'Newell', 'Chebyshev',
  'Lorenz', 'R[oö]ssler', 'H[eé]non', 'Karplus(-Strong)?', 'Schroeder', 'Kelly-Lochbaum', 'Liljencrants',
  // labels, companies, characters
  'Motown', 'Galactus', 'Dalek', 'Chevrolet', 'Futurama', 'Motorama', 'Corvair',
];
const CASED = ['CZ']; // (in capitals only: cz is a cosine's name in the turning code)
const word = (/** @type {string[]} */ l, f) => new RegExp('(?<![A-Za-z0-9])(' + l.join('|') + ')(?![A-Za-z0-9])', f);
const RE = word(NAMES, 'i'), RE_CASED = word(CASED, '');

// where they may not be: the machine's screen, data, engine, spec, tools and tests. Not here: the sample library's
// own credits and source paths (ui/CREDITS.txt, ui/samples.json, the library tools), the film clips' sources
// (tools/clips.json, ui/clips/index.json: their titles), the pronouncing dictionary, the old songs kept as fixtures,
// the roadmap and its history, the C64 plugin the repository began as (src/*.cpp at the top), and this file.
const SCOPE = ['ui', 'src/stellate88', 'src/vse88', 'src/machine', 'docs/STELLATE88.md', 'docs/datasheet.html', 'tools', 'tests', 'wasm', 'CMakeLists.txt'];
const SKIP = /^(ui\/cards\/[^/]*\.bin$|tools\/cmudict\/|tests\/fixtures\/|ui\/CREDITS\.txt$|ui\/samples\.json$|ui\/tables\.json$|tools\/\w*_library\.py$|tools\/make_cube\.py$|tools\/clips\.json$|ui\/clips\/index\.json$|tools\/real_names\.js$|tests\/renamed\.test\.mjs$)/;

function scan() {
  const files = execFileSync('git', ['ls-files', '--', ...SCOPE], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(f => f && !SKIP.test(f));
  const bad = [];
  for (const f of files) {
    const buf = fs.readFileSync(path.join(ROOT, f));
    if (buf.includes(0)) continue; // (binary)
    let off = false;
    buf.toString('utf8').split('\n').forEach((l, i) => {
      if (/real-names: off/.test(l)) off = true;
      if (!off) { const m = RE.exec(l) || RE_CASED.exec(l); if (m) bad.push(f + ':' + (i + 1) + ' "' + m[1] + '": ' + l.trim().slice(0, 100)); }
      if (/real-names: on/.test(l)) off = false;
    });
  }
  return bad;
}

module.exports = { NAMES, CASED, scan };
if (require.main === module) {
  const bad = scan();
  for (const b of bad) console.log(b);
  console.log(bad.length ? bad.length + ' real names (tools/real_names.js)' : 'no real names');
  process.exit(bad.length ? 1 : 0);
}
