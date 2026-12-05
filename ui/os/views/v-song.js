// STELLATE 88 page: SONG. The arranger: the chord track, a row a track with its clips, the loop,
// the playhead. Click empty space to place the selected track's pattern; click a clip to remove
// it; drag a clip to move it.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U;
const clamp = K.clamp;
V.add({ key: 'song', name: 'SONG', icon: 'pSong', tip: 'Arrange patterns into a song, with the chord track', draw });
const stepsOf = t => { const DS = (M._internal && M._internal.DIV_STEPS) || [2, 1, 0.5, 4 / 3, 2 / 3]; return DS[t.div] || 1; };
const barsOf = (t, p) => Math.max(1, Math.ceil(p.len * stepsOf(t) / 16));

function draw(r) {
  const s = M.song, tr = V.tr();
  const c = V.header(r, 'SONG', 'pSong');
  // ---- the header: zoom, tools, loop
  const hy = r.y + 4;
  K.seg('song.tool', r.x + 120, hy, 150, 18, { opts: [{ label: 'DRAW', icon: 'pencil', tip: 'Click empty space to place a pattern; click a clip to remove it' }, { label: 'SELECT', icon: 'hand', tip: 'Drag clips to move them; click a clip to pick its pattern' }], get: () => U.song.tool, set: v => { U.song.tool = v; } });
  K.seg('song.zoom', r.x + 278, hy, 120, 18, { opts: [{ label: '1x', tip: 'Zoom out' }, { label: '2x', tip: 'Zoom in' }, { label: '4x', tip: 'Zoom in more' }], get: () => U.song.zoom, set: v => { U.song.zoom = v; } });
  K.field('song.l0', r.x + 410, hy, 100, 18, { label: 'LOOP', lc: 'g11', get: () => s.loop[0] + 1, set: v => { s.loop[0] = Math.min(v - 1, s.loop[1] - 1); }, min: 1, max: 256, def: 1, tip: 'Where the song starts and loops from (bar)' });
  K.field('song.l1', r.x + 516, hy, 74, 18, { label: 'TO', lc: 'g11', get: () => s.loop[1], set: v => { s.loop[1] = Math.max(v, s.loop[0] + 1); }, min: 1, max: 256, def: 16, tip: 'Where the song loops back (bar)' });
  K.button('song.fit', r.x + 596, hy, 54, 18, { label: 'FIT', icon: 'loop', tip: 'Loop the whole arrangement', click: () => { const end = Math.max(1, ...s.clips.map(cl => cl.bar + cl.len)); s.loop = [0, end]; } });
  K.button('song.clear', r.x + r.w - 96, hy, 90, 18, { icon: 'init', label: 'CLEAR', tip: 'Init the arrangement: remove every clip (undo brings them back)', click: () => K.confirm('CLEAR THE ARRANGEMENT', 'Remove every clip from the song? Undo brings them back.', 'CLEAR', () => { s.clips = []; }) });
  // ---- the pattern bank of the selected track: what DRAW places
  let y = c.y, x = c.x + 6;
  K.label('song.bankl', x, y + 9, 116, 'PLACE ' + tr.name, 'g3', 'small');
  x += 120;
  tr.patterns.forEach((q, i) => {
    const w = Math.max(34, G.tw(q.name) + 16); if (x + w > c.x + c.w - 240) return;
    K.button('song.bank' + i, x, y, w, 18, { label: q.name, on: tr.cur === i, col: G.TRACK[U.track % 8], ink: 'ink', tip: `Draw with ${q.name} (${barsOf(tr, q)} bars)`, click: () => { tr.cur = i; } });
    x += w + 3;
  });
  // the chord track's text
  K.label('song.chl', c.x + c.w - 232, y + 9, 50, 'CHORDS', 'g3', 'small');
  K.textField('song.prog', c.x + c.w - 186, y, 120, 18, { get: () => s.prog.text, set: v => { s.prog.text = v; }, max: 40, upper: false, tip: "The song's chord track: Roman numerals in the key (i VI III VII) or chord names (Dm7 Bb C)" });
  K.field('song.progb', c.x + c.w - 62, y, 56, 18, { label: 'x', lw: 12, get: () => s.prog.bars, set: v => { s.prog.bars = v; }, min: 1, max: 8, def: 2, tip: 'Bars per chord' });
  y += 24;
  // ---- the grid
  const labW = 118, gx = c.x + labW, gw = c.w - labW - 6;
  const bw = [10, 20, 40][U.song.zoom], visBars = Math.floor(gw / bw);
  const total = Math.max(s.loop[1] + 8, ...s.clips.map(cl => cl.bar + cl.len + 4));
  U.song.scroll = clamp(U.song.scroll, 0, Math.max(0, total - visBars));
  const b0 = U.song.scroll, bx = b => gx + (b - b0) * bw;
  // the ruler, with the loop
  const ry = y;
  G.fill(c.x + 6, ry, c.w - 12, 18, 'g12'); G.frame(c.x + 6, ry, c.w - 12, 18, 'g6');
  G.fill(bx(s.loop[0]), ry + 12, (s.loop[1] - s.loop[0]) * bw, 5, 'amber');
  for (let b = b0; b <= b0 + visBars; ++b) { const xx = bx(b); if (b % 4 === 0) { G.fill(xx, ry + 1, 1, 16, 'g5'); if (bw * 4 >= 24) K.label('song.bar' + b, xx + 3, ry + 7, bw * 4 - 4, String(b + 1), 'ink', 'small'); } else G.fill(xx, ry + 12, 1, 5, 'g8'); }
  K.region(gx, ry, gw, 18, { id: 'song.ruler', cursor: 'ew', tip: 'The loop: drag across the ruler to set it. Scroll to move along the song',
    down: mx => { K.drag.b = clamp(Math.round((mx - gx) / bw) + b0, 0, 999); }, move: mx => { const b = clamp(Math.round((mx - gx) / bw) + b0, 0, 999); s.loop = [Math.min(K.drag.b, b), Math.max(K.drag.b + (b === K.drag.b ? 1 : 0), b)]; },
    wheel: d => { U.song.scroll = clamp(U.song.scroll - d * 2, 0, Math.max(0, total - visBars)); } });
  K.label('song.rl', c.x + 12, ry + 9, labW - 10, 'BAR', 'g4', 'small');
  y += 20;
  // the chord track
  const ch = V.chords(), cy = y;
  G.fill(c.x + 6, cy, c.w - 12, 24, 'well2');
  G.icon('chord', c.x + 10, cy + 6, 'amber', 'amber'); K.label('song.chordl', c.x + 26, cy + 12, labW - 24, 'CHORD TRACK', 'wellText', 'small');
  if (ch.length) {
    // every chord in view, repeats merged into one block; a tick where each starts; a name where it fits, never cut
    const per = ch.length * ch[0].len, cells = [];
    for (let b = Math.floor(b0 / per) * per; b < b0 + visBars; b += per) for (const k of ch) { const bb = b + k.bar; if (bb + k.len < b0 || bb > b0 + visBars) continue; const last = cells[cells.length - 1]; if (last && last.text === k.text && last.bar + last.len === bb) last.len += k.len; else cells.push({ bar: bb, len: k.len, text: k.text }); }
    let lastEnd = -1e9;
    cells.forEach((k, j) => {
      const xx = Math.max(gx, bx(k.bar)), ww = Math.min(bx(k.bar + k.len), gx + gw) - xx; if (ww <= 1) return;
      G.fill(xx + 1, cy + 3, ww - 2, 18, j % 2 ? 'wellLine2' : 'wellBar'); G.fill(xx, cy + 3, 1, 18, 'amber');
      const f = G.tw(k.text, 'ui') <= ww - 6 ? 'ui' : 'small', tw = G.tw(k.text, f);
      if (xx + 3 >= lastEnd && xx + 3 + tw <= gx + gw) { G.text(xx + 3, cy + 12, k.text, 'wellHi', f); lastEnd = xx + 3 + tw + 5; }
    });
  }
  K.region(c.x + 6, cy, c.w - 12, 24, { id: 'song.chords', tip: 'The chord track: PROGRESSION, THEME and FOLLOW mangles read it. Type it at the top right', click: () => K.startEdit('song.prog', { get: () => s.prog.text, set: v => { s.prog.text = v; }, max: 40, upper: false }) });
  y += 28;
  // the tracks
  const n = s.tracks.length, rowH = Math.max(18, Math.min(44, Math.floor((c.y + c.h - y - 4) / n)));
  G.well(gx, y, gw, rowH * n, 'well');
  for (let b = b0; b <= b0 + visBars; ++b) G.fill(bx(b), y, 1, rowH * n, b % 4 === 0 ? 'wellLine2' : 'wellLine');
  G.alpha(0.18); G.fill(bx(s.loop[0]), y, (s.loop[1] - s.loop[0]) * bw, rowH * n, 'amber'); G.alpha(1);
  s.tracks.forEach((t, ti) => {
    const ty = y + ti * rowH, col = G.TRACK[ti % 8], sel = ti === U.track;
    G.fill(c.x + 6, ty, labW - 8, rowH - 1, sel ? 'g13' : 'g11'); G.fill(c.x + 6, ty, 5, rowH - 1, col);
    K.elide('song.tn' + ti, c.x + 16, ty + rowH / 2, labW - 26, t.name, t.mute ? 'g6' : 'ink');
    K.region(c.x + 6, ty, labW - 8, rowH - 1, { id: 'song.trk' + ti, cursor: 'finger', tip: 'Select ' + t.name + ' to place its patterns', click: () => V.selectTrack(ti) });
    G.fill(gx, ty + rowH - 1, gw, 1, 'wellLine');
    for (const cl of s.clips) {
      if (cl.t !== ti || cl.bar + cl.len < b0 || cl.bar > b0 + visBars) continue;
      const xx = bx(cl.bar) + 1, ww = cl.len * bw - 2, p = t.patterns[cl.p];
      const dragging = K.drag && K.drag.clip === cl;
      G.fill(xx, ty + 2, ww, rowH - 5, dragging ? col + 'l' : col); G.fill(xx, ty + 2, ww, 1, col + 'l'); G.frame(xx, ty + 2, ww, rowH - 5, 'black');
      if (p && p.notes.length && rowH >= 22) { // its notes, small
        const lo = Math.min(...p.notes.map(q => q.n)), hi = Math.max(...p.notes.map(q => q.n)), span = Math.max(1, hi - lo), steps = cl.len * 16 / stepsOf(t);
        for (let s0 = 0; s0 < steps; s0 += p.len) for (const q of p.notes) { if (s0 + q.s >= steps) continue; G.fill(xx + (s0 + q.s) / steps * ww, ty + rowH - 6 - (q.n - lo) / span * (rowH - 16), Math.max(1, q.l / steps * ww), 2, col + 'd'); }
      }
      if (ww > 20 && rowH >= 18) K.elide('song.cl' + ti + '.' + cl.bar, xx + 3, ty + 9, ww - 6, p ? p.name : '?', 'ink', 'small');
    }
  });
  // the playhead
  if (V.playing() && M.transport.mode === 'SONG') { const pb = s.loop[0] + M.transport.posSteps / 16, px = bx(pb); if (px >= gx && px <= gx + gw) { G.fill(px, ry, 2, y - ry + rowH * n, 'play'); G.fill(px - 3, ry, 8, 4, 'play'); } }
  const at = (mx, my) => ({ b: clamp(Math.floor((mx - gx) / bw) + b0, 0, 999), t: clamp(Math.floor((my - y) / rowH), 0, n - 1) });
  const clipAt = (b, t) => s.clips.find(cl => cl.t === t && b >= cl.bar && b < cl.bar + cl.len);
  K.region(gx, y, gw, rowH * n, { id: 'song.grid', cursor: U.song.tool ? 'hand' : 'pencil', tip: U.song.tool ? 'Drag a clip to move it; click one to select its pattern' : 'Click empty space to place the pattern; click a clip to remove it; drag a clip to move it',
    down: (mx, my) => {
      const { b, t } = at(mx, my), cl = clipAt(b, t), d = K.drag;
      if (cl) { d.clip = cl; d.b0 = cl.bar; d.off = b - cl.bar; d.h.cursorDrag = 'hand'; return; }
      if (U.song.tool === 1) return;
      const trk = s.tracks[t], p = trk.patterns[trk.cur]; if (!p) return;
      const len = barsOf(trk, p);
      if (s.clips.some(q => q.t === t && q.bar < b + len && q.bar + q.len > b)) { K.say('There is a clip in the way'); return; }
      const nc = { t, bar: b, p: trk.cur, len }; s.clips.push(nc); d.made = nc; V.selectTrack(t);
    },
    move: mx => { const d = K.drag; if (!d.clip || !d.moved) return; const b = clamp(Math.floor((mx - gx) / bw) + b0 - d.off, 0, 999); d.clip.bar = b; },
    up: (mx, my, d) => {
      if (d.clip && !d.moved) { if (U.song.tool === 1) { V.selectTrack(d.clip.t); s.tracks[d.clip.t].cur = d.clip.p; } else s.clips.splice(s.clips.indexOf(d.clip), 1); }
      else if (d.clip) { const o = s.clips.find(q => q !== d.clip && q.t === d.clip.t && q.bar < d.clip.bar + d.clip.len && q.bar + q.len > d.clip.bar); if (o) { d.clip.bar = d.b0; K.say('Clips cannot overlap'); } }
    },
    wheel: d => { U.song.scroll = clamp(U.song.scroll - d * 2, 0, Math.max(0, total - visBars)); } });
}
})();
