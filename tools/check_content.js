// Checks the STELLATE 88 content against the spec (docs/STELLATE88.md) and the library:
//   node tools/check_content.js
// Every preset and song parses; every sample and wavetable named exists; every value is in range; every song's
// clips, scenes and patterns are consistent; every kit has 8 pads. Exits 1 on any error.
'use strict';
const fs = require('fs'), path = require('path');
const UI = path.join(__dirname, '..', 'ui');
const J = f => JSON.parse(fs.readFileSync(path.join(UI, f)));
const errors = [], err = (where, what) => errors.push(where + ': ' + what);
const SAMPLES = new Set(J('samples.json').map(s => s.group));
const TABLES = new Set(J('tables.json').map(t => t.name));
const OPTYPES = ['OFF', 'OSC', 'FM', 'TABLE', 'PD', 'PLUCK', 'SAMPLE', 'VOICE', 'DRUM'];
const FX = ['OFF', 'HALL', 'PLATE', 'ROOM', 'GATED', 'ECHO', 'PING-PONG', 'ENSEMBLE', 'FLANGER', 'PHASER', 'CRUSHER', 'DRIVE', 'TAPE ECHO', 'SHIMMER'];
const INSERTS = ['OFF', 'TRANCE GATE', 'CHOPPER', 'FILTER', 'DRIVE', 'CRUSHER', 'AUTOPAN'];
const MANGLES = ['EUCLID', 'GROOVE', 'ARP', 'PROGRESSION', 'ACID', 'THEME', 'FOLLOW', 'SCALE', 'CHORD', 'HARMONY', 'STRUM', 'OCTAVE', 'SLIDE', 'VELOCITY', 'HUMANIZE', 'THIN', 'ROLL', 'ECHO', 'DEVELOP'];
const SCALES = ['MAJOR', 'MINOR', 'DORIAN', 'PHRYGIAN', 'LYDIAN', 'MIXOLYDIAN', 'HARMONIC MIN', 'PENTA MAJOR', 'PENTA MINOR', 'BLUES', 'HIJAZ', 'PELOG', 'CHROMATIC'];
const COLORS = ['RED', 'ORANGE', 'YELLOW', 'GREEN', 'TEAL', 'SKY', 'PURPLE', 'PINK'];
const rng = (w, k, v, a, b) => { if (typeof v !== 'number' || !(v >= a && v <= b)) err(w, k + ' = ' + v + ' (want ' + a + '..' + b + ')'); };
const used = { optypes: new Set(), algos: new Set(), samples: new Set(), tables: new Set() };

