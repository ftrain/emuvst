// MANGLE operators (docs/STELLATE88.md 1): chosen in SOUND's socket picker (not in A, not on a drum track), the arrow to
// the operator it acts on, its chain edited with the strip NOTES edits a pattern's chain with (the same mangle commands,
// with { op: k }), every edit one undo step; the current algorithm drawn with the layer lifted out; LO-RES's OPERATOR
// view shows the chain with NOTES's rows and the parity routes reach the mangle commands from SOUND.
'use strict';
module.exports = (H, assert) => {
  const { M, K, V, U } = H, C = window.S88C, D = window.S88D, LO = V.lo;
  const T = {};
  const trackOfMode = mode => M.song.tracks.findIndex(t => (t.mode === 2 ? 1 : t.mode) === mode);
  const ops = () => V.patch().ops;
  const MI = () => D.OPTYPES.indexOf('MANGLE');

  T['opmangle: MANGLE in the socket picker (its own icon, not in A, not on drums); the arrow; the chain edited with NOTES\'s strip, each edit one undo'] = async () => {
    const start = V.clone(M.song);
    const t = trackOfMode(0); V.selectTrack(t); H.page('sound');
    assert(MI() > 0, 'MANGLE is a kind');
    assert(window.S88G.ICONS && window.S88G.ICONS.T_MANGLE, 'its own icon, from the vector pipeline');
    C.exec('op.kind', { k: 0, type: 'OSC' }); H.page('sound');
    // A: the tile is there but greyed; choosing it does nothing
    H.clickId('op0.kind'); assert(H.hit('op0.type' + MI()), 'the tile in A');
    H.clickId('op0.type' + MI()); assert.strictEqual(ops()[0].type, 'OSC', 'not in A: nothing to its left');
    V.pop = null; H.frames(1);
    // B: chosen, one undo step
    H.clickId('op1.kind'); H.clickId('op1.type' + MI());
    assert.strictEqual(ops()[1].type, 'MANGLE'); assert.deepStrictEqual(ops()[1].mangles, [], 'an empty chain');
    H.page('sound');
    assert(H.hit('op1.arrow'), 'an arrow to the operator it acts on');
    assert(H.texts.some(x => x.s === 'ACTS ON A · OSC'), 'it says which: ' + H.texts.filter(x => /ACTS/.test(x.s)).map(x => x.s));
    assert(H.texts.some(x => /A LIFTED OUT/.test(x.s)), 'the algorithm says A is lifted out');
    assert(H.texts.some(x => /MANGLED BY B/.test(x.s)), 'A\'s card says it is a layer');
    assert(H.hit('op1.mg.add'), 'the strip\'s ADD');
    // the chain: the same commands as NOTES's, with { op: 1 }
    C.exec('mangle.add', { op: 1, type: 'ARP' }); H.page('sound');
    assert.strictEqual(ops()[1].mangles.length, 1); assert.strictEqual(ops()[1].mangles[0].type, 'ARP');
    assert.strictEqual(V.pattern().mangles.filter(m => m.type === 'ARP' && m === ops()[1].mangles[0]).length, 0, 'the pattern\'s chain untouched');
    assert(H.hit('op1.mg.chip0') && H.hit('op1.mg.p.rate'), 'its chip and its settings, a row each');
    C.exec('mangle.param', { op: 1, i: 0, k: 'rate', value: 2 }); assert.strictEqual(ops()[1].mangles[0].p.rate, 2, 'a setting');
    V.undo(); assert.notStrictEqual(ops()[1].mangles[0].p.rate, 2, 'one undo');
    C.exec('mangle.add', { op: 1, type: 'ECHO' }); H.page('sound');
    assert.strictEqual(ops()[1].mangles.length, 2);
    assert(!C.when('mangle.add', { op: 1, type: 'ROLL' }), 'two at most');
    assert(!H.hit('op1.mg.add'), 'no ADD at two');
    C.exec('mangle.left', { op: 1, i: 1 }); assert.deepStrictEqual(ops()[1].mangles.map(m => m.type), ['ECHO', 'ARP'], 'moved earlier');
    C.exec('mangle.bypass', { op: 1, i: 0 }); assert.strictEqual(ops()[1].mangles[0].on, 0, 'bypassed');
    C.exec('mangle.remove', { op: 1, i: 0 }); assert.deepStrictEqual(ops()[1].mangles.map(m => m.type), ['ARP'], 'removed');
    V.undo(); V.undo(); V.undo(); assert.deepStrictEqual(ops()[1].mangles.map(m => m.type), ['ARP', 'ECHO'], 'each edit one undo step');
    H.page('sound');
    assert.deepStrictEqual(window.S88Schema.validate(M.song), [], 'the song is valid');
    // leaving MANGLE drops its chain
    C.exec('op.kind', { k: 1, type: 'FM' }); assert.strictEqual(ops()[1].mangles, undefined, 'an FM has no chain');
    V.undo(); assert.strictEqual(ops()[1].type, 'MANGLE');
    // a drum track: no MANGLE
    const d = trackOfMode(3); V.selectTrack(d); H.page('sound');
    assert(!C.when('op.kind', { k: 1, type: 'MANGLE' }), 'not on a drum track');
    V.setSong(start); H.frames(1);
  };

  T['opmangle: the band\'s planner counts a layer\'s notes from its chain (ECHO repeats, ARP steps, ROLL counts), never fewer than one a note'] = async () => {
    const B = M.band, osc = (o) => Object.assign(D.initOp(), { type: 'OSC', env: { a: 2, d: 300, s: 80, r: 100 } }, o);
    const patchOf = ops => Object.assign(D.initPatch(), { ops }), n = x => ({ s: 0, n: x, l: 4, v: 100 });
    const song = pt => ({ bpm: 120, sections: [{ scene: 'a', bars: 1 }], scenes: [{ id: 'a', pats: [0] }], tracks: [{ mode: 0, patch: pt, patterns: [{ len: 16, notes: [n(60), n(64), n(67)] }] }] });
    const mg = (type, p) => ({ type: 'MANGLE', mangles: [{ type, on: 1, p }] });
    const plain = B.budget(song(patchOf([osc({ unison: 2 }), osc({}), osc({}), osc({ type: 'OFF' })]))).peak;
    const echo = B.budget(song(patchOf([osc({ unison: 2 }), mg('ECHO', { time: 2, repeats: 3, decay: 40, pitch: 0 }), osc({}), osc({ type: 'OFF' })]))).peak;
    const roll = B.budget(song(patchOf([osc({ unison: 2 }), mg('ROLL', { chance: 100, count: 2, decay: 30 }), osc({}), osc({ type: 'OFF' })]))).peak;
    assert.strictEqual(plain, 3 * 4, 'three notes of four slots');
    assert.strictEqual(echo, 3 * 1 + 2 * 8, 'the echo layer: 3 notes and 3 repeats each, its eight voices at most (' + echo + ')');
    assert.strictEqual(roll, 3 * 1 + 2 * 6, 'the ratchet layer: each note twice (' + roll + ')');
    const arp = B.budget(song(patchOf([osc({ unison: 2, env: { a: 2, d: 300, s: 80, r: 250 } }), mg('ARP', { mode: 0, rate: 1, oct: 2, gate: 60 }), osc({}), osc({ type: 'OFF' })]))).peak;
    assert.strictEqual(arp, 3 * 1 + 2 * 3, 'the arpeggio layer: a note a sixteenth, its 250 ms tail over two more (' + arp + ')');
  };
  T['opmangle: LO-RES OPERATOR shows a MANGLE\'s chain with NOTES\'s rows; ADD by touch; the parity routes reach the mangle commands from SOUND'] = async () => {
    const start = V.clone(M.song);
    const t = trackOfMode(0); V.selectTrack(t);
    C.exec('op.kind', { k: 0, type: 'PLUCK' }); C.exec('op.kind', { k: 1, type: 'OSC' }); C.exec('op.kind', { k: 2, type: 'MANGLE' });
    const r = LO.routes();
    assert((r.get('mangle.add') || []).some(x => x.page === 'sound' && x.view === 'op'), 'mangle.add has a route in SOUND/OPERATOR');
    assert((r.get('mangle.param') || []).some(x => x.page === 'sound' && x.view === 'op'), 'and mangle.param');
    const rep = LO.parity(); assert.deepStrictEqual(rep.missing.filter(id => /^(mangle|op)\./.test(id)), [], 'parity: every mangle and operator command has a route');
    C.exec('view.lores', { on: 1 }); H.frames(2);
    try {
      U.op = 2; C.exec('lo.card', { card: 'sound' }); C.exec('lo.view', { page: 'sound', v: 'op' }); H.frames(2);
      const add = K.hits.find(h => h.cmd === 'lo.sheet' && /ADD A MANGLE/.test(h.label || h.tip || '')) || K.hits.find(h => h.cmd === 'lo.sheet' && h.args && h.args.kind === 'mangleAdd');
      assert(add, 'ADD A MANGLE on the OPERATOR view: ' + K.hits.filter(h => h.cmd).map(h => h.cmd).slice(0, 40).join(' '));
      const touch = { pointerType: 'touch', pointerId: 2, isPrimary: true }, [x, y] = H.center(add);
      H.down(x, y, touch); H.up(x, y, touch); H.frames(1);
      assert(U.lo.sheet && U.lo.sheet.kind === 'mangleAdd' && U.lo.sheet.op === 2, 'the sheet, for operator C');
      const items = LO.sheetDef(U.lo.sheet).items, it = items.find(i => i.label === 'STRUM');
      assert(it && it.args.op === 2, 'STRUM offered (a layer is a POLY part), for operator C');
      C.exec(it.cmd, it.args); C.exec('lo.sheetClose'); H.frames(2);
      assert.deepStrictEqual(V.patch().ops[2].mangles.map(m => m.type), ['STRUM'], 'added');
      assert(K.hits.some(h => h.cmd === 'mangle.select') && K.hits.some(h => h.cmd === 'mangle.param'), 'its row and its settings, as NOTES shows them');
      V.undo(); assert.strictEqual(V.patch().ops[2].mangles.length, 0, 'one undo');
      // the kind sheet: MANGLE offered in C, not in A
      C.exec('lo.sheet', { kind: 'opKind', k: 0 }); H.frames(1);
      assert(!LO.sheetDef(U.lo.sheet).items.some(i => i.label === 'MANGLE'), 'no MANGLE for A');
      C.exec('lo.sheetClose'); C.exec('lo.sheet', { kind: 'opKind', k: 2 }); H.frames(1);
      assert(LO.sheetDef(U.lo.sheet).items.some(i => i.label === 'MANGLE' && i.icon === 'T_MANGLE'), 'MANGLE for C, its icon');
      C.exec('lo.sheetClose');
    } finally { C.exec('view.lores', { on: 0 }); H.frames(2); V.setSong(start); H.frames(1); }
  };
  return T;
};
