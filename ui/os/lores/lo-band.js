// STELLATE 88: LO-RES BAND (spec 13.6, 13.7; HI-RES's BAND, the Stellate composer). GENRES: every genre, as a list (a
// search typed with the keyboard, ANY, sorted by a column) or as the star map (drag to look around, a tap picks a
// star; PATH: drag across the stars). BUILD: the genre picked, its drummer's lanes and the others' themes, the seed,
// and BUILD A SONG. MORE LIKE: this song moved toward the genre by an amount, or one member of the genre added.
// JOURNEY: a path of genres, a song along it, or MORE LIKE travelling through it.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, V = window.S88V, U = V.U, C = window.S88C, L = window.S88L, LO = V.lo;
const clamp = K.clamp;
const Bd = () => V.band;
const B = (cmd, args, label, icon, o) => ({ btn: Object.assign({ cmd, args, label, icon: icon || null }, o || {}) });
const wfix = rows => rows.map(rw => rw && rw.row ? Object.assign(rw, { row: rw.row.map(c => c && c.btn && c.btn.w ? Object.assign({ w: c.btn.w }, c) : c) }) : rw);
const genre = () => { const list = Bd().genres(); if (!U.band.genre && list.length) Bd().select((M.song.band && M.song.band.genre) || list[0].name); return U.band.genre; };

// the genres in the order the list is sorted (by family: a heading a family)
function sorted() {
  const list = Bd().genres(), Bs = U.band, col = Bd().COLS.find(k => k[0] === Bs.sort) || Bd().COLS[0], key = col[1], dir = Bs.desc ? -1 : 1, q = (Bs.q || '').toUpperCase().trim();
  const shown = q ? list.filter(g => g.name.includes(q)) : list;
  if (Bs.sort === 'FAMILY' && !q) { const out = []; [...new Set(shown.map(g => g.family))].sort().forEach(f => { out.push({ head: f }); shown.filter(g => g.family === f).sort((a, b) => a.name < b.name ? -1 : 1).forEach(g => out.push(g)); }); return dir < 0 ? out.reverse() : out; }
  const val = g => key === 'year' ? (Array.isArray(g.year) ? g.year[0] : g.year) : g[key];
  return shown.slice().sort((a, b) => { const va = val(a), vb = val(b); if (va == null && vb == null) return a.name < b.name ? -1 : 1; if (va == null) return 1; if (vb == null) return -1; return (va < vb ? -1 : va > vb ? 1 : a.name < b.name ? -1 : 1) * dir; });
}
const rowsOf = (cmd, extra) => sorted().map(g => g.head ? { head: g.head } : { label: g.name, hint: String(g.bpm || ''), col: Bd().famCol(g.family), on: g.name === U.band.genre || (extra && extra(g)), cmd, args: { name: g.name } });

// ======================================================================= GENRES: the list, or the map
function genres(r, p) {
  const b = LO.header(r, p), x = b.x + 2, w = b.w - 4, sel = genre();
  const cs = K.cols(x, w, ['2fr', '1fr', '1fr', '1fr'], 2);
  K.textField('lo.bd.q', cs[0][0], b.y, cs[0][1], 26, { cmd: 'band.search', get: () => U.band.q || '', set: v => C.exec('band.search', { value: v }), allowEmpty: true, upper: false, max: 24, font: 'small', elide: true, placeholder: 'SEARCH', title: 'SEARCH A GENRE', tip: C.tipOf('band.search') });
  LO.btn('lo.bd.any', cs[1][0], b.y, cs[1][1], 26, { cmd: 'band.any', label: 'ANY', icon: 'dice' });
  LO.btn('lo.bd.sort', cs[2][0], b.y, cs[2][1], 26, { cmd: 'lo.sheet', args: { kind: 'bandSort' }, label: U.band.sort || 'SORT', icon: 'caret', tip: 'Sort the genres: by name, year, place, family, tempo, mode' });
  const mapOn = !U.band.list;
  LO.btn('lo.bd.view', cs[3][0], b.y, cs[3][1], 26, { cmd: 'band.view', args: { v: mapOn ? 1 : 0 }, label: mapOn ? 'LIST' : 'MAP', icon: mapOn ? 'folder' : 'star', on: false, tip: mapOn ? 'The genres as a list' : 'The genres as a star map' });
  const rr = { x: b.x, y: b.y + 28, w: b.w, h: b.h - 28 };
  if (mapOn) map(rr); else LO.list('lo.bd.l', rr, rowsOf('band.pick'));
  void sel;
}
LO.SHEETS.bandSort = () => ({ title: 'SORT THE GENRES', items: V.band.COLS.map(([col]) => ({ label: col + (U.band.sort === col ? (U.band.desc ? ' DOWN' : ' UP') : ''), cmd: 'band.sort', args: { col }, on: U.band.sort === col })) });

