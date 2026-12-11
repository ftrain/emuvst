// MOTION and SOLID, VID's animation programs (docs/STELLATE88.md 43.21, 43.22): a scene made by commands alone (as a
// script makes it); its frames change over time; on the air a channel's CLIP source plays the slot the scene draws
// into, in time with the song; the views draw with their lints holding; a drag on the stage is a key.
'use strict';
module.exports = (H, assert) => {
  const { M, K, V, U } = H, C = window.S88C, A = window.S88App, MA = A.motion, MO = window.S88Motion, vid = A.vid;
  const T = {};
  const lints = what => { K.lint.clear(); K.cmdless.clear(); K.tipless.clear(); H.frames(1); K.overlaps.clear(); K.bounds.clear(); H.frames(1);
    assert.deepStrictEqual([[...K.lint.keys()], [...K.cmdless], [...K.tipless], [...K.overlapCheck()], [...K.boundsCheck()]], [[], [], [], [], []], 'the lints hold on ' + what); };
  const hash = px => { let x = 2166136261 >>> 0; for (const v of px) { x ^= v; x = Math.imul(x, 16777619) >>> 0; } return x; };
  const fresh = k => { C.exec('motion.scene', { value: k }); if (MA.scene(M.song)) C.exec('motion.remove'); C.exec('motion.new', {}); return MA.scene(M.song); };

  T['motion: a scene from commands alone: shapes, keys at the cursor, tweens, a path; its frames change over time; undo takes a step back'] = async () => {
    const sc0 = fresh(0); assert(sc0 && sc0.shapes.length === 0 && sc0.bars === 2, 'an empty scene of two bars');
    assert.strictEqual(C.exec('motion.key', {}), false, 'no shape, no key');
    C.exec('motion.add', { kind: 'TEXT', text: 'tonight', y: 60, col: 5 }); C.exec('motion.add', { kind: 'BOX', w: 40, h: 20, x: 40, y: 150 });
    let sc = MA.scene(M.song); assert.deepStrictEqual(sc.shapes.map(s => s.kind), ['TEXT', 'BOX']); assert.strictEqual(sc.shapes[0].text, 'TONIGHT'); assert.strictEqual(MA.sel(M.song), 1, 'the new shape is picked');
    C.exec('motion.at', { value: 16 }); C.exec('motion.key', { x: 280 }); C.exec('motion.ease', { value: MO.EASES.indexOf('BOTH') });
    sc = MA.scene(M.song); assert.deepStrictEqual(sc.shapes[1].keys.map(k => [k.t, k.x, k.y]), [[0, 40, 150], [16, 280, 150]]); assert.strictEqual(sc.shapes[1].keys[1].ease, 'BOTH');
    C.exec('motion.at', { value: 8 }); assert.strictEqual(MA.poseNow(M.song).x, 160, 'half way at the cursor');
    C.exec('motion.pose', { key: 'r', value: 45 }); assert.strictEqual(MA.scene(M.song).shapes[1].keys.length, 3, 'a number set between two keys is a key');
    C.exec('motion.keyDel'); assert.strictEqual(MA.scene(M.song).shapes[1].keys.length, 2);
    C.exec('motion.keyGo', { d: 1 }); assert.strictEqual(MA.at(M.song), 16); C.exec('motion.keyGo', { d: -1 }); assert.strictEqual(MA.at(M.song), 0);
    const f = t => hash(MA.render(M.song, 0, t).px); assert.notStrictEqual(f(0), f(8)); assert.notStrictEqual(f(8), f(16));
    // a path: the first one drawn is a move along it
    C.exec('motion.pick', { value: 0 }); C.exec('motion.path', { pts: [[40, 40], [280, 40], [280, 160]] }); C.exec('motion.set', { key: 'follow', value: 1 });
    sc = MA.scene(M.song); assert.deepStrictEqual(sc.shapes[0].keys.map(k => [k.t, k.p]), [[0, 0], [32, 1000]]); assert.strictEqual(sc.shapes[0].follow, 1);
    C.exec('motion.set', { key: 'pitch', value: 3 }); assert.strictEqual(MA.scene(M.song).shapes[0].pitch, 'PATH'); C.exec('motion.wait'); assert.strictEqual(MA.scene(M.song).shapes[0].keys[0].wait, 1);
    C.exec('motion.track', { value: 1 }); assert.strictEqual(MA.scene(M.song).track, 0); C.exec('motion.bars', { value: 4 }); C.exec('motion.loop'); C.exec('motion.bg', { value: 17 });
    sc = MA.scene(M.song); assert.deepStrictEqual([sc.bars, sc.loop, sc.bg], [4, 0, 17]);
    C.exec('motion.raise', { d: 1 }); assert.deepStrictEqual(MA.scene(M.song).shapes.map(s => s.kind), ['BOX', 'TEXT']); C.exec('motion.del'); assert.deepStrictEqual(MA.scene(M.song).shapes.map(s => s.kind), ['BOX']);
    V.undo(); assert.strictEqual(MA.scene(M.song).shapes.length, 2, 'undone');
    assert.deepStrictEqual(window.S88Schema.validate(M.song), [], 'the song is as its schema says');
    assert.deepStrictEqual(C.argErrors.filter(e => /motion|solid/.test(e)), []);
    C.exec('motion.remove'); assert(!MA.scene(M.song));
  };

  T['motion: SOLID by commands: solids on the same stage and timeline, a spin, the camera and the lights; frames change; polygons are priced against the frame'] = async () => {
    fresh(1);
    C.exec('solid.add', { kind: 'TEAPOT', w: 150, col: 60 }); C.exec('solid.spin', { turns: 1, tip: 20 });
    let sc = MA.scene(M.song); assert.deepStrictEqual(sc.shapes[0].keys.map(k => [k.t, k.rx, k.ry]), [[0, 20, 0], [32, 20, 360]]);
    C.exec('motion.set', { key: 'shade', value: 1 }); C.exec('motion.set', { key: 'n', value: 10 }); C.exec('solid.cam', { key: 'pitch', value: 15 }); C.exec('solid.light', { n: 1, key: 'level', value: 40 }); C.exec('solid.amb', { value: 10 });
    sc = MA.scene(M.song); assert.deepStrictEqual([sc.shapes[0].shade, sc.shapes[0].n, sc.cam.pitch, sc.lights[1].level, sc.amb], ['GOURAUD', 10, 15, 40, 10]);
    const a = MA.render(M.song, 1, 0), b = MA.render(M.song, 1, 8); assert(a.tris > 50 && a.pixels > 2000, 'a teapot: ' + a.tris + ' triangles'); assert.notStrictEqual(hash(a.px), hash(b.px), 'it spins');
    C.exec('motion.at', { value: 4 }); const cost = MA.cost(M.song); assert(cost && cost.cost > a.tris * 160 && cost.rate === 30 && cost.bytes > 64000, 'priced: ' + JSON.stringify(cost));
    C.exec('motion.set', { key: 'w', value: 640 }); C.exec('motion.pose', { key: 'z', value: -200 }); C.exec('motion.set', { key: 'n', value: 24 });
    C.exec('solid.add', { kind: 'LETTER', text: 's88' }); C.exec('motion.pose', { key: 'ry', value: 30 }); assert.strictEqual(MA.scene(M.song).shapes[1].text, 'S88');
    assert.strictEqual(C.exec('motion.add', { kind: 'CUBE' }), false, 'MOTION adds flat shapes, SOLID solids'); assert.strictEqual(MA.scene(M.song).shapes.length, 2);
    assert.deepStrictEqual(window.S88Schema.validate(M.song), []); assert.deepStrictEqual(C.argErrors.filter(e => /motion|solid/.test(e)), []);
    C.exec('motion.remove');
  };

  T['motion: on the air: a channel plays the slot the scene draws into; the chip gets a new frame as the song moves, and the picture changes'] = async () => {
    fresh(0); C.exec('motion.add', { kind: 'BOX', w: 60, h: 60, x: 60, col: 2 }); C.exec('motion.at', { value: 32 }); C.exec('motion.key', { x: 260 }); C.exec('motion.at', { value: 0 });
    C.exec('motion.air', { ch: 0 }); const sc = MA.scene(M.song), c = vid.chan(M.song, 0);
    assert.deepStrictEqual([c.gen, c.clip, c.fader], ['CLIP', sc.slot, 255]); assert.deepStrictEqual(MA.onAir(M.song, sc), [0]);
    const l0 = vid.liveClip(M.song, sc.slot); assert(l0 && l0.frames.length === 1 && l0.pal.length === 256, 'a frame for the slot'); assert.strictEqual(vid.liveClip(M.song, sc.slot), l0, 'the same while nothing moves');
    assert.strictEqual(vid.liveClip(M.song, (sc.slot + 1) % 8), null);
    assert.strictEqual(l0.frames[0][100 * 320 + 60], 2); C.exec('motion.at', { value: 32 }); const l1 = vid.liveClip(M.song, sc.slot); assert.notStrictEqual(l1, l0); assert.strictEqual(l1.frames[0][100 * 320 + 260], 2, 'stopped: the cursor\'s time');
    if (vid.ready()) {
      H.page('vid'); C.exec('vid.view', { value: 0 }); for (let i = 1; i < 4; ++i) C.exec('vid.mute', { ch: i }); H.frames(3); vid.step(2); const p0 = vid.checksum();
      C.exec('motion.at', { value: 0 }); H.frames(2); vid.step(2); assert.notStrictEqual(vid.checksum(), p0, 'the chip\'s picture moved with the scene');
      for (let i = 1; i < 4; ++i) if (vid.chan(M.song, i).mute) C.exec('vid.mute', { ch: i });
    }
    C.exec('motion.remove'); assert.strictEqual(vid.liveClip(M.song, sc.slot), null);
  };
  return T;
};
