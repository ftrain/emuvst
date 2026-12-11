// STELLATE 88 page: DESIGN's GENRE DESIGN (docs/STELLATE88.md section 49), a genre of your own, drawn. Under the
// tools, the genres to open: yours first (a star), then the factory's 516, those the search finds. In the middle the
// genre being designed: its drum lanes on a grid (a click a hit, again an accent, again nothing), its three themes on
// grids of degrees (a row a degree of the scale, 9 at the top to three below the root; HOLD carries a note on), its
// chords a section. On the right its settings (tempo, swing, the twelve choices) and the four members' sounds. HEAR IT
// makes a new song of it; SAVE keeps it beside the factory's, where COMPOSE lists it. The logic and the commands: the
// core's, os/app/design-genre.js. v-design.js draws the page and calls here for this tool.
(function () {
'use strict';
const G = window.S88G, K = window.S88K, V = window.S88V, C = window.S88C, A = window.S88App;
const U = V.U;
const SIDE = 252; // the settings' column
/** the genre being designed @returns {BandGenre | null} */
const draft = () => /** @type {BandGenre | null} */ (U.design.g || null);
/** the cell of a grid the mouse is over, or null
 * @param {number} gx @param {number} gy @param {number} cw @param {number} ch @param {number} cols @param {number} rows @param {number} [mx] @param {number} [my] */
const cellAt = (gx, gy, cw, ch, cols, rows, mx = K.mouse.x, my = K.mouse.y) => {
  const c = Math.floor((mx - gx) / cw), r = Math.floor((my - gy) / ch);
  return c >= 0 && c < cols && r >= 0 && r < rows ? { c, r } : null;
};
/** a grid's ground: the steps as columns, a beat's first a shade lighter
 * @param {number} gx @param {number} gy @param {number} cw @param {number} ch @param {number} cols @param {number} rows @param {number} beat */
const ground = (gx, gy, cw, ch, cols, rows, beat) => {
  G.fill(gx - 1, gy - 1, cols * cw + 1, rows * ch + 1, 'ink');
  for (let r = 0; r < rows; ++r) for (let c = 0; c < cols; ++c) G.fill(gx + c * cw, gy + r * ch, cw - 1, ch - 1, c % beat === 0 ? 'g5' : 'g3');
};

// ======================================================================= the genres to open (under the tools)
/** @param {number} x @param {number} y @param {number} w @param {number} h */
function list(x, y, w, h) {
  const q = K.panel(x, y, w, h, 'GENRES', { icon: 'pBand' }), sel = U.design.gsel || '';
  K.button('dg.new', q.x, q.y, 58, 18, { cmd: 'design.genre.blank', label: 'NEW', primary: true });
  K.button('dg.del', q.x + 62, q.y, 22, 18, { cmd: 'design.genre.remove', args: { name: sel }, label: '' });
  K.textField('dg.q', q.x + 88, q.y, q.w - 88, 18, { cmd: 'design.genre.search', get: () => U.design.gq || '', set: v => C.exec('design.genre.search', { value: v }), allowEmpty: true, placeholder: 'find…', max: 24, tip: C.tipOf('design.genre.search') });
  const rows = A.designGenreList(), ly = q.y + 24, vis = Math.max(1, Math.floor((q.h - 26) / 16));
  if (!rows.length) { G.wrap('NO GENRE HAS THAT IN ITS NAME.', q.w, 'small').forEach((s, i) => G.text(q.x, ly + 8 + i * 11, s, 'g5', 'small')); return; }
  K.list('dg.list', q.x, ly, q.w, vis * 16, { n: rows.length, rowH: 16, sel: rows.findIndex(r => r.name === sel), cmd: 'design.genre.open',
    tip: i => C.tipOf('design.genre.open', { name: rows[i].name }),
    click: i => C.exec('design.genre.open', { name: rows[i].name }),
    draw: (i, rx, ry, rw, rh, hv, on) => {
      const row = rows[i];
      if (row.own) G.icon('star', rx + 2, ry + (rh - 12) / 2, on ? 'white' : 'amber');
      G.text(rx + (row.own ? 17 : 4), ry + rh / 2, G.fit(row.name, rw - (row.own ? 21 : 8), 'ui'), on ? 'white' : 'ink', 'ui');
    } });
}

// ======================================================================= the genre being designed
/** @param {number} x @param {number} y @param {number} w @param {number} h */
function draw(x, y, w, h) {
  const g = draft();
  if (!g) {
    const r = K.panel(x, y, w, 96, 'GENRE DESIGN', { icon: 'pBand' });
    G.wrap('A GENRE IS WHAT COMPOSE WRITES A SONG FROM: ITS DRUMS, THREE THEMES, ITS CHORDS, A TEMPO AND FOUR SOUNDS. PICK ONE ON THE LEFT TO OPEN IT AS A GENRE OF YOUR OWN, OR NEW FOR A PLAIN START.', r.w - 8, 'ui')
      .forEach((s, i) => G.text(r.x + 4, r.y + 12 + i * 16, s, 'ink', 'ui'));
    return;
  }
  const D = A.DESIGN_GENRE, n = D.stepsOf(g), lw = w - SIDE - 6;
  // its name, where it came from, HEAR IT and SAVE
  const from = g.parent ? '  ·  FROM ' + g.parent : '', title = g.name + (U.design.gdirty ? '  ·  CHANGED' : '') + from;
  const top = K.panel(x, y, lw, 48, title, { icon: 'pBand', col: U.design.gdirty ? 'g5' : 'g3' });
  K.button('dg.hear', top.x, top.y, 72, 18, { cmd: 'design.genre.hear', label: 'HEAR IT', primary: true });
  K.button('dg.save', top.x + 76, top.y, 56, 18, { cmd: 'design.genre.save', label: 'SAVE' });
  K.menuButton('dg.lib', top.x + 136, top.y, 80, 18, { cmd: 'menu.genreLibrary', menuW: 300, items: () => A.designGenreLibItems() });
  K.button('dg.script', top.x + 220, top.y, 72, 18, { cmd: 'design.genre.script', label: 'SCRIPT' }); // (the genre as its SPL program, in SCRIPT: spec 54)
  K.label('dg.meter', top.x + 296, top.y + 9, top.w - 296, n + ' STEPS A BAR', 'g5', 'small');
  // (the themes' rows a pixel taller where the page has the room)
  const dh = 30 + D.LANES.length * 13, rows = D.ROWS.length + 1, ch = h >= 54 + dh + 6 + 46 + rows * 10 + 6 + 90 ? 10 : 9, th = 30 + 16 + rows * ch, y1 = y + 54, y2 = y1 + dh + 6, y3 = y2 + th + 6;
  drums(g, n, x, y1, lw, dh);
  themes(g, n, x, y2, lw, th, ch);
  chords(g, x, y3, lw, Math.min(30 + 3 * 20, y + h - y3));
  side(g, x + lw + 6, y, SIDE, h);
}

/** the drum lanes: a row a drum, a column a step
 * @param {BandGenre} g @param {number} n @param {number} x @param {number} y @param {number} w @param {number} h */
function drums(g, n, x, y, w, h) {
  const D = A.DESIGN_GENRE, r = K.panel(x, y, w, h, 'DRUMS', { icon: 'mDRUMS' });
  const LW = 62, cw = Math.max(8, Math.min(28, Math.floor((r.w - LW) / n))), ch = 13, gx = r.x + LW, gy = r.y, rows = D.LANES.length, beat = n === 12 ? 3 : 4;
  ground(gx, gy, cw, ch, n, rows, beat);
  for (let l = 0; l < rows; ++l) {
    const s = String((g.drums || {})[D.LANES[l]] || '');
    G.text(r.x, gy + l * ch + ch / 2, D.LANE_NAMES[l], s ? 'ink' : 'g6', 'small');
    for (let c = 0; c < n; ++c) {
      const v = s[c];
      if (v === 'x') G.fill(gx + c * cw + 2, gy + l * ch + 3, cw - 5, ch - 7, 'amber');
      else if (v === 'X') G.fill(gx + c * cw + 1, gy + l * ch + 1, cw - 3, ch - 3, 'white');
    }
  }
  const at = K.over(gx, gy, n * cw, rows * ch) ? cellAt(gx, gy, cw, ch, n, rows) : null;
  if (at) G.frame(gx + at.c * cw - 1, gy + at.r * ch - 1, cw + 1, ch + 1, 'white');
  K.region(gx, gy, n * cw, rows * ch, { id: 'dg.drums', cursor: 'finger', cmd: 'design.genre.drum',
    tip: at ? C.tipOf('design.genre.drum', { lane: D.LANES[at.r], step: at.c }) : 'The drum lanes: click a step for a hit, again for an accent, again for nothing',
    click: (mx, my) => { const q = cellAt(gx, gy, cw, ch, n, rows, mx, my); if (q) C.exec('design.genre.drum', { lane: D.LANES[q.r], step: q.c }); } });
}

/** the three themes side by side: a row a degree (1 the chord's root), the last row HOLD
 * @param {BandGenre} g @param {number} n @param {number} x @param {number} y @param {number} w @param {number} h @param {number} ch */
function themes(g, n, x, y, w, h, ch) {
  const D = A.DESIGN_GENRE, r = K.panel(x, y, w, h, 'THEMES  ·  DEGREES OF THE SCALE', { icon: 'piano' });
  const each = Math.floor((r.w - 12) / 3), LW = 14, rows = D.ROWS.length + 1, beat = n === 12 ? 3 : 4;
  const names = ['BASS', 'CHAIR 3', 'LEAD']; // (as the settings and the sounds say them)
  for (let t = 0; t < 3; ++t) {
    const tx = r.x + t * (each + 6), gx = tx + LW, gy = r.y + 20, s = String((g.themes || [])[t] || '');
    // (a theme of two bars: twice the columns, narrower, the bar line between them brighter)
    const cols = s.length > n ? 2 * n : n, cw = Math.max(3, Math.min(12, Math.floor((each - LW - 4) / cols)));
    K.label('dg.tn' + t, tx, r.y + 9, each - 70, names[t], 'ink', 'ui');
    K.button('dg.len' + t, tx + each - 66, r.y, 20, 18, { cmd: 'design.genre.length', args: { t }, label: '', icon: 'steps', on: cols > n });
    K.button('dg.type' + t, tx + each - 44, r.y, 44, 18, { cmd: 'design.genre.type', args: { t }, label: 'TYPE', icon: null });
    ground(gx, gy, cw, ch, cols, rows, beat);
    if (cols > n) G.fill(gx + n * cw - 1, gy, 1, rows * ch, 'white');
    for (let k = 0; k < rows; ++k) G.text(tx, gy + k * ch + ch / 2, k < D.ROWS.length ? D.ROWS[k].toUpperCase() : '-', k === 8 ? 'ink' : 'g6', 'small'); // (row 8 is degree 1)
    for (let c = 0; c < cols; ++c) {
      const v = s[c], k = v === '-' ? rows - 1 : D.ROWS.indexOf(v);
      if (k < 0) continue;
      if (v === '-') G.fill(gx + c * cw, gy + k * ch + 3, cw - 1, ch - 7, 'g9');
      else G.fill(gx + c * cw, gy + k * ch + 1, cw - 1, ch - 3, 'amber');
    }
    const at = K.over(gx, gy, cols * cw, rows * ch) ? cellAt(gx, gy, cw, ch, cols, rows) : null;
    if (at) G.frame(gx + at.c * cw - 1, gy + at.r * ch - 1, cw + 1, ch + 1, 'white');
    const val = (/** @type {number} */ k) => k < D.ROWS.length ? D.ROWS[k] : '-';
    K.region(gx, gy, cols * cw, rows * ch, { id: 'dg.theme' + t, cursor: 'finger', cmd: 'design.genre.note',
      tip: at ? C.tipOf('design.genre.note', { t, step: at.c, value: val(at.r) }) : 'The ' + D.THEMES[t].toLowerCase() + '\'s theme: click a row for a degree, the same again for a rest',
      click: (mx, my) => { const q = cellAt(gx, gy, cw, ch, cols, rows, mx, my); if (q) C.exec('design.genre.note', { t, step: q.c, value: val(q.r) }); } });
  }
}

/** the chords: a row a section, how many bars before they come round, then a degree a bar
 * @param {BandGenre} g @param {number} x @param {number} y @param {number} w @param {number} h */
function chords(g, x, y, w, h) {
  const D = A.DESIGN_GENRE, r = K.panel(x, y, w, h, 'CHORDS  ·  A DEGREE OF THE MODE A BAR', { icon: 'chord' });
  // (eight chords a row at the most: each a narrow choice, its numeral and no caret)
  const LW = 54, BW = 66, pw = Math.max(24, Math.min(52, Math.floor((r.w - LW - BW - 6) / 8)));
  for (let c = 0; c < 3 && c * 20 + 18 <= r.h; ++c) {
    const yy = r.y + c * 20, cy = (g.cycles || [])[c];
    K.label('dg.sec' + c, r.x, yy + 9, LW - 4, D.SECTIONS[c], cy ? 'ink' : 'g6', 'ui');
    if (!cy) continue;
    K.pick('dg.bars' + c, r.x + LW, yy, BW, 18, C.bind('design.genre.bars', { c }));
    for (let b = 0; b < cy.length && b < 8; ++b) K.pick('dg.ch' + c + '.' + b, r.x + LW + BW + 6 + b * pw, yy, pw - 2, 18, /** @type {PickOpts} */ (C.bind('design.genre.cycle', { c, bar: b }, { short: (/** @type {number} */ v) => D.DEGREES[v] || '', menuW: 56 })));
  }
}

/** the settings and the sounds, down the right
 * @param {BandGenre} g @param {number} x @param {number} y @param {number} w @param {number} h */
function side(g, x, y, w, h) {
  const D = A.DESIGN_GENRE, sh = 30 + 2 * 20 + D.CHOICES.length * 20;
  const r = K.panel(x, y, w, sh, 'SETTINGS', { icon: 'pSong' });
  Object.keys(D.NUMS).forEach((f, i) => {
    const q = D.NUMS[f];
    K.slider('dg.num.' + f, r.x, r.y + i * 20, r.w, 16, C.bind('design.genre.num', { f }, { label: q.label, lw: 66, vw: 40, min: q.min, max: q.max, step: 1, fmt: (/** @type {number} */ v) => String(Math.round(v)) }));
  });
  D.CHOICES.forEach((q, i) => K.pick('dg.pick.' + q.f, r.x, r.y + 40 + i * 20, r.w, 18, C.bind('design.genre.pick', { f: q.f }, { label: q.label, lw: 66 })));
  const y2 = y + sh + 6, names = ['DRUMS', 'BASS', 'CHAIR 3', 'LEAD'];
  if (y2 + 30 + 18 > y + h) return;
  const s = K.panel(x, y2, w, Math.min(30 + 4 * 20, y + h - y2), 'THE BAND\'S SOUNDS', { icon: 'pSound' });
  for (let m = 0; m < 4 && m * 20 + 18 <= s.h; ++m) {
    if (D.soundsOf(m).length) K.pick('dg.snd' + m, s.x, s.y + m * 20, s.w, 18, C.bind('design.genre.sound', { m }, { label: names[m], lw: 66 }));
    else K.label('dg.snd' + m, s.x, s.y + m * 20 + 9, s.w, names[m] + ': ' + String((g.sounds || [])[m] || ''), 'g5', 'small');
  }
}

V.designGenre = { list, draw };
})();
