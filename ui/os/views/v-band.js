// STELLATE 88 page: COMPOSE (it was BAND: its key, its commands and this file keep the old name). The Stellate band,
// the composer (ui/stellate.js), as two tools over one list of genres (docs/STELLATE88.md 34):
//   NEW SONG   a genre picked, a song made in it at the SEED, playing from the top; ANOTHER makes the next seed's, to
//              audition them one after another. COMPOSE stays (OPEN IN ARRANGE goes there); a double-click on a genre
//              makes its song and goes to ARRANGE, playing.
//   MIX IN     this song pushed toward the genre (MORE LIKE, docs/STELLATE88.md 18) by 25, 50, 75 or 100%, heard at
//              once: playing, the engine takes the new song at the next bar, where it was (replaceSong); stopped, it
//              plays. MIX INs stack, a step each.
// NEW SONG's song: who plays (DRUMS BASS KEYS LEAD), how long (LOOP, SHORT, FULL) and the lyric (docs/STELLATE88.md 28.8).
// UNDO, right there, takes back the last of these (the same way: at the next bar, playing). A line says what changed.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, G = window.S88G, K = window.S88K, L = window.S88L, V = window.S88V, U = V.U, C = window.S88C, Doc = window.S88Doc;
const rnd = (r, n) => Math.floor(r() * n);
const clamp = Host.clamp;
V.add({ key: 'band', name: 'COMPOSE', icon: 'pBand', tip: 'Make a song from a genre, or mix a genre into this one', draw });
const ROLES = ['DRUMS', 'BASS', 'KEYS', 'LEAD'];
const FAM_COL = ['t0', 't1', 't2', 't3', 't4', 't5', 't6', 't7', 'sel', 'link', 'glide', 'ok', 'warn', 'wellHi', 'lcdText', 'accent'];
const AMOUNTS = [25, 50, 75, 100];

// ======================================================================= the genres: from the band, or ui/genres.json
let G0 = null, famList = [], famIdx = {}, byName = new Map(), fileGenres = null;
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
// who plays in a genre, as words: its instruments (the cast's sounds), for the person deciding
function bandOf(rec) {
  if (!rec) return [];
  const band = L.band();
  try { const c = band.castOf && !band.stub ? band.castOf(rec.name) : null; if (c && c.sounds) return c.sounds.filter(Boolean).map(s => String(s).split(':').pop()); } catch (e) { /* the record's own */ }
  if (Array.isArray(rec.sounds)) return rec.sounds.map(s => String(s).split(':').pop());
  if (rec.band && typeof rec.band === 'object') return Object.values(rec.band).map(String);
  return [];
}
// its tempo, key and scale, as words
function aboutOf(rec) {
  if (!rec) return '';
  const band = L.band(); let scale = '';
  try { scale = band.scaleOfGenre && !band.stub ? band.scaleOfGenre(rec.name) || '' : ''; } catch (e) { scale = ''; }
  return (rec.bpm || '?') + ' BPM · ' + (M.NOTE_NAMES[rec.key || 0] || '') + ' ' + (scale || rec.mode || '') + (rec.swing ? ' · SWUNG' : '');
}
function select(name) { U.band.genre = name; U.band.reveal = name; }
// a song made: COMPOSE steps aside for ARRANGE (LO-RES: its ARRANGE tab)
const toArrange = () => { V.go('arrange'); if (V.lo && U.lo && U.lo.on && V.lo.goTab) V.lo.goTab('arrange'); };
const amount = () => AMOUNTS.includes(U.band.amount) ? U.band.amount : 50;
// NEW SONG's members (drums, bass, keys, lead: on or off), length (LOOP: the peak alone; SHORT: 32 bars at most; FULL)
// and lyric (empty: the style's words), as B.build's options (section 28.8)
const LENGTHS = ['LOOP', 'SHORT', 'FULL'];
const bandMembers = () => (Array.isArray(U.band.members) && U.band.members.length === 4 ? U.band.members : (U.band.members = [1, 1, 1, 1]));
const bandLength = () => LENGTHS.includes(U.band.length) ? U.band.length : 'FULL';
const buildOpts = () => { const L = bandLength(); return { members: bandMembers().map((on, m) => on ? m : -1), whole: L !== 'LOOP', bars: L === 'SHORT' ? 32 : undefined, lyric: String(U.band.lyric || '').trim() || undefined }; };
// the steps COMPOSE makes (its UNDO takes back only these)
const NEW_RX = /^NEW .+ SONG$/, MIX_RX = /^MIX IN .+%$/;
const lastStep = () => { const h = Doc.history[Doc.history.length - 1]; return h && (NEW_RX.test(h.label) || MIX_RX.test(h.label)) ? h.label : null; };

