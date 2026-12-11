// STELLATE 88 core: GENRE DESIGN (docs/STELLATE88.md section 49), a genre of your own: no drawing. Open any of the
// factory's 516 genres (ui/genres.json) or one of yours, change its drum lanes, its three themes, its chord cycles,
// its tempo, mode, form and sounds, hear it as a new song, and save it beside the factory's: yours are kept as presets
// ('genres') and the band (ui/stellate.js, setOwnGenres) composes from them as from any other, on COMPOSE too.
// HI-RES draws it in hires/pages/v-design-genre.js.
(function () {
'use strict';
const Host = window.S88Host;
const A = window.S88App, U = window.S88State.U, C = window.S88C, L = window.S88L;
const clamp = Host.clamp;
const rnd = (/** @type {() => number} */ r, /** @type {number} */ n) => Math.floor(r() * n);
const band = () => L.band();
/** a factory genre as Stellate made it (none without the band) @param {string} n @returns {BandGenre | null} */
const factory = n => { const b = band(); return b.stellateGenre ? b.stellateGenre(n) : null; };
const clone = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));

// ======================================================================= what a genre is made of
const LANES = 'KSCHOTRB', LANE_NAMES = ['KICK', 'SNARE', 'CLAP', 'HAT', 'OPEN HAT', 'TOM', 'RIM', 'BELL'];
const THEMES = ['BASS', 'THIRD CHAIR', 'LEAD'];
// a theme's step: rest, hold, a degree up (1..9) or down (a..c: -1..-3); the grid's rows, top to bottom
const ROWS = ['9', '8', '7', '6', '5', '4', '3', '2', '1', 'a', 'b', 'c'];
const NOTE_CHARS = new Set(['.', '-', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']);
const KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const DEGREES = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const SECTIONS = ['VERSE', 'CHORUS', 'BRIDGE'];
// the choices, as genres.json describes them (its "fields")
/** @type {{ f: string, label: string, list: string[], names?: string[], tip: string }[]} */
const CHOICES = [
  { f: 'meter', label: 'METER', list: ['44', '34', '128'], names: ['4/4', '3/4', '12/8'], tip: 'The meter: 4/4 on 16 steps, 3/4 or 12/8 on 12' },
  { f: 'key', label: 'KEY', list: KEYS, tip: 'The key the songs start in' },
  { f: 'mode', label: 'MODE', list: ['ION', 'DOR', 'PHR', 'LYD', 'MIX', 'AEO', 'HAR', 'PMAJ'], tip: 'The mode the chords are built in' },
  { f: 'subj', label: 'SCALE', list: ['ION', 'DOR', 'PHR', 'LYD', 'MIX', 'AEO', 'HAR', 'PMAJ', 'PENT', 'BLUES'], tip: 'The scale the themes walk' },
  { f: 'follow', label: 'FOLLOW', list: ['DEG', 'SEMI', 'NONE'], tip: 'Themes move with the chord by degrees, by semitones, or stay put' },
  { f: 'chord', label: 'CHORDS', list: ['PLAIN', 'SEVENS', 'NINE', 'DOM7', 'JAZZ'], tip: 'Triads, sevenths, ninths, all dominant, or jazz' },
  { f: 'plan', label: 'FORM', list: ['SONG', 'DANCE', 'HEAD', 'BLUES', 'DUB', 'ARC'], tip: 'The form a song takes: its sections in order' },
  { f: 'secbars', label: 'SECTION', list: ['8', '12', '16'], names: ['8 BARS', '12 BARS', '16 BARS'], tip: 'Bars in a full section' },
  { f: 'keys', label: 'CHAIR 3', list: ['STAB', 'LINE'], tip: 'The third chair plays its theme as chords, or as a line' },
  { f: 'sent', label: 'LEAD', list: ['VARY', 'LONG', 'HOLD', 'AABB'], tip: 'How the lead shapes its sentences' },
  { f: 'kit', label: 'KIT', list: ['10', 'TIGHT', 'DEEP', '80', 'STD', 'PERC'], tip: 'The drum kit\'s character' },
  { f: 'amp', label: 'AMP', list: ['NONE', 'CLEAN', 'WAH', 'JAZZ', 'DRIVE', 'CRUNCH', 'FUZZ', 'NYLON', 'WASH'], tip: 'The lead\'s amp' },
];
// the rest of a genre, set by typed commands (a genre's script: ui/spl/genres.spl): the band's rules and habits, a
// member's colour, when and where the genre began
const RULES = { hold: { label: 'HOLD', min: 0, max: 1, tip: '1: chords that change every bar are each held two bars' }, anchor: { label: 'ANCHOR', min: 0, max: 1, tip: '1: a long note off the chord is moved onto it' },
  walk: { label: 'WALK', min: 0, max: 1, tip: '1: the bass walks in solos' }, glue: { label: 'GLUE', min: 0, max: 9, tip: 'How hard the band is pressed together, 0 to 9' } };
const FLAGS = ['ACID', 'HARM', 'HUMAN', 'LOCK', 'SQUARE', 'LEADGTR', 'LEAN', 'SPLIT', 'NOKIT', 'TREM', 'ROLLS'];
const COL_INSERTS = ['OFF', 'SOFT', 'HARD', 'FUZZ', 'CRUSH', 'CHOR', 'PHASR', 'FLANG'], COL_LFOS = ['NONE', 'TREM', 'WOB', 'VIB'], COL_SYNCS = ['FREE', '8', '4', '2', '1', '2BAR', '4BAR'];
const COL_NONE = ['OFF', 0, 0, 0, 0, 0, 'NONE', 0, 'FREE', 0];
const YEAR_SOURCES = ['stellate', 'common', 'parent'];
/** chords typed as numerals of the mode (II V I VI) or as 1..7: degrees from 0, or null @param {string} text @returns {number[] | null} */
const degreesOf = text => { const out = []; for (const w of String(text).trim().toUpperCase().split(/[\s,]+/).filter(Boolean)) { const i = DEGREES.indexOf(w), d = i >= 0 ? i : /^[1-7]$/.test(w) ? +w - 1 : -1; if (d < 0) return null; out.push(d); } return out.length ? out : null; };
const choiceOf = (/** @type {string} */ f) => CHOICES.find(q => q.f === f) || null;
const NUMS = { bpm: { label: 'TEMPO', min: 40, max: 240, tip: 'Beats a minute' }, swing: { label: 'SWING', min: 0, max: 90, tip: 'How far the off-beats lean late' } };

/** steps a bar: 12 for 3/4 and 12/8, else 16 @param {Partial<BandGenre> | null | undefined} g */
const stepsOf = g => g && (g.meter === '34' || g.meter === '128') ? 12 : 16;
/** a lane or theme fitted to n steps @param {string} s @param {number} n */
const fit = (s, n) => (String(s || '') + '.'.repeat(n)).slice(0, n);
// a theme's bars: two once it runs past 16 cells (24 at 12 steps a bar, 32 at 16; THE LIBRARY's and the factory's are one)
const barsOf = (/** @type {string | undefined} */ s) => String(s || '').length > 16 ? 2 : 1;
/** a theme fitted to its bars at the genre's steps @param {BandGenre} g @param {string | undefined} s */
const fitT = (g, s) => fit(s || '', stepsOf(g) * barsOf(s));
/** the steps of chair t's theme @param {number} t */
const themeSteps = t => { const g = draft(); return g ? stepsOf(g) * barsOf(g.themes[t]) : 16; };
// the sounds each member has had in the factory's genres: the choices for each
/** @type {string[][] | null} */
let SOUNDS = null;
const soundsOf = (/** @type {number} */ m) => {
  if (!SOUNDS) { const b = band(), s = [new Set(), new Set(), new Set(), new Set()]; for (const g of b.genres()) { const r = factory(g.name); ((r && r.sounds) || []).forEach((x, i) => { if (s[i]) s[i].add(x); }); }
    SOUNDS = s.map(x => /** @type {string[]} */ ([...x]).sort()); if (!SOUNDS[0].length) SOUNDS = null; }
  return SOUNDS ? SOUNDS[m] || [] : [];
};

// ======================================================================= the genre being designed, and yours
const D = () => U.design;
/** @returns {BandGenre | null} */
const draft = () => /** @type {BandGenre | null} */ (D().g || null);
/** your saved genres, as the presets keep them @returns {BandGenre[]} */
const own = () => (L.user.genres || []).map(p => { try { return /** @type {BandGenre} */ (typeof p.json === 'string' ? JSON.parse(p.json) : p.json); } catch (e) { return null; } }).filter(g => !!g && !!g.name).map(g => /** @type {BandGenre} */ (g));
const isOwn = (/** @type {string} */ name) => own().some(g => g.name === name);
const isFactory = (/** @type {string} */ name) => { const b = band(); return b.isFactoryGenre ? b.isFactoryGenre(name) : false; };
// the band told of yours (and of the one being designed, once heard), and COMPOSE's list made again
/** @param {BandGenre | null} [extra] */
const sync = extra => {
  const b = band(); if (!b.setOwnGenres) return;
  const list = own().filter(g => !extra || g.name !== extra.name);
  b.setOwnGenres(extra ? list.concat([extra]) : list);
  const P = A.genreParts; if (P) P.GS.G0 = null;
};
A.designGenreSync = () => L.refreshUser('genres').then(() => sync(null), () => null);
// (at start: yours, once the band is there)
Promise.resolve(/** @type {any} */ (band()).ready).then(() => A.designGenreSync(), () => null);

/** a name of your own from a genre's: never a factory genre's @param {string} name */
const mine = name => { let n = String(name || 'GENRE').toUpperCase().slice(0, 19) + ' MINE', k = 2; while (isFactory(n)) n = String(name).toUpperCase().slice(0, 17) + ' MINE ' + k++; return n; };
const BLANK = () => /** @type {BandGenre} */ ({ name: 'MY GENRE', family: 'YOURS', bpm: 120, swing: 0, key: 0, meter: '44', mode: 'AEO', subj: 'AEO', follow: 'DEG', chord: 'PLAIN', plan: 'SONG',
  secbars: 16, hold: 0, anchor: 0, keys: 'STAB', walk: 0, sent: 'VARY', kit: 'STD', cycles: [[0, 5, 3, 4], [3, 4, 0, 0], [5, 3, 0, 4]], cycleNames: [null, null, null],
  sounds: ['DRUM:DRUM KIT', 'ANALOG:SUB BASS', 'FM6:ORGAN', 'ANALOG:PLUCK'], who: ['BASS', 'KEYS', 'SYNTH'], look: ['KEYS', 'SYNTH'], amp: 'NONE', flags: [],
  drums: { K: 'x...x...x...x...', S: '....x.......x...', H: 'x.x.x.x.x.x.x.x.' }, themes: ['1-..1-..5-..1-..', '..3-..3-..3-..3-', '5-3-1---5-6-5---'],
  glue: 4, trim: [0, 0, 0, 0], tone: [0, 0, 0, 0], colour: [], x: 0.5, y: 0.5, placed: 'map', order: 0, parent: null, kin: [], year: new Date().getFullYear(), place: '', yearSource: 'common' });
/** @param {BandGenre} g */
const open = g => { const d = /** @type {BandGenre} */ (clone(g)); const n = stepsOf(d); d.themes = [0, 1, 2].map(i => fit((d.themes || [])[i], n * barsOf((d.themes || [])[i]))); d.drums = Object.assign({}, d.drums || {}); d.cycles = (d.cycles || [[0, 0, 0, 0]]).slice(0, 3).map(c => c.slice()); while (d.cycles.length < 3) d.cycles.push(d.cycles[0].slice());
  D().g = d; D().gdirty = 0; };
/** change the genre being designed @param {(g: BandGenre) => void} f */
const edit = f => { const g = draft(); if (!g) return; f(g); D().gdirty = 1; };
const has = () => !!draft();

// the genres to open: yours, then the factory's in the band's order, those the search finds
A.designGenreList = () => {
  const q = String(D().gq || '').toUpperCase(), b = band(), mineL = own().map(g => g.name), mset = new Set(mineL);
  const all = mineL.concat(b.genres().map(g => g.name).filter(n => !mset.has(n)));
  return all.filter(n => !q || n.includes(q)).map(n => ({ name: n, own: mset.has(n) }));
};
// THE LIBRARY (spec 50) for a chair: 0 the drums, 1..3 a theme (any of the library's themes, whatever chair it was
// written for); the suggestions: the genre's own family first, then those of its feel and tempo, at most 8 a chair
const LIB_KIND = ['DRUMS', 'THEME', 'THEME', 'THEME'];
/** @param {number} t */
const libFor = t => A.patternLibrary().filter(r => typeof r.text === 'string' && (t === 0 ? r.kind === 'DRUMS' : r.kind !== 'DRUMS'));
/** @param {number} t @param {string} name */
const libRec = (t, name) => libFor(t).find(r => r.name === name) || null;
/** @param {BandGenre} g @param {number} t */
const libSuggest = (g, t) => {
  const all = libFor(t), b = /** @type {any} */ (band()), lf = b.LIB_FEELS ? { feel: g.meter === '34' || g.meter === '128' ? 'IN 3' : g.swing > 0 ? 'SWUNG' : 'STRAIGHT', tempo: g.bpm < 95 ? 'SLOW' : g.bpm > 125 ? 'FAST' : 'MID' } : null;
  const fam = all.filter(r => r.family === g.family && r.genre !== g.name && (t === 0 || r.kind === ['', 'BASS', 'KEYS', 'LEAD'][t]));
  const near = lf ? all.filter(r => r.feel === lf.feel && r.tempo === lf.tempo && r.family !== g.family && (t === 0 || r.kind === ['', 'BASS', 'KEYS', 'LEAD'][t])) : [];
  return fam.concat(near).slice(0, 8);
};
/** a drum pattern's text (lane letters, then its steps) as lanes @param {string} text */
const lanesOf = text => { /** @type {Record<string, string>} */ const o = {}; for (const m of String(text).matchAll(/([KSCHOTRB])([.xX]+)/g)) o[m[1]] = m[2]; return o; };
A.designGenreLibItems = () => { const g = draft(); if (!g) return []; /** @type {MenuItem[]} */ const items = [];
  ['DRUMS', 'BASS', 'CHAIR 3', 'LEAD'].forEach((nm, t) => { const l = libSuggest(g, t); items.push(/** @type {MenuItem} */ ({ label: 'INTO ' + nm, disabled: true }));
    l.forEach(r => items.push({ cmd: 'design.genre.take', args: { t, name: r.name }, hint: r.feel + ' · ' + r.tempo }));
    if (!l.length) items.push({ label: 'NONE NEAR IT', disabled: true }); if (t < 3) items.push({ sep: true }); });
  return items; };
A.DESIGN_GENRE = { LANES, LANE_NAMES, THEMES, ROWS, KEYS, DEGREES, SECTIONS, CHOICES, NUMS, stepsOf, soundsOf, isOwn };

// ======================================================================= a genre as its script (spec 54, step 6)
// The genre said in SPL, in the words of ui/spl/genres.spl: what tools/genres.js --port wrote the factory's scripts
// with (ui/spl/genres/NAME.spl), and what SCRIPT shows for a genre of yours. Run, it makes the genre again.
const Q = (/** @type {any} */ s) => '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
/** a genre's script file: its name in small letters, a space a hyphen, anything else an underscore @param {string} name */
const fileOf = name => String(name).trim().toLowerCase().replace(/[^a-z0-9 ]/g, '_').replace(/ /g, '-');
const LANE_WORDS = /** @type {Record<string, string>} */ ({ 'x...x...x...x...': 'four()', '....x.......x...': 'backbeat()', '..x...x...x...x.': 'offbeats()', 'x.x.x.x.x.x.x.x.': 'eighths()', 'xxxxxxxxxxxxxxxx': 'sixteenths()' });
const spreadOf = (/** @type {number} */ steps, /** @type {number} */ n) => Array.from({ length: steps }, (_, j) => Math.floor(j * n / steps) !== Math.floor((j - 1) * n / steps) ? 'x' : '.').join('');
/** a lane as a script says it: a drummer's word, an even spread, or its line @param {string} s */
const laneWord = s => { if (LANE_WORDS[s]) return LANE_WORDS[s]; const n = (s.match(/x/g) || []).length; return !/X/.test(s) && n >= 3 && n * 2 < s.length && s.length % n && spreadOf(s.length, n) === s ? 'spread(' + n + ', ' + s.length + ', 0)' : Q(s); };
/** @param {Record<string, string>} d */
const drumsWord = d => '{' + Object.keys(d).map(k => k + ': ' + laneWord(d[k])).join(', ') + '}';
/** @param {number[]} c */
const numerals = c => Q(c.map(d => DEGREES[d] || 'I').join(' '));
/** @param {BandGenre} g @param {{ drums?: string, themes?: string, cycles?: boolean, run?: string }} [o] drums, themes: a grooves function that says them; cycles: named changes are the grooves library's; run: how to run it */
const scriptOf = (g, o = {}) => {
  const own = !g.family || g.family === g.name || g.family === 'YOURS', c = g.colour || [], meter = (choiceOf('meter') || { names: [] }).names || [], m = meter[['44', '34', '128'].indexOf(g.meter)] || '4/4';
  const ch = (/** @type {number} */ i) => { const nm = (g.cycleNames || [])[i], nu = numerals(g.cycles[i] || [0]); return nm ? (o.cycles ? 'cycle(' + Q(nm) + ')' : 'named(' + Q(nm) + ', ' + nu + ')') : nu; };
  const n4 = (/** @type {number[] | undefined} */ l, /** @type {number} */ i) => (l || [])[i] | 0;
  return ['spl 2',
    '# ' + g.name + (own ? ', a family of its own' : ', of the ' + g.family + ' family') + ': ' + g.bpm + ' BPM, ' + (g.swing ? 'swung ' + g.swing : 'straight') + ', ' + m + ', in ' + KEYS[g.key | 0] + ' ' + g.mode + '.',
    '# ' + (o.run || 'A genre as a program: RUN makes it again, to HEAR and SAVE on GENRE DESIGN.'),
    'use "genres"', 'use "grooves"', '',
    'genre(' + Q(g.name) + ', ' + Q(own ? '' : g.family) + ')',
    'tempo(' + g.bpm + ', ' + g.swing + ')',
    'meter(' + Q(m) + ')',
    'key(' + Q(KEYS[g.key | 0]) + ', ' + Q(g.mode) + ', ' + Q(g.subj) + ')',
    'harmony(' + Q(g.chord) + ', ' + Q(g.follow) + ')',
    'form(' + Q(g.plan) + ', ' + g.secbars + ')',
    'verse(' + ch(0) + ')', 'chorus(' + ch(1) + ')', 'bridge(' + ch(2) + ')', '',
    'drums(' + (o.drums ? o.drums + '()' : drumsWord(g.drums || {})) + ')',
    'themes(' + (o.themes ? o.themes + '()' : '[' + g.themes.map(Q).join(', ') + ']') + ')', '',
    'drummer(' + [Q(g.sounds[0]), Q(g.kit), n4(g.trim, 0), n4(g.tone, 0)].join(', ') + ')',
    'bass(' + [Q(g.sounds[1]), Q((g.who || [])[0] || 'BASS'), g.walk | 0, n4(g.trim, 1), n4(g.tone, 1)].join(', ') + ')',
    'chair3(' + [Q(g.sounds[2]), Q((g.who || [])[1] || 'KEYS'), Q((g.look || [])[0] || 'KEYS'), Q(g.keys), n4(g.trim, 2), n4(g.tone, 2)].join(', ') + ')',
    'lead(' + [Q(g.sounds[3]), Q((g.who || [])[2] || 'SYNTH'), Q((g.look || [])[1] || 'SYNTH'), Q(g.sent), Q(g.amp), n4(g.trim, 3), n4(g.tone, 3)].join(', ') + ')',
    ...c.map((r, i) => 'colour(' + [/** @type {any} */ (i)].concat(/** @type {any[]} */ (r).map(v => typeof v === 'string' ? Q(v) : v)).join(', ') + ')'),
    'rules(' + [g.hold | 0, g.anchor | 0, g.glue | 0, '[' + (g.flags || []).map(Q).join(', ') + ']'].join(', ') + ')', '',
    'began(' + [g.year | 0, Q(g.place || ''), Q(g.yearSource || 'common')].join(', ') + ')',
    'placed(' + [+g.x || 0, +g.y || 0, Q(g.placed || 'map'), '[' + (g.kin || []).map(Q).join(', ') + ']'].join(', ') + ')'].join('\n') + '\n';
};
A.designGenreScript = scriptOf; A.designGenreFile = fileOf;
/** the script to show for the genre being designed: the factory's own file while it is the factory's genre unchanged, else the genre as it stands */
const scriptShown = async () => {
  const g = /** @type {BandGenre} */ (draft()), p = g.parent && !D().gdirty && D().gsel === g.parent && isFactory(g.parent) && g.own ? g.parent : '';
  const text = p ? await L.fetchText('spl/genres/' + fileOf(p) + '.spl').catch(() => null) : null;
  return typeof text === 'string' && text ? text : scriptOf(g);
};

C.defs('design', [
  { id: 'design.genre.open', args: { name: 'str' }, label: 'OPEN A GENRE', icon: 'pBand', when: (c, a) => !!factory(String(a.name)) || isOwn(String(a.name)),
    tip: (c, a) => isOwn(String(a.name)) ? 'Open ' + a.name + ', yours, to change it' : 'Open ' + (a.name || 'a genre') + ' as a genre of your own to change',
    gen: (c, r) => { const l = band().genres(); return l.length ? { name: l[rnd(r, l.length)].name } : null; },
    run: (c, a) => { const n = String(a.name), o = own().find(g => g.name === n), f = o || factory(n); if (!f) return; open(f); const d = /** @type {BandGenre} */ (draft()); if (!o) { d.name = mine(n); d.parent = n; d.own = 1; } D().gsel = n; } },
  { id: 'design.genre.blank', args: {}, label: 'A NEW GENRE', icon: 'plus', tip: 'A genre of your own from a plain start', gen: () => ({}), run: () => { open(BLANK()); D().gsel = ''; } },
  { id: 'design.genre.search', args: { value: 'str' }, label: 'FIND A GENRE', noIcon: 'text', tip: 'Type part of a genre\'s name: the list shows only those',
    gen: (c, r) => ({ value: ['HOUSE', 'DUB', 'JAZZ', ''][rnd(r, 4)] }), run: (c, a) => { D().gq = String(a.value || '').toUpperCase().slice(0, 24); } },
  { id: 'design.genre.drum', args: { lane: 'str', step: 'int' }, label: 'A DRUM STEP', noIcon: 'a grid cell', when: (c, a) => has() && LANES.includes(String(a.lane)) && String(a.lane).length === 1 && a.step >= 0 && a.step < stepsOf(draft()),
    tip: (c, a) => 'Click: a hit, an accent, then nothing' + (a.lane === undefined ? '' : ' (' + (LANE_NAMES[LANES.indexOf(String(a.lane))] || 'a lane').toLowerCase() + ', step ' + ((a.step | 0) + 1) + ')'),
    gen: (c, r) => has() ? { lane: LANES[rnd(r, 8)], step: rnd(r, stepsOf(draft())) } : null,
    run: (c, a) => edit(g => { const n = stepsOf(g), l = String(a.lane), s = fit(g.drums[l], n), i = a.step | 0, ch = s[i], nx = ch === 'x' ? 'X' : ch === 'X' ? '.' : 'x';
      const t = s.slice(0, i) + nx + s.slice(i + 1); if (/^\.+$/.test(t)) delete g.drums[l]; else g.drums[l] = t; }) },
  { id: 'design.genre.note', args: { t: 'int', step: 'int', value: 'str' }, label: 'A THEME STEP', noIcon: 'a grid cell', when: (c, a) => has() && a.t >= 0 && a.t < 3 && a.step >= 0 && a.step < themeSteps(a.t | 0) && NOTE_CHARS.has(String(a.value)),
    tip: (c, a) => a.value === undefined ? 'Click a row: that degree of the scale on that step, and again for a rest'
      : (String(a.value) === '-' ? 'Hold the note before on' : String(a.value) === '.' ? 'A rest' : 'Degree ' + String(a.value).toUpperCase() + ', and again for a rest') + ' (' + (THEMES[a.t | 0] || 'a theme').toLowerCase() + ', step ' + ((a.step | 0) + 1) + ')',
    gen: (c, r) => { if (!has()) return null; const t = rnd(r, 3); return { t, step: rnd(r, themeSteps(t)), value: ROWS.concat(['.', '-'])[rnd(r, 14)] }; },
    run: (c, a) => edit(g => { const s = fitT(g, g.themes[a.t | 0]), i = a.step | 0, v = String(a.value); g.themes[a.t | 0] = s.slice(0, i) + (s[i] === v ? '.' : v) + s.slice(i + 1); }) },
  { id: 'menu.genreLibrary', args: { open: 'fn?' }, label: 'FROM THE LIBRARY', short: 'LIBRARY', icon: 'pPattern', tip: 'Take a drum pattern or a theme from THE LIBRARY, those near this genre first', when: () => has(), gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'design.genre.take', args: { t: 'int', name: 'str' }, label: (c, a) => a.name ? String(a.name) : 'FROM THE LIBRARY', icon: 'pPattern', when: (c, a) => has() && a.t >= 0 && a.t < 4 && !!libRec(a.t | 0, String(a.name)),
    tip: (c, a) => { const r = libRec(a.t | 0, String(a.name)); return r ? 'Take ' + r.name + ' as the ' + ['drums', 'bass theme', 'third chair\'s theme', 'lead theme'][a.t | 0] + ': ' + r.text : 'A pattern of THE LIBRARY'; },
    gen: (c, r) => { if (!has()) return null; const t = rnd(r, 4), l = libFor(t); return l.length ? { t, name: l[rnd(r, l.length)].name } : null; },
    run: (c, a) => { const r = libRec(a.t | 0, String(a.name)); if (!r) return; const t = a.t | 0;
      edit(g => { const n = stepsOf(g); if (t === 0) { const o = lanesOf(String(r.text)); g.drums = {}; for (const k of Object.keys(o)) { const s = fit(o[k], n); if (/[xX]/.test(s)) g.drums[k] = s; } }
        else g.themes[t - 1] = fitT(g, String(r.text)); });
      Host.say('Took ' + r.name); } },
  { id: 'design.genre.type', args: { t: 'int', value: 'str' }, label: (c, a) => a.t === undefined ? 'TYPE A THEME' : 'TYPE THE ' + (THEMES[a.t | 0] || 'THEME'), icon: 'rename', when: (c, a) => has() && a.t >= 0 && a.t < 3,
    tip: (c, a) => 'Type ' + (a.t === undefined ? 'a theme' : 'the ' + (THEMES[a.t | 0] || 'theme').toLowerCase()) + ': 1-9 degrees, a-c below, . rest, - hold',
    prompt: { title: 'TYPE A THEME', text: 'A step a character: 1-9, a-c, . or -', value: (c, a) => (draft() || { themes: [] }).themes[a.t | 0] || '', max: 32 },
    gen: (c, r) => ({ t: rnd(r, 3), value: '1-..5-..3-..1---' }),
    run: (c, a) => edit(g => { const v = [...String(a.value || '')].filter(ch => NOTE_CHARS.has(ch)).join(''), n = stepsOf(g); g.themes[a.t | 0] = fit(v, n * clamp(Math.ceil(v.length / n), 1, 2)); }) },
  // a theme of one bar or two: two repeats the first, one keeps the first
  { id: 'design.genre.length', args: { t: 'int' }, label: (c, a) => a.t === undefined ? 'A THEME\'S BARS' : (barsOf((draft() || { themes: [] }).themes[a.t | 0]) > 1 ? 'ONE BAR' : 'TWO BARS'), icon: 'steps', when: (c, a) => has() && a.t >= 0 && a.t < 3,
    tip: (c, a) => barsOf((draft() || { themes: [] }).themes[a.t | 0]) > 1 ? 'Back to one bar: the first kept' : 'Two bars: the second a copy of the first, to change', gen: (c, r) => has() ? { t: rnd(r, 3) } : null,
    run: (c, a) => edit(g => { const n = stepsOf(g), s = fitT(g, g.themes[a.t | 0]); g.themes[a.t | 0] = barsOf(s) > 1 ? s.slice(0, n) : s + s; }) },
  { id: 'design.genre.cycle', args: { c: 'int', bar: 'int', value: 'int' }, label: (c, a) => (a.c === undefined ? 'A SECTION\'S' : SECTIONS[a.c | 0] || 'A') + ' CHORD', noIcon: 'a choice', when: (c, a) => { const g = draft(); return !!g && a.c >= 0 && a.c < 3 && a.bar >= 0 && a.bar < g.cycles[a.c | 0].length; },
    tip: (c, a) => a.c === undefined ? 'The chord of a bar of the verse, the chorus or the bridge, a degree of the mode' : 'The ' + (SECTIONS[a.c | 0] || '').toLowerCase() + '\'s chord in bar ' + ((a.bar | 0) + 1) + ', a degree of the mode',
    get: (c, a) => { const g = draft(); return g ? (g.cycles[a.c | 0] || [])[a.bar | 0] | 0 : 0; }, opts: () => DEGREES.map((d, i) => ({ label: d, tip: 'The chord on degree ' + (i + 1) })),
    gen: (c, r) => has() ? { c: rnd(r, 3), bar: 0, value: rnd(r, 7) } : null,
    run: (c, a) => edit(g => { g.cycles[a.c | 0][a.bar | 0] = clamp(a.value | 0, 0, 6); g.cycleNames = [null, null, null]; }) },
  { id: 'design.genre.bars', args: { c: 'int', value: 'int' }, label: (c, a) => (a.c === undefined ? 'A SECTION\'S' : SECTIONS[a.c | 0] || 'A') + ' CYCLE', noIcon: 'a choice', when: (c, a) => has() && a.c >= 0 && a.c < 3,
    tip: (c, a) => 'How many bars ' + (a.c === undefined ? 'a section' : 'the ' + (SECTIONS[a.c | 0] || '').toLowerCase()) + '\'s chords take before they come round',
    get: (c, a) => { const g = draft(); return g ? [2, 4, 8].indexOf(g.cycles[a.c | 0].length) : 1; }, opts: () => [2, 4, 8].map(n => ({ label: n + ' BARS', tip: n + ' chords' })),
    gen: (c, r) => has() ? { c: rnd(r, 3), value: rnd(r, 3) } : null,
    run: (c, a) => edit(g => { const n = [2, 4, 8][clamp(a.value | 0, 0, 2)], cy = g.cycles[a.c | 0]; g.cycles[a.c | 0] = Array.from({ length: n }, (_, i) => cy[i % cy.length]); }) },
  { id: 'design.genre.pick', args: { f: 'str', value: 'int' }, label: (c, a) => (choiceOf(String(a.f)) || { label: 'A SETTING' }).label, noIcon: 'a choice', when: (c, a) => has() && !!choiceOf(String(a.f)),
    tip: (c, a) => (choiceOf(String(a.f)) || { tip: 'One of the genre\'s twelve choices: its meter, key, mode, form and the rest' }).tip,
    get: (c, a) => { const q = choiceOf(String(a.f)), g = /** @type {Record<string, any> | null} */ (draft()); if (!q || !g) return 0; const v = q.f === 'key' ? KEYS[g.key | 0] : String(g[q.f]); return Math.max(0, q.list.indexOf(v)); },
    opts: (c, a) => { const q = choiceOf(String(a.f)); return q ? q.list.map((v, i) => ({ label: q.names ? q.names[i] : v, tip: q.tip })) : []; },
    gen: (c, r) => { const q = CHOICES[rnd(r, CHOICES.length)]; return has() ? { f: q.f, value: rnd(r, q.list.length) } : null; },
    run: (c, a) => edit(g => { const q = /** @type {NonNullable<ReturnType<typeof choiceOf>>} */ (choiceOf(String(a.f))), v = q.list[clamp(a.value | 0, 0, q.list.length - 1)], G = /** @type {Record<string, any>} */ (g);
      if (q.f === 'key') g.key = KEYS.indexOf(v); else if (q.f === 'secbars') g.secbars = +v; else G[q.f] = v;
      if (q.f === 'meter') { const n = stepsOf(g); g.themes = g.themes.map(t => fit(t, n * barsOf(t))); for (const l of Object.keys(g.drums)) g.drums[l] = fit(g.drums[l], n); } }) },
  { id: 'design.genre.num', args: { f: 'str', value: 'num' }, label: (c, a) => (/** @type {Record<string, { label: string }>} */ (NUMS)[String(a.f)] || { label: 'TEMPO AND SWING' }).label, noIcon: 'a number',
    when: (c, a) => has() && String(a.f) in NUMS, tip: (c, a) => (/** @type {Record<string, { tip: string }>} */ (NUMS)[String(a.f)] || { tip: 'The genre\'s tempo in beats a minute, and how far its off-beats swing' }).tip,
    get: (c, a) => { const g = /** @type {Record<string, any> | null} */ (draft()); return g ? +g[String(a.f)] || 0 : 0; },
    gen: (c, r) => has() ? { f: rnd(r, 2) ? 'bpm' : 'swing', value: 60 + rnd(r, 80) } : null,
    run: (c, a) => edit(g => { const q = /** @type {Record<string, { min: number, max: number }>} */ (NUMS)[String(a.f)]; /** @type {Record<string, any>} */ (g)[String(a.f)] = Math.round(clamp(+a.value || 0, q.min, q.max)); }) },
  { id: 'design.genre.sound', args: { m: 'int', value: 'int' }, label: (c, a) => a.m === undefined ? 'A MEMBER\'S SOUND' : ['DRUMS', 'BASS', 'CHAIR 3', 'LEAD'][a.m | 0] || 'A SOUND', noIcon: 'a choice', when: (c, a) => has() && a.m >= 0 && a.m < 4 && soundsOf(a.m | 0).length > 0,
    tip: (c, a) => (a.m === undefined ? 'A member\'s' : ['The drums\'', 'The bass\'s', 'The third chair\'s', 'The lead\'s'][a.m | 0] || 'A member\'s') + ' sound: the engine, then its preset',
    get: (c, a) => { const g = draft(); return g ? Math.max(0, soundsOf(a.m | 0).indexOf(g.sounds[a.m | 0])) : 0; },
    opts: (c, a) => soundsOf(a.m | 0).map(s => ({ label: s, tip: 'The ' + s.split(':')[0] + ' engine\'s ' + (s.split(':')[1] || '') })),
    gen: (c, r) => has() ? { m: rnd(r, 4), value: rnd(r, Math.max(1, soundsOf(0).length)) } : null,
    run: (c, a) => edit(g => { const l = soundsOf(a.m | 0); const v = l[clamp(a.value | 0, 0, l.length - 1)]; if (v) { g.sounds = g.sounds.slice(); g.sounds[a.m | 0] = v; } }) },
  // ---- the whole of a genre by plain arguments (roadmap 5, spec 54 step 6): what a genre's script says (ui/spl/genres.spl,
  // ui/spl/genres/*.spl; tools/genres.js writes ui/genres.json from them). A script and the screen share these.
  { id: 'design.genre.name', args: { value: 'str', family: 'str?' }, label: 'THE GENRE\'S NAME', noIcon: 'typed', when: (c, a) => has() && !!String(a.value || '').trim(), whyNot: () => 'Open a genre first',
    tip: 'The genre\'s name, and the family it belongs to: none, and it is a family of its own', gen: (c, r) => has() ? { value: 'MINE ' + rnd(r, 99) } : null,
    run: (c, a) => edit(g => { g.name = String(a.value).toUpperCase().trim().slice(0, 24); const f = String(a.family || '').toUpperCase().trim().slice(0, 24); g.family = f || g.name; g.parent = f || null; }) },
  { id: 'design.genre.drums', args: { value: 'str' }, label: 'THE DRUMS, TYPED', noIcon: 'typed', when: has, whyNot: () => 'Open a genre first',
    tip: 'The whole drum pattern as text: a lane\'s letter (K S C H O T R B), then its steps, x a hit, X an accent, a dot a rest',
    gen: (c, r) => has() ? { value: ['Kx...x...x...x... S....x.......x...', 'Kx.....x...x..... S....x.......x... Hx.x.x.x.x.x.x.x.', ''][rnd(r, 3)] } : null,
    run: (c, a) => edit(g => { const n = stepsOf(g); g.drums = {}; for (const m of String(a.value).matchAll(/([KSCHOTRB])\s*([.xX]+)/g)) { const s = fit(m[2], n); if (/[xX]/.test(s)) g.drums[m[1]] = s; } }) },
  { id: 'design.genre.lane', args: { lane: 'str', value: 'str' }, label: (c, a) => a.lane === undefined ? 'A DRUM LANE, TYPED' : 'THE ' + (LANE_NAMES[LANES.indexOf(String(a.lane))] || 'LANE') + ', TYPED', noIcon: 'typed',
    when: (c, a) => has() && String(a.lane).length === 1 && LANES.includes(String(a.lane)) && /^[.xX]*$/.test(String(a.value)),
    tip: 'One drum\'s bar as text: x a hit, X an accent, a dot a rest; nothing takes the drum out', gen: (c, r) => has() ? { lane: LANES[rnd(r, 8)], value: ['x...x...x...x...', '..x...x...x...x.', ''][rnd(r, 3)] } : null,
    run: (c, a) => edit(g => { const l = String(a.lane), s = fit(String(a.value), stepsOf(g)); if (/[xX]/.test(s)) g.drums[l] = s; else delete g.drums[l]; }) },
  { id: 'design.genre.chords', args: { c: 'int', value: 'str', name: 'str?' }, label: (c, a) => (a.c === undefined ? 'A SECTION\'S' : SECTIONS[a.c | 0] || 'A') + ' CHORDS, TYPED', noIcon: 'typed',
    when: (c, a) => { const d = degreesOf(String(a.value)); return has() && a.c >= 0 && a.c < 3 && !!d && d.length >= 1 && d.length <= 16; },
    tip: (c, a) => 'The chords of ' + (a.c === undefined ? 'a section' : 'the ' + (SECTIONS[a.c | 0] || 'section').toLowerCase()) + ', a bar each, as numerals of the mode: II V I VI',
    gen: (c, r) => has() ? { c: rnd(r, 3), value: ['I VI IV V', 'II V I I', 'I I IV IV I I V V'][rnd(r, 3)] } : null,
    run: (c, a) => edit(g => { g.cycles[a.c | 0] = /** @type {number[]} */ (degreesOf(String(a.value))); g.cycleNames = [0, 1, 2].map(i => i === (a.c | 0) ? (a.name ? String(a.name).toUpperCase() : null) : (g.cycleNames || [])[i] || null); }) },
  { id: 'design.genre.member', args: { m: 'int', sound: 'str?', who: 'str?', look: 'str?', trim: 'int?', tone: 'int?' }, label: (c, a) => a.m === undefined ? 'A MEMBER' : ['THE DRUMMER', 'THE BASS', 'CHAIR 3', 'THE LEAD'][a.m | 0] || 'A MEMBER', noIcon: 'typed',
    when: (c, a) => has() && a.m >= 0 && a.m < 4 && (a.sound === undefined || /^[A-Z0-9]+:\S/.test(String(a.sound))) && (a.who === undefined || a.m >= 1) && (a.look === undefined || a.m >= 2),
    tip: 'A member of the band: its sound (ENGINE:PRESET), who sits in the chair, how it looks, its level trim in half dB and its tone (0 open to 3 dark)',
    gen: (c, r) => has() ? { m: rnd(r, 4), trim: rnd(r, 12) - 6, tone: rnd(r, 3) } : null,
    run: (c, a) => edit(g => { const m = a.m | 0, four = (/** @type {number[] | undefined} */ l) => [0, 1, 2, 3].map(i => (l || [])[i] | 0);
      if (a.sound !== undefined) { g.sounds = g.sounds.slice(); g.sounds[m] = String(a.sound); }
      if (a.who !== undefined) { g.who = (g.who || []).slice(); g.who[m - 1] = String(a.who).toUpperCase(); }
      if (a.look !== undefined) { g.look = (g.look || []).slice(); g.look[m - 2] = String(a.look).toUpperCase(); }
      if (a.trim !== undefined) { g.trim = four(g.trim); g.trim[m] = clamp(a.trim | 0, -60, 60); }
      if (a.tone !== undefined) { g.tone = four(g.tone); g.tone[m] = clamp(a.tone | 0, 0, 3); } }) },
  { id: 'design.genre.colour', args: { m: 'int', insert: 'str', amount: 'int', mix: 'int', chorus: 'int', delay: 'int', reverb: 'int', lfo: 'str', depth: 'int', sync: 'str', pan: 'int' },
    label: (c, a) => (a.m === undefined ? 'A MEMBER\'S' : ['THE DRUMS\'', 'THE BASS\'S', 'CHAIR 3\'S', 'THE LEAD\'S'][a.m | 0] || 'A MEMBER\'S') + ' COLOUR', noIcon: 'typed',
    when: (c, a) => has() && a.m >= 0 && a.m < 4 && COL_INSERTS.includes(String(a.insert)) && COL_LFOS.includes(String(a.lfo)) && COL_SYNCS.includes(String(a.sync)),
    tip: 'A member\'s colour: its insert (' + COL_INSERTS.join(' ') + '), how much and how wet, its chorus, delay and reverb sends, its LFO (' + COL_LFOS.join(' ') + '), how deep and at what division, and its place left to right',
    gen: (c, r) => has() ? { m: rnd(r, 4), insert: COL_INSERTS[rnd(r, COL_INSERTS.length)], amount: rnd(r, 90), mix: 100, chorus: rnd(r, 40), delay: rnd(r, 40), reverb: rnd(r, 60), lfo: COL_LFOS[rnd(r, COL_LFOS.length)], depth: rnd(r, 30), sync: 'FREE', pan: rnd(r, 30) - 15 } : null,
    run: (c, a) => edit(g => { const rows = [0, 1, 2, 3].map(i => (g.colour || [])[i] || /** @type {BandColour} */ (COL_NONE.slice()));
      rows[a.m | 0] = /** @type {BandColour} */ ([String(a.insert), clamp(a.amount | 0, 0, 100), clamp(a.mix | 0, 0, 100), clamp(a.chorus | 0, 0, 127), clamp(a.delay | 0, 0, 127), clamp(a.reverb | 0, 0, 127), String(a.lfo), clamp(a.depth | 0, 0, 100), String(a.sync), clamp(a.pan | 0, -64, 64)]); g.colour = rows; }) },
  { id: 'design.genre.rule', args: { f: 'str', value: 'int' }, label: (c, a) => (/** @type {Record<string, { label: string }>} */ (RULES)[String(a.f)] || { label: 'A RULE OF THE BAND' }).label, noIcon: 'a number', when: (c, a) => has() && String(a.f) in RULES,
    tip: (c, a) => (/** @type {Record<string, { tip: string }>} */ (RULES)[String(a.f)] || { tip: 'A rule the band plays by: hold, anchor, walk or glue' }).tip,
    get: (c, a) => { const g = /** @type {Record<string, any> | null} */ (draft()); return g ? g[String(a.f)] | 0 : 0; },
    gen: (c, r) => has() ? { f: Object.keys(RULES)[rnd(r, 4)], value: rnd(r, 2) } : null,
    run: (c, a) => edit(g => { const q = /** @type {Record<string, { min: number, max: number }>} */ (RULES)[String(a.f)]; /** @type {Record<string, any>} */ (g)[String(a.f)] = clamp(a.value | 0, q.min, q.max); }) },
  { id: 'design.genre.flag', args: { name: 'str', on: 'bool?' }, label: (c, a) => a.name ? String(a.name) : 'A HABIT OF THE BAND', noIcon: 'a switch', when: (c, a) => has() && FLAGS.includes(String(a.name)),
    tip: 'A habit of the band, on or off: ' + FLAGS.join(' '), get: (c, a) => { const g = draft(); return !!g && (g.flags || []).includes(String(a.name)); },
    gen: (c, r) => has() ? { name: FLAGS[rnd(r, FLAGS.length)] } : null,
    run: (c, a) => edit(g => { const n = String(a.name), had = (g.flags || []).includes(n), on = a.on === undefined ? !had : !!a.on; if (on !== had) g.flags = on ? (g.flags || []).concat([n]) : g.flags.filter(f => f !== n); }) },
  { id: 'design.genre.origin', args: { year: 'int', place: 'str?', source: 'str?' }, label: 'WHEN AND WHERE IT BEGAN', noIcon: 'typed', when: (c, a) => has() && (a.source === undefined || YEAR_SOURCES.includes(String(a.source))),
    tip: 'When the genre began (a year, negative for BC) and where, and whose date it is: ' + YEAR_SOURCES.join(' '), gen: (c, r) => has() ? { year: 1900 + rnd(r, 88) } : null,
    run: (c, a) => edit(g => { g.year = a.year | 0; if (a.place) g.place = String(a.place); else delete g.place; g.yearSource = String(a.source || 'common'); }) },
  { id: 'design.genre.map', args: { x: 'num', y: 'num', placed: 'str?' }, label: 'ITS PLACE ON THE MAP', noIcon: 'typed', when: has, whyNot: () => 'Open a genre first',
    tip: 'Where the genre sits on COMPOSE\'s map, 0 to 1 across and up, and how it was placed', gen: (c, r) => has() ? { x: rnd(r, 100) / 100, y: rnd(r, 100) / 100 } : null,
    run: (c, a) => edit(g => { g.x = clamp(+a.x || 0, 0, 1); g.y = clamp(+a.y || 0, 0, 1); g.placed = String(a.placed || 'map'); }) },
  { id: 'design.genre.kin', args: { value: 'str' }, label: 'ITS KIN', noIcon: 'typed', when: has, whyNot: () => 'Open a genre first',
    tip: 'The genres nearest this one, their names with commas between', gen: (c, r) => has() ? { value: ['HOUSE, TECHNO', 'DUB', ''][rnd(r, 3)] } : null,
    run: (c, a) => edit(g => { g.kin = String(a.value).split(',').map(s => s.trim().toUpperCase()).filter(Boolean).slice(0, 64); }) },
  { id: 'design.genre.script', args: {}, label: 'AS A SCRIPT', short: 'SCRIPT', icon: 'shText', when: has, whyNot: () => 'Open a genre first',
    tip: 'The genre as a program in SPL, opened in SCRIPT: a factory genre\'s own script, or this one as it stands. RUN makes it again', gen: () => ({}),
    run: () => scriptShown().then(text => { U.spl.src = text.slice(0, 20000); U.spl.err = ''; U.spl.line = 0; const k = (A.DESIGN_TOOLS || []).findIndex(t => t.name === 'SCRIPT'); if (k >= 0) return C.exec('design.tool', { value: k }); return null; }) },
  { id: 'design.genre.hear', args: {}, label: 'HEAR IT', icon: 'play', when: has, whyNot: () => 'Open a genre first',
    tip: () => 'A new song of ' + ((draft() || { name: 'it' }).name) + ', played from the top (COMPOSE\'s UNDO takes it back)', gen: () => ({}),
    run: () => { const g = /** @type {BandGenre} */ (draft()); if (isFactory(g.name)) g.name = mine(g.name); sync(clone(g)); return C.exec('band.newSong', { genre: g.name }); } },
  { id: 'design.genre.save', args: {}, label: 'SAVE THE GENRE…', icon: 'save', when: has, whyNot: () => 'Open a genre first', tip: 'Keep this genre as one of yours: COMPOSE lists it too',
    prompt: { title: 'SAVE A GENRE', text: 'Its name:', value: () => (draft() || { name: '' }).name, max: 24 }, gen: (c, r) => ({ value: 'MINE ' + rnd(r, 99) }),
    run: (c, a) => { const g = /** @type {BandGenre} */ (draft()), name = String(a.value || '').toUpperCase().trim().slice(0, 24);
      if (!name) return; if (isFactory(name)) { Host.say(name + ' is a factory genre: give yours another name'); return; }
      g.name = name; g.own = 1; D().gsel = name; D().gdirty = 0;
      return L.saveUser('genres', name, g).then(() => { sync(null); Host.say('Saved the genre ' + name + ': COMPOSE has it too'); return null; }); } },
  { id: 'design.genre.remove', args: { name: 'str' }, label: 'DELETE THE GENRE', icon: 'trash', when: (c, a) => isOwn(String(a.name)), whyNot: () => 'Only a genre of yours can go',
    tip: (c, a) => 'Delete ' + (a.name || 'the genre') + ', yours, for good', gen: () => { const o = own(); return o.length ? { name: o[0].name } : null; },
    confirm: { title: (c, a) => 'DELETE ' + a.name, text: (c, a) => 'Delete your genre ' + a.name + ' for good? Songs made of it stay as they are.', ok: 'DELETE' },
    run: (c, a) => L.api('deletePreset', 'genres', String(a.name)).then(() => L.refreshUser('genres')).then(() => { sync(null); Host.say('Deleted the genre ' + a.name); if (D().gsel === a.name) D().gsel = ''; return null; }) },
]);
})();
