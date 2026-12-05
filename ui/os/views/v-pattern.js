// STELLATE 88 page: PATTERN. The piano roll (click a note to remove it, drag space to draw,
// drag a note to move it, drag its end to lengthen it; fold to NONE, SCALE, CHORD or ACTIVE),
// the drum grid with accents, and the 303 step view (a note, a slide and an accent a step).
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, V = window.S88V, U = V.U;
const clamp = K.clamp;
const BLACK = [1, 3, 6, 8, 10];
const newNote = (s, n, o) => Object.assign({ s, n, l: 1, v: 100, p: 100, c: 0, r: 1, o: 0 }, o);
const audition = (n, v = 100) => { try { M.noteOn(U.track, n, v); setTimeout(() => M.noteOff(U.track, n), 160); } catch (e) { /* no engine */ } };

V.add({ key: 'pattern', name: 'PATTERN', icon: 'pPattern', tip: 'Write notes and beats: the piano roll, the drum grid and the 303 steps', draw });

function draw(r) {
  const tr = V.tr(), p = V.pattern(), drum = V.drum(), mono = V.mono();
  const c = V.header(r, 'PATTERN', 'pPattern', G.tc(U.track, 'd'));
  // ---- the patterns of this track, along the header
  let x = r.x + 160;
  const maxX = r.x + r.w - 196;
  tr.patterns.forEach((q, i) => {
    const w = Math.max(34, Math.ceil(G.tw(q.name)) + 16); if (x + w > maxX) return;
    const queued = M.trackState && M.trackState[U.track] && M.trackState[U.track].queued === i;
    K.button('pat.' + i, x, r.y + 4, w, 18, { label: q.name, on: tr.cur === i || (queued && Math.floor(K.now() / 200) % 2), col: G.TRACK[U.track % 8], ink: 'ink',
      tip: `Pattern ${q.name}, ${q.len} steps. ${V.playing() ? 'Plays from the next bar' : 'Click to edit'}`, click: () => { M.queuePattern(U.track, i); if (!V.playing()) tr.cur = i; } });
    x += w + 3;
  });
  const bx = r.x + r.w - 190;
  K.button('pat.new', bx, r.y + 4, 26, 18, { icon: 'plus', disabled: tr.patterns.length >= 16, tip: 'A new empty pattern', click: () => { tr.patterns.push(V.INIT.pattern(String.fromCharCode(65 + tr.patterns.length % 26), p.len)); tr.cur = tr.patterns.length - 1; } });
  K.button('pat.dup', bx + 30, r.y + 4, 26, 18, { icon: 'dup', disabled: tr.patterns.length >= 16, tip: 'Duplicate this pattern', click: () => { const q = V.clone(p); q.name = p.name.slice(0, 7) + '+'; tr.patterns.splice(tr.cur + 1, 0, q); tr.cur++; } });
  K.button('pat.del', bx + 60, r.y + 4, 26, 18, { icon: 'trash', disabled: tr.patterns.length <= 1, tip: 'Delete this pattern (undo brings it back)', click: () => { tr.patterns.splice(tr.cur, 1); tr.cur = Math.max(0, tr.cur - 1); for (const cl of M.song.clips) if (cl.t === U.track && cl.p > tr.cur) cl.p--; } });
  K.button('pat.init', bx + 90, r.y + 4, 26, 18, { icon: 'init', tip: 'Init: clear every note and the lane', click: () => { p.notes = []; p.lane.vals.fill(-1); K.say('Cleared ' + p.name); } });
  K.menuButton('pat.groove', bx + 120, r.y + 4, 66, 18, { label: 'PRESET', menuW: 200, tip: 'Load a groove preset into this pattern', items: () => grooveItems(tr, p) });

  // ---- the tools
  const ty = c.y, f = K.flow(c.x + 6, ty, 6);
  K.textField('pat.name', f.take(96), ty, 96, 20, { get: () => p.name, set: v => { p.name = v; }, max: 10, tip: 'The pattern\'s name: click to rename it' });
  K.field('pat.len', f.take(88), ty, 88, 20, { label: 'STEPS', get: () => p.len, set: v => setLen(p, v), min: 1, max: 64, def: 16, tip: 'Pattern length in steps: any length, for polyrhythms' });
  K.pick('pat.div', f.take(96), ty, 96, 20, { label: 'STEP', opts: D.DIVS, get: () => tr.div, set: v => { tr.div = v; }, def: 1, tip: 'How long each step is' });
  if (!drum) {
    if (mono) K.seg('pat.view', f.take(134), ty, 134, 20, { opts: [{ label: 'ROLL', icon: 'piano', tip: 'The piano roll' }, { label: 'STEPS', icon: 'steps', tip: 'The 303 step view: a note, a slide and an accent a step' }], get: () => U.roll.view, set: v => { U.roll.view = v; } });
    if (!mono || U.roll.view === 0) {
      K.pick('pat.fold', f.take(112), ty, 112, 20, { label: 'FOLD', opts: D.FOLDS.map((s, i) => ({ label: s, icon: 'fold', tip: D.FOLD_TIP[i] })), get: () => U.roll.fold, set: v => { U.roll.fold = v; }, def: 0, tip: 'Fold the rows: NONE, SCALE, CHORD (the chord track) or ACTIVE (rows with notes)' });
      K.pick('pat.chord', f.take(110), ty, 110, 20, { label: 'DRAW', opts: (M.CHORDS || ['NOTE']).map(s => ({ label: s, icon: s === 'NOTE' ? 'piano' : 'chord' })), get: () => U.roll.chord, set: v => { U.roll.chord = v; }, def: 0, tip: 'Draw single notes or chords built from the scale' });
    }
    K.toggle('pat.snap', f.take(26), ty, 26, 20, { icon: 'scale', get: () => tr.snap, set: v => { tr.snap = v; }, tip: 'Keep new notes in the scale (hold shift to draw outside it)' });
    K.button('pat.tdn', f.take(24), ty, 24, 20, { icon: 'down', tip: 'Transpose every note down a semitone', click: () => p.notes.forEach(n => n.n--) });
    K.button('pat.tup', f.take(24), ty, 24, 20, { icon: 'up', tip: 'Transpose every note up a semitone', click: () => p.notes.forEach(n => n.n++) });
  }
  const gx = c.x, gy = ty + 28, gw = c.w, lowerH = 92, gh = c.h - (gy - c.y) - lowerH - 8;
  if (drum) drumGrid(tr, p, gx, gy, gw, gh);
  else if (mono && U.roll.view === 1) stepView(tr, p, gx, gy, gw, gh);
  else roll(tr, p, gx, gy, gw, gh);
  lower(tr, p, gx, gy + gh + 8, gw, lowerH);
  // glide and accent up front, by the grid: 303 and 909 jams
  if (mono || drum) {
    const f2 = K.flow(gx + gw - (drum ? 96 : 296), gy + gh + 8, 6), ty2 = gy + gh + 8;
    const pt = drum ? null : tr.patch;
    if (pt) {
      K.field('pat.glide', f2.take(108), ty2, 108, 18, { label: 'GLIDE', get: () => pt.glide || 0, set: v => { pt.glide = v; }, min: 0, max: 1000, step: 5, def: 0, fmt: K.ms, tip: 'Glide time: how long a slide takes' });
      K.pick('pat.gmode', f2.take(80), ty2, 80, 18, { opts: D.GLIDE_MODES.map((s2, i) => ({ label: s2, icon: i === 2 ? 'slide' : 'smooth' })), get: () => pt.glideMode || 0, set: v => { pt.glideMode = v; }, def: 0, tip: 'ALWAYS glides, LEGATO only between overlapping notes, SLIDE only into notes marked slide (303)' });
    }
    const ap = drum ? V.patch() : pt;
    K.field('pat.acc', f2.take(96), ty2, 96, 18, { label: 'ACCENT', get: () => ap.accent == null ? 50 : ap.accent, set: v => { ap.accent = v; }, min: 0, max: 100, def: 50, fmt: K.pct, tip: 'What an accent does: louder, a deeper and shorter filter envelope' });
  }
}

