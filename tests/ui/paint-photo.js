// PAINT's photos (docs/STELLATE88.md 43.18): a photo held is shown over the canvas as the picture will have it, made
// again at each change of the PHOTO panel's settings; a drag moves the part shown; KEEP stores it as the frame and its
// palette as the picture's, one undo step, counted in the clip memory as any picture; IMPORT A PHOTO picks a file
// through the machine's own layer; THIS FRAME takes up what is painted; a picture of more frames keeps the others'
// look when its palette changes; a photo kept plays on a channel of the VSE-88; the lints hold; HELP has every command.
// The photos are made here (ramps, a disc, a hashed grain).
'use strict';
const fs = require('fs'), path = require('path');
module.exports = (H, assert) => {
  const { M, K, V } = H, C = window.S88C, A = window.S88App, PT = A.paint, PP = PT.photo, PH = PP.maths, vid = A.vid, Doc = window.S88Doc;
  const UI = path.join(__dirname, '..', '..', 'ui');
  const T = {};
  const lints = what => { K.lint.clear(); K.cmdless.clear(); K.tipless.clear(); H.frames(1); K.overlaps.clear(); K.bounds.clear(); H.frames(1);
    assert.deepStrictEqual([[...K.lint.keys()], [...K.cmdless], [...K.tipless], [...K.overlapCheck()], [...K.boundsCheck()]], [[], [], [], [], []], 'the lints hold on ' + what); };
  const free = () => { let f = 7; while (f >= 0 && vid.clips(M.song)[f]) f--; if (f < 0) { C.exec('vid.clipDel', { slot: 7 }, { confirmed: true }); f = 7; } return f; };
  // (whatever a test before left held or set is put away first)
  // (room under the history's cap first: these tests count their undo steps)
  const open = slot => { Doc.history.splice(0, Math.max(0, Doc.history.length - 100)); PP.hold('', null); for (const [key, value] of Object.entries(PH.DEF)) C.exec('paint.photo.set', { key, value }); H.page('vid'); C.exec('vid.view', { value: 8 }); C.exec('paint.slot', { value: slot }); C.exec('paint.frame', { value: 0 }); C.exec('paint.panel', { key: 'PHOTO' }); H.frames(2); };
  const same = (a, b) => a.length === b.length && Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
  const noise = (x, y) => { let h = Math.imul(x * 374761393 + y * 668265263, 1274126177); h ^= h >>> 13; h = Math.imul(h, 1274126177); return (h ^ (h >>> 16)) & 255; };
  const photo = (w, h) => { const data = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; ++y) for (let x = 0; x < w; ++x) { const g = noise(x, y) % 20, sun = (x - w * 0.7) ** 2 + (y - h * 0.3) ** 2 < (h * 0.15) ** 2;
    data.set(sun ? [250, 220 - g, 90, 255] : y > h * 0.7 ? [30 + g, 110 + g, 40, 255] : [40 + Math.floor(y * 100 / h), 80 + g + Math.floor(y * 100 / h), 200 - Math.floor(y * 60 / h), 255], (y * w + x) * 4); } return { w, h, data }; };
  const set = o => { for (const [key, value] of Object.entries(o)) assert.notStrictEqual(C.exec('paint.photo.set', { key, value }), false, 'paint.photo.set ' + key + ' ' + value); };
  const DEF = Object.assign({}, PH.DEF);
  const away = () => { PP.hold('', null); set(DEF); };

  T['paint-photo: a photo held is shown as the picture will have it, made again at each change; a drag moves the part shown; KEEP is the frame, its palette the picture\'s, one undo step, counted in the clip memory'] = async () => {
    const slot = free(); open(slot);
    assert(!PP.src && H.hit('paint.canvas') && !H.hit('paint.photo.canvas'), 'no photo: the canvas is the tools\'');
    assert(H.hit('paint.photo.keep').disabled && H.hit('paint.photo.drop').disabled && H.hit('paint.photo.take').disabled, 'nothing to keep, to put away or to retouch');
    assert(/IMPORT A PHOTO/.test(C.whyNot('paint.photo.keep', {})), C.whyNot('paint.photo.keep', {}));
    lints('the PHOTO panel, no photo');
    const img = photo(640, 480); C.exec('paint.panel', { key: 'TOOL' }); PP.hold('evening.jpg', img); H.frames(2);
    assert(PP.src === img && PP.name === 'EVENING' && PP.live === 1 && PT.ui().panel === 'PHOTO', 'held, shown, its panel open');
    assert(H.hit('paint.photo.canvas') && !H.hit('paint.canvas'), 'the canvas is the photo\'s: no tool draws under it');
    for (const id of ['import', 'take', 'dither.3', 'own.1', 'colours', 'bright', 'contrast', 'poster', 'zoom', 'fit.2', 'keep', 'drop']) assert(H.hit('paint.photo.' + id), 'the panel: ' + id);
    assert(!H.hit('paint.photo.keep').disabled && !H.hit('paint.photo.drop').disabled);
    // what is shown: the maths, on the photo, with the settings and the palette a new picture has
    const want = o => PH.make(img, PT.W, PT.H, PT.palOf(M.song), Object.assign({}, DEF, o));
    let m = PP.made(M.song); assert(same(m.px, want({}).px) && m.n === 32, 'the photo as the defaults make it: 32 colours of its own, 4 X 4');
    assert(PP.made(M.song) === m, 'kept while nothing changes');
    assert(!PT.clip(M.song, slot), 'nothing in the song yet');
    // each setting by its command, kept in range; the photo made again
    set({ dither: 3, colours: 16, bright: 20, contrast: 30, poster: 8, fit: 1, zoom: 150 });
    assert.deepStrictEqual(PP.get(), { dither: 3, own: 1, colours: 16, bright: 20, contrast: 30, poster: 8, fit: 1, zoom: 150, x: 0, y: 0 });
    m = PP.made(M.song); assert(same(m.px, want(PP.get()).px) && m.n <= 16, 'made again');
    set({ colours: 9000, bright: -500, zoom: 1, dither: 99 }); assert.deepStrictEqual([PP.get().colours, PP.get().bright, PP.get().zoom, PP.get().dither], [255, -100, 100, 3], 'kept in range');
    assert.strictEqual(C.when('paint.photo.set', { key: 'nope', value: 1 }), false);
    set(DEF);
    // a bar on the panel is the command
    const b = H.hit('paint.photo.bright'); H.drag(b.x + b.w / 2, b.y + 9, b.x + b.w * 0.75, b.y + 9); assert(PP.get().bright > 30 && PP.get().bright < 70, 'BRIGHT dragged: ' + PP.get().bright); set({ bright: 0 });
    H.clickId('paint.photo.dither.2'); assert.strictEqual(PP.get().dither, 2, '8 X 8 pressed'); H.clickId('paint.photo.fit.1'); assert.strictEqual(PP.get().fit, 1, 'FIT pressed'); set({ dither: 1, fit: 0 });
    // a drag on the photo moves the part shown: closer in, there is room both ways
    set({ zoom: 200 }); H.frames(1);
    const cv = H.hit('paint.photo.canvas'), t = PP.travel(); assert(t[0] > 100 && t[1] > 100, 'room to drag: ' + t);
    H.drag(cv.x + cv.w / 2, cv.y + cv.h / 2, cv.x + cv.w / 2 - 80, cv.y + cv.h / 2 + 40);
    assert(PP.get().x > 10 && PP.get().y < -5, 'dragged left and down: the window right and up: ' + PP.get().x + ', ' + PP.get().y);
    assert(same(PP.made(M.song).px, want(PP.get()).px));
    lints('the PHOTO panel with a photo shown');
    // KEEP: the frame, the palette, one undo step, the memory
    set(DEF); m = PP.made(M.song);
    const h0 = Doc.history.length, bytes = vid.clipBytes(M.song);
    assert.strictEqual(C.exec('paint.photo.keep'), true);
    assert.strictEqual(Doc.history.length, h0 + 1, 'one undo step');
    const c = PT.clip(M.song, slot); assert(c && c.n === 1 && c.name === 'EVENING', 'a picture, the photo\'s name its name');
    assert(same(PT.frameOf(M.song, slot, 0), m.px), 'the frame is the photo as shown'); assert.deepStrictEqual(c.pal, m.pal, 'its palette the picture\'s');
    assert.strictEqual(c.pal[0], 0x000); assert.deepStrictEqual(c.pal.slice(33), PT.defPal().slice(33), 'the colours the photo left are still a new picture\'s');
    assert(PT.frameOf(M.song, slot, 0).every(q => q >= 1 && q <= 32), 'never the key');
    assert.strictEqual(vid.clipBytes(M.song), bytes + PT.FRAME_BYTES, 'counted in the clip memory: 64,000 bytes');
    assert.deepStrictEqual(window.S88Schema.validate(M.song), [], 'the song valid');
    H.frames(2); assert(PP.src === img && !PP.live && H.hit('paint.canvas') && !H.hit('paint.photo.canvas'), 'kept: the canvas is the picture again, the photo still held');
    assert(/KEPT/.test(V.paintPhotoStatus()), V.paintPhotoStatus());
    // a change shows it again; kept again it is the frame again (the palette now its own: the same colours)
    set({ bright: 30 }); H.frames(1); assert(PP.live && H.hit('paint.photo.canvas'), 'shown again');
    assert.strictEqual(C.exec('paint.photo.keep'), true); assert.strictEqual(Doc.history.length, h0 + 2); assert(same(PT.frameOf(M.song, slot, 0), PP.made(M.song).px));
    assert.strictEqual(vid.clipBytes(M.song), bytes + PT.FRAME_BYTES, 'still one frame');
    V.undo(); assert(same(PT.frameOf(M.song, slot, 0), m.px), 'undone: the first'); V.undo(); assert(!PT.clip(M.song, slot), 'undone: the slot empty');
    // CANCEL lets it go
    set({ bright: 0 }); assert.strictEqual(C.exec('paint.photo.drop'), true); H.frames(1); assert(!PP.src && !PP.live && H.hit('paint.canvas'));
    // no room: KEEP a ghost saying why
    PP.hold('x', img); const room = PT.room; PT.room = () => false;
    try { assert.strictEqual(C.when('paint.photo.keep', {}), false); assert.strictEqual(C.whyNot('paint.photo.keep', {}), 'The clip memory is full'); assert.deepStrictEqual(PP.keepOps(M.song), []); } finally { PT.room = room; }
    away();
  };

  T['paint-photo: IMPORT A PHOTO picks a PNG or JPEG through the machine\'s own layer and holds it; a file that cannot be read says so; nothing picked, nothing happens'] = async () => {
    const slot = free(); open(slot);
    const dec = PP.decode, img = photo(400, 300), n0 = H.calls.length;
    try {
      let got = null; PP.decode = async f => { got = f; return img; };
      H.saved.importNext = { name: 'Beach Day.JPG', base64: 'AAAA' };
      assert.strictEqual(await PP.importFile(), img);
      const call = H.calls.slice(n0).find(q => q[0] === 'importFile'); assert.deepStrictEqual(call && call[1], ['png', 'jpg', 'jpeg'], 'the machine\'s picker, for pictures');
      assert(got && got.name === 'Beach Day.JPG' && got.base64 === 'AAAA', 'the file\'s bytes to the decoder');
      assert(PP.src === img && PP.name === 'BEACH DAY' && PP.live === 1 && PT.ui().panel === 'PHOTO'); assert.strictEqual(K.toast.text, 'BEACH DAY: 400 X 300. KEEP makes it the picture');
      H.frames(2); assert(H.hit('paint.photo.canvas'), 'shown'); lints('a photo just imported');
      // the button is the command (the walk's and a finger's way in); it waits for the file
      PP.hold('', null); H.clickId('paint.photo.import'); for (let k = 0; k < 8; ++k) await Promise.resolve(); assert(PP.src === img, 'IMPORT A PHOTO, pressed');
      // a file the decoder cannot read
      PP.hold('', null); PP.decode = async () => { throw new Error('not a picture'); };
      assert.strictEqual(await PP.importFile(), null); assert(!PP.src); assert.strictEqual(K.toast.text, 'Couldn\'t read Beach Day.JPG');
      // nothing picked
      H.saved.importNext = null; PP.decode = async () => img; K.toast.text = ''; assert.strictEqual(await PP.importFile(), null); assert(!PP.src && K.toast.text === '');
      // nowhere to decode (no page): it says so
      PP.decode = null; assert.strictEqual(await PP.importFile(), null); assert(/browser/.test(K.toast.text), K.toast.text);
    } finally { PP.decode = dec; H.saved.importNext = null; away(); }
    assert(!PT.clip(M.song, slot), 'the song untouched');
  };

  T['paint-photo: THIS FRAME takes up what is painted; in the picture\'s palette it comes back by its look; a picture of more frames whose palette changes keeps the others\' look and their key'] = async () => {
    const slot = free(); open(slot); const h0 = Doc.history.length;
    C.exec('paint.stroke', { pts: [[40, 40], [200, 150]], tool: 'SOLIDBOX', fg: 40 }); C.exec('paint.stroke', { pts: [[100, 60], [280, 180]], tool: 'SOLIDBOX', fg: 150 }); C.exec('paint.addFrame');
    C.exec('paint.stroke', { pts: [[10, 10], [300, 30]], tool: 'SOLIDBOX', fg: 200 });
    const c0 = PT.clip(M.song, slot), f0 = PT.frameOf(M.song, slot, 0).slice(), f1 = PT.frameOf(M.song, slot, 1).slice(), look = (pal, q) => pal[q];
    assert.strictEqual(PT.ui().frame, 1); H.frames(1); assert(!H.hit('paint.photo.take').disabled);
    H.clickId('paint.photo.take'); H.frames(1);
    assert(PP.src && PP.src.w === PT.W && PP.src.h === PT.H && PP.live && PP.name === c0.name, 'frame 2 taken up as the photo');
    assert(same(PP.src.data, PH.rgbaOf(f1, c0.pal)), 'its pixels in its colours');
    // the picture's palette, no dither: every pixel the colour it had (black is no longer the key: a photo has none)
    set({ own: 0, dither: 0 }); let m = PP.made(M.song);
    for (let i = 0; i < f1.length; i += 97) assert.strictEqual(look(m.pal, m.px[i]), look(c0.pal, f1[i]), 'pixel ' + i);
    assert(m.px.every(q => q > 0)); assert.deepStrictEqual(m.pal, PT.palOf(M.song), 'the palette as it is');
    // brighter, kept: the frame changes, the palette and the other frame do not
    set({ bright: 40 }); const hk = Doc.history.length; assert.strictEqual(C.exec('paint.photo.keep'), true); assert.strictEqual(Doc.history.length, hk + 1);
    const c1 = PT.clip(M.song, slot); assert.deepStrictEqual(c1.pal, c0.pal); assert(same(PT.frameOf(M.song, slot, 0), f0), 'frame 1 as it was'); assert(!same(PT.frameOf(M.song, slot, 1), f1), 'frame 2 retouched');
    const lum = (pal, px) => { let l = 0; for (let i = 0; i < px.length; i += 13) { const q = pal[px[i]]; l += 299 * ((q >> 8) & 15) + 587 * ((q >> 4) & 15) + 114 * (q & 15); } return l; };
    assert(lum(c1.pal, PT.frameOf(M.song, slot, 1)) > lum(c0.pal, f1), 'brighter');
    V.undo(); assert(same(PT.frameOf(M.song, slot, 1), f1), 'one undo step');
    // a palette of its own, four colours: the other frame is remapped to it, its key kept, its colours the nearest there are
    set({ bright: 0, own: 1, colours: 4 }); m = PP.made(M.song); assert.strictEqual(C.exec('paint.photo.keep'), true);
    const c2 = PT.clip(M.song, slot), g0 = PT.frameOf(M.song, slot, 0);
    assert.deepStrictEqual(c2.pal, m.pal); assert.notDeepStrictEqual(c2.pal, c0.pal); assert(same(PT.frameOf(M.song, slot, 1), m.px), 'frame 2 the photo');
    assert(!same(g0, f0), 'frame 1 remapped'); for (let i = 0; i < f0.length; ++i) if ((f0[i] === 0) !== (g0[i] === 0)) assert.fail('the key kept: pixel ' + i);
    const want = PH.remap(f0, PT.W, PT.H, c0.pal, c2.pal, { keep: 1 }); assert(same(g0, want), 'by the maths');
    assert.strictEqual(c2.pal[g0[150 * PT.W + 250]], c0.pal[150], 'a colour the new palette kept is still itself');
    assert.strictEqual(c2.n, 2); assert.deepStrictEqual(window.S88Schema.validate(M.song), [], 'the song valid');
    V.undo(); assert(same(PT.frameOf(M.song, slot, 0), f0) && same(PT.frameOf(M.song, slot, 1), f1), 'one undo step for both');
    away(); while (Doc.history.length > h0) V.undo();
    assert(!PT.clip(M.song, slot));
    // an empty slot has nothing to take up
    assert.strictEqual(C.when('paint.photo.take', {}), false); assert(/empty/.test(C.whyNot('paint.photo.take', {})));
  };

  T['paint-photo: a photo kept plays on a channel of the VSE-88 as any picture does, pixel for pixel in its palette\'s colours'] = async () => {
    const slot = free(); const h0 = Doc.history.length;
    open(slot); if (!vid.ready()) { vid.useFactory(require(path.join(UI, 'vse88.js'))); vid.wasmBinary = fs.readFileSync(path.join(UI, 'vse88.wasm')); await vid.load(); } // (the chip loaded once, as VID's tests load it)
    PP.hold('hills.png', photo(800, 500)); set({ dither: 3, colours: 64 }); const m = PP.made(M.song);
    assert.strictEqual(C.exec('paint.photo.keep'), true);
    for (const k of [0, 1, 2, 3]) for (const w of ['solo', 'mute']) if (vid.get(M.song, k, w)) C.exec('vid.' + w, { ch: k }); // (a SOLO or a MUTE a test before left on)
    for (const k of [0, 2, 3]) C.exec('vid.fader', { ch: k, value: 0 });
    C.exec('vid.gen', { ch: 1, value: vid.GENS.indexOf('CLIP') }); C.exec('vid.clip', { ch: 1, value: slot }); C.exec('vid.blend', { ch: 1, value: 0 }); C.exec('vid.fader', { ch: 1, value: 255 });
    vid.step(1); vid.step(1); const out = vid.rgba();
    assert.strictEqual(out.length, PT.W * PT.H * 4, 'the chip\'s picture, 320 x 200');
    // (the chip's picture has five bits a gun: a palette's gun g shows within 4 of 17 g; and one colour in is one colour out)
    let off = 0; const shown = new Map();
    for (let i = 0; i < PT.W * PT.H; ++i) { const q = m.pal[m.px[i]], o = (out[i * 4] << 16) | (out[i * 4 + 1] << 8) | out[i * 4 + 2]; if (!shown.has(q)) shown.set(q, o);
      if (shown.get(q) !== o || Math.abs(out[i * 4] - ((q >> 8) & 15) * 17) > 4 || Math.abs(out[i * 4 + 1] - ((q >> 4) & 15) * 17) > 4 || Math.abs(out[i * 4 + 2] - (q & 15) * 17) > 4) off++; }
    assert.strictEqual(off, 0, 'the chip shows the photo: ' + off + ' pixels differ');
    assert(shown.size > 20 && new Set(shown.values()).size === shown.size, 'its ' + shown.size + ' colours, each its own on the screen');
    assert.strictEqual(vid.clipBytes(M.song), PT.FRAME_BYTES * vid.clips(M.song).filter(Boolean).reduce((n, c) => n + c.n, 0), 'the memory the chip is charged: 64,000 bytes a frame');
    away(); while (Doc.history.length > h0) V.undo();
  };

  T['paint-photo: the commands are well formed, each in HELP\'s PHOTO; LO-RES has a control for each'] = async () => {
    const mine = C.all().filter(c => /^paint\.photo\./.test(c.id)); assert.deepStrictEqual(mine.map(c => c.id).sort(), ['paint.photo.drop', 'paint.photo.import', 'paint.photo.keep', 'paint.photo.set', 'paint.photo.take']);
    assert.deepStrictEqual(C.lint().filter(s => /^paint\.photo\./.test(s)), [], 'the command lint');
    await A.help.load(); const area = A.help.ch.paint.areas.find(a => a.name === 'PHOTO');
    assert.deepStrictEqual(mine.map(c => c.id).filter(id => !area.cmds.includes(id)), [], 'every one in HELP\'s PHOTO');
    for (const c of mine) assert(V.lo.PATHS[c.id], 'LO-RES\'s way to ' + c.id);
    for (const q of PP.SETTINGS) { assert(C.tipOf('paint.photo.set', { key: q.key }).length <= 80 && C.describe('paint.photo.set', { key: q.key }).label === q.label, q.key); }
  };
  return T;
};