// the star map (HI-RES's, drawn as a picture) and LO-RES's own controls on it: LOOK or PATH, zoom
function map(r) {
  const list = Bd().genres(), v = U.band.view, tool = U.band.tool || 0, x = r.x + 2, y = r.y, w = r.w - 4, h = r.h - 1;
  LO.look(() => Bd().map(list, x, y, w, h));
  const cs = K.cols(x + 2, w - 4, ['1fr', '1fr', 30, 30], 2);
  LO.btn('lo.bd.look', cs[0][0], y + 1, cs[0][1], 26, { cmd: 'band.tool', args: { v: 0 }, col: 'select' });
  LO.btn('lo.bd.path', cs[1][0], y + 1, cs[1][1], 26, { cmd: 'band.tool', args: { v: 1 }, col: 'select' });
  LO.btn('lo.bd.zout', cs[2][0], y + 1, cs[2][1], 26, { cmd: 'band.zoom', args: { d: -1 }, label: '' });
  LO.btn('lo.bd.zin', cs[3][0], y + 1, cs[3][1], 26, { cmd: 'band.zoom', args: { d: 1 }, label: '' });
  const my = y + 29, mh = h - 29, k = () => v.z * Math.min(w, h), sx = nx => x + w / 2 + (nx - v.cx) * k(), sy = ny => y + h / 2 + (ny - v.cy) * k();
  const near = (mx, mmy, d) => { let best = null, bd = d * d; for (const g of list) { const dx = sx(g.nx) - mx, dy = sy(g.ny) - mmy, q = dx * dx + dy * dy; if (q < bd) { bd = q; best = g; } } return best; };
  K.region(x, my, w, mh, { id: 'lo.bd.map', cursor: tool ? 'pencil' : 'hand', cmds: ['band.pan', 'band.pick', 'band.pathStar', 'band.buildPath'], tip: tool ? 'PATH: drag across the stars. Let go to build a song along them' : 'The genres: drag to look around, tap a star to pick it',
    down: () => { K.drag.cx = v.cx; K.drag.cy = v.cy; if (tool) U.band.path = []; },
    move: (mx, mmy) => { const d = K.drag; if (!tool) { C.exec('band.pan', { cx: d.cx - (mx - d.x0) / k(), cy: d.cy - (mmy - d.y0) / k() }); return; }
      const g = near(mx, mmy, 10); if (g && U.band.path[U.band.path.length - 1] !== g.name) C.exec('band.pathStar', { name: g.name }); },
    up: (mx, mmy, d) => { if (!d || !d.moved) { const g = near(mx, mmy, 14); if (g) C.exec('band.pick', { name: g.name }); return; } if (tool && U.band.path.length >= 2) C.exec('band.buildPath', { names: U.band.path.slice() }); } });
}

