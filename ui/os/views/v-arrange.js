// STELLATE 88 page: ARRANGE (song version 3: the song is a chain of scenes). The scene lane on top: the sections in
// order, each a scene for some bars; the first of a scene solid, its later ones ghosts (outlined: the same scene,
// linked). Drag a section to reorder, its right edge to stretch it; duplicate it as a ghost, unlink a ghost, delete.
// Beneath, each track's row is derived: the pattern it plays in each section. Click a cell to choose (the scene
// changes, so its ghosts follow); option-click makes a new scene for that section alone. The chord track, the
// playhead. Left and right on a wheel or a trackpad (or shift and the wheel) scroll the timeline, always; everything
// along it is drawn inside it, never over the names or past its edge.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops, E = window.S88Edits;
const clamp = K.clamp;
V.add({ key: 'arrange', name: 'ARRANGE', icon: 'pSong', tip: 'ARRANGE: the song as a chain of scenes; each track\'s patterns under them. PLAY plays this', draw });
const BW = [8, 16, 32];
const view = { gw: 600, total: 64 }; // the timeline's width and length, from the last frame (the scroll commands keep to them)
const maxScroll = () => Math.max(0, view.total - view.gw / BW[U.arrange.zoom]);
const scrollTo = b => { U.arrange.scroll = clamp(b, 0, maxScroll()); };
const rnd = (r, n) => Math.floor(r() * n);
const secArgs = (c, r) => c.s.sections.length ? { k: rnd(r, c.s.sections.length) } : null;
const hasSec = (c, a) => !!c.s.sections[a.k];
const sceneName = (s, k) => (E.sceneOf(s, k) || {}).name || '?';