function setLen(p, v) { p.len = v; const old = p.lane.vals; p.lane.vals = Array.from({ length: v }, (_, i) => old[i] != null ? old[i] : -1); }
function grooveItems(tr, p) {
  const all = (L.presets.grooves || []).concat((L.user.grooves || []).map(u => { try { return Object.assign({ user: true }, JSON.parse(u.json)); } catch (e) { return null; } }).filter(Boolean));
  const fits = all.filter(g => g.mode == null || (g.mode === 3) === (tr.mode === 3));
  const items = fits.map(g => ({ label: g.name, icon: g.mode === 3 ? 'mDRUMS' : 'mMONO', hint: g.user ? 'USER' : '', tip: 'Replace this pattern with ' + g.name, act: () => { const q = V.clone(g.pattern); p.notes = q.notes.map(n => newNote(n.s, n.n, n)); setLen(p, q.len || 16); K.say('Loaded ' + g.name); } }));
  if (!items.length) items.push({ label: 'NO GROOVES YET', disabled: true });
  items.push({ sep: true }, { label: 'SAVE AS GROOVE…', icon: 'save', tip: 'Keep this pattern as a groove preset', act: () => K.prompt('SAVE GROOVE', 'A name for this groove:', p.name, name => L.saveUser('grooves', name, { name, mode: tr.mode, pattern: V.clone(p) }).then(() => K.say('Saved groove ' + name))) });
  return items;
}