// ======================================================================= BUILD: the genre's band, its themes, the seed
function build(r, p) {
  const b = LO.header(r, p), name = genre(), rec = name ? Bd().genreRec(name) : null;
  if (!rec) { K.label('lo.bd.none', b.x + 6, b.y + 14, b.w - 12, 'PICK A GENRE FIRST', 'g5', 'small'); return; }
  U.band.themes = U.band.themes || ['', '', '', ''];
  const lanes = Bd().parseLanes(U.band.themes[0] || ''), n = Math.max(16, ...Object.values(lanes).map(l => l.length)), LN = Bd().LANES;
  const rows = [
    { text: name + ' · ' + (rec.bpm || '?') + ' BPM · ' + (M.NOTE_NAMES[rec.key || 0] || '') + ' ' + (rec.mode || ''), col: 'ink' },
    { row: [B('band.build', { genre: name }, 'BUILD A ' + name + ' SONG', 'pBand', { face: 'plus', inkOff: 'white', w: '3fr' }), B('lo.view', { page: 'band', v: 'genres' }, 'ANOTHER', 'star')] },
    { head: 'THE DRUMMER: TAP A STEP FOR A HIT, AGAIN FOR AN ACCENT' },
    { h: 8 * 13, draw: (x, y, w, h) => {
      const lw = 14, cw = (w - lw) / n, rh = 13;
      LN.split('').forEach((ln, li) => { const row = lanes[ln] || '', ly = y + li * rh;
        K.label('lo.bd.ln' + ln, x + 2, ly + rh / 2, lw - 2, ln, row ? 'ink' : 'g7', 'small');
        for (let st = 0; st < n; ++st) { const ch = row[st] || '.'; G.fill(x + lw + st * cw, ly, cw - 1, rh - 1, ch === 'X' ? 'accent' : ch === 'x' ? G.TRACK[0] : st % 4 ? 'g10' : 'g9'); } });
      K.region(x + lw, y, w - lw, h, { id: 'lo.bd.lanes', cursor: 'finger', cmd: 'band.drumStep', tip: "The drummer's lanes: kick, snare, clap, hat, open hat, tom, rim, bell. Tap a step",
        click: (mx, my, d) => { if (d && d.moved) return; C.exec('band.drumStep', { st: clamp(Math.floor((mx - x - lw) / cw), 0, n - 1), lane: clamp(Math.floor((my - y) / rh), 0, 7), n }); } });
    } },
    { head: 'THE OTHERS: A DOT RESTS, 1 TO 9 ARE THE SCALE' },
    ...[1, 2, 3].map(k => ({ row: [{ label: Bd().ROLES[k], w: 44 }, { draw: (x, y, w, h) => K.textField('lo.bd.th' + k, x, y, w, h, { cmd: 'band.theme', get: () => U.band.themes[k], set: v => C.exec('band.theme', { k, value: v }), upper: false, allowEmpty: true, max: 32, font: 'small', elide: true, title: Bd().ROLES[k] + "'S THEME", tip: Bd().ROLES[k] + "'s theme: tap to type it" }) }] })),
    { h: 30, row: [{ draw: (x, y, w, h) => LO.num('lo.bd.seed', x, y, w, h, { cmd: 'band.seed', get: () => U.band.seed, set: v => C.exec('band.seed', { value: v }), min: 1, max: 9999, step: 1, def: 1, tip: C.tipOf('band.seed'), label: 'SEED' }) }, B('band.seed', { roll: true }, 'NEW SEED', 'dice')] },
  ];
  LO.form('lo.bd.b', b, wfix(rows));
}

// ======================================================================= MORE LIKE: this song toward the genre; or one member
LO.opts['band.role'] = () => V.band.ROLES.slice();
LO.gets['band.role'] = () => U.band.addRole | 0;
function moreLike(r, p) {
  const b = LO.header(r, p), name = genre(), ml = Bd().ML();
  if (!name) { K.label('lo.bd.none', b.x + 6, b.y + 14, b.w - 12, 'PICK A GENRE FIRST', 'g5', 'small'); return; }
  U.band.addTrack = clamp(U.band.addTrack, -1, M.song.tracks.length - 1);
  const on = U.band.addTrack >= 0 ? (U.band.addTrack + 1) + ' ' + M.song.tracks[U.band.addTrack].name : 'A NEW TRACK';
  LO.form('lo.bd.m', b, wfix([
    { text: 'THIS SONG, MORE LIKE ' + name, col: 'ink' },
    { draw: (x, y, w, h) => LO.bar('lo.bd.amt', x, y, w, h, { cmd: 'band.mlAmount', get: () => ml.amount, set: v => C.exec('band.mlAmount', { value: v }), min: 0, max: 100, step: 1, def: 50, tip: C.tipOf('band.mlAmount') }, 'HOW MUCH', 'select') },
    { row: [B('band.moreLike', { genre: name }, 'MORE LIKE IT', 'star', { face: 'plus', inkOff: 'white', w: '2fr' }), B('band.moreLike', { genre: name, reroll: true }, 'AGAIN', 'dice'), B('band.mlJourney', {}, 'JOURNEY', 'pencil', { col: 'select' })] },
    { head: 'OR ADD ONE MEMBER OF ' + name },
    { row: [{ pick: 'band.role', label: 'WHO' }, B('lo.sheet', { kind: 'bandTrack' }, 'ON ' + on, 'caret')] },
    { row: [B('band.addMember', { genre: name }, 'ADD THE ' + Bd().ROLES[U.band.addRole | 0], 'plus')] },
  ]));
}
LO.SHEETS.bandTrack = () => ({ title: 'ON WHICH TRACK', items: [{ label: 'A NEW TRACK', icon: 'plus', cmd: 'band.onTrack', args: { value: -1 }, on: U.band.addTrack < 0 }].concat(M.song.tracks.map((t, i) => ({ label: (i + 1) + ' ' + t.name, col: G.TRACK[i % 8], cmd: 'band.onTrack', args: { value: i }, on: U.band.addTrack === i }))) });

