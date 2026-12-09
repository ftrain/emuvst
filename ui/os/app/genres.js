// STELLATE 88 core: COMPOSE's genre list and its commands (docs/STELLATE88.md 34) (spec 48): the page's logic and commands, no drawing. Moved from os/hires/pages/v-band.js, which draws them.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88;
const L = window.S88L;
const U = window.S88State.U;
const C = window.S88C;
const Doc = window.S88Doc;
const A = window.S88App;
const { rnd, clamp, ROLES, FAM_COL, AMOUNTS, recCache, bandOf, aboutOf, select, amount, LENGTHS, bandMembers, bandLength, buildOpts, lastStep, COLS, yearOf, yearText, era, shownOf, names, line, tell, smartMixBuilt, serial, mixIn, undo, pickArgs } = /** @type {any} */ (window.S88App).bandParts;
// ======================================================================= the genres: from the band, or ui/genres.json
// (the list's state: one object, so the page's drawing and the core's commands share it)
const GS = { G0: /** @type {any} */ (null), famList: /** @type {string[]} */ ([]), famIdx: /** @type {Record<string, number>} */ ({}), byName: new Map(), fileGenres: /** @type {any} */ (null) };
L.fetchJSON('genres.json').then(v => { const a = v && (Array.isArray(v) ? v : v.genres); if (Array.isArray(a) && a.length) { GS.fileGenres = a; GS.G0 = null; } });
function genres() {
  const band = L.band();
  let list = !band.stub ? band.genres() : (GS.fileGenres || band.genres());
  if (!list.length && GS.fileGenres) list = GS.fileGenres;
  if (GS.G0 && GS.G0.src === list && GS.G0.n === list.length && GS.G0.f === GS.fileGenres) return GS.G0.list;
  const file = new Map((GS.fileGenres || []).map(g => [String(g.name).toUpperCase(), g]));
  const out = list.map(g => {
    const f = file.get(String(g.name).toUpperCase()) || {};
    const rec = Object.assign({}, f, g);
    rec.family = String(g.family || f.family || g.plan || 'OTHER').toUpperCase();
    rec.name = String(g.name).toUpperCase();
    rec.parent = f.parent || g.parent || null; rec.mode = f.mode || g.mode;
    return rec;
  });
  GS.famList = [...new Set(out.map(g => g.family))].sort(); GS.famIdx = {}; GS.famList.forEach((f, i) => { GS.famIdx[f] = i; });
  GS.byName = new Map(out.map(g => [g.name, g])); recCache.clear();
  GS.G0 = { src: list, n: list.length, list: out, f: GS.fileGenres };
  return out;
}
const genreRec = name => {
  if (recCache.has(name)) return recCache.get(name);
  const band = L.band(); let r = null;
  if (!band.stub) { try { r = band.genre(name); } catch (e) { r = null; } }
  r = r || GS.byName.get(name) || null; if (r) recCache.set(name, r); return r;
};
const famCol = f => FAM_COL[(GS.famIdx[f] || 0) % FAM_COL.length];
// a whole new song for the genre at a seed (its own tracks and sounds, effects, tempo, scenes and chords)
async function makeSong(name, seed) {
  const band = L.band();
  // a blank song of just the band (drums, bass, keys, lead) for the composer to fill: nothing of the old one stays
  const blank = A.INIT.song(); blank.tracks = [blank.tracks[0], blank.tracks[1], blank.tracks[2], blank.tracks[5]].map((t, i) => Object.assign(t, { name: ROLES[i], midiCh: i + 1 }));
  blank.scenes[0].pats = [0, 0, 0, 0];
  const fresh = window.S88Schema.toV2(window.S88Schema.migrate(blank));
  let out = band.stub ? null : await band.build(fresh, Object.assign({ genre: name, seed }, buildOpts()));
  if (!out) out = stubBuild(name, seed);
  let song = typeof out === 'string' ? JSON.parse(out) : out;
  song.band = Object.assign({}, song.band || {}, { genre: name, seed });
  return smartMixBuilt(song, name);
}
// NEW SONG: the genre's song at the seed replaces this one (one undo step) and plays from the top. o.play false: just
// made (tools); o.arrange: then ARRANGE (a double-click)
function newSong(name, o = {}) {
  return serial(async () => {
    const seed = U.band.seed;
    try {
      const song = await makeSong(name, seed);
      if (o.play !== false && A.chart().state !== 'STOPPED') A.transport('STOP');
      A.setSong(song, null, { label: 'NEW ' + name + ' SONG' });
      U.arrange.at = 0;
      if (o.play !== false) { if (M.flush) M.flush(); if (M.locate) M.locate({ bar: 0 }); A.transport('PLAY'); }
      if (o.arrange) A.toArrange();
      tell(line('New ' + name + ' song, seed ' + seed + ': ', [M.song.bpm + ' BPM', (M.NOTE_NAMES[M.song.key] || '') + ' ' + M.song.scale, M.song.tracks.length + ' tracks']));
    } catch (e) { tell("Couldn't make it: " + e.message); }
  });
}
A.bandBuild = name => newSong(name, { play: false });
A.bandMake = (name, seed) => serial(() => makeSong(name, seed));
A.band = { genres, shownOf, COLS, famCol, genreRec, select, ROLES, AMOUNTS, amount, aboutOf, bandOf, lastStep, LENGTHS, bandMembers, bandLength, yearText: g => yearText(g) };
const known = n => !!n && !!genres().find(g => g.name === n);
C.defs('band', [
  { id: 'band.search', args: { value: 'str' }, label: 'SEARCH A GENRE', noIcon: 'text', tip: 'Type part of a genre, a place, a family or a mode: the list shows only those', gen: (c, r) => ({ value: ['HOUSE', 'DUB', 'GREG', 'X'][rnd(r, 4)] }),
    run: (c, a) => { U.band.q = String(a.value || ''); const v = U.band.q.toUpperCase(), list = genres(), hit = v && (list.find(g => g.name.startsWith(v)) || list.find(g => g.name.includes(v))); if (hit) select(hit.name); } },
  { id: 'band.any', args: {}, label: 'ANY GENRE', icon: 'dice', tip: 'A random genre', gen: () => ({}), run: () => { const list = genres(), g = list[Math.floor(Math.random() * list.length)]; if (g) select(g.name); } },
  { id: 'band.pick', args: { name: 'str' }, label: 'A GENRE', icon: 'star', when: (c, a) => known(a.name), tip: 'Pick this genre', gen: pickArgs,
    run: (c, a) => { select(a.name); U.band.reveal = null; } },
  { id: 'band.play', args: { name: 'str' }, label: (c, a) => 'PLAY A NEW ' + (a.name || '') + ' SONG', icon: 'play', when: (c, a) => known(a.name),
    tip: (c, a) => 'A new ' + (a.name || 'genre') + ' song, from the top, on ARRANGE', gen: pickArgs,
    run: (c, a) => { select(a.name); U.band.reveal = null; return newSong(a.name, { arrange: true }).then(() => null); } },
  { id: 'band.newSong', args: { genre: 'str' }, label: (c, a) => 'NEW ' + (a.genre || '') + ' SONG', icon: 'play', when: (c, a) => known(a.genre),
    tip: (c, a) => 'A new ' + (a.genre || '') + ' song at the seed, played from the top',
    gen: (c, r) => { const x = pickArgs(c, r); return x ? { genre: x.name } : null; }, run: (c, a) => newSong(a.genre).then(() => null) },
  { id: 'band.another', args: {}, label: 'ANOTHER', icon: 'dice', when: () => known(U.band.genre), tip: () => 'The ' + (U.band.genre || '') + ' song of the next seed, ' + (U.band.seed % 9999 + 1),
    gen: () => ({}), run: () => { U.band.seed = U.band.seed % 9999 + 1; return newSong(U.band.genre).then(() => null); } },
  { id: 'band.mixIn', args: { genre: 'str' }, label: (c, a) => 'MIX IN ' + (a.genre || ''), icon: 'star', when: (c, a) => known(a.genre),
    tip: (c, a) => 'This song ' + amount() + '% toward ' + (a.genre || 'the genre') + ', from the next bar',
    gen: (c, r) => { const x = pickArgs(c, r); return x ? { genre: x.name } : null; }, run: (c, a) => mixIn(a.genre).then(() => null) },
  { id: 'band.undo', args: {}, label: 'UNDO', icon: 'undo', when: () => !!lastStep(), whyNot: () => 'Nothing made here to undo', needs: () => known(U.band.genre) ? ['band.newSong', { genre: U.band.genre }] : null,
    tip: () => lastStep() ? 'Undo ' + lastStep() + ', at the next bar' : 'Undo the last NEW SONG or MIX IN', gen: () => ({}), run: () => { undo(); } },
  { id: 'band.toArrange', args: {}, label: 'OPEN IN ARRANGE', icon: 'pSong', tip: 'See this song on ARRANGE', gen: () => ({}), run: () => { A.toArrange(); } },
]);
// without the composer: the genre's tempo, key and chords on an empty song
function stubBuild(name, seed) {
  const rec = genreRec(name) || {}, s = A.INIT.song();
  s.name = name.slice(0, 20); s.bpm = rec.bpm || 120; s.swing = rec.swing ? clamp(50 + rec.swing, 50, 75) : 50; s.key = rec.key || 0;
  s.band = { genre: name, seed };
  return s;
}
// what the page's drawing reads
A.genreParts = { GS, genres, genreRec, famCol };
})();