function checkPatch(w, p) {
  if (!p || typeof p !== 'object') return err(w, 'no patch');
  rng(w, 'algo', p.algo, 0, 11); used.algos.add(p.algo);
  rng(w, 'filter', p.filter, 0, 5); rng(w, 'cut', p.cut, 0, 127); rng(w, 'res', p.res, 0, 100);
  rng(w, 'glideMode', p.glideMode, 0, 2); rng(w, 'accent', p.accent, 0, 100); rng(w, 'bits', p.bits, 8, 16); rng(w, 'rate', p.rate, 0, 3);
  rng(w, 'level', p.level, 0, 100); rng(w, 'note', p.note, 0, 127);
  if (!Array.isArray(p.ops) || p.ops.length !== 4) err(w, 'ops: want 4');
  (p.ops || []).forEach((o, i) => {
    const ow = w + ' op ' + 'ABCD'[i];
    if (!OPTYPES.includes(o.type)) return err(ow, 'type ' + o.type);
    used.optypes.add(o.type);
    rng(ow, 'level', o.level, 0, 100); rng(ow, 'ratio', o.ratio, 0, 19);
    ['a', 'd', 's', 'r'].forEach(k => rng(ow, 'env.' + k, o.env && o.env[k], 0, k === 's' ? 100 : 20000));
    if (o.type === 'SAMPLE') { if (!SAMPLES.has(o.sample)) err(ow, 'no sample ' + o.sample); used.samples.add(o.sample); }
    if (o.type === 'TABLE') { if (!TABLES.has(o.table)) err(ow, 'no table ' + o.table); used.tables.add(o.table); if (o.morph && o.morph.on) o.morph.stages.forEach(s => rng(ow, 'morph.to', s.to, 0, 7)); }
    if (o.type === 'OSC') rng(ow, 'wave', o.wave, 0, 7);
    if (o.type === 'PD') rng(ow, 'wave', o.wave, 0, 7);
    if (o.type === 'PLUCK') rng(ow, 'wave', o.wave, 0, 3);
    if (o.type === 'DRUM') rng(ow, 'wave', o.wave, 0, 11);
    if (o.type === 'VOICE') { rng(ow, 'choir', o.choir, 1, 4); rng(ow, 'harmony', o.harmony, 0, 4); rng(ow, 'voiceType', o.voiceType, 0, 5); }
  });
  (p.lfo || []).forEach((l, i) => { rng(w + ' lfo' + i, 'shape', l.shape, 0, 11); rng(w + ' lfo' + i, 'sync', l.sync, 0, 12); });
  (p.mod || []).forEach((m, i) => { rng(w + ' mod' + i, 'src', m.src, 0, 11); rng(w + ' mod' + i, 'dst', m.dst, 0, 20); rng(w + ' mod' + i, 'amt', m.amt, -100, 100); });
}
function checkInsert(w, ins) { if (!INSERTS.includes(ins.type)) err(w, 'insert ' + ins.type); (ins.p || []).forEach(v => rng(w, 'insert p', v, 0, 100)); rng(w, 'insert mix', ins.mix, 0, 100); }
function checkMangle(w, m) { if (!MANGLES.includes(m.type)) err(w, 'mangle ' + m.type); }
function checkFx(w, f) { if (!FX.includes(f.type)) err(w, 'fx ' + f.type); (f.p || []).forEach(v => rng(w, 'fx p', v, 0, 100)); }

// presets
const patches = J('presets/patches.json');
if (patches[0].name !== 'INIT') err('patches', 'INIT is not first');
const names = new Set(); patches.forEach(p => { if (names.has(p.name)) err('patches', 'two called ' + p.name); names.add(p.name); checkPatch('patch ' + p.name, p.patch); });
const kits = J('presets/kits.json');
kits.forEach(k => { if (!Array.isArray(k.kit) || k.kit.length !== 8) err('kit ' + k.name, 'want 8 pads'); k.kit.forEach((p, i) => checkPatch('kit ' + k.name + ' pad ' + i, p)); });
J('presets/fx.json').forEach(f => checkFx('fx ' + f.name, f.fx));
J('presets/inserts.json').forEach(i => checkInsert('insert ' + i.name, i.insert));
J('presets/mangles.json').forEach(m => m.mangles.forEach(x => checkMangle('mangle ' + m.name, x)));
J('presets/grooves.json').forEach(g => [g.drums, g.bass].forEach(p => p.notes.forEach(n => { rng('groove ' + g.name, 's', n.s, 0, p.len - 1); rng('groove ' + g.name, 'n', n.n, 0, 127); })));
// the band's sounds all have presets
try {
  const band = require(path.join(UI, 'stellate.js')); band.setGenres(J('genres.json'));
  const kn = new Set(kits.map(k => k.name)), miss = new Set();
  band.genres().forEach(({ name }) => { const g = band.genre(name); for (let m = 0; m < 4; ++m) { const s = band.soundFor(g, m); if (!(m ? names : kn).has(s)) miss.add(s); } });
  if (miss.size) err('band sounds', 'no preset for ' + [...miss].join(', '));
} catch (e) { err('band', e.message); }