// ======================================================================= the rows a roll shows
function rowsOf(p) {
  const s = M.song, f = U.roll.fold;
  if (f === 0) return null; // all, scrolled
  let set;
  if (f === 1) { set = []; for (let n = 24; n <= 96; ++n) if (M.inScale(n, s)) set.push(n); }
  else if (f === 2) { const pcs = new Set(V.chords().flatMap(ch => ch.notes)); set = []; for (let n = 24; n <= 96; ++n) if (pcs.has(n % 12)) set.push(n); if (!set.length) for (let n = 36; n <= 84; ++n) if (M.inScale(n, s)) set.push(n); }
  else { set = [...new Set(p.notes.map(n => n.n))].sort((a, b) => a - b); }
  return set.sort((a, b) => b - a); // top row highest
}

// ======================================================================= the piano roll
function roll(tr, p, x0, y0, w, h) {
  const s = M.song, labW = 38, gx = x0 + labW, gw = w - labW, sw = gw / p.len;
  const folded = rowsOf(p);
  let rows, noteOfRow, rowOf;
  const vis = folded ? Math.max(1, folded.length) : 24;
  const minRowH = 9;
  const shown = Math.min(vis, Math.floor(h / minRowH));
  const rh = h / shown;
  if (folded) {
    U.roll.fscroll = clamp(U.roll.fscroll || 0, 0, Math.max(0, folded.length - shown));
    const off = U.roll.fscroll;
    rows = shown; noteOfRow = r => folded[r + off]; rowOf = n => { const i = folded.indexOf(n); return i < 0 ? -1 : i - off; };
  } else {
    const top = U.roll.scroll + shown - 1;
    rows = shown; noteOfRow = r => top - r; rowOf = n => top - n;
  }
  G.well(x0, y0, w, h, 'well');
  const col = G.TRACK[U.track % 8];
  const pcs = new Set(V.chords().flatMap(ch => ch.notes));
  for (let r = 0; r < rows; ++r) {
    const n = noteOfRow(r), y = y0 + r * rh; if (n == null) continue;
    const inS = M.inScale(n, s), root = ((n - s.key) % 12 + 12) % 12 === 0;
    G.fill(gx, y, gw, rh, root ? 'well2' : inS ? 'well' : 'black');
    if (U.roll.fold === 2 && pcs.has(n % 12)) G.fill(gx, y, 2, rh, 'amber');
    G.fill(gx, y + rh - 1, gw, 1, n % 12 === 0 ? 'wellLine2' : 'wellLine');
    const blk = BLACK.includes(n % 12);
    G.fill(x0, y, labW - 1, rh, blk ? 'g2' : 'g12'); G.fill(x0, y + rh - 1, labW - 1, 1, 'g6');
    if (rh >= 9 && (folded || n % 12 === 0 || rh >= 12)) K.label('roll.lab' + r, x0 + 3, y + rh / 2, labW - 6, M.noteName(n), blk ? 'white' : 'ink', rh >= 12 ? 'ui' : 'small');
    K.region(x0, y, labW - 1, rh, { id: 'roll.key' + r, cursor: 'finger', tip: 'Play ' + M.noteName(n) + '. Scroll to see higher or lower',
      down: () => { M.liveNoteOn(U.track, n, 100); }, up: () => M.liveNoteOff(U.track, n), wheel: d => scrollRoll(d, folded, shown) });
  }
  if (folded && !folded.length) K.label('roll.empty', gx + 20, y0 + h / 2, gw - 40, U.roll.fold === 3 ? 'No notes yet: set FOLD to NONE to draw' : 'Nothing to show', 'wellText', 'ui', 'center');
  for (let st = 0; st <= p.len; ++st) G.fill(gx + st * sw, y0, 1, h, st % 16 === 0 ? 'wellBar' : st % 4 === 0 ? 'wellLine2' : 'wellLine');
  // the playhead
  const ps = V.playStep(U.track);
  if (ps != null) { G.alpha(0.35); G.fill(gx + ps * sw, y0, sw, h, 'play'); G.alpha(1); G.fill(gx + ps * sw, y0, 2, h, 'play'); }
  // notes
  for (const nt of p.notes) {
    const r = rowOf(nt.n); if (r < 0 || r >= rows) continue;
    const x = gx + nt.s * sw + 1, y = y0 + r * rh + 1, nw = Math.max(3, Math.min(nt.l, p.len - nt.s) * sw - 2), nh = rh - 2;
    const sel = U.roll.sel === nt;
    G.fill(x, y, nw, nh, nt.v > 90 ? col : col + (nt.v > 55 ? '' : 'd'));
    if (nt.v <= 90 && nt.v > 55) G.dither(x, y, nw, nh, col, col + 'd');
    G.fill(x, y, nw, 1, col + 'l');
    G.frame(x, y, nw, nh, sel ? 'white' : 'black');
    if (nt.g) G.fill(x - 3, y + nh / 2 - 1, 4, 2, 'glide');
    if (nt.a) G.fill(x + nw - 4, y + 1, 3, 3, 'accent');
    if (nt.r > 1) for (let k = 1; k < nt.r; ++k) G.fill(x + nw * k / nt.r, y + 1, 1, nh - 2, 'black');
    if (nt.p < 100) for (let k = 2; k < nw - 2; k += 4) G.fill(x + k, y + nh - 2, 2, 1, 'black');
  }
  // drawing, moving, deleting
  const at = (mx, my) => ({ s: clamp(Math.floor((mx - gx) / sw), 0, p.len - 1), r: clamp(Math.floor((my - y0) / rh), 0, rows - 1) });
  const noteAt = (mx, my) => { const { r } = at(mx, my), n = noteOfRow(r), fs = (mx - gx) / sw; return p.notes.find(nt => nt.n === n && fs >= nt.s && fs < nt.s + nt.l); };
  K.region(gx, y0, gw, h, { id: 'roll.grid', cursor: 'pencil', tip: 'Click a note to remove it. Drag empty space to draw; drag a note to move it, its end to lengthen it. Scroll for pitch',
    down: (mx, my) => {
      const d = K.drag, ex = noteAt(mx, my);
      if (ex) { d.note = ex; d.mode = mx > gx + (ex.s + ex.l) * sw - Math.min(6, sw / 3) ? 'len' : 'move'; d.s0 = ex.s; d.n0 = ex.n; d.l0 = ex.l; d.h.cursorDrag = d.mode === 'len' ? 'ew' : 'hand'; audition(ex.n, ex.v); return; }
      const { s: st, r } = at(mx, my); let n = noteOfRow(r); if (n == null) return;
      if (tr.snap && !K.mouse.shift) n = M.snapToScale(n, s);
      const notes = M.chordOf ? M.chordOf(n, s, (M.CHORDS || ['NOTE'])[U.roll.chord] || 'NOTE') : [n];
      if (V.mono()) p.notes = p.notes.filter(q => !(q.s === st));
      d.made = notes.map(nn => { const nt = newNote(st, nn); p.notes.push(nt); return nt; });
      d.mode = 'paint'; d.s0 = st; U.roll.sel = d.made[0]; d.h.cursorDrag = 'ew';
      notes.forEach(nn => audition(nn));
    },
    move: (mx, my) => {
      const d = K.drag; if (!d.moved) return;
      const { s: st, r } = at(mx, my);
      if (d.mode === 'paint') { const l = Math.max(1, st - d.s0 + 1); d.made.forEach(nt => { nt.l = l; }); }
      else if (d.mode === 'len') d.note.l = Math.max(1, st - d.note.s + 1);
      else if (d.mode === 'move') { const ds = Math.floor((mx - d.x0) / sw), nn = noteOfRow(r); d.note.s = clamp(d.s0 + ds, 0, p.len - 1); if (nn != null) { if (nn !== d.note.n) audition(nn); d.note.n = nn; } U.roll.sel = d.note; }
    },
    up: (mx, my, d) => { if ((d.mode === 'move' || d.mode === 'len') && !d.moved) { p.notes.splice(p.notes.indexOf(d.note), 1); if (U.roll.sel === d.note) U.roll.sel = null; } },
    wheel: d => scrollRoll(d, folded, shown) });
}
function scrollRoll(d, folded, shown) {
  if (folded) U.roll.fscroll = clamp((U.roll.fscroll || 0) - d * 2, 0, Math.max(0, folded.length - shown));
  else U.roll.scroll = clamp(U.roll.scroll + d * 2, 0, 127 - shown);
}

