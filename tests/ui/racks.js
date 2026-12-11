// THE RACKS (roadmap 6): a modular synth as an SPL program. Each rack's script (ui/spl/racks/NAME.spl) run from an empty
// machine as SCRIPT's RUN runs it: one undo step; the graph it leaves (its modules, their jacks and knobs, its cables),
// compiled; on its track a TABLE operator playing it LIVE; and, through the browser's engine, heard.
'use strict';
const fs = require('fs'), path = require('path');
module.exports = (H, assert) => {
  const T = {}, M = H.M, V = H.V, A = window.S88App, C = window.S88C, Doc = window.S88Doc;
  const root = path.join(__dirname, '..', '..', 'ui');
  /** the engine, as the browser has it: the song set, a note held on a track; the left channel's samples */
  const hear = async (/** @type {Song} */ song, /** @type {number} */ t, /** @type {number} */ note) => {
    const S88Engine = require(path.join(root, 's88engine.js'));
    const m = await S88Engine({ wasmBinary: fs.readFileSync(path.join(root, 's88engine.wasm')), print() {}, printErr() {} });
    m._s88_init(48000, 128);
    const str = (/** @type {string} */ x) => { const n = m.lengthBytesUTF8(x) + 1, q = m._malloc(n); m.stringToUTF8(x, q, n); return q; };
    const call = (/** @type {string} */ cmd, /** @type {unknown[]} */ ...args) => { const a = str(cmd), b = str(JSON.stringify(args)); m._s88_call(a, b); m._free(a); m._free(b); };
    call('setSong', JSON.stringify(song));
    for (let b = 0; b < 8; ++b) m._s88_process(128);
    call('noteOn', t, note, 100);
    /** @type {number[]} */ const out = [];
    for (let b = 0; b < 150; ++b) { m._s88_process(128); const p = m._s88_out_left() >> 2; for (let i = 0; i < 128; ++i) out.push(m.HEAPF32[p + i]); }
    return out;
  };
  const rms = (/** @type {number[]} */ a, /** @type {number} */ from, /** @type {number} */ to) => Math.sqrt(a.slice(from, to).reduce((x, y) => x + y * y, 0) / (to - from));
  // [the script, its track, a note to hear it by, its modules, cables it must have (from > to, by faceplate), knobs named]
  const RACKS = /** @type {[string, number, number, string[], string[], string[]][]} */ ([
    ['east', 1, 33, ['PANEL', 'VCO 1', 'VCO 2', 'NOISE', 'MIXER', 'VCF', 'ENV 1', 'ENV 2', 'LFO', 'VCA'],
      ['KEYS PHASE > VCO 1 KEY', 'VCO 1 SAW > MIXER IN 1', 'VCO 2 SAW > MIXER IN 2', 'MIXER OUT > VCF IN', 'ENV 2 OUT > VCF CV', 'LFO OUT > VCF MOD', 'VCF OUT > VCA IN', 'ENV 1 OUT > VCA CV', 'VCA OUT > OUT L'], ['SHAPE', 'PULSE']],
    ['west', 2, 45, ['PANEL', 'COMPLEX', 'FOLDER', 'LPG', 'FUNC 1', 'FUNC 2', 'RANDOM', 'CV MIX'],
      ['KEYS PHASE > COMPLEX KEY', 'COMPLEX OUT > FOLDER IN', 'FUNC 2 OUT > FOLDER CV', 'FOLDER OUT > LPG IN', 'FUNC 1 OUT > LPG CV', 'LPG OUT > OUT L', 'CV MIX OUT > COMPLEX FM'], ['SHAPE']],
  ]);
  for (const [name, t, note, mods, cables, knobs] of RACKS)
    T['racks: ' + name.toUpperCase() + ', a rack written in SPL, patches itself from an empty machine and is heard'] = async () => {
      const start = V.clone(M.song);
      try {
        await C.exec('song.init', {}, { confirmed: true }); H.frames(1);
        const n0 = Doc.history.length;
        const r = await A.splRun(fs.readFileSync(path.join(root, 'spl', 'racks', name + '.spl'), 'utf8')); H.frames(1);
        assert(r.ok, name + '.spl, line ' + r.line + ': ' + r.error);
        assert(Doc.history.length === n0 + 1, 'one undo step: ' + Doc.history.slice(n0).map((/** @type {{ label: string }} */ e) => e.label));
        const d = M.song.micro[M.song.micro.length - 1], g = d.graph;
        assert(d.tool === 'VOICE' && d.name === name.toUpperCase() && !d.error && d.wave && d.wave.code.length > 20, 'a voice design that compiles: ' + d.name + ' ' + d.error);
        // the modules, as the rack view reads them back (A.rackOf): every node in one, each with jacks; the cables by faceplate
        const R = A.rackOf(g);
        assert.deepStrictEqual(R.modules.map((/** @type {{ name: string }} */ m) => m.name), ['KEYS', 'OUT'].concat(mods), 'its modules, in the order made');
        assert(g.nodes.every((/** @type {MicroNode} */ n) => n.mod || n.type === 'IN' || n.type === 'OUT'), 'every node belongs to a module');
        assert(R.modules.every((/** @type {{ jacks: unknown[] }} */ m) => m.jacks.length > 0), 'every module has a jack');
        const said = A.rackSay(g);
        for (const c of cables) assert(said.includes(c.replace(' > ', ' INTO ')), 'the cable ' + c + ': ' + said.join('; '));
        assert.deepStrictEqual(d.knobs.slice(0, knobs.length), knobs, 'its knobs named');
        // on its track: operator A a TABLE playing the set printed from it, LIVE; notes to hear it by
        const tr = M.song.tracks[t], op = tr.patch.ops[0];
        assert(op.type === 'TABLE' && op.live === 1 && M.song.tables.some((/** @type {{ name: string, design: number }} */ x) => x.name === op.table && x.design === M.song.micro.length - 1), 'operator A plays it LIVE: ' + op.type + ' ' + op.table + ' ' + op.live);
        assert(tr.patterns[0].notes.length >= 4, 'a bar of notes on ' + tr.name);
        assert.deepStrictEqual(window.S88Schema.validate(M.song), [], 'the song valid');
        // heard, through the browser's engine: not silent, finite, and not as loud at the end of the note as at its start (the envelopes)
        const out = await hear(V.clone(M.song), t, note);
        assert(out.every(Number.isFinite), 'finite');
        const a = rms(out, 480, 5280), b = rms(out, 13000, 17800);
        assert(a > 0.02, 'heard: ' + a.toFixed(4)); assert(b < a * 0.9 && b > 0.0005, 'its envelope falls: ' + a.toFixed(4) + ' then ' + b.toFixed(4));
        Doc.undo(); H.frames(1); assert(!M.song.micro || M.song.micro.length === 0, 'UNDO takes the whole rack back');
      } finally { A.setSong(start); H.frames(1); }
    };
  return T;
};
