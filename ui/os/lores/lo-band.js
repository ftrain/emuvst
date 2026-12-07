// STELLATE 88: LO-RES COMPOSE (spec 13.6, 13.7; HI-RES's COMPOSE, the Stellate band; its key is still band). GENRES: every genre, as a list (a
// search typed with the keyboard, ANY, sorted by a column; a tap picks a
// genre). BUILD: the genre picked, its drummer's lanes and the others' themes, the seed,
// and BUILD A SONG. MORE LIKE: this song moved toward the genre by an amount.
// JOURNEY: genres picked from the list in order, a song along them (a section a genre), or MORE LIKE travelling through them.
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

// ======================================================================= GENRES: the list
function genres(r, p) {
  const b = LO.header(r, p), x = b.x + 2, w = b.w - 4;
  const cs = K.cols(x, w, ['2fr', '1fr', '1fr'], 2);
  K.textField('lo.bd.q', cs[0][0], b.y, cs[0][1], 26, { cmd: 'band.search', get: () => U.band.q || '', set: v => C.exec('band.search', { value: v }), allowEmpty: true, upper: false, max: 24, font: 'small', elide: true, placeholder: 'SEARCH', title: 'SEARCH A GENRE', tip: C.tipOf('band.search') });
  LO.btn('lo.bd.any', cs[1][0], b.y, cs[1][1], 26, { cmd: 'band.any', label: 'ANY', icon: 'dice' });
  LO.btn('lo.bd.sort', cs[2][0], b.y, cs[2][1], 26, { cmd: 'lo.sheet', args: { kind: 'bandSort' }, label: U.band.sort || 'SORT', icon: 'caret', tip: 'Sort the genres' });
  LO.list('lo.bd.l', { x: b.x, y: b.y + 28, w: b.w, h: b.h - 28 }, rowsOf('band.pick'));
}
LO.SHEETS.bandSort = () => ({ title: 'SORT THE GENRES', items: V.band.COLS.map(([col]) => ({ label: col + (U.band.sort === col ? (U.band.desc ? ' DOWN' : ' UP') : ''), cmd: 'band.sort', args: { col }, on: U.band.sort === col })) });

// ======================================================================= BUILD: the genre's band, its themes, the seed
function build(r, p) {
  const b = LO.header(r, p), name = genre(), rec = name ? Bd().genreRec(name) : null;
  if (!rec) { K.label('lo.bd.none', b.x + 6, b.y + 14, b.w - 12, 'PICK A GENRE FIRST', 'g5', 'small'); return; }
  U.band.themes = U.band.themes || ['', '', '', ''];
  const lanes = Bd().parseLanes(U.band.themes[0] || ''), n = Math.max(16, ...Object.values(lanes).map(l => l.length)), LN = Bd().LANES;
  const rows = [
    { text: name + ' · ' + (rec.bpm || '?') + ' BPM · ' + (M.NOTE_NAMES[rec.key || 0] || '') + ' ' + (rec.mode || ''), col: 'ink' },
    { row: [B('band.build', { genre: name }, 'BUILD A ' + name + ' SONG', 'pBand', { face: 'plus', inkOff: 'white', w: '3fr' }), B('lo.view', { page: 'band', v: 'genres' }, 'ANOTHER', 'star')] },
    { head: 'DRUMS' },
    { h: 8 * 13, draw: (x, y, w, h) => {
      const lw = 14, cw = (w - lw) / n, rh = 13;
      LN.split('').forEach((ln, li) => { const row = lanes[ln] || '', ly = y + li * rh;
        K.label('lo.bd.ln' + ln, x + 2, ly + rh / 2, lw - 2, ln, row ? 'ink' : 'g7', 'small');
        for (let st = 0; st < n; ++st) { const ch = row[st] || '.'; G.fill(x + lw + st * cw, ly, cw - 1, rh - 1, ch === 'X' ? 'accent' : ch === 'x' ? G.TRACK[0] : st % 4 ? 'g10' : 'g9'); } });
      K.region(x + lw, y, w - lw, h, { id: 'lo.bd.lanes', cursor: 'finger', cmd: 'band.drumStep', tip: "Drum theme. Tap a step: hit, accent, off",
        click: (mx, my, d) => { if (d && d.moved) return; C.exec('band.drumStep', { st: clamp(Math.floor((mx - x - lw) / cw), 0, n - 1), lane: clamp(Math.floor((my - y) / rh), 0, 7), n }); } });
    } },
    { head: 'WHO PLAYS, HOW LONG' },
    { row: Bd().ROLES.map((role, m) => B('band.member', { m }, role, null, { col: 'select', on: !!Bd().bandMembers()[m] })) },
    { row: Bd().LENGTHS.map(L => B('band.length', { value: L }, L, null, { col: 'select', on: Bd().bandLength() === L })) },
    { row: [{ label: 'LYRIC', w: 44 }, { draw: (x, y, w, h) => K.textField('lo.bd.lyric', x, y, w, h, { cmd: 'band.lyric', get: () => U.band.lyric || '', set: v => C.exec('band.lyric', { value: v }), upper: false, allowEmpty: true, max: 240, font: 'small', elide: true, placeholder: 'THE STYLE\'S WORDS', title: 'THE LYRIC', tip: C.tipOf('band.lyric') }) }] },
    { head: 'THEMES' },
    ...[1, 2, 3].map(k => ({ row: [{ label: Bd().ROLES[k], w: 44 }, { draw: (x, y, w, h) => K.textField('lo.bd.th' + k, x, y, w, h, { cmd: 'band.theme', get: () => U.band.themes[k], set: v => C.exec('band.theme', { k, value: v }), upper: false, allowEmpty: true, max: 32, font: 'small', elide: true, title: Bd().ROLES[k] + "'S THEME", tip: Bd().ROLES[k] + " theme" }) }] })),
    { h: 30, row: [{ draw: (x, y, w, h) => LO.num('lo.bd.seed', x, y, w, h, { cmd: 'band.seed', get: () => U.band.seed, set: v => C.exec('band.seed', { value: v }), min: 1, max: 9999, step: 1, def: 1, tip: C.tipOf('band.seed'), label: 'SEED' }) }, B('band.seed', { roll: true }, 'NEW SEED', 'dice')] },
  ];
  LO.form('lo.bd.b', b, wfix(rows));
}

