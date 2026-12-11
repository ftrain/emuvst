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
        assert(fs.length >= 1 && fs.length <= 7, ty + ' ' + kd.models[w] + ': ' + fs.length + ' fields'); // (SPECTRA's GRAINS has seven, spec 56.2: four rows, the card holds them)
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
  return T;
};