// ======================================================================= JOURNEY: a path across the genres
function journey(r, p) {
  const b = LO.header(r, p), path = U.band.path || [], tool = U.band.tool || 0, x = b.x + 2, w = b.w - 4, name = genre();
  const cs = K.cols(x, w, ['1fr', '1fr', '1fr'], 2);
  LO.btn('lo.bd.jdraw', cs[0][0], b.y, cs[0][1], 26, { cmd: 'band.tool', args: { v: 1 }, label: tool ? 'START AGAIN' : 'DRAW A PATH', icon: 'pencil', on: false, tip: tool ? 'A new path: tap the genres in order' : 'Tap the genres in order: the path a song travels' });
  LO.btn('lo.bd.jbuild', cs[1][0], b.y, cs[1][1], 26, { cmd: 'band.buildPath', args: { names: path.slice() }, label: 'BUILD IT', icon: 'pBand', face: path.length >= 2 ? 'plus' : null, inkOff: path.length >= 2 ? 'white' : 'ink' });
  LO.btn('lo.bd.jml', cs[2][0], b.y, cs[2][1], 26, { cmd: 'band.mlJourney', label: 'MORE LIKE', icon: 'star', col: 'select', tip: 'MORE LIKE ' + (name || '') + ' travels through the path, a section a star' });
  K.elide('lo.bd.jp', x + 2, b.y + 34, w - 4, path.length ? 'PATH: ' + path.join(' > ') : tool ? 'TAP THE GENRES IN ORDER' : 'NO PATH. DRAW ONE', path.length ? 'recDk' : 'g5', 'small');
  const rr = { x: b.x, y: b.y + 40, w: b.w, h: b.h - 40 };
  if (tool) LO.list('lo.bd.j', rr, rowsOf('band.pathStar', g => path.includes(g.name)));
  else LO.list('lo.bd.j', rr, rowsOf('band.pick'));
}

LO.add({ key: 'band', name: 'BAND', icon: 'pBand', tab: 'more', hi: 'band', tip: 'BAND: build a song in any genre, or move this one toward one',
  views: [{ key: 'genres', name: 'GENRES', covers: ['band.search', 'band.any', 'band.sort', 'band.view', 'band.pick', 'band.tool', 'band.zoom', 'band.pan', 'band.pathStar', 'band.buildPath'] },
    { key: 'build', name: 'BUILD', covers: ['band.build', 'band.drumStep', 'band.theme', 'band.seed'] },
    { key: 'more', name: 'MORE LIKE', covers: ['band.mlAmount', 'band.moreLike', 'band.mlJourney', 'band.role', 'band.onTrack', 'band.addMember'] },
    { key: 'journey', name: 'JOURNEY', covers: ['band.tool', 'band.pathStar', 'band.buildPath', 'band.mlJourney', 'band.pick'] }],
  draw(r, p) { const v = LO.viewOf('band'); if (v === 'build') build(r, p); else if (v === 'more') moreLike(r, p); else if (v === 'journey') journey(r, p); else genres(r, p); } });
})();
