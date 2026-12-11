// The synthesis kinds past DRUM (docs/STELLATE88.md 57): PHYS, ADD, SPECTRA, VECTOR, LA, SHAPER, FORMANT, CHAOS. The
// screens build an operator's editor from the engine's table (M.KINDS, held equal to Kinds.cpp by tests/s88kinds.cpp):
// each kind is picked as any other, starts where the table's defaults put it, shows its MODEL and the fields of the
// model it is on, and is priced in the chip's budget.
'use strict';
module.exports = (H, assert) => {
  const { M, K, V, U } = H, C = window.S88C, D = window.S88D;
  const T = {};
  const trackOfMode = mode => M.song.tracks.findIndex(t => (t.mode === 2 ? 1 : t.mode) === mode);

  T['kinds: each new kind of operator is picked, priced, and shows its MODEL and that model\'s fields'] = async () => {
    const start = V.clone(M.song);
    V.selectTrack(trackOfMode(0)); H.page('sound');
    const names = Object.keys(M.KINDS);
    assert.deepStrictEqual(names, ['PHYS', 'ADD', 'SPECTRA', 'VECTOR', 'LA', 'SHAPER', 'FORMANT', 'CHAOS']);
    for (const ty of names) {
      const kd = M.KINDS[ty];
      assert(D.OPTYPES.includes(ty) && D.OPTYPE_TIP[ty] === kd.tip && kd.tip.length <= 80, ty + ': a kind with its tip');
      C.exec('op.kind', { k: 0, type: ty }); H.page('sound');
      const op = V.patch().ops[0];
      assert.strictEqual(op.type, ty); assert.strictEqual(op.unison, 1, ty + ': one voice');
      for (const [key, v] of Object.entries(M.OP_TYPE_DEFAULTS[ty] || {})) assert.strictEqual(op[key], v, ty + ': starts with ' + key + ' ' + v);
      assert(H.hit('op0.model') && H.hit('op0.level') && H.hit('op0.pan'), ty + ': its model, level and pan');
      assert.strictEqual(M.OP_COST[ty], kd.cost, ty + ': priced');
      for (let w = 0; w < kd.models.length; ++w) {
        op.wave = w; H.page('sound');
        const fs = M.kindFields(op);
        assert(fs.length >= 1 && fs.length <= 6, ty + ' ' + kd.models[w] + ': ' + fs.length + ' fields');
        assert.strictEqual(new Set(fs.map(f => f[0])).size, fs.length, ty + ' ' + kd.models[w] + ': a knob has one name at a time');
        for (const f of fs) assert(f[1].length <= 8 && f[2].length <= 80, ty + ': ' + f[1] + ' fits');
        for (const f of fs) if (!['partials', 'sample', 'table'].includes(f[0])) assert(H.texts.some(x => x.s === f[1]), ty + ' ' + kd.models[w] + ': ' + f[1] + ' is on the card');
      }
    }
    // LO-RES: the OPERATOR view has the kind's MODEL row (its other rows are the same fields, from the same table, below)
    C.exec('view.lores', { on: 1 }); H.frames(2);
    try {
      for (const ty of names) {
        C.exec('op.kind', { k: 0, type: ty }); U.op = 0; U.lo.scr = {}; C.exec('lo.card', { card: 'sound' }); C.exec('lo.view', { page: 'sound', v: 'op' }); H.frames(2);
        const op = V.patch().ops[0], shown = H.texts.map(x => x.s).join(' | ');
        assert(/MODEL/.test(shown), ty + ' in LO-RES: its MODEL row: ' + shown.slice(0, 300));
        assert(K.hits.some(h => h.cmd), ty + ' in LO-RES: rows to touch');
        assert(H.texts.some(x => x.s === M.KINDS[ty].models[op.wave]), ty + ' in LO-RES: the model it is on, named');
      }
    } finally { C.exec('view.lores', { on: 0 }); H.frames(2); }
    M.song = start; V.selectTrack(0); H.page('sound');
  };
  T['kinds: the band prices a patch as the screen and the engine do, a kind\'s unison and CHORUS included (57.6)'] = () => {
    const B = window.S88.band;
    for (const [ty, kd] of Object.entries(M.KINDS)) assert.deepStrictEqual(B.KIND_UNI[ty], kd.models.map((_, m) => (kd.uni >> m) & 1), ty + ': the band knows which models take unison');
    let seed = 7; const rnd = n => { seed = (seed * 1103515245 + 12345) >>> 0; return (seed >>> 8) % n; };
    const types = Object.keys(M.OP_COST);
    for (let i = 0; i < 400; ++i) {
      const ops = [0, 1, 2, 3].map(() => ({ type: types[rnd(types.length)], wave: rnd(40), unison: 1 + rnd(9), choir: 1 + rnd(5), chorus: rnd(3) ? 0 : 1.005, sync: rnd(6) ? 0 : 1, ring: rnd(8) ? 0 : 1 }));
      const p = { ops, filter: rnd(8), drive: rnd(2), bits: rnd(2) ? 16 : 8, rate: rnd(2), crush: rnd(3) ? 0 : 1, age: rnd(3) ? 0 : 1 };
      assert.strictEqual(B.patchCost(p), M.patchCost(p), 'the band and the screen price ' + JSON.stringify(p));
    }
    const shaper = { ops: [{ type: 'SHAPER', wave: 0, unison: 4 }] }, reed = { ops: [{ type: 'PHYS', wave: 0, unison: 4 }] };
    assert.strictEqual(B.patchCost(shaper), 8, 'SHAPER in a unison of four: 2 slots a voice, four voices');
    assert.strictEqual(B.patchCost(reed), 4, 'a REED takes no unison: one voice');
    assert.strictEqual(B.patchCost({ ops: [{ type: 'OSC', wave: 0, unison: 1, chorus: 2.01 }] }), 2, 'CHORUS on a single voice doubles it');
  };
  return T;
};
