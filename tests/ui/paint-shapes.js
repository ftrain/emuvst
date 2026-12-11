// PAINT's shape tools (ui/os/app/paint-shapes.js, docs/STELLATE88.md 43.18) on the screen: each dragged (or pressed)
// on the canvas makes its shape, the preview the view drew is the frame stored, and each stroke is one undo step;
// the settings, changed with paint.opt and on the TOOL panel, change what the tool makes; PAINT draws cleanly with
// each tool chosen and its settings shown (the lints).
'use strict';
module.exports = (H, assert) => {
  const { M, K, V } = H, C = window.S88C, A = window.S88App, PT = A.paint, vid = A.vid;
  const T = {};
  const lints = what => { K.lint.clear(); K.cmdless.clear(); K.tipless.clear(); H.frames(1); K.overlaps.clear(); K.bounds.clear(); H.frames(1);
    assert.deepStrictEqual([[...K.lint.keys()], [...K.cmdless], [...K.tipless], [...K.overlapCheck()], [...K.boundsCheck()]], [[], [], [], [], []], 'the lints hold on ' + what); };
  // a picture pixel's place on the screen, its middle (the canvas's region and its scale)
  const at = (x, y) => { const h = H.hit('paint.canvas'); assert(h, 'the canvas'); const sc = h.w / (PT.W / (PT.ui().zoom || 1)); return [h.x + (x + 0.5) * sc, h.y + (y + 0.5) * sc]; };
  const frame = () => PT.frameOf(M.song, PT.ui().slot, PT.ui().frame);
  const px = (x, y) => { const f = frame(); return f ? f[y * PT.W + x] : -1; };
  const hist = () => window.S88Doc.history.length;
  const MINE = ['AIRBRUSH', 'LINE', 'CURVE', 'BOX', 'SOLIDBOX', 'OVAL', 'SOLIDOVAL', 'SHAPE', 'DITHER', 'GRADIENT'];
  // PAINT on an empty slot, its frame cleared to colour 0 (a new picture: one undo step)
  const open = () => {
    let free = 7; while (free >= 0 && vid.clips(M.song)[free]) free--;
    if (free < 0) { C.exec('vid.clipDel', { slot: 7 }, { confirmed: true }); free = 7; }
    H.page('vid'); C.exec('vid.view', { value: 8 }); C.exec('paint.slot', { value: free }); C.exec('paint.panel', { key: 'TOOL' }); C.exec('paint.bg', { value: 0 }); C.exec('paint.clear'); H.frames(2);
    C.exec('paint.brush', { value: 0 }); C.exec('paint.mode', { value: 0 });
    return free;
  };
  const defaults = () => { const u = PT.ui(); for (const k of MINE) delete u.opt[k]; C.exec('paint.tool', { key: 'DRAW' }); };
  // a stroke with the chosen tool through picture points, by the pointer: pressed at the first, moved through the
  // rest, let go at the last. The preview's pixels as the view last drew them (the tool's own bitmap) are kept, and
  // the stroke is checked to be one undo step that stored those pixels
  const stroke = (pts, what) => {
    const t = PT.toolOf(PT.ui().tool), ap = t.apply, h0 = hist(); let seen = null;
    t.apply = (bm, p, o) => { ap(bm, p, o); seen = bm.px.slice(); };
    try { H.frames(1); H.down(...at(...pts[0])); for (const p of pts.slice(1)) H.move(...at(...p)); H.frames(1); } finally { t.apply = ap; }
    H.up(...at(...pts[pts.length - 1])); H.frames(1);
    assert(seen, what + ': previewed'); assert.strictEqual(hist(), h0 + 1, what + ': one undo step');
    assert.strictEqual(Buffer.compare(Buffer.from(seen), Buffer.from(frame())), 0, what + ': the frame stored is the preview');
  };
  const use = (key, fg) => { C.exec('paint.tool', { key }); C.exec('paint.fg', { value: fg }); H.frames(1); };
  // (the points of a drag in a straight line, as the pointer gives them)
  const along = (x0, y0, x1, y1, n = 6) => Array.from({ length: n + 1 }, (_, i) => [Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n)]);

  T['paint-shapes: AIRBRUSH held still sprays on, a puff every PUFF_MS, thicker the longer; the stroke stored is the preview, its points with their puffs, one undo step'] = async () => {
    const slot = open(), SH = PT.shapes; use('AIRBRUSH', 9); C.exec('paint.opt', { key: 'flow', value: 3 });
    const t = PT.toolOf('AIRBRUSH'), ap = t.apply, h0 = hist(); let seen = null, n = [];
    const dots = px => px.reduce((k, v) => k + (v === 9 ? 1 : 0), 0);
    t.apply = (bm, p, o) => { ap(bm, p, o); seen = bm.px.slice(); };
    try {
      H.frames(1); H.down(...at(100, 100)); n.push(dots(seen));
      for (let i = 0; i < 3; ++i) { H.frames(3); n.push(dots(seen)); }
      H.move(...at(140, 100)); H.frames(10); n.push(dots(seen));
    } finally { t.apply = ap; }
    assert(n[0] > 0 && n[1] > n[0] && n[3] > n[2] && n[4] > n[3], 'more dots as it rests: ' + n.join(' '));
    let pts = null; const ex = C.exec; C.exec = (id, a, o) => { if (id === 'paint.stroke') pts = a.pts; return ex(id, a, o); };
    try { H.up(...at(140, 100)); H.frames(1); } finally { C.exec = ex; }
    assert.strictEqual(hist(), h0 + 1, 'one undo step');
    assert.strictEqual(pts.length, 2); assert(pts[0][2] >= 6 && pts[1][2] >= 6, 'the puffs on the points: ' + JSON.stringify(pts));
    assert.strictEqual(Buffer.compare(Buffer.from(seen), Buffer.from(frame())), 0, 'the frame stored is the preview');
    assert(SH.PUFF_MS > 40, 'a frame of the test clock (40 ms) is less than a puff');
    V.undo(); defaults(); void slot;
  };

  T['paint-shapes: each shape tool dragged on the canvas makes its shape, the preview is what is stored, one undo step a stroke'] = async () => {
    const slot = open(), h0 = hist();
    assert.strictEqual(px(5, 5), 0, 'a clear frame');
    for (const k of MINE) assert(H.hit('paint.t.' + k), k + ' in the toolbox');
    use('LINE', 2); stroke(along(10, 10, 90, 50), 'LINE');
    assert.deepStrictEqual([px(10, 10), px(50, 30), px(90, 50), px(50, 31)], [2, 2, 2, 0], 'LINE: its ends and the line between, one pixel wide');
    use('CURVE', 3); stroke([[110, 60], [120, 40], [135, 20], [150, 10], [165, 20], [180, 40], [190, 60]], 'CURVE');
    assert.deepStrictEqual([px(110, 60), px(150, 10), px(190, 60), px(150, 60), px(150, 9)], [3, 3, 3, 0, 0], 'CURVE: its ends, through the bend, not the straight line');
    use('OVAL', 6); stroke(along(250, 35, 280, 55), 'OVAL');
    assert.deepStrictEqual([px(220, 35), px(280, 35), px(250, 15), px(250, 55), px(250, 35), px(219, 35)], [6, 6, 6, 6, 0, 0], 'OVAL: its middle at the press, its radii the drag');
    use('BOX', 4); stroke(along(10, 70, 70, 110), 'BOX');
    assert.deepStrictEqual([px(10, 70), px(70, 70), px(10, 110), px(70, 110), px(40, 70), px(40, 90)], [4, 4, 4, 4, 4, 0], 'BOX: its outline');
    use('SOLIDBOX', 5); stroke(along(80, 70, 120, 110), 'SOLID BOX');
    assert.deepStrictEqual([px(80, 70), px(100, 90), px(120, 110), px(121, 111)], [5, 5, 5, 0], 'SOLID BOX: filled');
    use('SOLIDOVAL', 7); stroke(along(160, 90, 190, 105), 'SOLID OVAL');
    assert.deepStrictEqual([px(130, 90), px(190, 90), px(160, 75), px(160, 105), px(160, 90), px(160, 74)], [7, 7, 7, 7, 7, 0], 'SOLID OVAL: filled');
    use('SHAPE', 8); stroke([[200, 80], [240, 80], [280, 80], [260, 100], [240, 115], [215, 100]], 'SHAPE');
    assert.deepStrictEqual([px(240, 95), px(200, 80), px(240, 115), px(195, 80)], [8, 8, 8, 0], 'SHAPE: closed and filled');
    use('AIRBRUSH', 9); stroke(along(30, 160, 150, 160, 12), 'AIRBRUSH');
    { const f = frame(); let n = 0; for (let i = 0; i < f.length; ++i) if (f[i] === 9) { n++; const x = i % PT.W, y = (i / PT.W) | 0; assert(Math.abs(y - 160) <= 12 && x >= 18 && x <= 162, 'AIRBRUSH: a dot near the path, at ' + x + ',' + y); } assert(n > 20, 'AIRBRUSH: dots ' + n); }
    // the fills, on an area: DITHER in the colour on the background, GRADIENT from the colour on
    C.exec('paint.bg', { value: 1 }); use('DITHER', 10); stroke([[100, 90]], 'DITHER');
    assert.deepStrictEqual([px(100, 90), px(101, 90), px(100, 91), px(101, 91), px(80, 70), px(79, 90)], [10, 1, 1, 10, 10, 0], 'DITHER: a checkerboard over the SOLID BOX, and nothing outside it');
    C.exec('paint.bg', { value: 0 }); use('GRADIENT', 32); stroke([[40, 90]], 'GRADIENT');
    { const col = Array.from({ length: 39 }, (_, j) => px(40, 71 + j)); assert(col[0] === 32 && col[38] === 39 && col.every(v => v >= 32 && v <= 39), 'GRADIENT: down through 8 colours: ' + col.join(' ')); }
    assert.strictEqual(px(40, 70), 4, 'GRADIENT: the box round the area kept');
    assert.strictEqual(hist(), h0 + MINE.length, 'a step each');
    lints('PAINT with every shape drawn');
    // undone, all of it: the frame clear again
    for (let k = 0; k < MINE.length; ++k) V.undo();
    assert(frame() && frame().every(v => v === 0), 'every stroke undone'); V.undo(); assert(!PT.clip(M.song, slot), 'and the picture: the slot empty again');
    defaults();
  };

  T['paint-shapes: the settings change what each tool makes, by paint.opt and on the TOOL panel; the lints hold with each tool and its settings shown'] = async () => {
    const slot = open(), h0 = hist(), u = PT.ui();
    C.exec('paint.panel', { key: 'TOOL' }); H.frames(1);
    for (const k of MINE) {
      C.exec('paint.tool', { key: k }); H.frames(1);
      const t = PT.toolOf(k);
      assert(t.tip.length <= 80 && t.name.length <= 10, k + ': its tip and name'); for (const q of t.opts || []) { assert(q.tip.length <= 80, k + ' ' + q.key + ': its tip'); assert(H.hit(q.list ? 'paint.o.' + q.key + '.0' : 'paint.o.' + q.key), k + ' ' + q.key + ' on the TOOL panel'); }
      lints(k + ' chosen, its settings shown');
    }
    // TV ROUND, by paint.opt: the oval dragged across by 60 is 50 tall, round on the TV
    use('OVAL', 2); C.exec('paint.opt', { key: 'tv', value: 1 }); assert.strictEqual(PT.optsOf('OVAL').tv, 1); assert.strictEqual(PT.optsOf('SOLIDOVAL').tv, 0, 'each tool its own');
    stroke(along(160, 100, 220, 100), 'TV ROUND');
    assert.deepStrictEqual([px(100, 100), px(220, 100), px(160, 50), px(160, 150), px(160, 49)], [2, 2, 2, 2, 0], 'TV ROUND: 120 by 100 pixels');
    // AIRBRUSH: SIZE 3 keeps the dots near, FLOW 1 sprays fewer
    use('AIRBRUSH', 3); C.exec('paint.opt', { key: 'size', value: 3 }); C.exec('paint.opt', { key: 'flow', value: 1 }); assert.deepStrictEqual(PT.optsOf('AIRBRUSH'), { size: 3, flow: 1 });
    stroke(along(20, 20, 80, 20, 20), 'AIRBRUSH, SIZE 3');
    { const f = frame(); let n = 0; for (let i = 0; i < f.length; ++i) if (f[i] === 3) { n++; assert(Math.abs(((i / PT.W) | 0) - 20) <= 3, 'within SIZE'); } assert(n >= 20 && n <= 61, 'FLOW 1: a dot a spray, ' + n); }
    // DITHER's LEVEL, on the TOOL panel's bar and by paint.opt: 4 of 16 the colour
    use('SOLIDBOX', 5); stroke(along(40, 40, 79, 79), 'a box'); use('DITHER', 6); C.exec('paint.bg', { value: 7 });
    C.exec('paint.opt', { key: 'level', value: 4 }); assert.strictEqual(PT.optsOf('DITHER').level, 4); stroke([[50, 50]], 'DITHER, LEVEL 4');
    { const f = frame(); let a = 0, b = 0; for (let y = 40; y < 80; ++y) for (let x = 40; x < 80; ++x) { if (f[y * PT.W + x] === 6) a++; if (f[y * PT.W + x] === 7) b++; } assert.deepStrictEqual([a, b], [400, 1200], 'a quarter the colour'); }
    // GRADIENT: RANGE, DIRECTION (on the panel) and DITHER
    C.exec('paint.bg', { value: 0 }); use('SOLIDBOX', 5); stroke(along(100, 40, 179, 79), 'another box');
    use('GRADIENT', 48); C.exec('paint.opt', { key: 'range', value: 4 }); C.exec('paint.opt', { key: 'dither', value: 0 }); H.frames(1);
    H.clickId('paint.o.dir.2'); assert.strictEqual(PT.optsOf('GRADIENT').dir, 2, 'RIGHT, chosen on the TOOL panel');
    stroke([[120, 60]], 'GRADIENT across');
    assert.deepStrictEqual([px(100, 60), px(119, 60), px(120, 60), px(179, 60), px(179, 40)], [48, 48, 49, 51, 51], 'RIGHT in 4 bands of 20 columns');
    lints('PAINT after the settings changed');
    for (let k = hist(); k > h0; --k) V.undo(); assert(frame().every(v => v === 0), 'undone'); V.undo(); assert(!PT.clip(M.song, slot));
    defaults(); assert.deepStrictEqual(PT.optsOf('GRADIENT'), { range: 8, dir: 0, dither: 1 }, 'the settings back to their defaults'); assert.strictEqual(u.tool, 'DRAW');
  };
  return T;
};
