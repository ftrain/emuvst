// STELLATE 88 page: COMPOSE (it was BAND: its key, its commands and this file keep the old name). The Stellate band,
// the composer (ui/stellate.js): every genre in a list, grouped by family (or sorted by name, year, place, tempo or
// mode); a genre's tempo, mode, band and four themes; BUILD a song in it, MORE LIKE it (this song moved toward it), or a
// JOURNEY: genres picked in order, a section each, the tune carried through, each member's sound changing by program
// change (docs/STELLATE88.md 8, 18, 20). A song made, the screen goes to ARRANGE to show it.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, L = window.S88L, V = window.S88V, U = V.U, C = window.S88C;
const rnd = (r, n) => Math.floor(r() * n);
const clamp = K.clamp;
const JMAX = 8; // the genres a journey holds (a section each)
window.S88C.def({ id: 'band.build', scope: 'band', label: (c, a) => 'BUILD A ' + (a.genre || '') + ' SONG', icon: 'pBand', when: (c, a) => !!a.genre,
  tip: 'Replace this song with a new one in this genre',
  gen: (c, r) => { const gl = L.band().genres(); return gl.length ? { genre: gl[Math.floor(r() * gl.length)].name } : null; }, run: (c, a) => build(a.genre).then(() => null) });
V.add({ key: 'band', name: 'COMPOSE', icon: 'pBand', tip: 'Build songs from genres', draw });
const ROLES = ['DRUMS', 'BASS', 'KEYS', 'LEAD'];
const FAM_COL = ['t0', 't1', 't2', 't3', 't4', 't5', 't6', 't7', 'sel', 'link', 'glide', 'ok', 'warn', 'wellHi', 'lcdText', 'accent'];

// ======================================================================= the genres: from the band, or ui/genres.json
let G0 = null, famList = [], famIdx = {}, byName = new Map(), fileGenres = null;
const LANES = 'KSCHOTRB';
L.fetchJSON('genres.json').then(v => { const a = v && (Array.isArray(v) ? v : v.genres); if (Array.isArray(a) && a.length) { fileGenres = a; G0 = null; } });
function genres() {
  const band = L.band();
  let list = !band.stub ? band.genres() : (fileGenres || band.genres());
  if (!list.length && fileGenres) list = fileGenres;
  if (G0 && G0.src === list && G0.n === list.length && G0.f === fileGenres) return G0.list;
  const file = new Map((fileGenres || []).map(g => [String(g.name).toUpperCase(), g]));
  const out = list.map(g => {
    const f = file.get(String(g.name).toUpperCase()) || {};
    const rec = Object.assign({}, f, g);
    rec.family = String(g.family || f.family || g.plan || 'OTHER').toUpperCase();
    rec.name = String(g.name).toUpperCase();
    rec.parent = f.parent || g.parent || null; rec.mode = f.mode || g.mode;
    return rec;
  });
  famList = [...new Set(out.map(g => g.family))].sort(); famIdx = {}; famList.forEach((f, i) => { famIdx[f] = i; });
  byName = new Map(out.map(g => [g.name, g])); recCache.clear();
  G0 = { src: list, n: list.length, list: out, f: fileGenres };
  return out;
}
const recCache = new Map();
const genreRec = name => {
  if (recCache.has(name)) return recCache.get(name);
  const band = L.band(); let r = null;
  if (!band.stub) { try { r = band.genre(name); } catch (e) { r = null; } }
  r = r || byName.get(name) || null; if (r) recCache.set(name, r); return r;
};
const famCol = f => FAM_COL[(famIdx[f] || 0) % FAM_COL.length];
// drums are lanes keyed by letter ({K: 'x...x...', H: '.x.x'}): as text, Stellate's own 'Kx...x...Hx.x.'
const lanesText = d => { if (!d) return ''; if (typeof d === 'string') return d; const B = L.band(); if (B.drumText) try { return B.drumText(d); } catch (e) { /* ours */ } return LANES.split('').filter(k => d[k] && /[xX]/.test(d[k])).map(k => k + d[k]).join(''); };
const parseLanes = t => { const o = {}; let cur = null; for (const ch of String(t || '')) { if (LANES.includes(ch)) { cur = ch; o[cur] = ''; } else if (cur && '.xX-'.includes(ch)) o[cur] += ch === '-' ? '.' : ch; } return o; };
const lanesToText = o => LANES.split('').filter(k => o[k] && /[xX]/.test(o[k])).map(k => k + o[k]).join('');
function themesOf(rec) {
  if (!rec) return ['', '', '', ''];
  const t = rec.themes;
  if (Array.isArray(t)) return [lanesText(rec.drums), t[0] || '', t[1] || '', t[2] || ''];
  if (t && typeof t === 'object') return [lanesText(t.drums || rec.drums), t.bass || '', t.keys || '', t.lead || ''];
  return [lanesText(rec.drums), '', '', ''];
}
function bandOf(rec) {
  if (!rec) return [];
  if (Array.isArray(rec.sounds)) return rec.sounds.map((s, i) => [ROLES[i] || 'PART ' + (i + 1), String(s).split(':').pop()]);
  if (rec.band && typeof rec.band === 'object') return Object.entries(rec.band).map(([k, v]) => [k.toUpperCase(), String(v)]);
  if (Array.isArray(rec.who)) return [['DRUMS', 'KIT']].concat(rec.who.map((w, i) => [ROLES[i + 1] || 'PART', w]));
  return [];
}
function select(name) { U.band.genre = name; const rec = genreRec(name); U.band.themes = themesOf(rec); U.band.reveal = name; }
const journey = () => U.band.journey || (U.band.journey = []);
// a song made (BUILD, JOURNEY, MORE LIKE): COMPOSE steps aside for ARRANGE, where the song is (LO-RES: its ARRANGE tab).
// The status line says what was made; one UNDO brings the old song back
const toArrange = () => { V.go('arrange'); if (V.lo && U.lo && U.lo.on && V.lo.goTab) V.lo.goTab('arrange'); };

