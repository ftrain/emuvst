// Tests MORE LIKE (docs/STELLATE88.md 18): node tools/test_morelike.js [targets=40]
// Over the demo songs and a spread of target genres: AMOUNT 0 changes nothing; any amount keeps the song's identity
// (its sections and their bars, its chord sequences' roots and functions, its lyrics, its themes' contours: each moved
// pattern's pitches, octaves and re-strikes aside, run in the order they were); AMOUNT 100 is the target's tempo and
// swing, its kit and its members' instruments; the same seed gives the same song, another seed another; a JOURNEY's
// sections go monotonically along the path and end at the target.
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
global.window = {};
require(path.join(ROOT, 'ui/model.js'));
const band = require(path.join(ROOT, 'ui/stellate.js'));
band.setGenres(JSON.parse(fs.readFileSync(path.join(ROOT, 'ui/genres.json'))));
const P = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'ui/presets', f)));
band.usePresets({ patches: P('patches.json'), kits: P('kits.json') });
const N = +(process.argv[2] || 40);
const bad = [], say = x => { bad.push(x); };
const songs = ['river.json', 'band-jazz.json', 'band-acid-house.json', 'choir.json', 'chant-beat.json', 'euclid.json'].map(f => [f, JSON.parse(fs.readFileSync(path.join(ROOT, 'ui/songs', f)))]);
const all = band.genres().map(g => g.name), step = Math.max(1, Math.floor(all.length / N)), targets = all.filter((_, i) => i % step === 0).slice(0, N);
const strip = s => { const c = JSON.parse(JSON.stringify(s)); if (c.band) { delete c.band.moreLike; if (!Object.keys(c.band).length) delete c.band; } return JSON.stringify(c); };
const runs = arr => arr.filter((x, i) => i === 0 || x !== arr[i - 1]);
const isSub = (sub, of) => { let j = 0; for (const x of of) if (j < sub.length && x === sub[j]) ++j; return j === sub.length; };
let checked = 0, contourOk = 0, contourAll = 0, ms = 0;
for (const [f, song] of songs) {
  for (const genre of targets) {
    // AMOUNT 0: the same song
    const z = band.moreLike(song, { genre, amount: 0, seed: 5 });
    if (strip(z) !== strip(song)) say(f + ' > ' + genre + ' at 0: changed');
    for (const amount of [50, 100]) {
      const t0 = Date.now();
      let m;
      try { m = band.moreLike(song, { genre, amount, seed: 5 }); } catch (e) { say(f + ' > ' + genre + ' ' + amount + ': threw ' + e.message); continue; }
      ms = Math.max(ms, Date.now() - t0);
      ++checked;
      const who = f + ' > ' + genre + ' ' + amount + '%';
      // identity: sections, chord roots and functions, lyrics
      if (m.sections.length !== song.sections.length || m.sections.some((s, i) => s.bars !== song.sections[i].bars)) say(who + ': the sections changed');
      if ((m.progs || []).length !== (song.progs || []).length || (m.progs || []).some((p, i) => p.chords.length !== song.progs[i].chords.length || p.chords.some((c, k) => (c.deg || c.root) !== (song.progs[i].chords[k].deg || song.progs[i].chords[k].root)))) say(who + ': a chord root or function changed');
      if (m.tracks.some((t, i) => (t.lyric || '') !== (song.tracks[i].lyric || ''))) say(who + ': a lyric changed');
      // contours: each pattern's pitches (octave and re-strikes aside) a run of the original's (in the new scale, when
      // the move took the target's: each note degree for degree, B.modeShift)
      const modeOf = band.modeNote(song.key | 0, song.scale || 'MINOR', m.scale || 'MINOR');
      if (amount === 100 && m.scale !== band.scaleOfGenre(genre)) say(who + ': scale ' + m.scale + ', the genre ' + band.scaleOfGenre(genre));
      // contours: each pattern's pitches (octave and re-strikes aside) a run of the original's
      m.tracks.forEach((t, ti) => {
        if (t.mode === 3) return;
        (t.patterns || []).forEach((p, pi) => {
          const o = song.tracks[ti].patterns[pi]; if (!o || !o.notes.length || !p.notes.length) return;
          if (new Set(o.notes.map(x => x.s)).size !== o.notes.length) return; // (a theme is a line: chords have no contour)
          const a = runs(o.notes.slice().sort((x, y) => x.s - y.s).map(x => modeOf(x.n))), b0 = runs(p.notes.slice().sort((x, y) => x.s - y.s || x.n - y.n).map(x => x.n));
          ++contourAll; if ([-24, -12, 0, 12, 24].some(sh => isSub(b0.map(x => x - sh), a))) ++contourOk;
        });
      });
      // AMOUNT 100: the target's tempo, swing, kit and members' instruments
      if (amount === 100) {
        const R = band.build(null, { genre, seed: 5 }), mem = band.membersOf(song), g = band.genre(genre);
        if (m.bpm !== g.bpm) say(who + ': bpm ' + m.bpm + ', the genre ' + g.bpm);
        if (m.swing !== R.swing) say(who + ': swing ' + m.swing + ', the genre ' + R.swing);
        const d = mem.indexOf(0), Rd = band.membersOf(R).indexOf(0);
        if (d >= 0 && Rd >= 0 && m.tracks[d].sound !== R.tracks[Rd].sound) say(who + ': kit ' + m.tracks[d].sound + ', the genre ' + R.tracks[Rd].sound);
        for (let k = 1; k < 4; ++k) {
          const t = mem.indexOf(k), rt = band.membersOf(R).indexOf(k);
          if (t < 0 || rt < 0) continue;
          const sings = !!(song.tracks[t].lyric) || (song.tracks[t].patch && (song.tracks[t].patch.ops || []).some(o => o.type === 'VOICE'));
          if (!sings && m.tracks[t].sound !== R.tracks[rt].sound) say(who + ': member ' + k + ' plays ' + m.tracks[t].sound + ', the genre ' + R.tracks[rt].sound);
        }
      }
    }
  }
}
// determinism
{
  const [f, s] = songs[0];
  const a = band.moreLike(s, { genre: 'TECHNO', amount: 60, seed: 9 }), b = band.moreLike(s, { genre: 'TECHNO', amount: 60, seed: 9 }), c = band.moreLike(s, { genre: 'TECHNO', amount: 60, seed: 10 });
  if (JSON.stringify(a) !== JSON.stringify(b)) say('not deterministic: ' + f + ' > TECHNO 60% seed 9');
  if (JSON.stringify(a) === JSON.stringify(c)) say('a re-roll (another seed) changed nothing: ' + f + ' > TECHNO 60%');
}
// journeys: the sections through the genres in order (the song's, those picked, the target), every one heard
const journeys = [['GREGORIAN', 'TECHNO', []], ['JAZZ', 'DRUM+BASS', ['DUB']], ['AMBIENT', 'PUNK', ['HOUSE', 'BLUES']]];
const jout = [];
for (const [from, to, way] of journeys) {
  const s = band.build(null, { genre: from, seed: 3 });
  const j = band.moreLike(s, { genre: to, amount: 100, seed: 3, journey: true, via: way });
  const secs = j.band.moreLike.sections, order = [from].concat(way, [to]);
  way.forEach(w => { if (!secs.some(x => x.genre === w)) say('journey ' + from + ' > ' + to + ': ' + w + ' is not played'); });
  if (secs[0].genre !== from || secs[secs.length - 1].genre !== to) say('journey ' + from + ' > ' + to + ': does not start at the song and end at the target');
  const idx = secs.map(x => order.indexOf(x.genre));
  for (let i = 1; i < idx.length; ++i) if (idx[i] < idx[i - 1] || idx[i] < 0) say('journey ' + from + ' > ' + to + ': section ' + (i + 1) + ' is out of order');
  if (j.tracks.length > 8) say('journey ' + from + ' > ' + to + ': ' + j.tracks.length + ' tracks');
  if (j.sections.length !== s.sections.length) say('journey ' + from + ' > ' + to + ': the sections changed');
  jout.push(from + ' > ' + (way.length ? way.join(' > ') + ' > ' : '') + to + ': ' + secs.map(x => x.genre).join(' -> '));
}
// a journey's mix, section by section (B.journeyMix), with a stand-in SMART MIX: each section's tracks wanted at a level
// of its own genre's (by the profile's name length: deterministic, different across sections); the opening's levels
// are the first section's; a later section's differing levels are LEVEL lanes on its patterns; the master's gain once
(async () => {
  const s = band.build(null, { genre: 'GREGORIAN', seed: 3 });
  const j = band.moreLike(s, { genre: 'TECHNO', amount: 100, seed: 3, journey: true });
  const calls = [];
  const fake = async (songJson, profile, extra) => {
    if (extra && extra.levels === 0) return { ops: [] }; // (the EQ and inserts' pass over the whole journey: none here)
    const one = JSON.parse(songJson), sec = one.sections[0], sc = one.scenes.find(x => x.id === sec.scene), si = j.sections.findIndex(x => x.scene === sec.scene);
    calls.push(si);
    const ops = sc.pats.map((p, t) => p < 0 ? null : { op: 'set', path: ['tracks', t, 'level'], value: 20 + 10 * ((si + t) % 6) }).filter(Boolean);
    ops.push({ op: 'set', path: ['mix', 'gain'], value: si });
    return { ops };
  };
  const m = await band.journeyMix(j, fake);
  if (calls.length !== j.sections.length) say('journey mix: SMART MIX ran ' + calls.length + ' times for ' + j.sections.length + ' sections');
  let wrong = 0;
  m.sections.forEach((sec, si) => {
    const sc = m.scenes.find(x => x.id === sec.scene);
    sc.pats.forEach((p, t) => {
      if (p < 0) return;
      const want = 20 + 10 * ((si + t) % 6), lane = (m.tracks[t].patterns[p].lanes || []).find(l => l.dst === 'LEVEL');
      const got = lane ? lane.vals[0] / 127 * 100 : m.tracks[t].level;
      if (Math.abs(20 * Math.log10(got / want)) > 1.1) ++wrong;
    });
  });
  if (wrong) say('journey mix: ' + wrong + ' section-tracks not at the level their section wanted');
  if (!(m.mix && typeof m.mix.gain === 'number')) say('journey mix: no master gain');
  console.log('journey mix (a stand-in SMART MIX): ' + m.band.moreLike.mix.lanes + ' LEVEL lanes, master gain ' + m.mix.gain + ', ' + wrong + ' section-tracks off');
  finish();
})();
function finish() {
// casting (docs/STELLATE88.md 27): MORE LIKE casts through the same table: a folk song's singer moved all the way to
// DEATH METAL growls (low, dark, driven), to GRAND OPERA sings as a trained soprano; a singer moved to a genre with no
// singer of its own takes that genre's vocal style
{
  const vop = t => t && t.patch && (t.patch.ops || []).find(o => o && o.type === 'VOICE');
  const src = band.build(null, { genre: 'APPALACHIAN', seed: 3 }), lead = s => s.tracks[s.band.members[3]];
  const dm = band.moreLike(src, { genre: 'DEATH METAL', amount: 100, seed: 5 }), v1 = vop(lead(dm));
  if (!v1 || v1.voiceType !== 0 || (lead(dm).patch.drive || 0) < 50) say('APPALACHIAN > DEATH METAL 100: the singer does not growl');
  const op = band.moreLike(src, { genre: 'GRAND OPERA', amount: 100, seed: 5 }), v2 = vop(lead(op));
  if (!v2 || v2.voiceType !== 3 || (lead(op).patch.speech || {}).vib < 55) say('APPALACHIAN > GRAND OPERA 100: the singer is not a trained soprano');
  const tk = band.moreLike(src, { genre: 'TECHNO', amount: 100, seed: 5 }), v3 = vop(lead(tk));
  if (v3 && v3.voiceType !== band.vocalStyleFor(band.genre('TECHNO')).op.voiceType) say('APPALACHIAN > TECHNO 100: the singer kept its folk voice');
  console.log('casting: MORE LIKE moves the singer through the vocal styles (DEATH METAL growls, GRAND OPERA trained, TECHNO deadpan)');
}
const okContour = contourOk / Math.max(1, contourAll) >= 0.95;
console.log(checked + ' moves over ' + songs.length + ' songs and ' + targets.length + ' genres; the slowest ' + ms + ' ms');
console.log('contours kept: ' + contourOk + ' of ' + contourAll + ' moved patterns (' + (100 * contourOk / Math.max(1, contourAll)).toFixed(1) + '%)');
jout.forEach(x => console.log('  ' + x));
if (bad.length) console.log(bad.length + ' problems:\n  ' + bad.slice(0, 30).join('\n  '));
console.log(!bad.length && okContour ? 'PASS' : 'FAIL');
process.exit(!bad.length && okContour ? 0 : 1);
}
