// The demo songs are what their generator writes: node tools/check_songs.js runs tools/make_songs.js twice, each into
// a directory of its own (S88_SONGS_OUT), and checks that the two runs agree byte for byte and that every song they
// write is ui/songs/'s file byte for byte (the songs, index.json). A change to what makes a song (the band composer, the
// presets, tools/levels.json, the engine's migration) shows here until the songs are written again, deliberately.
// Exits 1 on any difference. Needs ui/s88engine.wasm (make_songs.js migrates through the engine).
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), SONGS = path.join(ROOT, 'ui', 'songs');
const run = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 's88songs-'));
  execFileSync(process.execPath, [path.join(__dirname, 'make_songs.js')], { env: Object.assign({}, process.env, { S88_SONGS_OUT: dir }), stdio: 'pipe' });
  return dir;
};
const a = run(), b = run();
const bad = [];
const files = fs.readdirSync(a).filter(f => f.endsWith('.json')).sort();
if (!files.length) bad.push('make_songs.js wrote nothing');
for (const f of files) {
  const x = fs.readFileSync(path.join(a, f)), y = fs.existsSync(path.join(b, f)) ? fs.readFileSync(path.join(b, f)) : null;
  if (!y || !x.equals(y)) bad.push(f + ': two runs of make_songs.js differ');
  const c = path.join(SONGS, f);
  if (!fs.existsSync(c)) bad.push(f + ': written, not in ui/songs');
  else if (!x.equals(fs.readFileSync(c))) bad.push(f + ': ui/songs/' + f + ' is not what make_songs.js writes (run it, re-level, update the goldens)');
}
for (const f of fs.readdirSync(SONGS).filter(f => f.endsWith('.json'))) if (!files.includes(f)) bad.push(f + ': in ui/songs, not written by make_songs.js');
for (const d of [a, b]) fs.rmSync(d, { recursive: true, force: true });
if (bad.length) { console.log(bad.join('\n') + '\nSONGS CHECK FAILED'); process.exit(1); }
console.log('the ' + files.length + ' song files: make_songs.js writes them the same twice, and as ui/songs has them\nSONGS CHECK PASSED');