// ======================================================================= the page
function draw(r) {
  const list = genres(), band = L.band();
  if (!U.band.genre && list.length) select((M.song.band && M.song.band.genre) || list[0].name);
  const c = V.header(r, 'COMPOSE', 'pBand');
  K.label('bd.n', r.x + 104, r.y + 13, 230, list.length + ' GENRES · ' + famList.length + ' FAMILIES', 'g11', 'small');
  if (band.stub) K.label('bd.stub', r.x + 104, r.y + 4 + 9, 230, 'BUILD SETS TEMPO AND KEY ONLY', 'warn', 'small');
  K.textField('bd.search', r.x + 498, r.y + 4, 180, 18, { cmd: 'band.search', get: () => U.band.q || '', set: v => C.exec('band.search', { value: v }), allowEmpty: true, placeholder: 'search a genre…', max: 24, tip: C.tipOf('band.search') });
  K.button('bd.dice', r.x + 684, r.y + 4, 64, 18, { cmd: 'band.any', label: 'ANY' });
  const pw = 318, mx = c.x + 6, mw = c.w - 12 - pw - 8, my = c.y, mh = c.h - 6;
  genreList(list, mx, my, mw, mh);
  panel(c.x + c.w - 6 - pw, c.y, pw, mh);
}
// the LIST: a table, NAME YEAR PLACE FAMILY BPM MODE; a header sorts by its column (again: the other way). By FAMILY (the
// first look) the genres fall under their families, each followed by the ones derived from it; sorted by year, into
// decades (or centuries, before 1900) under headers. A genre without a year sorts last. Click picks a genre; double-click
// adds it to the journey.
const COLS = [['NAME', 'name', 0.34], ['YEAR', 'year', 0.12], ['PLACE', 'place', 0.2], ['FAMILY', 'family', 0.14], ['BPM', 'bpm', 0.08], ['MODE', 'mode', 0.12]];
const yearOf = g => { const y = Array.isArray(g.year) ? g.year[0] : g.year; return typeof y === 'number' && isFinite(y) ? y : null; };
const yr = y => y < 0 ? (-y) + ' BC' : String(y);
const yearText = g => Array.isArray(g.year) ? yr(g.year[0]) + ' to ' + yr(g.year[1]) : yearOf(g) != null ? yr(yearOf(g)) : '·';
const era = y => y == null ? 'NO YEAR' : y < 0 ? (Math.ceil(-y / 100) * 100) + 's BC' : y < 1900 ? (Math.floor(y / 100) * 100) + 's' : (Math.floor(y / 10) * 10) + 's';
window.S88C.def({ id: 'band.sort', scope: 'band', label: (c, a) => 'SORT BY ' + a.col, noIcon: 'its column', tip: (c, a) => 'Sort the genres by ' + String(a.col).toLowerCase(), when: (c, a) => COLS.some(k => k[0] === a.col),
  gen: (c, r) => ({ col: COLS[Math.floor(r() * COLS.length)][0] }), run: (c, a) => { const B = U.band; if (B.sort === a.col) B.desc = B.desc ? 0 : 1; else { B.sort = a.col; B.desc = 0; } } });
