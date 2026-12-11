// PAINT's TEXT (docs/STELLATE88.md 43.18): the words set in the chip's own type (its mask, thresholded at half), the
// face in the colour, OUTLINE and SHADOW in the background colour; the TEXT tool puts them down at a press, one undo
// step, the same pixels as the brush stamped there; AS A BRUSH picks them up; the cartridge's faces only while it is
// in; with no chip, it says why; the panel's lints hold; HELP has every command.
'use strict';
const fs = require('fs'), path = require('path');
module.exports = (H, assert) => {
  const { M, K, V } = H, C = window.S88C, A = window.S88App, PT = A.paint, TX = PT.text, vid = A.vid, R = window.S88Raster, X = window.S88Vse;
  const UI = path.join(__dirname, '..', '..', 'ui');
  const T = {};
  const lints = what => { K.lint.clear(); K.cmdless.clear(); K.tipless.clear(); H.frames(1); K.overlaps.clear(); K.bounds.clear(); H.frames(1);
    assert.deepStrictEqual([[...K.lint.keys()], [...K.cmdless], [...K.tipless], [...K.overlapCheck()], [...K.boundsCheck()]], [[], [], [], [], []], 'the lints hold on ' + what); };
  const at = (x, y) => { const h = H.hit('paint.canvas'); assert(h, 'the canvas'); const sc = h.w / (PT.W / (PT.ui().zoom || 1)); return [h.x + (x + 0.5) * sc, h.y + (y + 0.5) * sc]; };
  const free = () => { let f = 7; while (f >= 0 && vid.clips(M.song)[f]) f--; if (f < 0) { C.exec('vid.clipDel', { slot: 7 }, { confirmed: true }); f = 7; } return f; };
  const open = async slot => {
    vid.useFactory(require(path.join(UI, 'vse88.js'))); vid.wasmBinary = fs.readFileSync(path.join(UI, 'vse88.wasm'));
    H.page('vid'); await vid.load(); C.exec('vid.view', { value: 8 }); C.exec('paint.slot', { value: slot }); C.exec('paint.panel', { key: 'TEXT' }); H.frames(2);
  };
  const same = (a, b) => a.length === b.length && Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
  const set = o => { for (const [k, v] of Object.entries(o)) assert.notStrictEqual(C.exec('paint.text.' + k, { value: v }), false, 'paint.text.' + k + ' ' + v); };

  T['paint-text: the words in the chip\'s own letters; the TEXT tool puts them down at a press, one undo step, the brush\'s pixels; OUTLINE and SHADOW in the background colour'] = async () => {
    const slot = free(); await open(slot);
    assert(PT.canType(), 'the chip sets type'); assert.strictEqual(TX.why(), '');
    set({ words: 'Hi 88', face: 0, size: 40, outline: 0, shadow: 0 }); C.exec('paint.fg', { value: 5 }); C.exec('paint.bg', { value: 0 });
    // the letters: the chip's mask, cut to them, at least half covered
    const t = X.type(0, 40, 'Hi 88'); assert(t && t.mask.length === t.w * t.h && t.width > 40, 'the chip\'s mask');
    const m = TX.mask(TX.get()); let n = 0; for (const v of t.mask) if (v >= 128) n++;
    assert(m && m.px.reduce((a, v) => a + v, 0) === n && m.h > 30 && m.h < 60 && m.w > 60, 'the face: ' + (m && m.w) + ' x ' + (m && m.h));
    const br = TX.brush(5, 0); assert(br && br.key !== 5 && br.key !== 0 && br.w === m.w && br.h === m.h, 'the brush, its key neither colour');
    assert(br.px.every((v, i) => v === (m.px[i] ? 5 : br.key)), 'the face in the colour');
    // the tool: a press puts it down, its middle at the pointer; one undo step
    C.exec('paint.tool', { key: 'TEXT' }); assert.strictEqual(PT.ui().panel, 'TEXT', 'the tool shows its panel'); H.frames(1);
    const h0 = window.S88Doc.history.length; H.click(...at(160, 100));
    assert.strictEqual(window.S88Doc.history.length, h0 + 1, 'one undo step');
    const want = R.make(PT.W, PT.H); R.stamp(want, br, 160, 100, 'MATTE', 5);
    assert(same(PT.frameOf(M.song, slot, 0), want.px), 'the brush\'s pixels, at the press');
    lints('TEXT with its words put down');
    V.undo(); assert(!PT.clip(M.song, slot), 'undone');
    // OUTLINE 2 and SHADOW 3 in the background colour: round the face and down and right of it, the face on top
    C.exec('paint.bg', { value: 9 }); set({ outline: 2, shadow: 3 });
    const b2 = TX.brush(5, 9); assert(b2 && b2.w === m.w + 7 && b2.h === m.h + 7, 'grown by the outline both sides and the shadow');
    assert(b2.key !== 5 && b2.key !== 9, 'its key neither');
    let face = 0, edge = 0; for (const v of b2.px) { if (v === 5) face++; else if (v === 9) edge++; } assert.strictEqual(face, n, 'the face whole'); assert(edge > 500, 'the outline and shadow: ' + edge + ' (the face ' + face + ')');
    for (let y = 0; y < m.h; ++y) for (let x = 0; x < m.w; ++x) if (m.px[y * m.w + x]) assert.strictEqual(b2.px[(y + 2) * b2.w + x + 2], 5, 'the face over the outline');
    assert(b2.px[(b2.h - 1) * b2.w + b2.w - 1] === b2.key || b2.px.slice((b2.h - 1) * b2.w).some(v => v === 9), 'the shadow reaches the bottom');
    set({ outline: 0, shadow: 0 }); C.exec('paint.bg', { value: 0 }); C.exec('paint.tool', { key: 'DRAW' });
  };

  T['paint-text: AS A BRUSH picks the words up (MATTE, DRAW) for MOVE; the cartridge\'s faces only while it is in; with no chip and no words it says why'] = async () => {
    const slot = free(); await open(slot);
    set({ words: 'NEWS', face: 4, size: 30 }); C.exec('paint.fg', { value: 1 });
    assert.strictEqual(C.exec('paint.text.brush'), true);
    assert(PT.custom && PT.ui().brush === -1 && PT.modeName() === 'MATTE' && PT.ui().tool === 'DRAW', 'picked up, to draw with in its colours');
    assert(same(PT.custom.px, TX.brush(1, PT.ui().bg).px), 'the words\' brush');
    // MOVE flies it in: SPIN IN lands it at HERE as a stamp
    C.exec('paint.move.place', { pts: [[160, 100]] }); C.exec('paint.move.preset', { value: 0 }); C.exec('paint.move.steps', { value: 4 });
    assert.strictEqual(C.exec('paint.move.draw'), true); assert.strictEqual(PT.frames(M.song, slot), 4);
    const flat = R.make(PT.W, PT.H); R.stamp(flat, PT.custom, 160, 100, 'MATTE'); assert(same(PT.frameOf(M.song, slot, 3), flat.px), 'landed');
    V.undo(); PT.setCustom(null); C.exec('paint.mode', { value: 0 }); C.exec('paint.move.preset', { value: 0 });
    // TYPE CARTRIDGE 1 out: four faces, NEWS a ghost saying why, the face shown SANS's last
    // (FACES DISK 1 out too: the ROM's four alone)
    const disk0 = vid.diskIn(); vid.setDisk(false); vid.setCart(false); H.frames(1);
    assert.deepStrictEqual(TX.faces(), vid.FONTS.slice(0, 4)); assert.strictEqual(C.when('paint.text.face', { value: 4 }), false);
    assert(/CARTRIDGE/.test(C.whyNot('paint.text.face', { value: 4 })), C.whyNot('paint.text.face', { value: 4 }));
    assert.strictEqual(TX.get().face, 3, 'kept to the faces there are');
    // the disk in, the cartridge out: the ROM's four, then the disk's eight, each set in its own chip font
    vid.setDisk(true); H.frames(1);
    assert.deepStrictEqual(TX.faces(), vid.FONTS.slice(0, 4).concat(vid.FONTS.slice(vid.DISK.first))); assert.strictEqual(TX.font(4), vid.DISK.first, 'BLOCK is the chip\'s font 12');
    vid.setDisk(disk0); vid.setCart(true); H.frames(1); assert.strictEqual(TX.get().face, 4, 'back with the cartridge');
    // no words; no chip: AS A BRUSH a ghost, saying why
    set({ words: '   ' }); assert.strictEqual(C.when('paint.text.brush', {}), false); assert.strictEqual(C.whyNot('paint.text.brush', {}), 'Type the words first');
    set({ words: 'STELLATE 88' });
    const ts = PT.typeset, ct = PT.canType; PT.typeset = () => null; PT.canType = () => false;
    try { assert.strictEqual(C.when('paint.text.brush', {}), false); assert(/video chip/.test(C.whyNot('paint.text.brush', {}))); H.frames(1); assert(H.hit('paint.text.brush').disabled, 'a ghost'); lints('TEXT with no chip'); }
    finally { PT.typeset = ts; PT.canType = ct; }
    // words kept to what the ROM has: printable ASCII, forty letters
    C.exec('paint.text.words', { value: 'café — ' + 'x'.repeat(60) }); assert.strictEqual(TX.get().words, 'caf  ' + 'x'.repeat(35));
    set({ words: 'STELLATE 88', face: 0, size: 24 });
    H.frames(1); for (const id of ['paint.text.words', 'paint.text.face', 'paint.text.size', 'paint.text.outline', 'paint.text.shadow', 'paint.text.preview', 'paint.text.tool', 'paint.text.brush']) assert(H.hit(id), 'the panel: ' + id);
    lints('the TEXT panel');
    // the commands: well formed, each in HELP's TEXT
    const mine = C.all().filter(c => /^paint\.text\./.test(c.id)); assert.strictEqual(mine.length, 6);
    assert.deepStrictEqual(C.lint().filter(s => /^paint\.text\./.test(s)), [], 'the command lint');
    await A.help.load(); const area = A.help.ch.paint.areas.find(a => a.name === 'TEXT');
    assert.deepStrictEqual(mine.map(c => c.id).filter(id => !area.cmds.includes(id)), [], 'every one in HELP\'s TEXT');
  };
  return T;
};