// ======================================================================= the page
function draw(r) {
  const list = genres(), band = L.band();
  if (!U.band.genre && list.length) select((M.song.band && M.song.band.genre) || list[0].name);
  const c = V.header(r, 'COMPOSE', 'pBand');
  // (after the title, however wide the title font draws it)
  const tx = r.x + 38 + Math.ceil(G.tw('COMPOSE', 'title')) + 14, sx = r.x + r.w - 6 - 64 - 6 - 200;
  K.label('bd.n', tx, r.y + 13, Math.max(10, sx - tx - 8), band.stub ? 'NEW SONG SETS TEMPO AND KEY ONLY' : (U.band.q && U.band.q.trim() ? shownOf(list).length + ' OF ' : '') + list.length + ' GENRES · ' + famList.length + ' FAMILIES', band.stub ? 'warn' : 'g11', 'small');
  K.textField('bd.search', sx, r.y + 4, 200, 18, { cmd: 'band.search', get: () => U.band.q || '', set: v => C.exec('band.search', { value: v }), allowEmpty: true, placeholder: 'search a genre…', max: 24, tip: C.tipOf('band.search') });
  K.button('bd.dice', r.x + r.w - 6 - 64, r.y + 4, 64, 18, { cmd: 'band.any', label: 'ANY' });
  const pw = 330, mx = c.x + 6, mw = c.w - 12 - pw - 8, my = c.y, mh = c.h - 6;
  genreList(shownOf(list), mx, my, mw, mh);
  panel(c.x + c.w - 6 - pw, c.y, pw, mh);
}
// the LIST: a table, NAME YEAR PLACE FAMILY BPM MODE; a header sorts by its column (again: the other way). By FAMILY (the
// first look) the genres fall under their families, each followed by the ones derived from it; sorted by year, into
// decades (or centuries, before 1900) under headers. A genre without a year sorts last. A click picks a genre; a
// double-click makes its song and plays it on ARRANGE.
const COLS = [['NAME', 'name', 0.34], ['YEAR', 'year', 0.12], ['PLACE', 'place', 0.2], ['FAMILY', 'family', 0.14], ['BPM', 'bpm', 0.08], ['MODE', 'mode', 0.12]];
const yearOf = g => { const y = Array.isArray(g.year) ? g.year[0] : g.year; return typeof y === 'number' && isFinite(y) ? y : null; };
const yr = y => y < 0 ? (-y) + ' BC' : String(y);
const yearText = g => Array.isArray(g.year) ? yr(g.year[0]) + ' to ' + yr(g.year[1]) : yearOf(g) != null ? yr(yearOf(g)) : '·';
const era = y => y == null ? 'NO YEAR' : y < 0 ? (Math.ceil(-y / 100) * 100) + 's BC' : y < 1900 ? (Math.floor(y / 100) * 100) + 's' : (Math.floor(y / 10) * 10) + 's';
// the search: the genres whose name, place, family or mode has what was typed (all of them, nothing typed); both views
function shownOf(list) {
  const q = String(U.band.q || '').toUpperCase().trim();
  return q ? list.filter(g => [g.name, g.place, g.family, g.mode].some(v => v != null && String(v).toUpperCase().includes(q))) : list;
}
function genreList(list, x, y, w, h) {
  const B = U.band, col = COLS.find(k => k[0] === B.sort) || COLS[3], key = col[1], dir = B.desc ? -1 : 1, rows = [];
  if (col[0] === 'FAMILY') {
    for (const f of famList) {
      const fam = list.filter(g => g.family === f);
      if (!fam.length) continue; // (a family the search left empty: not shown)
      rows.push({ fam: f });
      const names = new Set(fam.map(g => g.name));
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
  if (!rows.length) K.label('bd.none', x + 8, y + 32, w - 16, 'NO GENRE HAS "' + String(U.band.q || '').toUpperCase().trim() + '" IN IT', 'g5', 'small');
  K.list('bd.list', x, y + 19, w, h - 19, { n: rows.length, rowH: 18, sel: selRow, cmd: 'band.pick', cmds: ['band.pick', 'band.play'],
    draw: (i, lx, yy, ww, hh, hv, sel) => { const rw = rows[i]; if (rw.fam) { G.fill(lx, yy, ww, hh, 'g3'); K.label('bd.lf' + i, lx + 8, yy + hh / 2, ww - 16, rw.fam, 'white', 'small'); return; }
      const g = rw.g, ink = sel ? 'white' : 'ink', dim = sel ? 'white' : 'g5';
      G.fill(lx + 4 + rw.depth * 14, yy + 6, 6, 6, famCol(g.family)); if (rw.depth) G.fill(lx + rw.depth * 14, yy + 9, 6, 1, 'g6');
      K.elide('bd.lg' + i, lx + 14 + rw.depth * 14, yy + hh / 2, cx[0][1] - 20 - rw.depth * 14, g.name, ink);
      K.elide('bd.ly' + i, cx[1][0] + 2, yy + hh / 2, cx[1][1] - 4, yearText(g), dim, 'small');
      K.elide('bd.lp' + i, cx[2][0] + 2, yy + hh / 2, cx[2][1] - 4, String(g.place || '·').toUpperCase(), dim, 'small');
      K.elide('bd.lfm' + i, cx[3][0] + 2, yy + hh / 2, cx[3][1] - 4, g.family || '', dim, 'small');
      K.elide('bd.lb' + i, cx[4][0] + 2, yy + hh / 2, cx[4][1] - 4, String(g.bpm || ''), dim, 'small');
      K.elide('bd.lm' + i, cx[5][0] + 2, yy + hh / 2, cx[5][1] - 4, g.mode || '', dim, 'small'); },
    click: i => { if (rows[i].g) C.exec('band.pick', { name: rows[i].g.name }); }, dbl: i => { if (rows[i].g) C.exec('band.play', { name: rows[i].g.name }); },
    tip: i => rows[i].g ? rows[i].g.name + (yearOf(rows[i].g) != null ? ', ' + yearText(rows[i].g) : '') + (rows[i].g.place ? ', ' + rows[i].g.place : '') + ': click picks, double-click plays a song' : rows[i].fam });
}

// ======================================================================= the genre, NEW SONG, MIX IN, UNDO
function panel(x, y, w, h) {
  const name = U.band.genre, rec = name ? genreRec(name) : null, g = name ? byName.get(name) : null;
  const r = K.panel(x, y, w, h, name || 'PICK A GENRE', { col: g ? famCol(g.family) + (G.C[famCol(g.family) + 'd'] ? 'd' : '') : 'g3', icon: 'star' });
  let yy = r.y;
  if (!rec) K.label('bd.none', r.x, yy + 10, r.w, 'Pick a genre in the list.', 'g4');
  else {
    // what helps decide: where it is from, its tempo, key and scale, who plays
    K.elide('bd.fam', r.x, yy + 5, r.w, (g && g.family || '') + (rec.parent ? ' · FROM ' + String(rec.parent).toUpperCase() : '') + (g && yearOf(g) != null ? ' · ' + yearText(g) : '') + (g && g.place ? ' · ' + String(g.place).toUpperCase() : ''), 'g4', 'small');
    K.label('bd.meta', r.x, yy + 19, r.w, aboutOf(rec), 'ink');
    const who = G.wrap(bandOf(rec).join(' · ') || 'DRUMS, BASS, KEYS, LEAD', r.w, 'small').slice(0, 2);
    who.forEach((s, i) => K.elide('bd.who' + i, r.x, yy + 33 + i * 10, r.w, s, 'g3', 'small'));
  }
  yy += 56;
  // NEW SONG: the seed, ANOTHER (the next seed's), the song
  K.section(r.x, yy, r.w, 'A NEW SONG IN THIS GENRE'); yy += 12;
  K.field('bd.seed', r.x, yy, 116, 22, { cmd: 'band.seed', label: 'SEED', get: () => U.band.seed, set: v => C.exec('band.seed', { value: v }), min: 1, max: 9999, def: 1, tip: C.tipOf('band.seed') });
  K.button('bd.another', r.x + 122, yy, r.w - 122, 22, { cmd: 'band.another', icon: 'dice', label: 'ANOTHER' });
  yy += 28;
  // who plays, how long, what the singer sings
  { const mw = Math.floor((r.w - 4) * 0.56 / 4), lx = r.x + mw * 4 + 4, lw = (r.x + r.w - lx) / 3;
    ROLES.forEach((role, m) => K.button('bd.mem' + m, r.x + m * mw, yy, mw - 2, 18, { cmd: 'band.member', args: { m }, label: role, font: 'small', col: 'select', on: !!bandMembers()[m] }));
    LENGTHS.forEach((L, i) => K.button('bd.len' + i, lx + i * lw, yy, lw - (i < 2 ? 2 : 0), 18, { cmd: 'band.length', args: { value: L }, label: L, font: 'small', col: 'select', on: bandLength() === L })); }
  yy += 22;
  K.textField('bd.lyric', r.x, yy, r.w, 18, { cmd: 'band.lyric', get: () => U.band.lyric || '', set: v => C.exec('band.lyric', { value: v }), upper: false, allowEmpty: true, max: 240, elide: true, placeholder: 'lyric (empty: the style\'s words)', tip: C.tipOf('band.lyric'), font: 'ui' });
  yy += 24;
  K.button('bd.new', r.x, yy, r.w, 30, { cmd: 'band.newSong', args: { genre: name }, icon: 'play', label: name ? 'NEW ' + name + ' SONG' : 'NEW SONG', primary: true, font: 'head', iconSize: 12 });
  yy += 40;
  // MIX IN: how far, then this song pushed toward the genre
  K.section(r.x, yy, r.w, 'MIX IT INTO THIS SONG'); yy += 12;
  const cs = K.cols(r.x, r.w, AMOUNTS.map(() => '1fr'), 4);
  AMOUNTS.forEach((v, i) => K.button('bd.amt' + i, cs[i][0], yy, cs[i][1], 22, { cmd: 'band.mixAmount', args: { value: v }, label: v + '%', col: 'select', on: amount() === v }));
  yy += 28;
  K.button('bd.mix', r.x, yy, r.w, 30, { cmd: 'band.mixIn', args: { genre: name }, icon: 'star', label: name ? 'MIX IN ' + name + ' ' + amount() + '%' : 'MIX IN', primary: true, font: 'head', iconSize: 12 });
  yy += 40;
  // UNDO, big; ARRANGE
  const st = lastStep();
  K.button('bd.undo', r.x, yy, r.w, 30, { cmd: 'band.undo', icon: 'undo', label: st ? 'UNDO ' + st : 'UNDO', font: 'head', iconSize: 12 });
  yy += 36;
  K.button('bd.arrange', r.x, yy, r.w, 22, { cmd: 'band.toArrange', icon: 'pSong', label: 'OPEN IN ARRANGE' });
  yy += 30;
  // what changed, in a line or three
  const bh = Math.max(24, Math.min(46, r.y + r.h - yy));
  G.well(r.x, yy, r.w, bh, 'well');
  const said = U.band.said || 'Pick a genre, then NEW SONG or MIX IN.', lines = G.wrap(said, r.w - 12, 'small').slice(0, Math.max(1, Math.floor((bh - 6) / 10)));
  lines.forEach((s, i) => K.elide('bd.said' + i, r.x + 6, yy + 8 + i * 10, r.w - 12, s, U.band.said ? 'lcdText' : 'g6', 'small'));
}

// ======================================================================= what a change did, in plain words
const names = a => a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
const lower = t => String((t && t.name) || 'a track').toLowerCase();
function changed(before, after) {
  const out = [], bt = before.tracks || [], at = after.tracks || [];
  const some = (a, one, many) => a.length <= 2 ? names(a) + ' ' + (a.length > 1 ? many : one) : a.length + ' ' + many;
  if (before.bpm !== after.bpm) out.push('tempo ' + before.bpm + ' to ' + after.bpm);
  if (before.scale !== after.scale) out.push('into ' + after.scale);
  const sounds = [], parts = [];
  at.forEach((t, i) => {
    const b = bt[i]; if (!b) return;
    if (JSON.stringify([t.patch, t.kit]) !== JSON.stringify([b.patch, b.kit])) sounds.push(lower(t));
    else if (JSON.stringify((t.patterns || []).map(p => p.notes)) !== JSON.stringify((b.patterns || []).map(p => p.notes))) parts.push(lower(t));
  });
  if (at.length > bt.length) out.push(some(at.slice(bt.length).map(lower), 'added', 'added'));
  if (sounds.length) out.push(some(sounds, 'sound', 'sounds'));
  if (parts.length) out.push(some(parts, 'part', 'parts'));
  if (JSON.stringify(before.fx) !== JSON.stringify(after.fx)) out.push('effects');
  return out.length ? out : ['little changed'];
}
// a line of at most 80 characters: the head, then as many of the parts as fit
const line = (head, parts) => { const p = parts.slice(); let s = head + p.join(', ') + '.'; while (s.length > 80 && p.length > 1) { p.pop(); s = head + p.join(', ') + '.'; } return s.length > 80 ? s.slice(0, 79) + '…' : s; };
const tell = s => { U.band.said = s; Host.say(s); };

// ======================================================================= the songs
// SMART MIX on a song the band just made, before the screen takes it (so a song made is one undo step): the engine's
// smartMix (src/stellate88/SmartMix.h) with the genre's lean (B.smartMixOpts: its profile, EQ, dynamics, loudness and
// space), its ops applied here. Without an engine (node, a stub): the song as it is.
async function smartMixBuilt(song, genre) {
  if (!M.smartMix || !M.call) return song;
  try {
    const band = L.band(), profile = band.smartProfile ? band.smartProfile(genre) : band.mixProfile ? band.mixProfile(genre) : null;
    const opts = band.smartMixOpts ? band.smartMixOpts(genre) : { profile: profile ? (band.smartProfile ? profile : { roleDb: profile.roleDb }) : undefined };
    const r = await M.call('smartMix', Object.assign({ song: JSON.stringify(song), measure: 0 }, opts)); // (the model's mix: Paul preferred it)
    if (r && Array.isArray(r.ops) && r.ops.length) return window.S88Ops.applyAll(song, r.ops);
  } catch (e) { /* the song as the band made it */ }
  return song;
}
// a whole new song for the genre at a seed (its own tracks and sounds, effects, tempo, scenes and chords)
async function makeSong(name, seed) {
  const band = L.band();
  // a blank song of just the band (drums, bass, keys, lead) for the composer to fill: nothing of the old one stays
  const blank = V.INIT.song(); blank.tracks = [blank.tracks[0], blank.tracks[1], blank.tracks[2], blank.tracks[5]].map((t, i) => Object.assign(t, { name: ROLES[i], midiCh: i + 1 }));
  blank.scenes[0].pats = [0, 0, 0, 0];
  const fresh = window.S88Schema.toV2(window.S88Schema.migrate(blank));
  let out = band.stub ? null : await band.build(fresh, Object.assign({ genre: name, seed }, buildOpts()));
  if (!out) out = stubBuild(name, seed);
  let song = typeof out === 'string' ? JSON.parse(out) : out;
  song.band = Object.assign({}, song.band || {}, { genre: name, seed });
  return smartMixBuilt(song, name);
}
// one at a time (ANOTHER pressed quickly: each song in its turn)
let queue = Promise.resolve();
const serial = f => (queue = queue.then(f, f));
// NEW SONG: the genre's song at the seed replaces this one (one undo step) and plays from the top. o.play false: just
// made (tools); o.arrange: then ARRANGE (a double-click)
function newSong(name, o = {}) {
  return serial(async () => {
    const seed = U.band.seed;
    try {
      const song = await makeSong(name, seed);
      if (o.play !== false && V.chart().state !== 'STOPPED') V.transport('STOP');
      V.setSong(song, null, { label: 'NEW ' + name + ' SONG' });
      U.arrange.at = 0;
      if (o.play !== false) { if (M.flush) M.flush(); if (M.locate) M.locate({ bar: 0 }); V.transport('PLAY'); }
      if (o.arrange) toArrange();
      tell(line('New ' + name + ' song, seed ' + seed + ': ', [M.song.bpm + ' BPM', (M.NOTE_NAMES[M.song.key] || '') + ' ' + M.song.scale, M.song.tracks.length + ' tracks']));
    } catch (e) { tell("Couldn't make it: " + e.message); }
  });
}
V.bandBuild = name => newSong(name, { play: false });
V.bandMake = (name, seed) => serial(() => makeSong(name, seed)); // (CHANNEL: a song made, nothing else touched) // (tools and tests: the song made, nothing played)
// MIX IN: this song pushed toward the genre by the amount; heard at once (playing: from the next bar, where it is)
function mixIn(name) {
  return serial(async () => {
    const band = L.band(), amt = amount();
    if (!band.moreLike) { tell('MIX IN is not available'); return; }
    try {
      const before = M.song;
      let out = band.moreLike(JSON.parse(JSON.stringify(M.song)), { genre: name, amount: amt, seed: U.band.seed });
      out = await smartMixBuilt(out, name);
      V.replaceSong(out, 'MIX IN ' + name + ' ' + amt + '%');
      if (V.chart().state === 'STOPPED') V.transport('PLAY'); else if (M.flush) M.flush();
      tell(line('Pushed ' + amt + '% toward ' + name + ': ', changed(before, M.song)));
    } catch (e) { tell("Couldn't: " + e.message); }
  });
}
// UNDO: the last NEW SONG or MIX IN taken back (playing: at the next bar, as it came)
function undo() {
  const st = lastStep(); if (!st) return;
  V.undo();
  if (M.flush) M.flush();
  tell('Undone: ' + st + '.');
}
V.band = { genres, shownOf, COLS, famCol, genreRec, select, ROLES, AMOUNTS, amount, aboutOf, bandOf, lastStep, LENGTHS, bandMembers, bandLength, yearText: g => yearText(g) }; // (LO-RES's COMPOSE shows them too)
const pickArgs = (c, r) => { const gl = L.band().genres(); return gl.length ? { name: gl[rnd(r, gl.length)].name } : null; };
const known = n => !!n && !!genres().find(g => g.name === n);
C.defs('band', [
  { id: 'band.search', args: { value: 'str' }, label: 'SEARCH A GENRE', noIcon: 'text', tip: 'Type part of a genre, a place, a family or a mode: the list shows only those', gen: (c, r) => ({ value: ['HOUSE', 'DUB', 'GREG', 'X'][rnd(r, 4)] }),
    run: (c, a) => { U.band.q = String(a.value || ''); const v = U.band.q.toUpperCase(), list = genres(), hit = v && (list.find(g => g.name.startsWith(v)) || list.find(g => g.name.includes(v))); if (hit) select(hit.name); } },
  { id: 'band.any', args: {}, label: 'ANY GENRE', icon: 'dice', tip: 'A random genre', gen: () => ({}), run: () => { const list = genres(), g = list[Math.floor(Math.random() * list.length)]; if (g) select(g.name); } },
  { id: 'band.sort', args: { col: 'str' }, label: (c, a) => 'SORT BY ' + a.col, noIcon: 'its column', tip: (c, a) => 'Sort the genres by ' + String(a.col).toLowerCase(), when: (c, a) => COLS.some(k => k[0] === a.col),
    gen: (c, r) => ({ col: COLS[Math.floor(r() * COLS.length)][0] }), run: (c, a) => { const B = U.band; if (B.sort === a.col) B.desc = B.desc ? 0 : 1; else { B.sort = a.col; B.desc = 0; } } },
  { id: 'band.pick', args: { name: 'str' }, label: 'A GENRE', icon: 'star', when: (c, a) => known(a.name), tip: 'Pick this genre', gen: pickArgs,
    run: (c, a) => { select(a.name); U.band.reveal = null; } },
  { id: 'band.play', args: { name: 'str' }, label: (c, a) => 'PLAY A NEW ' + (a.name || '') + ' SONG', icon: 'play', when: (c, a) => known(a.name),
    tip: (c, a) => 'A new ' + (a.name || 'genre') + ' song, from the top, on ARRANGE', gen: pickArgs,
    run: (c, a) => { select(a.name); U.band.reveal = null; return newSong(a.name, { arrange: true }).then(() => null); } },
  { id: 'band.seed', args: { value: 'int' }, label: 'THE SEED', noIcon: 'a number', tip: 'The same seed makes the same song', gen: (c, r) => ({ value: 1 + rnd(r, 9999) }), run: (c, a) => { U.band.seed = clamp(a.value | 0, 1, 9999); } },
  { id: 'band.member', args: { m: 'int' }, label: (c, a) => (bandMembers()[a.m] ? 'LEAVE OUT THE ' : 'BRING IN THE ') + (ROLES[a.m] || ''), short: (c, a) => ROLES[a.m] || '', noIcon: 'a toggle', on: (c, a) => !!bandMembers()[a.m], when: (c, a) => a.m >= 0 && a.m < 4,
    tip: 'Who plays in the song NEW SONG makes (one at least)', gen: (c, r) => ({ m: rnd(r, 4) }),
    run: (c, a) => { const ms = bandMembers().slice(); ms[a.m] = ms[a.m] ? 0 : 1; if (ms.some(Boolean)) U.band.members = ms; else Host.say('One member at least'); } },
  { id: 'band.length', args: { value: 'str' }, label: (c, a) => 'LENGTH: ' + a.value, noIcon: 'a choice', on: (c, a) => bandLength() === a.value, when: (c, a) => LENGTHS.includes(a.value),
    tip: 'How long the new song runs: the peak alone, 32 bars at most, or the whole form', gen: (c, r) => ({ value: LENGTHS[rnd(r, 3)] }), run: (c, a) => { U.band.length = a.value; } },
  { id: 'band.lyric', args: { value: 'str' }, label: 'THE LYRIC', noIcon: 'text', tip: 'What the singer sings, a syllable a note (empty: the style\'s words)', gen: (c, r) => ({ value: ['', 'here we go again', 'sing a song of night'][rnd(r, 3)] }),
    run: (c, a) => { U.band.lyric = String(a.value || '').slice(0, 240); } },
  { id: 'band.newSong', args: { genre: 'str' }, label: (c, a) => 'NEW ' + (a.genre || '') + ' SONG', icon: 'play', when: (c, a) => known(a.genre),
    tip: (c, a) => 'A new ' + (a.genre || '') + ' song at the seed, played from the top',
    gen: (c, r) => { const x = pickArgs(c, r); return x ? { genre: x.name } : null; }, run: (c, a) => newSong(a.genre).then(() => null) },
  { id: 'band.another', args: {}, label: 'ANOTHER', icon: 'dice', when: () => known(U.band.genre), tip: () => 'The ' + (U.band.genre || '') + ' song of the next seed, ' + (U.band.seed % 9999 + 1),
    gen: () => ({}), run: () => { U.band.seed = U.band.seed % 9999 + 1; return newSong(U.band.genre).then(() => null); } },
  { id: 'band.mixAmount', args: { value: 'int' }, label: (c, a) => 'MIX IN ' + a.value + '%', noIcon: 'a choice', on: (c, a) => amount() === a.value, when: (c, a) => AMOUNTS.includes(a.value),
    tip: (c, a) => 'How far MIX IN pushes this song toward the genre: ' + a.value + '%' + (a.value === 100 ? ', the genre playing it' : ''), gen: (c, r) => ({ value: AMOUNTS[rnd(r, AMOUNTS.length)] }), run: (c, a) => { U.band.amount = a.value; } },
  { id: 'band.mixIn', args: { genre: 'str' }, label: (c, a) => 'MIX IN ' + (a.genre || ''), icon: 'star', when: (c, a) => known(a.genre),
    tip: (c, a) => 'This song ' + amount() + '% toward ' + (a.genre || 'the genre') + ', from the next bar',
    gen: (c, r) => { const x = pickArgs(c, r); return x ? { genre: x.name } : null; }, run: (c, a) => mixIn(a.genre).then(() => null) },
  { id: 'band.undo', args: {}, label: 'UNDO', icon: 'undo', when: () => !!lastStep(), whyNot: () => 'Nothing made here to undo', needs: () => known(U.band.genre) ? ['band.newSong', { genre: U.band.genre }] : null,
    tip: () => lastStep() ? 'Undo ' + lastStep() + ', at the next bar' : 'Undo the last NEW SONG or MIX IN', gen: () => ({}), run: () => { undo(); } },
  { id: 'band.toArrange', args: {}, label: 'OPEN IN ARRANGE', icon: 'pSong', tip: 'See this song on ARRANGE', gen: () => ({}), run: () => { toArrange(); } },
]);
// without the composer: the genre's tempo, key and chords on an empty song
function stubBuild(name, seed) {
  const rec = genreRec(name) || {}, s = V.INIT.song();
  s.name = name.slice(0, 20); s.bpm = rec.bpm || 120; s.swing = rec.swing ? clamp(50 + rec.swing, 50, 75) : 50; s.key = rec.key || 0;
  s.band = { genre: name, seed };
  return s;
}
})();