function genreList(list, x, y, w, h) {
  const B = U.band, col = COLS.find(k => k[0] === B.sort) || COLS[3], key = col[1], dir = B.desc ? -1 : 1, rows = [];
  if (col[0] === 'FAMILY') {
    for (const f of famList) {
      rows.push({ fam: f });
      const fam = list.filter(g => g.family === f), names = new Set(fam.map(g => g.name));
      const roots = fam.filter(g => !g.parent || !names.has(String(g.parent).toUpperCase()));
      const add = (g, depth) => { rows.push({ g, depth }); fam.filter(k => String(k.parent || '').toUpperCase() === g.name).forEach(k => add(k, depth + 1)); };
      roots.forEach(g => add(g, 0));
    }
    if (dir < 0) rows.reverse();
  } else {
    const val = g => key === 'year' ? yearOf(g) : g[key];
    const sorted = list.slice().sort((a, b) => { const va = val(a), vb = val(b); if (va == null && vb == null) return a.name < b.name ? -1 : 1; if (va == null) return 1; if (vb == null) return -1; return (va < vb ? -1 : va > vb ? 1 : a.name < b.name ? -1 : 1) * dir; });
    let last = null;
    for (const g of sorted) { if (key === 'year') { const e = era(yearOf(g)); if (e !== last) { rows.push({ fam: e }); last = e; } } rows.push({ g, depth: 0 }); }
  }
  // the header: a button a column, the sorted one with a pixel arrow
  const cx = []; let xx = x; for (const k of COLS) { const cw = Math.floor((w - 14) * k[2]); cx.push([xx, cw]); xx += cw; }
  COLS.forEach((k, i) => {
    const [hx, hw] = cx[i], on = col === k;
    K.button('bd.sort' + i, hx, y, hw - 2, 16, { cmd: 'band.sort', args: { col: k[0] }, label: k[0], font: 'small', col: 'select', on });
    if (on) { const ax = hx + hw - 12, ay = y + 6; for (let r = 0; r < 4; ++r) G.fill(ax + (B.desc ? r : 3 - r), ay + r, 7 - 2 * (B.desc ? r : 3 - r), 1, 'white'); }
  });
  const selRow = rows.findIndex(rw => rw.g && rw.g.name === U.band.genre);
  // a genre picked by name (search, ANY): its row brought into view
  if (B.reveal && selRow >= 0) { const sc = K.scrolls['bd.list'] = K.scrolls['bd.list'] || { v: 0 }, vis = Math.floor((h - 20) / 18); if (selRow < sc.v || selRow >= sc.v + vis) sc.v = Math.max(0, selRow - (vis >> 1)); B.reveal = null; }
  const inJ = new Set(journey());
  K.list('bd.list', x, y + 19, w, h - 19, { n: rows.length, rowH: 18, sel: selRow, cmd: 'band.pick', cmds: ['band.pick', 'band.journeyAdd'],
    draw: (i, lx, yy, ww, hh, hv, sel) => { const rw = rows[i]; if (rw.fam) { G.fill(lx, yy, ww, hh, 'g3'); K.label('bd.lf' + i, lx + 8, yy + hh / 2, ww - 16, rw.fam, 'white', 'small'); return; }
      const g = rw.g, ink = sel ? 'white' : 'ink', dim = sel ? 'white' : 'g5';
      G.fill(lx + 4 + rw.depth * 14, yy + 6, 6, 6, famCol(g.family)); if (rw.depth) G.fill(lx + rw.depth * 14, yy + 9, 6, 1, 'g6');
      if (inJ.has(g.name)) K.label('bd.lj' + i, cx[0][0] + cx[0][1] - 20, yy + hh / 2, 16, String(journey().indexOf(g.name) + 1), 'amber', 'small', 'right');
      K.elide('bd.lg' + i, lx + 14 + rw.depth * 14, yy + hh / 2, cx[0][1] - 36 - rw.depth * 14, g.name, ink);
      K.elide('bd.ly' + i, cx[1][0] + 2, yy + hh / 2, cx[1][1] - 4, yearText(g), dim, 'small');
      K.elide('bd.lp' + i, cx[2][0] + 2, yy + hh / 2, cx[2][1] - 4, String(g.place || '·').toUpperCase(), dim, 'small');
      K.elide('bd.lfm' + i, cx[3][0] + 2, yy + hh / 2, cx[3][1] - 4, g.family || '', dim, 'small');
      K.elide('bd.lb' + i, cx[4][0] + 2, yy + hh / 2, cx[4][1] - 4, String(g.bpm || ''), dim, 'small');
      K.elide('bd.lm' + i, cx[5][0] + 2, yy + hh / 2, cx[5][1] - 4, g.mode || '', dim, 'small'); },
    click: i => { if (rows[i].g) C.exec('band.pick', { name: rows[i].g.name }); }, dbl: i => { if (rows[i].g) C.exec('band.journeyAdd', { name: rows[i].g.name }); },
    tip: i => rows[i].g ? rows[i].g.name + (yearOf(rows[i].g) != null ? ', ' + yearText(rows[i].g) : '') + (rows[i].g.place ? ', ' + rows[i].g.place : '') + ': click to pick, double-click for the journey' : rows[i].fam });
}