// ======================================================================= the drum grid
function drumGrid(tr, p, x0, y0, w, h) {
  const labW = 96, gx = x0 + labW, gw = w - labW, sw = gw / p.len, rows = 9, rh = h / rows;
  G.well(x0, y0, w, h, 'well');
  const col = G.TRACK[U.track % 8];
  for (let r = 0; r < 8; ++r) {
    const y = y0 + r * rh, pad = tr.kit && tr.kit[r], sel = U.pad === r;
    G.fill(x0, y, labW - 1, rh, sel ? 'g13' : r % 2 ? 'g11' : 'g12'); G.fill(x0, y + rh - 1, labW - 1, 1, 'g6');
    if (sel) G.fill(x0, y, 3, rh, col);
    K.label('dg.lab' + r, x0 + 8, y + rh / 2, labW - 14, pad ? pad.name : 'PAD ' + (r + 1), 'ink');
    K.region(x0, y, labW - 1, rh, { id: 'dg.pad' + r, cursor: 'finger', tip: 'Play ' + (pad ? pad.name : 'this pad') + ' and select it. Double-click to edit its sound',
      down: () => { U.pad = r; M.liveNoteOn(U.track, 36 + r, 110); }, up: () => M.liveNoteOff(U.track, 36 + r), dbl: () => { U.pad = r; V.go('sound'); } });
    G.fill(gx, y + rh - 1, gw, 1, 'wellLine');
  }
  // the accent row
  const ay = y0 + 8 * rh;
  G.fill(x0, ay, labW - 1, rh, 'g10'); G.icon('accent', x0 + 6, ay + rh / 2 - 6, 'ink'); K.label('dg.acc', x0 + 22, ay + rh / 2, labW - 26, 'ACCENT', 'ink');
  K.region(x0, ay, labW - 1, rh, { id: 'dg.accl', tip: 'The accent row: an accented step hits every pad on it harder, 909 style' });
  for (let st = 0; st <= p.len; ++st) G.fill(gx + st * sw, y0, 1, h, st % 16 === 0 ? 'wellBar' : st % 4 === 0 ? 'wellLine2' : 'wellLine');
  const ps = V.playStep(U.track);
  if (ps != null) { G.alpha(0.3); G.fill(gx + ps * sw, y0, sw, h, 'play'); G.alpha(1); G.fill(gx + ps * sw, y0, 2, h, 'play'); }
  for (const nt of p.notes) {
    const r = nt.n; if (r < 0 || r > 7) continue;
    const x = gx + nt.s * sw + 2, y = y0 + r * rh + 2, cw = sw - 3, ch = rh - 4;
    const vv = nt.v / 127;
    G.fill(x, y, cw, ch, nt.a ? 'accent' : col + (vv > 0.6 ? '' : 'd'));
    G.fill(x, y, cw, 1, 'white'); G.frame(x, y, cw, ch, 'black');
    G.fill(x + 2, y + ch - 3, Math.max(1, (cw - 4) * vv), 2, 'black');
    if (nt.r > 1) for (let k = 1; k < nt.r; ++k) G.fill(x + cw * k / nt.r, y + 2, 1, ch - 4, 'black');
  }
  for (let st = 0; st < p.len; ++st) {
    const any = p.notes.filter(n => n.s === st), acc = any.length && any.every(n => n.a);
    G.fill(gx + st * sw + 2, ay + 3, sw - 3, rh - 6, acc ? 'accent' : 'well2'); G.frame(gx + st * sw + 2, ay + 3, sw - 3, rh - 6, acc ? 'black' : 'wellLine2');
  }
  K.region(gx, ay, gw, rh, { id: 'dg.accrow', cursor: 'finger', tip: 'Click a step to accent every hit on it',
    click: mx => { const st = clamp(Math.floor((mx - gx) / sw), 0, p.len - 1), on = p.notes.filter(n => n.s === st); if (!on.length) return K.say('No hits on that step to accent'); const v = on.every(n => n.a) ? 0 : 1; on.forEach(n => { n.a = v; }); } });
  K.region(gx, y0, gw, rh * 8, { id: 'dg.grid', cursor: 'pencil', tip: 'Click a step to add or remove a hit; drag to paint. Shift-click accents a hit. Drag up and down on a hit for its velocity',
    down: (mx, my) => {
      const d = K.drag, st = clamp(Math.floor((mx - gx) / sw), 0, p.len - 1), r = clamp(Math.floor((my - y0) / rh), 0, 7);
      U.pad = r;
      const ex = p.notes.find(n => n.n === r && n.s === st);
      if (ex && K.mouse.shift) { ex.a = ex.a ? 0 : 1; d.mode = 'none'; return; }
      if (ex) { d.mode = 'hit'; d.note = ex; d.v0 = ex.v; return; }
      p.notes.push(newNote(st, r, { v: 100 })); d.mode = 'paint'; d.row = r; d.seen = new Set([st]); M.liveNoteOn(U.track, 36 + r, 100); setTimeout(() => M.liveNoteOff(U.track, 36 + r), 120);
    },
    move: (mx, my) => {
      const d = K.drag;
      if (d.mode === 'hit' && d.moved) { d.note.v = clamp(Math.round(d.v0 - (my - d.y0) * 1.2), 1, 127); d.velDrag = true; }
      if (d.mode === 'paint') { const st = clamp(Math.floor((mx - gx) / sw), 0, p.len - 1); if (!d.seen.has(st)) { d.seen.add(st); if (!p.notes.some(n => n.n === d.row && n.s === st)) p.notes.push(newNote(st, d.row, { v: 100 })); } }
    },
    up: (mx, my, d) => { if (d.mode === 'hit' && !d.velDrag) p.notes.splice(p.notes.indexOf(d.note), 1); } });
}