C.defs('arrange', [
  { id: 'arrange.zoom', label: 'ZOOM', noIcon: 'its label is the zoom', short: (c, a) => a.d < 0 ? '−' : '+', tip: (c, a) => a.d < 0 ? 'Zoom out: more of the song' : 'Zoom in: the bars wider (or Cmd and the wheel, or a pinch)', when: (c, a) => U.arrange.zoom + a.d >= 0 && U.arrange.zoom + a.d < BW.length,
    gen: (c, r) => ({ d: r() < 0.5 ? -1 : 1 }), run: (c, a) => { U.arrange.zoom = clamp(U.arrange.zoom + a.d, 0, BW.length - 1); scrollTo(U.arrange.scroll); } },
  { id: 'arrange.follow', label: 'FOLLOW', icon: 'right', on: () => !!U.arrange.follow, tip: 'Follow the playhead: the view turns the page when the song plays past it (scrolling by hand still works)', gen: () => ({}), run: () => { U.arrange.follow = U.arrange.follow ? 0 : 1; } },
  { id: 'arrange.scroll', label: 'SCROLL THE SONG', icon: 'right', tip: 'Left and right on a wheel or a trackpad (or shift and the wheel) move along the song', gen: (c, r) => ({ by: (r() - 0.5) * 16 }), run: (c, a) => { scrollTo(a.to != null ? a.to : U.arrange.scroll + a.by); U.arrange.manualAt = K.now(); } },
  { id: 'section.select', label: 'A SECTION', icon: 'scene', when: hasSec, tip: (c, a) => { const g = E.isGhost(c.s, a.k); return sceneName(c.s, a.k) + (g ? ' (a ghost: the same scene again)' : '') + ': click to choose it, drag to move it, drag its right edge to stretch it, double-click to rename the scene'; }, gen: secArgs, run: (c, a) => { U.arrange.at = a.k; } },
  { id: 'section.add', label: 'ADD A SECTION', short: 'SECTION', icon: 'plus', tip: 'A new scene from what the tracks play now, as a section after the chosen one', when: c => c.s.scenes.length < 64 && c.s.sections.length < 512, gen: () => ({}),
    run: c => { const cap = E.captureScene(c.s, { color: 't' + (c.s.scenes.length % 8) }), id = cap[0].items[0].id, at = Math.min(c.s.sections.length, (U.arrange.at | 0) + 1); U.arrange.at = at; return cap.concat(E.addSection(c.s, at, id, 4)); } },
  { id: 'section.ghost', label: 'DUPLICATE AS A GHOST', short: '', icon: 'dup', when: (c, a) => hasSec(c, a) && c.s.sections.length < 512, tip: 'Play the chosen section\'s scene again, right after it: a ghost (edit the scene and both change)', gen: secArgs, run: (c, a) => { U.arrange.at = a.k + 1; return E.ghostSection(c.s, a.k); } },
  { id: 'section.unlink', label: 'UNLINK', short: 'UNLINK', icon: 'link', when: (c, a) => hasSec(c, a) && E.isGhost(c.s, a.k), tip: 'Make this ghost its own scene (a copy, no longer linked)', gen: secArgs, run: (c, a) => E.unlinkSection(c.s, a.k) },
  { id: 'section.remove', label: 'REMOVE THE SECTION', icon: 'trash', when: hasSec, tip: 'Take the section out of the song (its scene stays; undo brings it back)', gen: secArgs, run: (c, a) => E.removeSection(c.s, a.k) },
  { id: 'section.move', label: 'MOVE A SECTION', icon: 'hand', when: (c, a) => hasSec(c, a) && a.to >= 0 && a.to < c.s.sections.length && a.to !== a.k, tip: 'Drag a section along the song', gen: (c, r) => c.s.sections.length > 1 ? { k: rnd(r, c.s.sections.length), to: rnd(r, c.s.sections.length) } : null, run: (c, a) => { U.arrange.at = a.to; return E.moveSection(c.s, a.k, a.to); } },
  { id: 'section.bars', label: 'STRETCH A SECTION', icon: 'right', when: (c, a) => hasSec(c, a) && a.bars >= 1, tip: 'Drag a section\'s right edge: how many bars it plays', gen: (c, r) => { const x = secArgs(c, r); return x ? Object.assign(x, { bars: 1 + rnd(r, 16) }) : null; }, run: (c, a) => E.sectionBars(c.s, a.k, clamp(Math.round(a.bars), 1, 256)) },
  { id: 'section.launch', label: 'PLAY FROM HERE', icon: 'play', when: hasSec, tip: 'Launch the section\'s scene: stopped, it is the scene you are on; playing, it plays from the next bar', gen: secArgs, run: (c, a) => { V.transport({ type: 'LAUNCH_SCENE', i: E.sceneIndex(c.s, c.s.sections[a.k].scene) }); } },
  { id: 'cell.set', label: 'A TRACK IN A SECTION', icon: 'pPattern', when: (c, a) => hasSec(c, a) && !!c.s.tracks[a.t] && (a.p === -1 || !!c.s.tracks[a.t].patterns[a.p]),
    tip: (c, a) => (a.p === -1 ? 'Rest' : 'Play ' + ((c.s.tracks[a.t] || {}).patterns || [])[a.p].name) + (a.alone ? ' here alone (a new scene for this section)' : ' in ' + sceneName(c.s, a.k) + ' (its ghosts too)'),
    gen: (c, r) => { const x = secArgs(c, r); if (!x) return null; const t = rnd(r, c.s.tracks.length); return Object.assign(x, { t, p: rnd(r, c.s.tracks[t].patterns.length + 1) - 1, alone: r() < 0.3 }); },
    run: (c, a) => E.setCell(c.s, a.k, a.t, a.p, !!a.alone) },
  { id: 'menu.cell', label: 'CHOOSE THE PATTERN', icon: 'pPattern', tip: 'The pattern this track plays in this section (option: a new scene for it alone)', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'song.prog', label: 'CHORD TRACK', noIcon: 'text', tip: "The song's chord track: Roman numerals in the key (i VI III VII) or chord names (Dm7 Bb C)", value: { path: () => ['prog', 'text'] }, gen: (c, r) => ({ value: ['i VI III VII', 'Dm7 Bb C Am', 'I IV V I', 'ii V I'][rnd(r, 4)] }) },
  { id: 'song.progBars', label: 'BARS A CHORD', short: 'x', noIcon: 'a number', tip: 'Bars per chord', value: { path: () => ['prog', 'bars'], min: 1, max: 8 }, gen: (c, r) => ({ value: 1 + rnd(r, 8) }) },
]);

