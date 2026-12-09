// STELLATE 88 core: COMPOSE, the Stellate band (docs/STELLATE88.md 8) (spec 48): the page's logic and commands, no drawing. Moved from os/hires/pages/v-band.js, which draws them.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88;
const L = window.S88L;
const U = window.S88State.U;
const C = window.S88C;
const Doc = window.S88Doc;
const A = window.S88App;
const rnd = (r, n) => Math.floor(r() * n);
const clamp = Host.clamp;
const ROLES = ['DRUMS', 'BASS', 'KEYS', 'LEAD'];
const FAM_COL = ['t0', 't1', 't2', 't3', 't4', 't5', 't6', 't7', 'sel', 'link', 'glide', 'ok', 'warn', 'wellHi', 'lcdText', 'accent'];
const AMOUNTS = [25, 50, 75, 100];
const recCache = new Map();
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
// one at a time (ANOTHER pressed quickly: each song in its turn)
let queue = Promise.resolve();
const serial = f => (queue = queue.then(f, f));
// MIX IN: this song pushed toward the genre by the amount; heard at once (playing: from the next bar, where it is)
function mixIn(name) {
  return serial(async () => {
    const band = L.band(), amt = amount();
    if (!band.moreLike) { tell('MIX IN is not available'); return; }
    try {
      const before = M.song;
      let out = band.moreLike(JSON.parse(JSON.stringify(M.song)), { genre: name, amount: amt, seed: U.band.seed });
      out = await smartMixBuilt(out, name);
      A.replaceSong(out, 'MIX IN ' + name + ' ' + amt + '%');
      if (A.chart().state === 'STOPPED') A.transport('PLAY'); else if (M.flush) M.flush();
      tell(line('Pushed ' + amt + '% toward ' + name + ': ', changed(before, M.song)));
    } catch (e) { tell("Couldn't: " + e.message); }
  });
}
// UNDO: the last NEW SONG or MIX IN taken back (playing: at the next bar, as it came)
function undo() {
  const st = lastStep(); if (!st) return;
  A.undo();
  if (M.flush) M.flush();
  tell('Undone: ' + st + '.');
}
const pickArgs = (c, r) => { const gl = L.band().genres(); return gl.length ? { name: gl[rnd(r, gl.length)].name } : null; };
C.defs('band', [
  { id: 'band.sort', args: { col: 'str' }, label: (c, a) => 'SORT BY ' + a.col, noIcon: 'its column', tip: (c, a) => 'Sort the genres by ' + String(a.col).toLowerCase(), when: (c, a) => COLS.some(k => k[0] === a.col),
    gen: (c, r) => ({ col: COLS[Math.floor(r() * COLS.length)][0] }), run: (c, a) => { const B = U.band; if (B.sort === a.col) B.desc = B.desc ? 0 : 1; else { B.sort = a.col; B.desc = 0; } } },
  { id: 'band.seed', args: { value: 'int' }, label: 'THE SEED', noIcon: 'a number', tip: 'The same seed makes the same song', gen: (c, r) => ({ value: 1 + rnd(r, 9999) }), run: (c, a) => { U.band.seed = clamp(a.value | 0, 1, 9999); } },
  { id: 'band.member', args: { m: 'int' }, label: (c, a) => (bandMembers()[a.m] ? 'LEAVE OUT THE ' : 'BRING IN THE ') + (ROLES[a.m] || ''), short: (c, a) => ROLES[a.m] || '', noIcon: 'a toggle', on: (c, a) => !!bandMembers()[a.m], when: (c, a) => a.m >= 0 && a.m < 4,
    tip: 'Who plays in the song NEW SONG makes (one at least)', gen: (c, r) => ({ m: rnd(r, 4) }),
    run: (c, a) => { const ms = bandMembers().slice(); ms[a.m] = ms[a.m] ? 0 : 1; if (ms.some(Boolean)) U.band.members = ms; else Host.say('One member at least'); } },
  { id: 'band.length', args: { value: 'str' }, label: (c, a) => 'LENGTH: ' + a.value, noIcon: 'a choice', on: (c, a) => bandLength() === a.value, when: (c, a) => LENGTHS.includes(a.value),
    tip: 'How long the new song runs: the peak alone, 32 bars at most, or the whole form', gen: (c, r) => ({ value: LENGTHS[rnd(r, 3)] }), run: (c, a) => { U.band.length = a.value; } },
  { id: 'band.lyric', args: { value: 'str' }, label: 'THE LYRIC', noIcon: 'text', tip: 'What the singer sings, a syllable a note (empty: the style\'s words)', gen: (c, r) => ({ value: ['', 'here we go again', 'sing a song of night'][rnd(r, 3)] }),
    run: (c, a) => { U.band.lyric = String(a.value || '').slice(0, 240); } },
  { id: 'band.mixAmount', args: { value: 'int' }, label: (c, a) => 'MIX IN ' + a.value + '%', noIcon: 'a choice', on: (c, a) => amount() === a.value, when: (c, a) => AMOUNTS.includes(a.value),
    tip: (c, a) => 'How far MIX IN pushes this song toward the genre: ' + a.value + '%' + (a.value === 100 ? ', the genre playing it' : ''), gen: (c, r) => ({ value: AMOUNTS[rnd(r, AMOUNTS.length)] }), run: (c, a) => { U.band.amount = a.value; } },
]);
// what the page's drawing reads
// a song made: COMPOSE steps aside for ARRANGE (the screen may add more: LO-RES's tab)
A.toArrange = () => Host.go('arrange');
A.bandParts = { rnd, clamp, ROLES, FAM_COL, AMOUNTS, recCache, bandOf, aboutOf, select, amount, LENGTHS, bandMembers, bandLength, buildOpts, lastStep, COLS, yearOf, yearText, era, shownOf, names, line, tell, smartMixBuilt, serial, mixIn, undo, pickArgs };
})();
