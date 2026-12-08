// VID, the VSE-88's page (docs/STELLATE88.md 43): the tab, the picture from the chip's own wasm module (ui/vse88.js),
// the four strips and a channel's card; the song's video made on the first edit, valid, one undo step; a track sent to
// a channel (one track a channel); the notes of the track followed from the status into the chip (its pitch, its
// envelope); the budget's meter at four PLASMAs; a song with video through a save and a load.
'use strict';
const fs = require('fs'), path = require('path');
module.exports = (H, assert) => {
  const { M, V, U } = H, C = window.S88C, S = window.S88Schema;
  const T = {};
  const UI = path.join(__dirname, '..', '..', 'ui');

  T['vid: the VSE-88 page: the chip in its own module, the strips and the card, the song\'s video made on the first edit, a track\'s notes playing a channel'] = async () => {
    const start = V.clone(M.song), vid = V.vid;
    assert(V.page('vid') && V.pages.find(p => p.key === 'vid' && !p.parent), 'a VID tab');
    vid.useFactory(require(path.join(UI, 'vse88.js'))); vid.wasmBinary = fs.readFileSync(path.join(UI, 'vse88.wasm'));
    H.page('vid'); await vid.load(); await H.tick(3); H.page('vid');
    assert(vid.ready(), 'the chip loaded: ' + vid.state + ' ' + vid.why);
    for (const id of ['vid.pic', 'vid.meter', 'vid.fps.0', 'vid.gen0', 'vid.blend3', 'vid.mute2', 'vid.solo1', 'vid.fader0', 'vid.from3', 'vid.seed0', 'vid.zoom0', 'vid.env0'])
      assert(H.hit(id), 'on the page: ' + id);
    assert(H.texts.some(x => x.s === 'CHANNEL 1 · PLASMA'), 'the card of channel 1');
    // a new song has no video; the picture is a PLASMA at full all the same (the defaults)
    assert.strictEqual(M.song.video, undefined, 'no video until it is edited');
    vid.step(1); const c0 = vid.checksum(); assert(c0 !== 0, 'the picture drawn');
    // the first edit makes the song's video, whole and valid, in one undo step
    C.exec('vid.gen', { ch: 1, value: 2 });
    assert(M.song.video && M.song.video.channels.length === 4 && M.song.video.channels[1].gen === 'CYCLE', 'video made, channel 2 a CYCLE');
    assert.deepStrictEqual(S.validate(M.song), [], 'valid');
    V.undo(); assert.strictEqual(M.song.video, undefined, 'one undo takes it away');
    V.redo(); assert.strictEqual(M.song.video.channels[1].gen, 'CYCLE', 'redo');
    C.exec('vid.fader', { ch: 1, value: 200 }); C.exec('vid.blend', { ch: 1, value: 2 });
    vid.step(1); assert.notStrictEqual(vid.checksum(), c0, 'the CYCLE screened over the PLASMA');
    C.exec('vid.sel', { ch: 2 }); H.page('vid'); assert(H.texts.some(x => x.s === 'CHANNEL 3 · CYCLE'), 'the card follows the strip picked');
    C.exec('vid.env', { ch: 2 }); assert.strictEqual(M.song.video.channels[2].env.on, 1, 'the envelope on');
    C.exec('vid.a', { ch: 2, value: 4 }); assert.strictEqual(M.song.video.channels[2].env.a, 4, 'its attack');
    // a track sent to a channel; another sent there lets the first go
    C.exec('vid.from', { ch: 0, value: 1 }); assert.strictEqual(M.song.tracks[0].vid, 1, 'track 1 plays channel 1');
    if (M.song.tracks.length > 1) { C.exec('vid.from', { ch: 0, value: 2 }); assert.strictEqual(M.song.tracks[0].vid, 0, 'let go'); assert.strictEqual(M.song.tracks[1].vid, 1, 'track 2 plays it'); C.exec('vid.from', { ch: 0, value: 1 }); }
    assert.deepStrictEqual(S.validate(M.song), [], 'still valid');
    // the notes followed: the status says track 1 plays its pattern at step k; the chip gets the notes that start there
    C.exec('vid.env', { ch: 0 }); C.exec('vid.a', { ch: 0, value: 0 }); C.exec('vid.s', { ch: 0, value: 255 });
    const tr = M.song.tracks[0], p = tr.cur | 0, notes = (window.S88L.localBake(M.song, 0, p) || []).filter(n => n.n >= 0);
    assert(notes.length, 'the first track has notes');
    const st = s => ({ transport: { playing: true }, cur: M.song.tracks.map(t => t.cur | 0), playStep: M.song.tracks.map(() => s), playPass: M.song.tracks.map(() => 0) });
    const later = notes.filter(n => n.s > 0); assert(later.length, 'a note after the first step');
    const first = later.reduce((a, n) => (n.s < a.s ? n : a), later[0]); // (a note at step 0 sounds as the follower starts)
    M.status = st(first.s - 1); vid.step(1); await H.tick(4); // (the render arrives)
    M.status = st(first.s - 1); vid.step(1);
    const sent = vid.notesSent;
    M.status = st(first.s); vid.step(1);
    assert(vid.notesSent > sent, 'a note sent at its step');
    const atFirst = notes.filter(n => n.s === first.s).map(n => n.n);
    assert(atFirst.includes(vid.note(0)), 'the channel takes its pitch: ' + vid.note(0) + ' of ' + atFirst);
    assert(vid.opacity(0) > 0, 'its envelope open');
    M.status = { transport: { playing: false } }; vid.step(1); vid.step(13); // (its release: 12 frames)
    assert.strictEqual(vid.opacity(0), 0, 'stopped: released');
    // the budget: four PLASMAs, three multiplied: 10 fps, said by the meter
    for (const k of [0, 1, 2, 3]) { C.exec('vid.gen', { ch: k, value: 1 }); C.exec('vid.fader', { ch: k, value: 255 }); C.exec('vid.blend', { ch: k, value: k ? 1 : 0 }); }
    C.exec('vid.env', { ch: 0 }); C.exec('vid.env', { ch: 2 });
    vid.step(1); const m = vid.meter();
    assert.strictEqual(m.rate, 10, 'the meter: 10 fps at ' + m.next + ' of ' + m.budget);
    H.page('vid'); assert(H.texts.some(x => /10 FPS/.test(x.s)), 'it says so');
    C.exec('vid.fps', { value: 1 }); vid.step(1); assert.strictEqual(vid.meter().budget, 614400, '25 fps: a bigger frame');
    // through a save and a load: the video and the sends kept
    const saved = JSON.stringify(M.song);
    V.setSong(saved, 'VID'); H.frames(2);
    assert.strictEqual(M.song.video.fps, 25, 'the frame rate kept'); assert.strictEqual(M.song.tracks[0].vid, 1, 'the send kept');
    assert.deepStrictEqual(M.song.video, JSON.parse(saved).video, 'the video as saved');
    V.setSong(JSON.stringify(start), 'BACK'); H.frames(2); H.page('notes');
  };
  return T;
};