// ======================================================================= the 303 step view
function stepView(tr, p, x0, y0, w, h) {
  const s = M.song, labW = 70, gx = x0 + labW, gw = w - labW, n = p.len, sw = gw / n;
  const rowsH = [h - 4 * 22, 22, 22, 22, 22], names = ['NOTE', 'GATE', 'TIE', 'SLIDE', 'ACCENT'];
  const icons = ['piano', 'steps', 'link', 'slide', 'accent'], tips = ['Drag a step up or down to set its note (in the scale unless you hold shift)', 'Click to play or rest the step', 'Tie the step into the next one (a longer note)', 'Slide: glide into this note from the one before, 303 style', 'Accent: louder, with a snappier filter'];
  G.well(x0, y0, w, h, 'well');
  const col = G.TRACK[U.track % 8];
  const at = st => p.notes.find(q => q.s === st);
  const lo = 24, hi = 84, ph = rowsH[0];
  let y = y0;
  names.forEach((nm, ri) => {
    const rh = rowsH[ri];
    G.fill(x0, y, labW - 1, rh, ri % 2 ? 'g11' : 'g12'); G.fill(x0, y + rh - 1, w, 1, 'wellLine2');
    G.icon(icons[ri], x0 + 6, y + rh / 2 - 6, 'ink', 'glide');
    K.label('st.lab' + ri, x0 + 22, y + rh / 2, labW - 26, nm, 'ink', 'small');
    K.region(x0, y, labW - 1, rh, { id: 'st.l' + ri, tip: tips[ri] });
    y += rh;
  });
  for (let st = 0; st <= n; ++st) G.fill(gx + st * sw, y0, 1, h, st % 16 === 0 ? 'wellBar' : st % 4 === 0 ? 'wellLine2' : 'wellLine');
  const ps = V.playStep(U.track);
  if (ps != null) { G.alpha(0.3); G.fill(gx + ps * sw, y0, sw, h, 'play'); G.alpha(1); }
  // octave lines in the note area
  for (let m = lo; m <= hi; m += 12) { const yy = y0 + ph - (m - lo) / (hi - lo) * ph; G.fill(gx, yy, gw, 1, 'wellLine2'); K.label('st.oct' + m, x0 + 40, yy, 28, 'C' + (m / 12 - 1), 'g5', 'small'); }
  let prev = null;
  for (let st = 0; st < n; ++st) {
    const nt = at(st), x = gx + st * sw;
    if (nt) {
      const yy = y0 + ph - (clamp(nt.n, lo, hi) - lo) / (hi - lo) * ph;
      if (prev && nt.g) G.line(prev[0], prev[1], x + sw / 2, yy, 'glide', 2);
      G.fill(x + 2, yy - 4, sw - 3, 8, nt.a ? 'accent' : col); G.frame(x + 2, yy - 4, sw - 3, 8, 'black');
      if (sw >= 22) K.label('st.nn' + st, x + 1, Math.min(y0 + ph - 8, yy + 12), sw - 2, M.noteName(nt.n), 'wellText', 'small', 'center');
      prev = [x + sw / 2, yy];
      if (nt.l > 1) G.fill(x + sw - 1, yy - 1, Math.min(nt.l - 1, n - st - 1) * sw, 2, col);
    } else prev = null;
    const cells = [!!nt, nt && nt.l > 1, nt && nt.g, nt && nt.a], cc = ['play', 'link', 'glide', 'accent'];
    let yy2 = y0 + ph;
    cells.forEach((on, k) => { G.fill(x + 3, yy2 + 4, sw - 5, 14, on ? cc[k] : 'well2'); G.frame(x + 3, yy2 + 4, sw - 5, 14, on ? 'black' : 'wellLine2'); yy2 += 22; });
  }
  K.region(gx, y0, gw, ph, { id: 'st.notes', cursor: 'ns', tip: tips[0],
    down: (mx, my) => { const st = clamp(Math.floor((mx - gx) / sw), 0, n - 1); let nt = at(st); if (!nt) { const pv = p.notes.filter(q => q.s < st).sort((a, b) => b.s - a.s)[0]; nt = newNote(st, pv ? pv.n : 36 + s.key); p.notes.push(nt); } K.drag.note = nt; K.drag.n0 = nt.n; K.drag.yAt = my; setPitch(nt, my); },
    move: (mx, my) => { const nt = K.drag.note; if (nt) setPitch(nt, my); } });
  function setPitch(nt, my) { let v = Math.round(lo + (y0 + ph - my) / ph * (hi - lo)); v = clamp(v, lo, hi); if (tr.snap && !K.mouse.shift) v = M.snapToScale(v, s); if (v !== nt.n) { nt.n = v; audition(v); } }
  ['gate', 'tie', 'slide', 'accent'].forEach((k, i) => {
    const ry = y0 + ph + i * 22;
    K.region(gx, ry, gw, 22, { id: 'st.' + k, cursor: 'finger', tip: tips[i + 1],
      click: mx => {
        const st = clamp(Math.floor((mx - gx) / sw), 0, n - 1); let nt = at(st);
        if (k === 'gate') { if (nt) p.notes.splice(p.notes.indexOf(nt), 1); else { const pv = p.notes.filter(q => q.s < st).sort((a, b) => b.s - a.s)[0]; p.notes.push(newNote(st, pv ? pv.n : 36 + s.key)); } return; }
        if (!nt) { nt = newNote(st, 36 + s.key); p.notes.push(nt); }
        if (k === 'tie') nt.l = nt.l > 1 ? 1 : 2;
        if (k === 'slide') nt.g = nt.g ? 0 : 1;
        if (k === 'accent') nt.a = nt.a ? 0 : 1;
      } });
  });
}