// ======================================================================= the genre, the band, BUILD, the journey, MORE LIKE
function panel(x, y, w, h) {
  const name = U.band.genre, rec = name ? genreRec(name) : null, g = name ? byName.get(name) : null;
  const r = K.panel(x, y, w, h, name || 'PICK A GENRE', { col: g ? famCol(g.family) + (G.C[famCol(g.family) + 'd'] ? 'd' : '') : 'g3', icon: 'star' });
  if (!rec) { K.label('bd.none', r.x, r.y + 10, r.w, 'Pick a genre in the list.', 'g4'); return; }
  K.label('bd.fam', r.x, r.y + 6, r.w, (g && g.family || '') + (rec.parent ? ' · FROM ' + String(rec.parent).toUpperCase() : ''), 'g4', 'small');
  K.label('bd.meta', r.x, r.y + 20, r.w, (rec.bpm || '?') + ' BPM · ' + (M.NOTE_NAMES[rec.key || 0] || '') + ' ' + (rec.mode || '') + (rec.swing ? ' · SWING ' + rec.swing : '') + (rec.plan ? ' · ' + rec.plan : ''), 'ink');
  const bandL = bandOf(rec);
  K.label('bd.who', r.x, r.y + 36, r.w, bandL.length ? 'THE BAND: ' + bandL.map(b => b[1]).join(' · ') : 'THE BAND: DRUMS, BASS, KEYS, LEAD', 'g3', 'small');
  // the themes
  let yy = r.y + 48; U.band.themes = U.band.themes || themesOf(rec);
  // the drummer's lanes: a row a lane, click a step for a hit, again for an accent, again for nothing
  { const lanes = parseLanes(U.band.themes[0]), n = Math.max(16, ...Object.values(lanes).map(l => l.length)), lx = r.x + 46, lw = r.w - 46, cw = lw / n, rh = 6;
    K.label('bd.tl0', r.x, yy + 4, 44, 'DRUMS', 'ink', 'small');
    LANES.split('').forEach((ln, li) => {
      const row = lanes[ln] || '', ly = yy + li * (rh + 1);
      K.label('bd.ln' + ln, r.x + 34, ly + rh / 2, 10, ln, row ? 'ink' : 'g8', 'small');
      for (let st = 0; st < n; ++st) { const ch = row[st] || '.'; G.fill(lx + st * cw, ly, cw - 1, rh, ch === 'X' ? 'accent' : ch === 'x' ? G.TRACK[0] : st % 4 ? 'g10' : 'g9'); }
    });
    K.region(lx, yy, lw, 8 * (rh + 1), { id: 'bd.lanes', cursor: 'finger', cmd: 'band.drumStep', tip: 'Drum theme. Click a step: hit, accent, off',
      click: (mx, my) => C.exec('band.drumStep', { st: clamp(Math.floor((mx - lx) / cw), 0, n - 1), lane: clamp(Math.floor((my - yy) / (rh + 1)), 0, 7), n }) });
    yy += 8 * (rh + 1) + 6; }
  ROLES.forEach((role, k) => {
    if (k === 0) return;
    K.label('bd.tl' + k, r.x, yy + 9, 44, role, 'ink', 'small');
    K.textField('bd.th' + k, r.x + 46, yy, r.w - 46, 18, { cmd: 'band.theme', get: () => U.band.themes[k], set: v => C.exec('band.theme', { k, value: v }), upper: false, allowEmpty: true, max: 32, elide: true, tip: role + "'s theme, a character a step: a dot rests, a digit is a degree", font: 'ui' });
    themeGrid(U.band.themes[k], r.x + 46, yy + 20, r.w - 46, 8, k);
    yy += 30;
  });
  K.field('bd.seed', r.x, yy, 110, 18, { cmd: 'band.seed', label: 'SEED', get: () => U.band.seed, set: v => C.exec('band.seed', { value: v }), min: 1, max: 9999, def: 1, tip: C.tipOf('band.seed') });
  K.button('bd.reseed', r.x + 114, yy, 24, 18, { cmd: 'band.seed', args: { roll: true }, icon: 'dice', label: '', tip: 'Random seed' });
  // who plays, how long, what the singer sings (section 28)
  LENGTHS.forEach((L, i) => { const lw = (r.w - 144) / 3; K.button('bd.len' + i, r.x + 144 + i * lw, yy, lw - 2, 18, { cmd: 'band.length', args: { value: L }, label: L, font: 'small', col: 'select', on: bandLength() === L }); });
  yy += 22;
  ROLES.forEach((role, m) => { const mw = r.w / 4; K.button('bd.mem' + m, r.x + m * mw, yy, mw - 2, 18, { cmd: 'band.member', args: { m }, label: role, font: 'small', col: 'select', on: !!bandMembers()[m] }); });
  yy += 22;
  K.textField('bd.lyric', r.x, yy, r.w, 18, { cmd: 'band.lyric', get: () => U.band.lyric || '', set: v => C.exec('band.lyric', { value: v }), upper: false, allowEmpty: true, max: 240, elide: true, placeholder: 'lyric (empty: the style\'s words)', tip: C.tipOf('band.lyric'), font: 'ui' });
  yy += 24;
  K.button('bd.build', r.x, yy, r.w, 28, { cmd: 'band.build', args: { genre: name }, label: 'BUILD A ' + name + ' SONG', face: 'plusDk', inkOff: 'white', font: 'head' });
  yy += 32;
  // the journey: the genres picked, in order (a section each)
  const J = journey();
  K.label('bd.jl', r.x, yy + 6, r.w, 'OR A JOURNEY, A SECTION A GENRE', 'g4', 'small'); yy += 14;
  K.button('bd.jadd', r.x, yy, (r.w - 4) / 2, 18, { cmd: 'band.journeyAdd', args: { name }, icon: 'plus', label: 'ADD ' + name });
  K.button('bd.jclr', r.x + (r.w + 4) / 2, yy, (r.w - 4) / 2, 18, { cmd: 'band.journeyClear', icon: 'del', label: 'CLEAR' });
  yy += 22;
  G.well(r.x, yy, r.w, 20, 'well');
  if (!J.length) K.label('bd.jnone', r.x + 6, yy + 10, r.w - 12, 'NO GENRES YET', 'g6', 'small');
  else { // a chip a genre (click: out); the ones that do not fit, counted
    let jx = r.x + 3, shown = 0;
    J.forEach((n, i) => { const tw = Math.ceil(G.tw((i + 1) + ' ' + n, 'small')) + 22; if (shown < i || jx + tw > r.x + r.w - 30) return; K.button('bd.j' + i, jx, yy + 2, tw, 16, { cmd: 'band.journeyDrop', args: { i }, label: (i + 1) + ' ' + n, font: 'small', col: 'amber', ink: 'ink', icon: null }); jx += tw + 2; ++shown; });
    if (shown < J.length) K.label('bd.jmore', r.x + r.w - 28, yy + 10, 26, '+' + (J.length - shown), 'g11', 'small', 'right'); }
  yy += 22;
  K.button('bd.jgo', r.x, yy, r.w, 22, { cmd: 'band.buildJourney', args: { names: J.slice() }, icon: 'pBand', label: 'BUILD THE JOURNEY', face: 'plus' });
  yy += 26;
  // MORE LIKE: this song moved toward the genre by an amount (section 18); with JOURNEY, through the journey's genres
  const ml = ML();
  K.label('bd.mll', r.x, yy + 6, r.w, 'MORE LIKE ' + name, 'g4', 'small'); yy += 14;
  K.slider('bd.mla', r.x, yy, r.w, 18, { cmd: 'band.mlAmount', label: 'AMOUNT', lw: 52, vw: 34, min: 0, max: 100, def: 50, col: 'accent', get: () => ml.amount, set: v => C.exec('band.mlAmount', { value: v }), fmt: v => Math.round(v) + '%', tip: C.tipOf('band.mlAmount') });
  yy += 22;
  K.button('bd.mlj', r.x, yy, (r.w - 4) / 2, 18, { cmd: 'band.mlJourney' });
  K.button('bd.mlr', r.x + (r.w + 4) / 2, yy, (r.w - 4) / 2, 18, { cmd: 'band.moreLike', args: { genre: name, reroll: true }, icon: 'dice', label: 'RE-ROLL' });
  yy += 22;
  K.button('bd.ml', r.x, yy, r.w, 22, { cmd: 'band.moreLike', args: { genre: name }, icon: 'star', label: (ml.journey ? 'A JOURNEY TO ' : 'MORE LIKE ') + name + ' ' + Math.round(ml.amount) + '%', face: 'plus' });
}
const ML = () => U.band.ml || (U.band.ml = { amount: 50, journey: 0, seed: 1 });
// COMPOSE's members (drums, bass, keys, lead: on or off), length (LOOP: the peak alone; SHORT: 32 bars at most; FULL) and lyric
const LENGTHS = ['LOOP', 'SHORT', 'FULL'];
const bandMembers = () => (Array.isArray(U.band.members) && U.band.members.length === 4 ? U.band.members : (U.band.members = [1, 1, 1, 1]));
const bandLength = () => LENGTHS.includes(U.band.length) ? U.band.length : 'FULL';
const buildOpts = () => { const L = bandLength(); return { members: bandMembers().map((on, m) => on ? m : -1), whole: L !== 'LOOP', bars: L === 'SHORT' ? 32 : undefined, lyric: String(U.band.lyric || '').trim() || undefined }; };
// MORE LIKE: the band moves the song (one undo step); what it inferred, said
// SMART MIX last, before the screen takes it (one undo): the target's mix profile; a journey section by section, each
// against its own genre's (B.journeyMix: the opening's levels, LEVEL lanes where a section differs, the master once)
async function moreLike(name, reroll) {
  const band = L.band(), ml = ML();
  if (!band.moreLike) { K.say('MORE LIKE is not available'); return; }
  if (reroll) ml.seed = 1 + Math.floor(Math.random() * 9999);
  try {
    let out = band.moreLike(JSON.parse(JSON.stringify(M.song)), { genre: name, amount: ml.amount, seed: ml.seed, journey: !!ml.journey, via: ml.journey ? journey().slice() : [] });
    const i = out.band && out.band.moreLike;
    if (ml.amount > 0 && i && i.journey && band.journeyMix && M.smartMix && M.call) // (a journey: each section against its own genre's profile)
      out = await band.journeyMix(out, (songJson, profile, extra) => M.call('smartMix', Object.assign({ song: songJson, profile }, extra || {})));
    else if (ml.amount > 0) out = await smartMixBuilt(out, name);
    V.setSong(out); toArrange();
    K.say((i && i.journey ? 'JOURNEY FROM ' + i.from + ' TO ' : (i && i.inferred ? 'FROM ' + i.from + ', ' : '') + 'MORE LIKE ') + name + ' ' + Math.round(ml.amount) + '%');
  } catch (e) { K.say("Couldn't: " + e.message); }
}
function themeGrid(t, x, y, w, h, k) {
  const s = String(t || ''), n = Math.max(16, Math.min(32, s.length)), cw = w / n;
  for (let i = 0; i < n; ++i) { const ch = s[i] || '.'; const on = ch !== '.' && ch !== ' '; G.fill(x + i * cw, y, cw - 1, h, on ? (ch === '-' ? G.TRACK[k * 2] + 'd' : G.TRACK[k * 2]) : 'g10'); }
}
// SMART MIX on a song the band just made, before the screen takes it (so BUILD stays one undo step): the engine's
// smartMix (src/stellate88/SmartMix.h) on that song with the genre's profile (B.smartProfile: its roleDb are offsets
// on SMART MIX's places, its eq and dyn the EQ's and the inserts' lean), its ops applied here. The composer's own hook (B.smartMix, called inside build) cannot wait for
// the engine, so the screen does it as BUILD's last step. Without an engine (node, a stub): the song as it is.
async function smartMixBuilt(song, genre) {
  if (!M.smartMix || !M.call) return song;
  try {
    // (B.smartMixOpts, docs/STELLATE88.md 25: the genre's profile, B.smartProfile's places, EQ and dynamics, with the
    // style's loudness, limiting and space)
    const band = L.band(), profile = band.smartProfile ? band.smartProfile(genre) : band.mixProfile ? band.mixProfile(genre) : null;
    const opts = band.smartMixOpts ? band.smartMixOpts(genre) : { profile: profile ? (band.smartProfile ? profile : { roleDb: profile.roleDb }) : undefined };
    const r = await M.call('smartMix', Object.assign({ song: JSON.stringify(song) }, opts));
    if (r && Array.isArray(r.ops) && r.ops.length) return window.S88Ops.applyAll(song, r.ops);
  } catch (e) { /* the song as the band made it */ }
  return song;
}
// BUILD: a whole new song for the genre (its own tracks and sounds, effects, tempo, scenes and chords), replacing
// this one outright: one undo step brings it back (the command band.build)
async function build(name) {
  const band = L.band();
  try {
    // a blank song of just the band (drums, bass, keys, lead) for the composer to fill: nothing of the old one stays
    const blank = V.INIT.song(); blank.tracks = [blank.tracks[0], blank.tracks[1], blank.tracks[2], blank.tracks[5]].map((t, i) => Object.assign(t, { name: ['DRUMS', 'BASS', 'KEYS', 'LEAD'][i], midiCh: i + 1 }));
    blank.scenes[0].pats = [0, 0, 0, 0];
    const themes = U.band.themes ? U.band.themes.slice(0, 4) : undefined, fresh = window.S88Schema.toV2(window.S88Schema.migrate(blank));
    let out = band.stub ? null : await band.build(fresh, Object.assign({ genre: name, themes, seed: U.band.seed }, buildOpts()));
    if (!out) out = stubBuild(name);
    let song = typeof out === 'string' ? JSON.parse(out) : out;
    song.band = Object.assign({}, song.band || {}, { genre: name, seed: U.band.seed });
    song = await smartMixBuilt(song, name);
    V.setSong(song); toArrange();
    K.say('Built ' + name);
  } catch (e) { K.say("Couldn't build: " + e.message); }
}
V.bandBuild = build;
// JOURNEY: a new song through the genres in order, a section each, a track a member, its sounds changing by program
async function buildJourney(names) {
  const band = L.band();
  if (!band.buildJourney) { K.say('The composer cannot do that yet'); return; }
  try {
    let song = band.buildJourney(null, { genres: names, seed: U.band.seed });
    song = await smartMixBuilt(song, names[names.length - 1]);
    V.setSong(song); toArrange(); K.say('Built a journey through ' + names.length + ' genres');
  } catch (e) { K.say("Couldn't build: " + e.message); }
}
V.bandJourney = buildJourney;
V.band = { genres, COLS, famCol, genreRec, select, ROLES, ML, LENGTHS, bandMembers, bandLength, yearText: g => yearText(g), parseLanes, LANES }; // (LO-RES's COMPOSE shows them too)
const pickArgs = (c, r) => { const gl = L.band().genres(); return gl.length ? { name: gl[rnd(r, gl.length)].name } : null; };
C.defs('band', [
  { id: 'band.search', label: 'SEARCH A GENRE', noIcon: 'text', tip: 'Type a genre and press return: the list goes to it', gen: (c, r) => ({ value: ['HOUSE', 'DUB', 'GREG', 'X'][rnd(r, 4)] }),
    run: (c, a) => { U.band.q = String(a.value || ''); const v = U.band.q.toUpperCase(), list = genres(), hit = v && (list.find(g => g.name.startsWith(v)) || list.find(g => g.name.includes(v))); if (hit) select(hit.name); } },
  { id: 'band.any', label: 'ANY GENRE', icon: 'dice', tip: 'A random genre', gen: () => ({}), run: () => { const list = genres(), g = list[Math.floor(Math.random() * list.length)]; if (g) select(g.name); } },
  { id: 'band.pick', label: 'A GENRE', icon: 'star', when: (c, a) => !!genres().find(g => g.name === a.name), tip: 'Pick this genre', gen: pickArgs,
    run: (c, a) => { select(a.name); U.band.reveal = null; } },
  { id: 'band.journeyAdd', label: (c, a) => 'ADD ' + (a.name || 'A GENRE') + ' TO THE JOURNEY', icon: 'plus', when: (c, a) => !!genres().find(g => g.name === a.name) && journey().length < JMAX && journey()[journey().length - 1] !== a.name,
    tip: (c, a) => (a.name || 'The genre') + ' as the journey\'s next section', gen: pickArgs, run: (c, a) => { journey().push(a.name); } },
  { id: 'band.journeyDrop', label: (c, a) => 'TAKE OUT ' + (journey()[a.i] || ''), icon: 'del', when: (c, a) => a.i >= 0 && a.i < journey().length, tip: 'Take this genre out of the journey',
    gen: (c, r) => journey().length ? { i: rnd(r, journey().length) } : null, run: (c, a) => { journey().splice(a.i, 1); } },
  { id: 'band.journeyClear', label: 'CLEAR THE JOURNEY', icon: 'del', tip: 'Start the journey again', gen: () => ({}), run: () => { U.band.journey = []; } },
  { id: 'band.buildJourney', label: 'BUILD THE JOURNEY', icon: 'pBand', when: (c, a) => Array.isArray(a.names) && a.names.length >= 2 && a.names.every(n => !!genres().find(g => g.name === n)),
    tip: 'Replace this song with one through these genres, a section each', gen: (c, r) => { const gl = genres(); return gl.length > 1 ? { names: [gl[rnd(r, gl.length)].name, gl[rnd(r, gl.length)].name] } : null; },
    run: (c, a) => buildJourney(a.names).then(() => null) },
  { id: 'band.drumStep', label: 'A DRUM STEP', noIcon: 'a grid', when: (c, a) => !!U.band.themes && a.lane >= 0 && a.lane < 8 && a.st >= 0, tip: 'A step of the drummer\'s theme: a hit, then an accent, then nothing', gen: (c, r) => ({ st: rnd(r, 16), lane: rnd(r, 8), n: 16 }),
    run: (c, a) => { const lanes = parseLanes(U.band.themes[0] || ''), n = a.n || 16, ln = LANES[a.lane], row = (lanes[ln] || '.'.repeat(n)).padEnd(n, '.').split(''); row[a.st] = row[a.st] === '.' ? 'x' : row[a.st] === 'x' ? 'X' : '.'; lanes[ln] = row.join(''); U.band.themes[0] = lanesToText(lanes); } },
  { id: 'band.theme', label: 'A MEMBER\'S THEME', noIcon: 'text', when: (c, a) => !!U.band.themes && a.k >= 1 && a.k < 4, tip: 'A theme, a character a step: a dot rests, a digit is a degree', gen: (c, r) => ({ k: 1 + rnd(r, 3), value: ['1-..5-..', '..3-..3-', '5-3-1---'][rnd(r, 3)] }), run: (c, a) => { U.band.themes[a.k] = String(a.value).slice(0, 32); } },
  { id: 'band.member', label: (c, a) => (bandMembers()[a.m] ? 'LEAVE OUT THE ' : 'BRING IN THE ') + (ROLES[a.m] || ''), short: (c, a) => ROLES[a.m] || '', noIcon: 'a toggle', on: (c, a) => !!bandMembers()[a.m], when: (c, a) => a.m >= 0 && a.m < 4,
    tip: 'Who plays in the song BUILD makes: drums, bass, keys, lead (one at least)', gen: (c, r) => ({ m: rnd(r, 4) }),
    run: (c, a) => { const ms = bandMembers().slice(); ms[a.m] = ms[a.m] ? 0 : 1; if (ms.some(Boolean)) U.band.members = ms; else K.say('One member at least'); } },
  { id: 'band.length', label: (c, a) => 'LENGTH: ' + a.value, noIcon: 'a choice', on: (c, a) => bandLength() === a.value, when: (c, a) => LENGTHS.includes(a.value),
    tip: 'How long a song BUILD makes: LOOP the peak alone, SHORT 32 bars at most, FULL the whole form', gen: (c, r) => ({ value: LENGTHS[rnd(r, 3)] }), run: (c, a) => { U.band.length = a.value; } },
  { id: 'band.lyric', label: 'THE LYRIC', noIcon: 'text', tip: 'What the singer sings in the song BUILD makes, a syllable a note (empty: the words of the genre\'s style)', gen: (c, r) => ({ value: ['', 'here we go again', 'sing a song of night'][rnd(r, 3)] }),
    run: (c, a) => { U.band.lyric = String(a.value || '').slice(0, 240); } },
  { id: 'band.seed', label: 'THE SEED', noIcon: 'a number', tip: 'The same seed builds the same song', gen: (c, r) => r() < 0.5 ? { roll: true } : { value: 1 + rnd(r, 9999) }, run: (c, a) => { U.band.seed = a.roll ? 1 + Math.floor(Math.random() * 9999) : clamp(a.value | 0, 1, 9999); } },
  { id: 'band.mlAmount', label: 'MORE LIKE: HOW MUCH', noIcon: 'a slider', tip: 'How far toward the genre, 0 the song as it is, 100 the genre playing it', gen: (c, r) => ({ value: rnd(r, 101) }), run: (c, a) => { ML().amount = clamp(+a.value || 0, 0, 100); } },
  { id: 'band.mlJourney', label: 'JOURNEY', short: 'JOURNEY', icon: 'right', on: () => !!ML().journey, tip: "The song's sections go through the journey's genres to this one", gen: () => ({}), run: () => { ML().journey = ML().journey ? 0 : 1; } },
  { id: 'band.moreLike', label: (c, a) => (a.reroll ? 'RE-ROLL: ' : '') + 'MORE LIKE ' + (a.genre || ''), icon: 'star', when: (c, a) => !!a.genre && !!genres().find(g => g.name === a.genre),
    tip: (c, a) => 'This song more like ' + a.genre + (a.reroll ? ', a new seed' : '') + ': undo brings it back',
    gen: (c, r) => { const x = pickArgs(c, r); return x ? { genre: x.name, reroll: r() < 0.3 } : null; }, run: (c, a) => moreLike(a.genre, !!a.reroll).then(() => null) },
]);
// without the composer: the genre's tempo, key and chords on an empty song
function stubBuild(name) {
  const rec = genreRec(name) || {}, s = V.INIT.song();
  s.name = name.slice(0, 20); s.bpm = rec.bpm || 120; s.swing = rec.swing ? clamp(50 + rec.swing, 50, 75) : 50; s.key = rec.key || 0;
  s.band = { genre: name, seed: U.band.seed };
  return s;
}
})();