// ======================================================================= MORE LIKE: this song toward the genre
function moreLike(r, p) {
  const b = LO.header(r, p), name = genre(), ml = Bd().ML();
  if (!name) { K.label('lo.bd.none', b.x + 6, b.y + 14, b.w - 12, 'PICK A GENRE FIRST', 'g5', 'small'); return; }
  LO.form('lo.bd.m', b, wfix([
    { text: 'THIS SONG, MORE LIKE ' + name, col: 'ink' },
    { draw: (x, y, w, h) => LO.bar('lo.bd.amt', x, y, w, h, { cmd: 'band.mlAmount', get: () => ml.amount, set: v => C.exec('band.mlAmount', { value: v }), min: 0, max: 100, step: 1, def: 50, tip: C.tipOf('band.mlAmount') }, 'HOW MUCH', 'select') },
    { row: [B('band.moreLike', { genre: name }, 'MORE LIKE IT', 'star', { face: 'plus', inkOff: 'white', w: '2fr' }), B('band.moreLike', { genre: name, reroll: true }, 'AGAIN', 'dice'), B('band.mlJourney', {}, 'JOURNEY', 'right', { col: 'select' })] },
  ]));
}

// ======================================================================= JOURNEY: genres picked in order, a song along them
function journey(r, p) {
  const b = LO.header(r, p), path = U.band.journey || [], x = b.x + 2, w = b.w - 4, name = genre();
  const cs = K.cols(x, w, ['1fr', '1fr', '1fr'], 2);
  LO.btn('lo.bd.jdraw', cs[0][0], b.y, cs[0][1], 26, { cmd: 'band.journeyClear', label: 'START AGAIN', icon: 'init' });
  LO.btn('lo.bd.jbuild', cs[1][0], b.y, cs[1][1], 26, { cmd: 'band.buildJourney', args: { names: path.slice() }, label: 'BUILD IT', icon: 'pBand', face: path.length >= 2 ? 'plus' : null, inkOff: path.length >= 2 ? 'white' : 'ink' });
  LO.btn('lo.bd.jml', cs[2][0], b.y, cs[2][1], 26, { cmd: 'band.mlJourney', label: 'MORE LIKE', icon: 'star', col: 'select', tip: 'MORE LIKE ' + (name || '') + ' travels the journey, a section a genre' });
  K.elide('lo.bd.jp', x + 2, b.y + 41, w - 4 - (path.length ? 64 : 0), path.length ? path.map((g, i) => (i + 1) + ' ' + g).join(', ') : 'TAP THE GENRES IN THE ORDER THE SONG TRAVELS', path.length ? 'recDk' : 'g5', 'small');
  if (path.length) LO.btn('lo.bd.jdrop', x + w - 62, b.y + 28, 62, 26, { cmd: 'band.journeyDrop', args: { i: path.length - 1 }, label: 'LAST', icon: 'del', tip: 'Take the last genre out' });
  LO.list('lo.bd.j', { x: b.x, y: b.y + 56, w: b.w, h: b.h - 56 }, rowsOf('band.journeyAdd', g => path.includes(g.name)));
}

LO.add({ key: 'band', name: 'COMPOSE', icon: 'pBand', tab: 'more', hi: 'band', tip: 'Build a song in a genre, or move this one toward one',
  views: [{ key: 'genres', name: 'GENRES', covers: ['band.search', 'band.any', 'band.sort', 'band.pick'] },
    { key: 'build', name: 'BUILD', covers: ['band.build', 'band.drumStep', 'band.theme', 'band.seed', 'band.member', 'band.length', 'band.lyric'] },
    { key: 'more', name: 'MORE LIKE', covers: ['band.mlAmount', 'band.moreLike', 'band.mlJourney'] },
    { key: 'journey', name: 'JOURNEY', covers: ['band.journeyAdd', 'band.journeyDrop', 'band.journeyClear', 'band.buildJourney', 'band.mlJourney', 'band.pick'] }],
  draw(r, p) { const v = LO.viewOf('band'); if (v === 'build') build(r, p); else if (v === 'more') moreLike(r, p); else if (v === 'journey') journey(r, p); else genres(r, p); } });
})();
