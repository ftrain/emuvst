// THE LOOPER on the screen (docs/STELLATE88.md 60; ui/os/app/looper.js): LOOPER by the keyboard opens the page; the
// footswitch, with a fake microphone into the real engine (H.engAudio), records a free loop that sets the tempo, closes
// it, overdubs it; UNDO and REDO the layer; HALF, DOUBLE, LEVEL; the card on LO-RES. What the engine does with the
// loops, sample by sample, is tests/s88looper.cpp.
'use strict';
module.exports = (H, assert) => {
  const { M, K, U } = H, C = window.S88C, A = window.S88App;
  const T = {};
  const lints = what => { K.lint.clear(); K.cmdless.clear(); K.tipless.clear(); H.frames(1); K.overlaps.clear(); K.bounds.clear(); H.frames(1);
    assert.deepStrictEqual([[...K.lint.keys()], [...K.cmdless], [...K.tipless], [...K.overlapCheck()], [...K.boundsCheck()]], [[], [], [], [], []], 'the lints hold on ' + what); };
  const run = async (id, args) => { await C.exec(id, args || {}); await H.tick(3); };
  const L0 = () => A.loopOf(0);

  T['looper: LOOPER opens the page; the footswitch records a free loop, plays it, overdubs it; undo, half, double; LO-RES'] = async () => {
    await H.ready;
    H.eng('stop'); H.engAudio(0.05, 0);
    H.clickId('kb.looper'); assert.strictEqual(U.page, 'looper', 'LOOPER by the keyboard opens the page');
    assert.strictEqual(L0().state, 'EMPTY', 'the loops start empty'); lints('LOOPER, empty');
    assert(!C.can('loop.play', { k: 0 }) && !C.can('loop.undo', { k: 0 }) && C.can('loop.rec', { k: 0 }), 'only REC on an empty loop');
    // the footswitch (F2), stopped: the first loop records at once, free; its length sets the tempo
    await run('loop.cycle');
    let st = H.engAudio(2, 0.5); H.frames(1);
    assert.strictEqual(L0().state, 'REC', 'recording'); assert(M.audioRec.input > 0.3, 'the meter shows the input: ' + M.audioRec.input);
    assert(H.hit('lp.in') && H.hit('lp.rec0') && H.hit('lp.lv0'), 'the meter, the buttons, the fields');
    lints('LOOPER, recording');
    await run('loop.cycle'); st = H.engAudio(0.1, 0); H.frames(1);
    assert.strictEqual(L0().state, 'PLAY', 'the footswitch again: it plays');
    assert.strictEqual(L0().steps, 16, 'two seconds is a bar');
    assert(Math.abs(st.transport.bpm - 120) < 0.01 && st.transport.playing, 'the bar at 120 BPM, and the transport plays: ' + st.transport.bpm);
    assert(Math.abs(L0().frames - 96000) < 200, 'its frames: ' + L0().frames);
    // the third press overdubs; a fourth plays: the layer can come off and go back
    await run('loop.cycle'); H.engAudio(0.1, 0); assert.strictEqual(L0().state, 'DUB', 'overdubbing');
    H.engAudio(2, 0.3, 330);
    await run('loop.cycle'); H.engAudio(0.1, 0); H.frames(1);
    assert.strictEqual(L0().state, 'PLAY', 'playing again'); assert(L0().undo && C.can('loop.undo', { k: 0 }), 'a layer to take off');
    lints('LOOPER, a layer');
    H.clickId('lp.undo0'); await H.tick(3); H.engAudio(0.1, 0); assert(!L0().undo && L0().redo, 'UNDO: off');
    H.clickId('lp.redo0'); await H.tick(3); H.engAudio(0.1, 0); assert(L0().undo && !L0().redo, 'REDO: back');
    // HALF, DOUBLE, LEVEL, REVERSE
    await run('loop.half', { k: 0 }); H.engAudio(0.05, 0); assert.strictEqual(L0().steps, 8, 'HALF: half a bar');
    await run('loop.double', { k: 0 }); H.engAudio(0.05, 0); assert.strictEqual(L0().steps, 16, 'DOUBLE: a bar again');
    await run('loop.level', { k: 0, value: 50 }); await run('loop.reverse', { k: 0 }); H.engAudio(0.05, 0); H.frames(1);
    assert(L0().level === 50 && L0().rev, 'LEVEL 50%, reversed');
    H.V.selectTrack(M.song.tracks.findIndex(t => t.mode !== 4)); assert(!C.can('loop.keep', { k: 0 }), 'KEEP wants an AUDIO track');
    // another loop picked: the footswitch arms it for the next bar (the transport plays)
    H.clickId('lp.k1'); await H.tick(3); H.engAudio(0.05, 0); H.frames(1);
    assert.strictEqual(M.looper.sel, 1, 'loop 2 picked');
    await run('loop.cycle'); H.engAudio(0.02, 0.5);
    assert(['ARMED', 'REC'].includes(A.loopOf(1).state), 'loop 2 waits for the bar: ' + A.loopOf(1).state);
    // LO-RES: the card of MORE
    C.exec('view.lores', { on: 1 }); H.frames(1); C.exec('lo.tab', { tab: 'more' }); C.exec('lo.card', { card: 'looper' }); H.frames(2);
    for (const c of ['loop.cycle', 'loop.pick', 'loop.rec', 'loop.dub', 'loop.undo']) assert(K.hits.some(h => h.cmd === c), 'LO-RES LOOPER: ' + c);
    lints('LO-RES LOOPER');
    const seen = new Set(); for (let i = 0; i < 20; ++i) { K.hits.forEach(h => seen.add(h.cmd)); H.V.lo.scrollBy('lo.lp', 40); H.frames(1); }
    for (const c of ['loop.half', 'loop.level', 'loop.track', 'loop.keep', 'loop.cc', 'loop.learn']) assert(seen.has(c), 'LO-RES LOOPER, scrolled: ' + c);
    lints('LO-RES LOOPER, scrolled');
    C.exec('view.lores', { on: 0 }); H.frames(1);
    // cleared, and the engine stopped, for the tests after
    await run('loop.clear', { k: 0 }); await run('loop.clear', { k: 1 }); H.eng('stop'); H.engAudio(0.05, 0);
    assert(L0().state === 'EMPTY' && A.loopOf(1).state === 'EMPTY', 'CLEAR empties them');
    await run('loop.pick', { k: 0 });
  };
  return T;
};