// ======================================================================= under the grid: velocity, the lane, the selected note
function lower(tr, p, x0, y0, w, h) {
  const sel = U.roll.sel && p.notes.includes(U.roll.sel) ? U.roll.sel : null;
  const sideW = sel && !V.drum() ? 300 : 0;
  const lw = w - (sideW ? sideW + 8 : 0);
  K.seg('low.mode', x0, y0, 180, 18, { opts: [{ label: 'VELOCITY', tip: 'Velocity of each step' }, { label: 'LANE', tip: 'The automation lane: one value a step' }], get: () => U.roll.lower, set: v => { U.roll.lower = v; } });
  if (U.roll.lower === 1) K.pick('low.dst', x0 + 186, y0, 170, 18, { label: 'TO', opts: M.LANE_DSTS || ['OFF'], get: () => p.lane.dst, set: v => { p.lane.dst = v; }, def: 0, tip: 'What the lane moves' });
  if (U.roll.lower === 1) K.button('low.clr', x0 + 362, y0, 60, 18, { icon: 'init', label: 'CLEAR', tip: 'Clear the lane', click: () => p.lane.vals.fill(-1) });
  const gy = y0 + 22, gh = h - 22, labW = V.drum() ? 96 : V.mono() && U.roll.view === 1 ? 70 : 38, gx = x0 + labW, gw = lw - labW, sw = gw / p.len;
  G.well(x0, gy, lw, gh, 'well');
  const col = G.TRACK[U.track % 8];
  for (let st = 0; st <= p.len; ++st) G.fill(gx + st * sw, gy, 1, gh, st % 4 === 0 ? 'wellLine2' : 'wellLine');
  const ps = V.playStep(U.track);
  if (ps != null) G.fill(gx + ps * sw, gy, 2, gh, 'play');
  if (U.roll.lower === 0) {
    for (let st = 0; st < p.len; ++st) { const ns = p.notes.filter(n => n.s === st && (!V.drum() || n.n === U.pad)); if (!ns.length) continue; const v = Math.max(...ns.map(n => n.v)); G.fill(gx + st * sw + 2, gy + gh - (gh - 4) * v / 127, sw - 3, (gh - 4) * v / 127, col); }
    K.region(gx, gy, gw, gh, { id: 'low.vel', cursor: 'ns', tip: V.drum() ? 'Drag to set the velocity of the selected pad\'s hits' : 'Drag to set velocities',
      down: (mx, my) => setVel(mx, my), move: (mx, my) => setVel(mx, my) });
  } else {
    p.lane.vals.forEach((v, st) => { if (v >= 0) G.fill(gx + st * sw + 2, gy + gh - (gh - 4) * v / 127, sw - 3, (gh - 4) * v / 127, 't3'); });
    K.region(gx, gy, gw, gh, { id: 'low.lane', cursor: 'pencil', tip: 'Draw the lane. Double-click a step to clear it',
      down: (mx, my) => setLane(mx, my), move: (mx, my) => setLane(mx, my), dbl: mx => { const st = clamp(Math.floor((mx - gx) / sw), 0, p.len - 1); p.lane.vals[st] = -1; } });
  }
  function setVel(mx, my) { const st = clamp(Math.floor((mx - gx) / sw), 0, p.len - 1), v = clamp(Math.round((gy + gh - my) / gh * 127), 1, 127); p.notes.filter(n => n.s === st && (!V.drum() || n.n === U.pad)).forEach(n => { n.v = v; }); }
  function setLane(mx, my) { const st = clamp(Math.floor((mx - gx) / sw), 0, p.len - 1); p.lane.vals[st] = clamp(Math.round((gy + gh - my) / gh * 127), 0, 127); }
  if (sideW) { // the selected note
    const sx = x0 + lw + 8;
    G.fill(sx, y0, sideW, h, 'g12'); G.frame(sx, y0, sideW, h, 'g6');
    K.label('sel.t', sx + 6, y0 + 9, 120, 'NOTE ' + M.noteName(sel.n) + ' · STEP ' + (sel.s + 1), 'ink', 'small');
    const g = K.grid(sx + 6, y0 + 20, sideW - 12, h - 26, 2, 3, 4);
    let c = g(0, 0); K.field('sel.v', c.x, c.y, c.w, c.h, { label: 'VEL', get: () => sel.v, set: v => { sel.v = v; }, min: 1, max: 127, def: 100, tip: 'Velocity' });
    c = g(1, 0); K.field('sel.p', c.x, c.y, c.w, c.h, { label: 'CHANCE', get: () => sel.p, set: v => { sel.p = v; }, min: 0, max: 100, def: 100, fmt: K.pct, tip: 'The chance this note plays' });
    c = g(0, 1); K.pick('sel.c', c.x, c.y, c.w, c.h, { label: 'WHEN', opts: D.CONDS, get: () => sel.c || 0, set: v => { sel.c = v; }, def: 0, tip: 'A condition: every pass, 1 in 2 ..., or only in a fill' });
    c = g(1, 1); K.field('sel.r', c.x, c.y, c.w, c.h, { label: 'RATCHET', get: () => sel.r || 1, set: v => { sel.r = v; }, min: 1, max: 8, def: 1, tip: 'Repeat the note within its step' });
    c = g(0, 2); K.toggle('sel.g', c.x, c.y, c.w, c.h, { icon: 'slide', label: 'SLIDE', col: 'glide', ink: 'ink', get: () => sel.g, set: v => { sel.g = v; }, tip: 'Glide into this note from the one before (303)' });
    c = g(1, 2); K.toggle('sel.a', c.x, c.y, c.w, c.h, { icon: 'accent', label: 'ACCENT', col: 'accent', ink: 'ink', get: () => sel.a, set: v => { sel.a = v; }, tip: 'Accent this note' });
  }
}
})();
