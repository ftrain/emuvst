// Values renamed in the fiction (ui/os/doc/schema.js S.RENAMED; the old names listed in tools/real_names.js): an older
// song that saved one loads under the new name, and a song loads the same twice.
//   node tests/renamed.test.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert';
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
require('../ui/model.js');
const S = require('../ui/os/doc/schema.js');
let n = 0; const T = (name, f) => { f(); n++; console.log('ok  ' + name); };
const song = o => Object.assign({ v: 4, name: 'OLD', bpm: 120, tracks: [{ name: 'T', mode: 0, patterns: [{ name: 'A', len: 16, notes: [] }] }] }, o);

T('a SOLID shaded GOURAUD loads as SMOOTH; FLAT and WIRE stay', () => {
  const shape = shade => ({ kind: 'CUBE', shade, keys: [{ t: 0 }] });
  const old = song({ video: { motion: [{ shapes: [shape('GOURAUD'), shape('FLAT'), shape('WIRE')] }] } });
  const m = S.migrate(old);
  assert.deepStrictEqual(m.video.motion[0].shapes.map(x => x.shade), ['SMOOTH', 'FLAT', 'WIRE']);
  assert.deepStrictEqual(S.validate(m), []);
  assert.strictEqual(old.video.motion[0].shapes[0].shade, 'GOURAUD', 'the input untouched');
  assert.deepStrictEqual(S.migrate(m).video.motion[0].shapes.map(x => x.shade), ['SMOOTH', 'FLAT', 'WIRE']);
});

console.log(n + ' ok');
