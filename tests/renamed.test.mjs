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

T('a factory sound saved under its old name loads under the new one: a track\'s, a program\'s, a kit\'s pads; every new name is a preset', () => {
  const p = name => window.S88.patch({ name });
  const old = song({ tracks: [
    { name: 'BASS', mode: 0, patch: p('MOOG BASS'), programs: [{ name: 'B', patch: p('JUNO PAD') }], patterns: [{ name: 'A', len: 16, notes: [] }] },
    { name: 'DRUMS', mode: 3, kit: [p('LINN KICK'), p('CR SNARE'), p('808 KICK')], patterns: [{ name: 'A', len: 16, notes: [] }] },
    { name: 'MINE', mode: 0, patch: p('MY MOOG BASS'), patterns: [{ name: 'A', len: 16, notes: [] }] }] });
  const m = S.migrate(old);
  assert.deepStrictEqual([m.tracks[0].patch.name, m.tracks[0].programs[0].patch.name], ['LADDER BASS', 'CHORUS PAD']);
  assert.deepStrictEqual(m.tracks[1].kit.map(x => x.name), ['12-BIT KICK', 'BOX SNARE', '808 KICK']);
  assert.strictEqual(m.tracks[2].patch.name, 'MY MOOG BASS', 'a name of the user\'s own is left alone');
  assert.deepStrictEqual(S.validate(m), []);
  const names = new Set();
  for (const f of ['patches', 'kits']) for (const x of require('../ui/presets/' + f + '.json')) { names.add(x.name); for (const q of x.kit || []) names.add(q.name); }
  const lib = require('node:fs').readFileSync(new URL('../ui/os/core/lib.js', import.meta.url), 'utf8'); // (the core's own sounds)
  const has = x => names.has(x) || lib.includes("name: '" + x + "'");
  for (const [was, now] of Object.entries(S.RENAMED.patch)) { assert(has(now), now + ' is a preset (was ' + was + ')'); assert(!has(was), was + ' is gone'); }
});

console.log(n + ' ok');