// songs
const songs = fs.existsSync(path.join(UI, 'songs')) ? fs.readdirSync(path.join(UI, 'songs')).filter(f => f.endsWith('.json') && f !== 'index.json') : [];
let index = []; try { index = J('songs/index.json'); } catch (e) { if (songs.length) err('songs/index.json', 'missing'); }
index.forEach(e => { if (!songs.includes(e.file)) err('songs/index.json', 'no file ' + e.file); });
songs.forEach(f => {
  const s = J('songs/' + f), w = 'song ' + f;
  if (s.v !== 2) err(w, 'v is not 2');
  rng(w, 'bpm', s.bpm, 20, 300); rng(w, 'swing', s.swing, 50, 75); rng(w, 'key', s.key, 0, 11);
  if (!SCALES.includes(s.scale)) err(w, 'scale ' + s.scale);
  if (!Array.isArray(s.tracks) || s.tracks.length < 1 || s.tracks.length > 16) err(w, 'tracks: 1..16');
  s.tracks.forEach((t, i) => {
    const tw = w + ' track ' + i + ' ' + t.name;
    if (t.midiCh !== i + 1) err(tw, 'midiCh ' + t.midiCh);
    if (![0, 1, 3].includes(t.mode)) err(tw, 'mode ' + t.mode);
    if (!COLORS.includes(t.color)) err(tw, 'color ' + t.color);
    if (t.mode === 3) { if (!t.kit || t.kit.length !== 8) err(tw, 'a drum track wants a kit of 8'); else t.kit.forEach((p, k) => checkPatch(tw + ' pad ' + k, p)); }
    else checkPatch(tw, t.patch);
    if (t.insert) err(tw, 'a single insert (inserts is a list now)');
    if (t.inserts && (!Array.isArray(t.inserts) || t.inserts.length > 3)) err(tw, 'inserts: a list of 0 to 3');
    (t.inserts || []).forEach(ins => checkInsert(tw, ins));
    (t.mangles || []).forEach(m => checkMangle(tw, m));
    rng(tw, 'level', t.level, 0, 100); (t.sends || []).forEach(v => rng(tw, 'send', v, 0, 100));
    t.patterns.forEach((p, k) => {
      rng(tw + ' pattern ' + k, 'len', p.len, 1, 64);
      p.notes.forEach(n => {
        if (!(n.s >= 0 && n.s < p.len)) err(tw + ' pattern ' + p.name, 'note step ' + n.s);
        if (t.mode === 3 ? !(n.n >= 0 && n.n <= 7) : !(n.n >= 0 && n.n <= 127)) err(tw + ' pattern ' + p.name, 'note ' + n.n);
        if (!(n.l >= 1) || !(n.v >= 1 && n.v <= 127)) err(tw + ' pattern ' + p.name, 'length or velocity');
      });
    });
    if (t.lyric != null && typeof t.lyric !== 'string') err(tw, 'lyric');
  });
  (s.clips || []).forEach(c => { const t = s.tracks[c.t]; if (!t) return err(w, 'clip on no track ' + c.t); if (!t.patterns[c.p]) err(w, 'clip on no pattern ' + c.t + '/' + c.p); if (!(c.len >= 1) || !(c.bar >= 0)) err(w, 'clip bar/len'); });
  for (let t = 0; t < s.tracks.length; ++t) { const cs = s.clips.filter(c => c.t === t).sort((a, b) => a.bar - b.bar); cs.forEach((c, i) => { if (i && c.bar < cs[i - 1].bar + cs[i - 1].len) err(w, 'overlapping clips on track ' + t + ' at bar ' + c.bar); }); }
  (s.scenes || []).forEach(sc => { if (sc.pats.length !== s.tracks.length || sc.on.length !== s.tracks.length) err(w, 'scene ' + sc.name + ': arrays not ' + s.tracks.length); sc.pats.forEach((p, t) => { if (!s.tracks[t].patterns[p]) err(w, 'scene ' + sc.name + ' pattern ' + p + ' on track ' + t); }); });
  if (!s.loop || s.loop[1] <= s.loop[0]) err(w, 'loop');
  (s.fx || []).forEach((x, i) => checkFx(w + ' fx ' + i, x));
  if (!s.prog || typeof s.prog.text !== 'string') err(w, 'prog');
  (s.tempo || []).forEach((x, i) => { rng(w, 'tempo bpm', x.bpm, 20, 300); if (!(x.bar >= 0) || (i && x.bar <= s.tempo[i - 1].bar)) err(w, 'tempo map bars'); });
});
console.log('patches', patches.length, ' kits', kits.length, ' songs', songs.length);
console.log('op types used:', [...used.optypes].sort().join(' '), ' algorithms used:', [...used.algos].sort((a, b) => a - b).join(' '));
console.log('samples used:', used.samples.size, ' tables used:', used.tables.size);
if (errors.length) { console.log(errors.length + ' errors:\n  ' + errors.slice(0, 60).join('\n  ')); process.exit(1); }
console.log('OK');
