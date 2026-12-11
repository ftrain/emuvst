// The scroll lint: one scroll bar on the machine (K.scrollbar, ui/os/toolkit/kit.js). On every page and view, in both modes,
// each control a wheel or a trackpad can reach is turned (down, up, right, left); a turn that moves where something is
// scrolled to (St.scrollState, ui/os/core/state.js) found a region that scrolls, and then
//   1. it has a bar: one of this frame's bars (K.bars) scrolls the rect it is in, or it is the bar; else the view says
//      why it has none (K.SCROLL_EXEMPT: a canvas a person pans directly, whose ruler shows where it is);
//   2. nothing but the bar shows where it is: of what the views draw outside their content (outside a clip of their
//      own, which the content scrolls in), nothing moves when it scrolls, but inside the rect the bar scrolls (a
//      thumb, a little bar, a page frame drawn by a view is found here; the kit's bar draws with K.inBar set).
// The pattern of the pixel and overflow lints (tests/ui/tests.js): the drawing traced through gfx, every page drawn.
'use strict';
module.exports = (H, assert) => {
  const { M, K, V, U } = H, G = H.G, C = window.S88C, St = window.S88State, LO = V.lo;
  const T = {};
  const trackOfMode = mode => M.song.tracks.findIndex(t => (t.mode === 2 ? 1 : t.mode) === mode);
  const inside = (r, x, y) => r && x >= r.x - 0.5 && x <= r.x + r.w + 0.5 && y >= r.y - 0.5 && y <= r.y + r.h + 0.5;
  const exempt = id => Object.entries(K.SCROLL_EXEMPT).find(([re]) => new RegExp(re).test(id));
  // the rects the views draw outside their own clips (the page's clip is the frame's, not a view's), not the bar's
  function traced(f) {
    const fill0 = G.fill, dither0 = G.dither, clip0 = G.clip, unclip0 = G.unclip, out = [], stack = [];
    const page = () => U.lo.on ? LO.R : V.pageRect(), own = r => { const p = page(); return !(Math.abs(r[0] - p.x) < 1 && Math.abs(r[1] - p.y) < 1 && Math.abs(r[2] - p.w) < 1 && Math.abs(r[3] - p.h) < 1); };
    const note = (x, y, w, h, c) => { if (!K.inBar && !stack.some(own) && w > 0 && h > 0) out.push([Math.round(x), Math.round(y), Math.round(w), Math.round(h), String(c)]); };
    G.fill = (x, y, w, h, c) => { note(x, y, w, h, c); return fill0(x, y, w, h, c); };
    G.dither = (x, y, w, h, a, b) => { note(x, y, w, h, a + '/' + b); return dither0(x, y, w, h, a, b); };
    G.clip = (x, y, w, h) => { stack.push([x, y, w, h]); return clip0(x, y, w, h); };
    G.unclip = () => { stack.pop(); return unclip0(); };
    try { f(); } finally { G.fill = fill0; G.dither = dither0; G.clip = clip0; G.unclip = unclip0; }
    return out;
  }
  const frame = () => traced(() => H.frames(1));
  const where = () => U.lo.on ? 'LO ' + U.lo.tab + (U.lo.card ? '/' + U.lo.card : '') + ' ' + (LO.viewOf ? LO.viewOf(U.lo.tab === 'more' ? U.lo.card : U.lo.tab) || '' : '') : U.page + (U.page === 'arrange' && U.arrange.view ? '/perform' : '');
  // what a wheel or a trackpad reaches here: one of each kind of control (a list's rows are one), not a value's own
  const reachable = () => {
    const seen = new Set(), out = [];
    for (const h of K.hits) {
      if (h.layer || h.sbar || !(h.wheel || h.hwheel) || h.w < 2 || h.h < 2) continue;
      if (h.kind === 'slider' || h.kind === 'field' || h.kind === 'pick' || h.kind === 'perf' || h.dest || (h.set && h.min != null)) continue; // (a value's wheel turns the value)
      const fam = h.id.replace(/\d+/g, '#'); if (seen.has(fam)) continue; seen.add(fam);
      out.push({ id: h.id, x: h.x + h.w / 2, y: h.y + h.h / 2, w: h.w, h: h.h });
    }
    return out;
  };
  const found = new Set(); // (SCROLL_DUMP=1: what was found to scroll, printed)
  const TURNS = [[0, 40], [0, -40], [900, 0], [-900, 0]]; // (a long swipe of a trackpad: past a page of frames)
  // every region reachable here, turned: what scrolls has a bar, and nothing else shows where it is
  function lintHere(bad) { // (no tooltip: one left from an earlier test follows what scrolls under the pointer)
    const th = K.tipHide; K.tipHide = true; try { lintHere1(bad); } finally { K.tipHide = th; }
  }
  function lintHere1(bad) {
    frame();
    for (const r of reachable()) {
      for (const [dx, dy] of TURNS) {
        const still = frame(), before = frame(), s0 = JSON.stringify(St.scrollState()), song0 = JSON.stringify(M.song); // (two frames: what moves on its own is not the scroll's)
        K.wheel(r.x, r.y, dx, dy, {});
        const after = frame(), s1 = JSON.stringify(St.scrollState());
        if (JSON.stringify(M.song) !== song0 && Doc().canUndo()) { V.undo(); H.frames(1); } // (a wheel that edited: back)
        if (s0 === s1) continue;
        if (process.env.SCROLL_DUMP) found.add(where() + ' ' + r.id);
        const ex = exempt(r.id);
        if (ex) break;
        const bar = K.bars.find(b => inside(b.area, r.x, r.y) || inside(b, r.x, r.y));
        if (!bar) { bad.add(where() + ': ' + r.id + ' scrolls with no scroll bar'); break; }
        // what moved outside the content, but the bar's and what the bar scrolls
        const P = U.lo.on ? LO.R : V.pageRect(), key = q => q.join(','), count = list => { const m = new Map(); for (const q of list) { const cx = q[0] + q[2] / 2, cy = q[1] + q[3] / 2; if (inside(P, cx, cy) && !K.bars.some(b => inside(b.area, cx, cy) || inside(b, cx, cy))) m.set(key(q), (m.get(key(q)) || 0) + 1); } return m; };
        const z = count(still), a = count(before), b = count(after), moved = [], noise = new Set([...z.keys(), ...a.keys()].filter(k => z.get(k) !== a.get(k)));
        for (const [k, n] of b) if ((a.get(k) || 0) !== n && !noise.has(k)) moved.push(k);
        for (const [k] of a) if (!b.has(k) && !noise.has(k)) moved.push(k);
        if (moved.length) bad.add(where() + ': ' + r.id + ' scrolls and something besides the bar moves with it (a position drawn by hand?): ' + moved.slice(0, 3).join(' | '));
        break;
      }
    }
  }
  const Doc = () => window.S88Doc;
  const hires = (bad) => {
    const states = [() => V.selectTrack(trackOfMode(0)), () => V.selectTrack(trackOfMode(3)), () => { V.selectTrack(trackOfMode(1)); U.roll.view = 1; }];
    for (const st of states) for (const p of V.pages) { st(); H.page(p.key); lintHere(bad); }
    // and where more things scroll: NOTES zoomed in, PERFORM's ALL, TABLE's frames, FILES' tabs, an open menu's
    for (const st of states) { st(); U.roll.zx = 2; H.page('notes'); lintHere(bad); U.roll.zx = 0; }
    U.arrange.view = 1; U.perform.set = 3; V.go('arrange'); H.frames(2); lintHere(bad); U.perform.set = 0; U.arrange.view = 0;
    const tt = M.song.tracks.findIndex((t, i) => V.tableOpOf(i) >= 0); if (tt >= 0) { V.selectTrack(tt); C.exec('op.toTable', { k: V.tableOpOf(tt) }); H.frames(2); lintHere(bad); }
    for (let t = 0; t < 4; ++t) { H.page('files'); U.files.tab = t; H.frames(1); lintHere(bad); } U.files.tab = 0;
  };
  const lores = (bad) => {
    U.lo.on = 1; H.frames(1);
    try {
      for (const m of [0, 3, 1]) { V.selectTrack(Math.max(0, trackOfMode(m))); for (const p of LO.pages) {
        if (p.tab === 'more') C.exec('lo.card', { card: p.key }); else { U.lo.card = ''; C.exec('lo.tab', { tab: p.key }); }
        for (const v of (LO.viewsOk ? LO.viewsOk(p) : []).concat([{ key: null }])) { if (v.key) U.lo.view[p.key] = v.key; H.frames(1); lintHere(bad); } } }
      // a sheet (a full-screen list)
      C.exec('lo.sheet', { kind: 'tracks' }); H.frames(1); lintHere(bad); C.exec('lo.sheetClose'); H.frames(1);
    } finally { U.lo.on = 0; U.lo.card = ''; U.lo.view = {}; V.go('notes'); H.frames(1); }
  };
  // (the machine held still: no lights, no table position going by)
  const still = f => { const p0 = H.statusPatch; H.statusPatch = { activity: Array.from({ length: 8 }, () => Array(8).fill(0)), tablePos: Array.from({ length: 8 }, () => [10, 50, 90]) }; try { f(); } finally { H.statusPatch = p0; } };
  T['scroll lint: what scrolls has the one scroll bar (K.scrollbar), and no view draws a position of its own'] = async () => {
    const bad = new Set();
    still(() => { hires(bad); lores(bad); });
    if (process.env.SCROLL_DUMP) console.log([...found].join('\n'));
    assert.deepStrictEqual([...bad], [], 'the scroll lint:\n' + [...bad].join('\n'));
  };
  // the lint sees each fault: a bar a view draws by hand, and a region that scrolls with none
  T['scroll lint: it sees a position drawn by hand, and a list with no bar'] = async () => {
    const sb0 = K.scrollbar;
    // a scroll bar of a view's own (as LO-RES's lists had: a thin thumb at the right edge, a picture), and none of the kit's
    K.scrollbar = (id, x, y, w, h, o) => { const up = h >= w, L = up ? h : w, th = Math.max(4, L * o.view / Math.max(1, o.total)), p = (L - th) * (o.pos / Math.max(1, o.total - o.view)); G.fill(up ? x + w - 3 : x + p, up ? y + p : y + h - 3, up ? 3 : th, up ? th : 3, 'g4'); return { wheel() {}, hwheel() {}, by() {}, to() {} }; };
    const bad = new Set();
    const sm0 = Object.assign({}, U.sample); Object.assign(U.sample, { cat: null, q: '' }); // (the library whole, as it starts: a test before may leave a short category up)
    try { H.page('sample'); lintHere(bad); } finally { K.scrollbar = sb0; Object.assign(U.sample, sm0); H.frames(1); }
    const all = [...bad].join('\n');
    assert(/sm\.(list|cats).* scrolls with no scroll bar/.test(all), 'a list with no bar is found: ' + all + ' (page ' + U.page + ', mode ' + G.mode + ', lores ' + (U.lo && U.lo.on) + ', reachable ' + reachable().map(r => r.id).join(' ') + ', sample ' + JSON.stringify(U.sample) + ')');
    // and a bar of the kit's with a thumb of a view's own beside it
    const list0 = K.list; let fakeBar = null;
    K.list = (id, x, y, w, h, o) => { const sc = list0(id, x, y, w, h, o); fakeBar = [x - 8, y + 2 + sc.v * 2]; G.fill(fakeBar[0], fakeBar[1], 4, 10, 'g4'); return sc; };
    const bad2 = new Set();
    try { H.page('sample'); lintHere(bad2); } finally { K.list = list0; H.frames(1); }
    assert([...bad2].some(s => /besides the bar moves/.test(s)), 'a position drawn by hand is found: ' + [...bad2].join('\n'));
  };
  return T;
};
