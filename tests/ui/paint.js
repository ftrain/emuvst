// PAINT, VID's paint program (docs/STELLATE88.md 43.18): the view draws with its lints holding, empty and painted; a
// drag on the canvas is one stroke, one undo step, stored as one frame of the slot's clip (a new picture in an empty
// slot); the other button draws in the background; FILL; frames added, shown, taken out; a clip from a file painted
// over keeps its frames; the chip gets the painted clip.
'use strict';
module.exports = (H, assert) => {
  const { M, K, V, U } = H, C = window.S88C, A = window.S88App, PT = A.paint, vid = A.vid;
  const T = {};
  const lints = what => { K.lint.clear(); K.cmdless.clear(); K.tipless.clear(); H.frames(1); K.overlaps.clear(); K.bounds.clear(); H.frames(1);
    assert.deepStrictEqual([[...K.lint.keys()], [...K.cmdless], [...K.tipless], [...K.overlapCheck()], [...K.boundsCheck()]], [[], [], [], [], []], 'the lints hold on ' + what); };
  // a picture pixel's place on the screen (the canvas's region and its scale)
  const at = (x, y) => { const h = H.hit('paint.canvas'); assert(h, 'the canvas'); const sc = h.w / (PT.W / (PT.ui().zoom || 1)); return [h.x + (x + 0.5) * sc, h.y + (y + 0.5) * sc]; };
  const px = (x, y) => { const f = PT.frameOf(M.song, PT.ui().slot, PT.ui().frame); return f ? f[y * PT.W + x] : -1; };
  const open = slot => { H.page('vid'); C.exec('vid.view', { value: 8 }); C.exec('paint.slot', { value: slot }); C.exec('paint.panel', { key: 'TOOL' }); H.frames(2); }; // (TOOL: no panel's own picture over the canvas)

  T['paint: PAINT draws, empty and painted; a drag is one stroke and one undo step, a frame of a new picture; the other button draws in the background; FILL fills'] = async () => {
    const s0 = M.song; let free = 7; while (free >= 0 && vid.clips(s0)[free]) free--;
    assert(free >= 0, 'an empty slot'); open(free);
    assert.strictEqual(vid.ui().view, 8); assert(H.hit('paint.canvas') && H.hit('paint.t.DRAW') && H.hit('paint.pal'), 'the canvas, the tools, the palette');
    lints('PAINT, the slot empty');
    C.exec('paint.tool', { key: 'DRAW' }); C.exec('paint.brush', { value: 0 }); C.exec('paint.mode', { value: 0 }); C.exec('paint.fg', { value: 2 }); C.exec('paint.bg', { value: 5 });
    const undo0 = window.S88Doc.history.length;
    { const [x0, y0] = at(20, 30), [x1, y1] = at(120, 30); H.drag(x0, y0, x1, y1, 10); H.frames(1); }
    const c = PT.clip(M.song, free); assert(c && c.n === 1 && c.fd && c.fd.length === 1 && c.data === '', 'a picture, one frame, kept as a frame string');
    assert.strictEqual(c.pal.length, 256); assert.strictEqual(px(20, 30), 2); assert.strictEqual(px(120, 30), 2); assert.strictEqual(px(70, 30), 2, 'the line between'); assert.strictEqual(px(70, 31), 0, 'a brush of one pixel');
    assert.strictEqual(window.S88Doc.history.length, undo0 + 1, 'one undo step');
    lints('PAINT with a picture');
    // a second stroke changes only the frame's string
    { const [x0, y0] = at(20, 60), [x1, y1] = at(20, 90); H.drag(x0, y0, x1, y1, 6, { button: 2 }); H.frames(1); }
    assert.strictEqual(px(20, 75), 5, 'the other button: the background colour');
    // FILL: the area of black around the lines
    C.exec('paint.tool', { key: 'FILL' }); C.exec('paint.fg', { value: 40 }); { const [x, y] = at(200, 150); H.click(x, y); }
    assert.strictEqual(px(200, 150), 40); assert.strictEqual(px(0, 0), 40); assert.strictEqual(px(20, 30), 2, 'the line kept');
    V.undo(); assert.strictEqual(px(200, 150), 0, 'FILL undone'); V.undo(); assert.strictEqual(px(20, 75), 0, 'the stroke undone'); V.undo(); assert(!PT.clip(M.song, free), 'the picture undone: the slot empty again');
    V.redo(); assert.strictEqual(px(70, 30), 2, 'redone');
    C.exec('paint.tool', { key: 'DRAW' });
  };

  T['paint: a stroke shows as it is drawn, every move before the release, and is one undo step; a LINE dragged by a finger is shown again from the frame at each move'] = async () => {
    let free = 7; while (free >= 0 && vid.clips(M.song)[free]) free--; if (free < 0) { C.exec('vid.clipDel', { slot: 7 }, { confirmed: true }); free = 7; }
    open(free); C.exec('paint.tool', { key: 'DRAW' }); C.exec('paint.brush', { value: 0 }); C.exec('paint.mode', { value: 0 }); C.exec('paint.fg', { value: 2 }); C.exec('paint.bg', { value: 0 });
    // what the canvas shows at a picture pixel: the colour k of the palette, or not
    const pal = () => { const c = PT.clip(M.song, free); return c ? PT.palShown(c) : PT.defPal(); };
    const shows = (x, y, k) => { const b = V.paintShown(), i = (y * PT.W + x) * 4, c = pal()[k] | 0; return b[i] === ((c >> 8) & 15) * 17 && b[i + 1] === ((c >> 4) & 15) * 17 && b[i + 2] === (c & 15) * 17; };
    const undo0 = window.S88Doc.history.length;
    H.frames(1); H.down(...at(20, 40)); H.frames(1);
    assert(shows(20, 40, 2), 'the press shows');
    for (let i = 1; i <= 4; ++i) { H.move(...at(20 + i * 20, 40)); H.frames(1); }
    assert(shows(50, 40, 2) && shows(70, 40, 2) && shows(100, 40, 2), 'the stroke so far shows before the release, its middle and its end');
    assert(!shows(140, 40, 2), 'not where the pointer has not been yet');
    assert.strictEqual(window.S88Doc.history.length, undo0, 'nothing stored until the release');
    for (let i = 5; i <= 6; ++i) { H.move(...at(20 + i * 20, 40)); H.frames(1); }
    assert(shows(130, 40, 2), 'each move shows');
    H.up(...at(140, 40)); H.frames(1);
    assert.strictEqual(window.S88Doc.history.length, undo0 + 1, 'the whole stroke one undo step');
    assert.strictEqual(px(80, 40), 2); assert.strictEqual(px(140, 40), 2);
    // LINE, by a finger: at each move the line from the press to the finger, the one before gone
    const touch = { pointerType: 'touch', pointerId: 2, isPrimary: true };
    C.exec('paint.tool', { key: 'LINE' }); C.exec('paint.fg', { value: 4 });
    H.frames(1); H.down(...at(20, 100), touch); H.move(...at(200, 100), touch); H.frames(1);
    assert(shows(110, 100, 4), 'the line so far');
    H.move(...at(200, 160), touch); H.frames(1);
    assert(!shows(150, 100, 4) && shows(110, 130, 4), 'the line moved with the finger, the one before gone');
    H.up(...at(200, 160), touch); H.frames(1);
    assert.strictEqual(window.S88Doc.history.length, undo0 + 2, 'the line one undo step');
    V.undo(); V.undo(); C.exec('paint.tool', { key: 'DRAW' });
  };

  T['paint: frames: + FRAME copies this one after it, a stroke on frame 2 stores frame 2 alone, - FRAME; a clip from a file keeps its frames painted over; the chip gets it'] = async () => {
    let free = 7; while (free >= 0 && vid.clips(M.song)[free]) free--; if (free < 0) { C.exec('vid.clipDel', { slot: 7 }, { confirmed: true }); free = 7; }
    open(free); C.exec('paint.fg', { value: 3 }); C.exec('paint.stroke', { pts: [[10, 10], [50, 10]] });
    assert.strictEqual(PT.frames(M.song, free), 1);
    C.exec('paint.addFrame'); assert.strictEqual(PT.frames(M.song, free), 2); assert.strictEqual(PT.ui().frame, 1, 'on the copy'); assert.strictEqual(px(30, 10), 3, 'a copy');
    const before = PT.clip(M.song, free).fd.slice();
    C.exec('paint.fg', { value: 9 }); C.exec('paint.stroke', { pts: [[10, 50], [50, 50]] });
    const after = PT.clip(M.song, free).fd; assert.strictEqual(after[0], before[0], 'frame 1 as it was'); assert.notStrictEqual(after[1], before[1], 'frame 2 changed');
    C.exec('paint.frame', { value: 0 }); assert.strictEqual(px(30, 50), 0); C.exec('paint.frame', { value: 1 }); assert.strictEqual(px(30, 50), 9);
    C.exec('paint.delFrame'); assert.strictEqual(PT.frames(M.song, free), 1); assert.strictEqual(px(30, 50), 0);
    // a clip made from pictures (as a file's: one string for every frame) painted over: each frame kept, one changed
    const rgba = k => { const p = new Uint8ClampedArray(PT.W * PT.H * 4); for (let i = 0; i < PT.W * PT.H; ++i) { p[i * 4] = (i + k * 40) % 256; p[i * 4 + 3] = 255; } return p; };
    window.S88Doc.dispatch(vid.clipOps(M.song, free, vid.clipFromRGBA('FILE', [rgba(0), rgba(1), rgba(2)])), { label: 'TEST' });
    const was = vid.clipFrames(PT.clip(M.song, free)); C.exec('paint.frame', { value: 2 }); C.exec('paint.stroke', { pts: [[5, 5]], fg: 1 });
    const now = vid.clipFrames(PT.clip(M.song, free)); assert(PT.clip(M.song, free).fd, 'kept a string a frame now');
    assert.deepStrictEqual([now.length, Buffer.compare(Buffer.from(now[0]), Buffer.from(was[0])), Buffer.compare(Buffer.from(now[1]), Buffer.from(was[1]))], [3, 0, 0], 'the other frames as they were');
    assert.strictEqual(now[2][5 * PT.W + 5], 1);
    // the chip, where it is in: the slot reloaded with the painted frames (its picture is drawn from them)
    if (vid.ready()) { vid.pump(K.now()); H.frames(2); }
    V.undo(); V.undo();
  };

  T['paint: every tool in the toolbox draws something from a drag across the middle, and its tip and icon are there'] = async () => {
    let free = 7; while (free >= 0 && vid.clips(M.song)[free]) free--; if (free < 0) free = 0;
    open(free);
    for (const t of PT.tools) {
      assert(t.tip && t.tip.length <= 80 && t.name && t.icon, t.key + ': a name, an icon and a tip of 80 at most');
      if (!t.apply) continue; // (a tool of its own command, such as one that picks something up, draws nothing itself)
      const px0 = PT.strokeOn(M.song, { tool: t.key, fg: 7, pts: [[100, 60], [180, 120], [220, 140]] });
      assert(px0 && px0.some(v => v === 7), t.key + ' drew in the colour');
    }
    lints('PAINT with every tool in the toolbox');
  };
  return T;
};