function draw(r) {
  const s = M.song;
  const c = V.header(r, 'ARRANGE', 'pSong');
  const hy = r.y + 4, at = U.arrange.at = clamp(U.arrange.at | 0, 0, Math.max(0, s.sections.length - 1)), A = { k: at };
  K.button('song.add', r.x + 150, hy, 86, 18, { cmd: 'section.add', face: 'plus' });
  K.button('song.ghost', r.x + 240, hy, 26, 18, { cmd: 'section.ghost', args: A, label: '' });
  K.button('song.unlink', r.x + 270, hy, 74, 18, { cmd: 'section.unlink', args: A });
  K.button('song.del', r.x + 348, hy, 26, 18, { cmd: 'section.remove', args: A, label: '' });
  K.button('song.zoomout', r.x + 382, hy, 22, 18, { cmd: 'arrange.zoom', args: { d: -1 } });
  K.button('song.zoomin', r.x + 406, hy, 22, 18, { cmd: 'arrange.zoom', args: { d: 1 } });
  K.button('song.follow', r.x + 434, hy, 26, 18, { cmd: 'arrange.follow', label: '' });
  K.label('song.len', r.x + 466, hy + 9, 130, s.sections.length + ' SECTIONS · ' + E.songBars(s) + ' BARS', 'g11', 'small');
  K.label('song.chl', r.x + r.w - 238, hy + 9, 50, 'CHORDS', 'g11', 'small');
  K.textField('song.prog', r.x + r.w - 192, hy, 126, 18, Object.assign(C.bind('song.prog'), { max: 400, upper: false, elide: true }));
  K.field('song.progb', r.x + r.w - 62, hy, 56, 18, C.bind('song.progBars', {}, { lw: 12, lc: 'g11' }));
  // ---- the timeline: its viewport is gx..gx+gw; everything along it is clipped to that
  const labW = 118, gx = c.x + labW, gw = c.w - labW - 6, bw = BW[U.arrange.zoom], visBars = gw / bw;
  const total = Math.max(E.songBars(s) + 8, Math.ceil(visBars));
  view.gw = gw; view.total = total;
  const T = M.transport || {}, songPlaying = V.playing() && T.mode === 'SONG', pb = (T.posSteps || 0) / 16;
  if (songPlaying && U.arrange.follow && K.now() - (U.arrange.manualAt || -1e9) > 2000 && (pb < U.arrange.scroll || pb > U.arrange.scroll + visBars - 1)) scrollTo(Math.floor(pb) - 1);
  U.arrange.scroll = clamp(U.arrange.scroll, 0, Math.max(0, total - visBars));
  const b0 = U.arrange.scroll, bx = b => gx + (b - b0) * bw, first = Math.floor(b0), last = Math.ceil(b0 + visBars);
  const hwheel = px => C.exec('arrange.scroll', { by: px / bw });
  const vwheel = (d, sh) => C.exec('arrange.scroll', { by: -d * 2 });
  const zwheel = e => K.mouse.meta;
  let y = c.y;
  // the ruler
  G.fill(c.x + 6, y, c.w - 12, 16, 'g12'); G.frame(c.x + 6, y, c.w - 12, 16, 'g6');
  K.label('song.rl', c.x + 12, y + 8, labW - 10, 'BAR', 'g4', 'small');
  G.clip(gx, y, gw, 16);
  for (let b = first; b <= last; ++b) { const xx = bx(b); if (b % 4 === 0) { G.fill(xx, y + 1, 1, 14, 'g5'); if (bw * 4 >= 24) K.elide('song.bar' + b, xx + 3, y + 7, bw * 4 - 4, String(b + 1), 'ink', 'small'); } else G.fill(xx, y + 11, 1, 4, 'g8'); }
  G.unclip();
  K.region(gx, y, gw, 16, { id: 'song.ruler', cmd: 'arrange.scroll', tip: 'The bars. Left and right scroll the song', wheel: vwheel, hwheel });
  y += 18;
  // ---- the scene lane: the sections
  const sy = y, sh = 30, starts = []; { let b = 0; s.sections.forEach((x, k) => { starts.push(b); b += x.bars * (x.repeat || 1); }); }
  G.fill(c.x + 6, sy, c.w - 12, sh, 'g3');
  G.icon('scene', c.x + 10, sy + 9, 'amber', 'amber'); K.label('song.scl', c.x + 26, sy + 15, labW - 24, 'SCENES', 'white', 'small');
  G.clip(gx, sy, gw, sh);
  s.sections.forEach((x, k) => {
    const sc = E.sceneOf(s, k) || {}, xx = bx(starts[k]) + 1, ww = x.bars * (x.repeat || 1) * bw - 2, ghost = E.isGhost(s, k), sel = k === at, col = sc.color && G.C[sc.color] ? sc.color : 'select';
    if (xx + ww < gx || xx > gx + gw) return;
    if (ghost) { G.fill(xx, sy + 2, ww, sh - 4, 'g2'); G.frame(xx, sy + 2, ww, sh - 4, col); G.frame(xx + 1, sy + 3, ww - 2, sh - 6, col); }
    else { G.fill(xx, sy + 2, ww, sh - 4, col); G.fill(xx, sy + 2, ww, 1, 'white'); G.frame(xx, sy + 2, ww, sh - 4, 'black'); }
    if (sel) G.frame(xx - 1, sy + 1, ww + 2, sh - 2, 'white');
    G.fill(xx + ww - 3, sy + 8, 2, sh - 16, ghost ? col : 'black'); // the stretch handle
    const vx = Math.max(xx, gx), vw = Math.min(xx + ww, gx + gw) - vx;
    if (vw > 14) K.elide('song.sn' + k, vx + 4, sy + 15, vw - 10, (ghost ? '◦ ' : '') + sc.name, ghost ? 'white' : 'ink', 'small');
  });
  G.unclip();
  const secAt = mx => { const b = (mx - gx) / bw + b0; for (let k = 0; k < s.sections.length; ++k) if (b >= starts[k] && b < starts[k] + s.sections[k].bars * (s.sections[k].repeat || 1)) return k; return -1; };
  K.region(gx, sy, gw, sh, { id: 'song.scenes', cursor: 'hand', cmds: ['section.select', 'section.move', 'section.bars', 'section.launch', 'scene.rename', 'arrange.scroll'],
    tip: 'The scene lane: click a section to choose it, drag it to move it, drag its right edge to stretch it, double-click to rename its scene. Left and right scroll the song',
    down: mx => { const k = secAt(mx), d = K.drag; if (k < 0) return; C.exec('section.select', { k }); d.sec = k; const end = bx(starts[k] + s.sections[k].bars); d.mode = mx > end - 6 ? 'stretch' : 'move'; d.bars0 = s.sections[k].bars; d.h.cursorDrag = d.mode === 'stretch' ? 'ew' : 'hand'; },
    move: mx => { const d = K.drag; if (d.sec == null || !d.moved) return; const merge = { merge: 'drag:' + d.t0 };
      if (d.mode === 'stretch') C.exec('section.bars', { k: d.sec, bars: d.bars0 + Math.round((mx - d.x0) / bw) }, merge);
      else { const k = secAt(mx); if (k >= 0 && k !== d.sec) { C.exec('section.move', { k: d.sec, to: k }, merge); d.sec = k; } } },
    dbl: mx => { const k = secAt(mx); if (k >= 0) C.exec('scene.rename', { i: E.sceneIndex(s, s.sections[k].scene) }); },
    wheel: vwheel, hwheel });
  y += sh + 2;
  // the chord track
  const ch = V.chords(), cy = y;
  G.fill(c.x + 6, cy, c.w - 12, 20, 'well2');
  G.icon('chord', c.x + 10, cy + 4, 'amber', 'amber'); K.label('song.chordl', c.x + 26, cy + 10, labW - 24, 'CHORD TRACK', 'wellText', 'small');
  if (ch.length) {
    const per = ch.length * ch[0].len, cells = [];
    for (let b = Math.floor(b0 / per) * per; b < b0 + visBars; b += per) for (const k of ch) { const bb = b + k.bar; if (bb + k.len < b0 || bb > b0 + visBars) continue; const lc = cells[cells.length - 1]; if (lc && lc.text === k.text && lc.bar + lc.len === bb) lc.len += k.len; else cells.push({ bar: bb, len: k.len, text: k.text }); }
    let lastEnd = -1e9;
    G.clip(gx, cy, gw, 20);
    cells.forEach((k, j) => {
      const xx = Math.max(gx, bx(k.bar)), ww = Math.min(bx(k.bar + k.len), gx + gw) - xx; if (ww <= 1) return;
      G.fill(xx + 1, cy + 2, ww - 2, 16, j % 2 ? 'wellLine2' : 'wellBar'); G.fill(xx, cy + 2, 1, 16, 'amber');
      const f = G.tw(k.text, 'ui') <= ww - 6 ? 'ui' : 'small', tw = G.tw(k.text, f);
      if (xx + 3 >= lastEnd && xx + 3 + tw <= gx + gw) { G.text(xx + 3, cy + 10, k.text, 'wellHi', f); lastEnd = xx + 3 + tw + 5; }
    });
    G.unclip();
  }
  K.region(c.x + 6, cy, c.w - 12, 20, { id: 'song.chords', cmd: 'song.prog', tip: 'The chord track: PROGRESSION, THEME and FOLLOW mangles read it. Click to type it', click: () => K.startEdit('song.prog', C.bind('song.prog', {}, { max: 40, upper: false })), hwheel, wheel: vwheel });
  y += 24;
  // ---- the tracks: names on the left (never under a cell), the cells derived from the sections' scenes
  const n = s.tracks.length, rowH = Math.max(16, Math.min(40, Math.floor((c.y + c.h - y - 4) / n)));
  G.well(gx, y, gw, rowH * n, 'well');
  G.clip(gx, y, gw, rowH * n);
  for (let b = first; b <= last; ++b) G.fill(bx(b), y, 1, rowH * n, b % 4 === 0 ? 'wellLine2' : 'wellLine');
  s.tracks.forEach((t, ti) => {
    const ty = y + ti * rowH, col = G.TRACK[ti % 8];
    G.fill(gx, ty + rowH - 1, gw, 1, 'wellLine');
    s.sections.forEach((x, k) => {
      const sc = E.sceneOf(s, k); if (!sc) return;
      const pi = sc.pats[ti], xx = bx(starts[k]) + 1, ww = x.bars * (x.repeat || 1) * bw - 2;
      if (xx + ww < gx || xx > gx + gw || pi == null || pi < 0) return;
      const p = t.patterns[pi]; if (!p) return;
      const ghost = E.isGhost(s, k);
      G.fill(xx, ty + 2, ww, rowH - 5, ghost ? col + 'd' : col); G.fill(xx, ty + 2, ww, 1, col + 'l'); G.frame(xx, ty + 2, ww, rowH - 5, 'black');
      if (p.notes.length && rowH >= 22) {
        const lo = Math.min(...p.notes.map(q => q.n)), hi = Math.max(...p.notes.map(q => q.n)), span = Math.max(1, hi - lo), steps = x.bars * 16;
        for (let s0 = 0; s0 < steps; s0 += p.len) for (const q of p.notes) { if (s0 + q.s >= steps) continue; G.fill(xx + (s0 + q.s) / steps * ww, ty + rowH - 6 - (q.n - lo) / span * (rowH - 16), Math.max(1, Math.min(q.l, steps - s0 - q.s) / steps * ww), 2, col + (ghost ? '' : 'd')); }
      }
      const vx = Math.max(xx, gx), vw = Math.min(xx + ww, gx + gw) - vx;
      if (vw > 16 && rowH >= 16) K.elide('song.cl' + ti + '.' + k, vx + 3, ty + 8, vw - 6, p.name, ghost ? 'white' : 'ink', 'small');
    });
  });
  if (songPlaying) { const px = bx(pb); if (px >= gx && px <= gx + gw) G.fill(px, y, 2, rowH * n, 'play'); }
  G.unclip();
  if (songPlaying) { const px = bx(pb); if (px >= gx && px <= gx + gw) { G.fill(px, sy, 2, sh, 'play'); G.fill(px - 3, sy, 8, 4, 'play'); } }
  s.tracks.forEach((t, ti) => {
    const ty = y + ti * rowH, col = G.TRACK[ti % 8], sel = ti === U.track;
    G.fill(c.x + 6, ty, labW - 8, rowH - 1, sel ? 'g13' : 'g11'); G.fill(c.x + 6, ty, 5, rowH - 1, col);
    K.elide('song.tn' + ti, c.x + 16, ty + rowH / 2, labW - 26, t.name, t.mute ? 'g6' : 'ink');
    K.region(c.x + 6, ty, labW - 8, rowH - 1, { id: 'song.trk' + ti, cursor: 'finger', cmd: 'track.select', tip: 'Select ' + t.name, click: () => C.exec('track.select', { t: ti }) });
  });
  // a click on a cell: the patterns of that track, to play in that section (option: for this section alone)
  K.region(gx, y, gw, rowH * n, { id: 'song.grid', cursor: 'finger', cmds: ['menu.cell', 'cell.set', 'arrange.scroll'],
    tip: 'Click where a track meets a section to choose its pattern there (the scene changes, so its ghosts do too); option-click for this section alone. Left and right scroll the song',
    click: (mx, my) => {
      const k = secAt(mx), ti = clamp(Math.floor((my - y) / rowH), 0, n - 1); if (k < 0) return;
      const tr = s.tracks[ti], alone = K.mouse.alt, items = [{ cmd: 'cell.set', args: { k, t: ti, p: -1, alone }, label: 'REST', icon: 'del' }].concat(tr.patterns.map((q, p) => ({ cmd: 'cell.set', args: { k, t: ti, p, alone }, label: q.name, icon: 'pPattern' })));
      C.exec('section.select', { k }); V.selectTrack(ti);
      C.exec('menu.cell', { open: () => K.openMenu('song.cellmenu', mx, my + 4, 140, items.map(it => Object.assign(C.itemOpts(it.cmd, it.args), it)), -1, i => C.exec(items[i].cmd, items[i].args), 1, 'cell.set') });
    },
    wheel: (d, sh) => { if (K.mouse.meta) return C.exec('arrange.zoom', { d }); vwheel(d, sh); }, hwheel });
  void zwheel;
}
})();
