// STELLATE 88 model: the tables, patch and song constructors, sample metadata, speech rules and
// other pure helpers from the prototype's engine.js, with no audio. Loaded first by the browser
// prototype (ui/engine.js adds the sound engine on top) and by the plugin's screen (ui/bridge.js
// adds the bridge to the native engine on top). Defines window.S88.
(function () {
'use strict';
const M = window.S88 = window.S88 || {};
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
M.clamp = clamp;

// ======================================================================= tables
// the ISD-88's operator types (spec section 1); `wave` means something per type (M.WAVE_NAMES)
M.OPTYPES = ['OFF', 'OSC', 'FM', 'TABLE', 'PD', 'PLUCK', 'SAMPLE', 'VOICE', 'DRUM'];
M.WAVES = ['SINE', 'TRIANGLE', 'SAW', 'PULSE', 'TRI&SAW', 'PULSE&SAW', 'NOISE', 'METAL']; // OSC
M.PD_SHAPES = ['SAW', 'SQUARE', 'PULSE', 'DOUBLE SINE', 'SAW-PULSE', 'RESO 1', 'RESO 2', 'RESO 3'];
M.PLUCK_EXCITE = ['NOISE', 'SOFT', 'PICK', 'BOWED'];
M.DRUM_MODELS = ['808 KICK', '909 KICK', '808 SNARE', '909 SNARE', 'TOM', 'CONGA', 'RIM', 'CLAP', 'CLOSED HAT', 'OPEN HAT', 'CYMBAL', 'COWBELL'];
M.WAVE_NAMES = { OSC: M.WAVES, PD: M.PD_SHAPES, PLUCK: M.PLUCK_EXCITE, DRUM: M.DRUM_MODELS };
// what `pos` (0..127) does per type
M.POS_NAMES = { OSC: 'COLOUR', FM: 'FB SHAPE', TABLE: 'POSITION', PD: 'DCW', PLUCK: 'BRIGHT', VOICE: 'VOWEL', DRUM: 'TONE' };
M.HARMONY = ['UNISON', 'OCTAVES', 'FIFTHS', 'TRIAD', 'SPREAD'];
M.VOICE_TYPES = ['BASS', 'TENOR', 'ALTO', 'SOPRANO', 'ROBOT', 'WHISPER'];
M.GLIDE_MODES = ['ALWAYS', 'LEGATO', 'SLIDE'];
M.DAC_RATES = ['FULL', '32K', '22K', '11K'];
M.MORPH_LOOPS = ['OFF', 'LOOP', 'PING-PONG', 'HOLD LAST']; // HOLD LAST: once through, then repeats the last stage
const W_NOISE = 6, W_METAL = 7, W_TABLE = 8;
M.isTable = w => w >= W_TABLE; // version 1 only: OSC waves 8..10 were the tables (they load as TABLE ops now)
M.RATIOS = [0.25, 0.5, 0.75, 1, 1.5, 2, 2.5, 3, 3.5, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16];
M.ALGOS = [ // mods[i]: operators modulating operator i; out: the ones you hear; ring: these multiply their modulators instead
  { name: 'STACK', mods: [[], [0], [1], [2]], out: [3] },
  { name: 'TWO INTO TWO', mods: [[], [], [0, 1], [2]], out: [3] },
  { name: 'TWO PAIRS', mods: [[], [0], [], [2]], out: [1, 3] },
  { name: 'THREE AND ONE', mods: [[], [0], [1], []], out: [2, 3] },
  { name: 'ONE TO THREE', mods: [[], [0], [0], [0]], out: [1, 2, 3] },
  { name: 'PAIR AND TWO', mods: [[], [0], [], []], out: [1, 2, 3] },
  { name: 'Y', mods: [[], [0], [], [1, 2]], out: [3] },
  { name: 'RING', mods: [[], [0], [], [2]], out: [1, 3], ring: [1, 3] },
  { name: 'FEEDBACK LOOP', mods: [[3], [0], [1], [2]], out: [3] }, // A reads D's last sample
  { name: 'THREE TO ONE', mods: [[], [], [], [0, 1, 2]], out: [3] },
  { name: 'CHAIN AND CARRIER', mods: [[], [0], [1], []], out: [2, 3] },
  { name: 'LAYER', mods: [[], [], [], []], out: [0, 1, 2, 3] },
];
M.ALGO_LAYER = 11;
M.LFO_SHAPES = ['SINE', 'TRIANGLE', 'SAW UP', 'SAW DOWN', 'SQUARE', 'PULSE', 'SAMPLE+HOLD', 'SMOOTH', 'STEPS', 'BOUNCE', 'EXPO', 'DRAWN'];
M.SYNCS = ['FREE', '4 BARS', '2 BARS', '1 BAR', '1/2', '1/4', '1/8', '1/16', '1/32', '1/4 T', '1/8 T', '1/16 T', '1/8 DOT'];
const SYNC_BEATS = [0, 16, 8, 4, 2, 1, 0.5, 0.25, 0.125, 2 / 3, 1 / 3, 1 / 6, 0.75];
M.FILTERS = ['OFF', 'LOW 12', 'LOW 24', 'BAND', 'HIGH', 'NOTCH'];
M.TMODES = ['POLY', 'MONO', 'LEGATO', 'DRUMS'];
M.PANMODES = ['CENTRE', 'ALTERNATE', 'RANDOM', 'BY KEY'];
M.RRMODES = ['ONE SAMPLE', 'ROUND ROBIN', 'RANDOM', 'VARY'];
M.DIVS = ['1/8', '1/16', '1/32', '1/8 T', '1/16 T'];
const DIV_STEPS = [2, 1, 0.5, 4 / 3, 2 / 3]; // in sixteenths
M.CONDS = ['ALWAYS', '1 IN 2', '1 IN 3', '1 IN 4', 'FILL', 'NOT FILL'];
M.MOD_SRCS = ['OFF', 'MOD ENV', 'LFO 1', 'LFO 2', 'GLOBAL LFO', 'VELOCITY', 'KEY', 'MOD WHEEL', 'RANDOM', 'AMP ENV', 'LANE', 'SINGER'];
M.MOD_DSTS = ['OFF', 'PITCH', 'CUTOFF', 'RESONANCE', 'DRIVE', 'TABLE POS', 'FM AMOUNT', 'OP A LEVEL', 'OP B LEVEL', 'OP C LEVEL', 'OP D LEVEL',
  'PAN', 'VOLUME', 'BEND', 'DETUNE', 'SAMPLE START', 'LFO 1 RATE', 'LFO 2 RATE', 'PULSE WIDTH', 'VOWEL', 'AGE'];
M.LANE_DSTS = ['OFF', 'CUTOFF', 'RESONANCE', 'DRIVE', 'TABLE POS', 'FM AMOUNT', 'BEND', 'VOWEL', 'AGE', 'PAN', 'SEND A', 'SEND B', 'SEND C'];
M.FX_TYPES = ['OFF', 'HALL', 'PLATE', 'ROOM', 'GATED', 'ECHO', 'PING-PONG', 'ENSEMBLE', 'FLANGER', 'PHASER', 'CRUSHER', 'DRIVE'];
M.FX_PARAMS = {
  OFF: ['', '', '', ''], HALL: ['SIZE', 'PRE-DELAY', 'DAMPING', 'WIDTH'], PLATE: ['DECAY', 'DAMPING', 'PRE-DELAY', 'WIDTH'], ROOM: ['SIZE', 'DAMPING', 'EARLY', 'WIDTH'],
  GATED: ['GATE TIME', 'DENSITY', 'DAMPING', 'WIDTH'], ECHO: ['TIME', 'FEEDBACK', 'TONE', 'WOW'], 'PING-PONG': ['TIME', 'FEEDBACK', 'TONE', 'SPREAD'],
  ENSEMBLE: ['RATE', 'DEPTH', 'WIDTH', 'TONE'], FLANGER: ['RATE', 'DEPTH', 'FEEDBACK', 'MANUAL'], PHASER: ['RATE', 'DEPTH', 'FEEDBACK', 'STAGES'],
  CRUSHER: ['BITS', 'RATE', 'DRIVE', 'TONE'], DRIVE: ['GAIN', 'TONE', 'BITE', 'LEVEL'],
};
M.ECHO_SYNC = ['1/16', '1/8', '1/8 DOT', '1/4', '1/4 DOT', '1/2']; // echo times when synced
const ECHO_BEATS = [0.25, 0.5, 0.75, 1, 1.5, 2];
M.SCALES = {
  MAJOR: [0, 2, 4, 5, 7, 9, 11], MINOR: [0, 2, 3, 5, 7, 8, 10], DORIAN: [0, 2, 3, 5, 7, 9, 10], PHRYGIAN: [0, 1, 3, 5, 7, 8, 10],
  LYDIAN: [0, 2, 4, 6, 7, 9, 11], MIXOLYDIAN: [0, 2, 4, 5, 7, 9, 10], 'HARMONIC MIN': [0, 2, 3, 5, 7, 8, 11], 'PENTA MAJOR': [0, 2, 4, 7, 9],
  'PENTA MINOR': [0, 3, 5, 7, 10], BLUES: [0, 3, 5, 6, 7, 10], HIJAZ: [0, 1, 4, 5, 7, 8, 10], PELOG: [0, 1, 3, 7, 8], CHROMATIC: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};
M.SCALE_NAMES = Object.keys(M.SCALES);
M.NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
M.noteName = n => M.NOTE_NAMES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
M.inScale = (note, st) => M.SCALES[st.scale].includes(((note - st.key) % 12 + 12) % 12);
M.snapToScale = (note, st) => { for (let d = 0; d < 12; ++d) { if (M.inScale(note - d, st)) return note - d; if (M.inScale(note + d, st)) return note + d; } return note; };
M.CHORDS = ['NOTE', 'TRIAD', 'SEVENTH', 'SUS', 'OPEN', 'OCTAVE', 'POWER'];
M.chordOf = (root, st, kind) => { // stacked within the scale
  if (kind === 'NOTE') return [root];
  if (kind === 'OCTAVE') return [root, root + 12];
  if (kind === 'POWER') return [root, root + 7];
  const sc = M.SCALES[st.scale]; if (sc.length < 7) return [root, root + 7];
  const deg = sc.indexOf(((root - st.key) % 12 + 12) % 12); if (deg < 0) return [root];
  const pick = n => { const d = deg + n, o = Math.floor(d / 7); return root + (sc[d % 7] + o * 12 - sc[deg]); };
  return { TRIAD: [0, 2, 4], SEVENTH: [0, 2, 4, 6], SUS: [0, 3, 4], OPEN: [0, 4, 9] }[kind].map(pick);
};

// ======================================================================= patches
const env = (a, d, s, r) => ({ a, d, s, r }); // ms, ms, percent, ms
M.env = env;
// morph: from a frame, through stages (to a frame in time ms, or with sync in SYNCS beats), restarted per note
M.morph = o => Object.assign({ on: 0, from: 0, stages: [{ to: 2, time: 400, sync: 0 }, { to: 7, time: 2000, sync: 0 }], loop: 0 }, o);
// what a new operator of a type starts with, over the defaults (the screen applies them when the type changes)
M.OP_TYPE_DEFAULTS = { PD: { pos: 64 }, PLUCK: { pos: 90 }, DRUM: { pos: 64 } };
M.opTypeDefaults = type => Object.assign({}, M.OP_TYPE_DEFAULTS[type] || {});
M.op = o => Object.assign({ type: 'OFF', wave: 0, pos: 0, ratio: 3, fine: 0, fixed: 0, hz: 440, level: 100, fb: 0, unison: 1, detune: 12, pan: 0, pw: 50,
  bend: 0, sample: '', rrMode: 1, slice: -1, start: 0, rev: 0, keytrack: 1, vel: 50, vowel: 0, cons: 100, breath: 0, env: env(2, 400, 80, 300),
  table: 'SAW', morph: M.morph(), damp: 40, snap: 50, choir: 1, harmony: 0, voiceType: 1 }, o && o.type ? M.opTypeDefaults(o.type) : {}, o,
  o && o.morph ? { morph: M.morph(o.morph) } : {});
// version 1 operators: OSC waves 8..10 were the SAW, SQUARE and DRAWN tables; VOICE's unison was its singers
M.migrateOp = o => {
  if (o.type === 'OSC' && o.wave >= 8 && o.wave <= 10) { o.type = 'TABLE'; o.table = ['SAW', 'SQUARE', 'DRAWN'][o.wave - 8]; o.wave = 0; }
  if (o.type === 'VOICE' && o.choir == null) { o.choir = clamp(o.unison || 1, 1, 4); o.unison = 1; }
  return o;
};
// version 1 patches: 8 algorithms (LAYER was 7), 12 bits was clean
M.migratePatch = p => {
  if (p.algo === 7) p.algo = 11;
  if (p.bits == null || p.bits >= 12) p.bits = 16; else p.bits = clamp(p.bits, 8, 16);
  (p.ops || []).forEach(M.migrateOp);
  return p;
};
M.patch = o => {
  const p = Object.assign({ name: 'INIT', algo: 11, filter: 1, cut: 110, res: 10, drive: 0, grit: 0, keytrack: 30, fenv: 0,
    menv: env(5, 300, 0, 300), glide: 0, glideMode: 0, accent: 50, panMode: 0, width: 30, bits: 16, rate: 0, crush: 0, age: 0, level: 90, note: 60, choke: 0,
    speech: { rate: 100, size: 100, vib: 30, glide: 35 } }, o);
  p.ops = (o && o.ops || []).map(M.op); while (p.ops.length < 4) p.ops.push(M.op({}));
  p.lfo = (o && o.lfo || []).map(lfo); while (p.lfo.length < 2) p.lfo.push(lfo(p.lfo.length ? { shape: 7, rate: 30 } : {}));
  p.mod = (o && o.mod || []).map(route); while (p.mod.length < 6) p.mod.push(route());
  return p;
};
function lfo(o) { return Object.assign({ shape: 0, rate: 50, sync: 0, delay: 0, retrig: 1, uni: 0 }, o); }
function route(o) { return Object.assign({ src: 0, dst: 0, amt: 0 }, o); }
M.lfo = lfo; M.route = route;
M.DEFAULTS = { patch: M.patch({}), op: M.op({}), lfo: lfo(), track: { level: 80, pan: 0, sends: [0, 0, 0], groove: 0, human: 0, div: 1 } };

// ======================================================================= samples
M.samples = []; // { name, group, vel, rr, cat, data: Float32Array, rate, root, loop, slices, user }
// the WAV's data chunk as Float32 (16-bit or 8-bit PCM, mono)
function wavFloats(buf) {
  const dv = new DataView(buf); let o = 12, bits = 16, start = -1, len = 0;
  while (o + 8 <= buf.byteLength) {
    const id = String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3)), sz = dv.getUint32(o + 4, true);
    if (id === 'fmt ') bits = dv.getUint16(o + 22, true);
    if (id === 'data') { start = o + 8; len = Math.min(sz, buf.byteLength - start); break; }
    o += 8 + sz + (sz & 1);
  }
  if (start < 0) throw new Error('no data chunk');
  if (bits === 16) { const n = len >> 1, out = new Float32Array(n); for (let i = 0; i < n; ++i) out[i] = dv.getInt16(start + 2 * i, true) / 32768; return out; }
  const u = new Uint8Array(buf, start, len), out = new Float32Array(len); for (let i = 0; i < len; ++i) out[i] = (u[i] - 128) / 128; return out;
}
M.wavFloats = wavFloats;
// the library: samples.json (offset and len count samples; lo/hi and zone for multi-zone instruments) + samples.wav (16-bit)
M.loadLibrary = async (base = '') => {
  try {
    const meta = await fetch(base + 'samples.json').then(r => r.json());
    const pcm = wavFloats(await fetch(base + 'samples.wav').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }));
    M.samples = meta.filter(m => m.offset + m.len <= pcm.length).map(m => ({ ...m, data: pcm.subarray(m.offset, m.offset + m.len), slices: null }));
  } catch (e) { M.samples = []; }
  if (!M.samples.length) M.samples.push(synthSample('BLIP', 60, 0.3));
  await M.loadTables(base);
  M.libraryLoaded = true;
};
function synthSample(name, root, secs) {
  const r = 32000, d = new Float32Array(Math.floor(r * secs));
  for (let i = 0; i < d.length; ++i) d[i] = Math.sin(2 * Math.PI * 261.6 * i / r) * Math.exp(-i / r * 8);
  return { name, group: name, vel: 1, rr: 1, cat: 'USER', data: d, rate: r, root, loop: null, slices: null, user: true };
}
M.sampleIndex = name => Math.max(0, M.samples.findIndex(s => s.name === name));
// an operator's sample: version 2 names a library group (a string), version 1 an index
M.sampleOf = op => typeof op.sample === 'string' ? Math.max(0, M.samples.findIndex(s => s.group === op.sample || s.name === op.sample)) : (op.sample || 0);
M.SAMPLE_CATS = ['DRUM', 'PERC', 'KEYS', 'WIND', 'FOUND', 'USER'];
M.librarySorted = cat => M.samples.map((s, i) => [s, i]).filter(([s]) => s.cat === cat && (s.rr === 1 && s.vel === (M.samples.some(x => x.group === s.group && x.vel === 2) ? 2 : 1) || s.user)).map(([, i]) => i);
// slices: even, or at loud onsets
M.chop = (si, how) => {
  const s = M.samples[si]; if (!s) return [];
  const d = s.data, out = [0];
  if (how === 'AUTO') {
    const win = Math.floor(s.rate * 0.01); let prev = 0, last = 0;
    for (let i = 0; i + win < d.length; i += win) {
      let e = 0; for (let j = 0; j < win; ++j) e += d[i + j] * d[i + j]; e = Math.sqrt(e / win);
      if (e > 0.05 && e > prev * 2.2 && i - last > s.rate * 0.08 && i > 0) { out.push(i); last = i; }
      prev = e * 0.6 + prev * 0.4;
      if (out.length >= 16) break;
    }
  } else { const n = how === 16 ? 16 : 8; for (let k = 1; k < n; ++k) out.push(Math.floor(d.length * k / n)); }
  s.slices = out;
  return out;
};
M.sampleBytes = () => M.samples.filter(s => s.user).reduce((a, s) => a + s.data.length * 2, 0);

// ======================================================================= wavetables
M.tables = [];
(function () {
  for (let t = 0; t < 16; ++t) { // ROM: 8 saws then 8 squares, 2^k harmonics each
    const k = t & 7, odd = t >= 8, n = 1 << k, out = new Float32Array(256);
    let peak = 0;
    for (let i = 0; i < 256; ++i) { let s = 0; for (let h = 1, c = 0; c < n && h < 128; h += odd ? 2 : 1, ++c) s += Math.sin(2 * Math.PI * h * i / 256) / h; out[i] = s; peak = Math.max(peak, Math.abs(s)); }
    M.tables.push(out.map(v => v / peak));
  }
  for (let t = 0; t < 8; ++t) { // RAM: drawn tables, a morphing set to start
    const out = new Float32Array(256);
    for (let i = 0; i < 256; ++i) { const w = 2 * Math.PI * i / 256; out[i] = Math.sin(w + Math.sin(w * (1 + t * 0.5)) * t * 0.35) * (1 - t * 0.04) + (t > 4 ? 0.2 * Math.sign(Math.sin(w * t)) : 0); }
    let pk = 0; out.forEach(v => pk = Math.max(pk, Math.abs(v))); M.tables.push(out.map(v => v / pk));
  }
})();
const TABLE_BASE = [0, 8, 16], TABLE_COUNT = [8, 8, 8];
M.tableAt = (wave, pos, ix) => { const b = TABLE_BASE[wave - W_TABLE], n = TABLE_COUNT[wave - W_TABLE], p = clamp(pos, 0, 127) / 127 * (n - 1), t0 = Math.floor(p), fr = p - t0;
  const a = M.tables[b + t0][ix], c = M.tables[b + Math.min(n - 1, t0 + 1)][ix]; return a + (c - a) * fr; };
M.drawnTable = k => M.tables[16 + k];
// wavetable sets: { name, cat, frames: [Float32Array(256)] }. The ROM from tables.json + tables.wav, or the
// built-in SAW, SQUARE and DRAWN sets; a song's own (song.tables, base64 int8 frames) are found by name first.
M.TABLE_ROM = ['SAW', 'SQUARE', 'DRAWN'].map((name, k) => ({ name, cat: 'BASIC', frames: M.tables.slice(k * 8, k * 8 + 8) }));
M.loadTables = async (base = '') => {
  try {
    const meta = await fetch(base + 'tables.json').then(r => { if (!r.ok) throw 0; return r.json(); });
    const pcm = wavFloats(await fetch(base + 'tables.wav').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }));
    const rom = meta.filter(m => (m.offset + m.frames) * 256 <= pcm.length).map(m => ({ name: m.name, cat: m.cat || 'ROM',
      frames: Array.from({ length: Math.min(8, m.frames) }, (_, f) => pcm.slice((m.offset + f) * 256, (m.offset + f + 1) * 256)) }));
    if (rom.length) { M.TABLE_ROM.forEach(b => { if (!rom.some(r => r.name === b.name)) rom.push(b); }); M.TABLE_ROM = rom; }
  } catch (e) { /* no ROM file: the built-in sets */ }
};
M.encodeFrame = f => btoa(String.fromCharCode(...Array.from(f, v => (Math.round(clamp(v, -1, 1) * 127) + 256) & 255)));
M.decodeFrame = b => { const s = atob(b), out = new Float32Array(256); for (let i = 0; i < 256 && i < s.length; ++i) { const c = s.charCodeAt(i); out[i] = (c > 127 ? c - 256 : c) / 127; } return out; };
M.tableSet = (name, song = M.song) => {
  const own = song && (song.tables || []).find(t => t.name === name);
  if (own) return { name: own.name, cat: 'USER', frames: own.frames.map(M.decodeFrame) };
  return M.TABLE_ROM.find(t => t.name === name) || M.TABLE_ROM[0];
};
M.tableNames = (song = M.song) => [...((song && song.tables) || []).map(t => t.name), ...M.TABLE_ROM.map(t => t.name)];

// ======================================================================= speech
const PH = {};
const ph = (k, f1, f2, f3, av, an, fn, dur, kind) => PH[k] = { k, f1, f2, f3, av, an, fn, dur, kind };
ph('IY', 270, 2290, 3010, 1, 0, 0, 150, 'V'); ph('IH', 390, 1990, 2550, 1, 0, 0, 110, 'V'); ph('EH', 530, 1840, 2480, 1, 0, 0, 120, 'V');
ph('AE', 660, 1720, 2410, 1, 0, 0, 150, 'V'); ph('AA', 730, 1090, 2440, 1, 0, 0, 150, 'V'); ph('AO', 570, 840, 2410, 1, 0, 0, 150, 'V');
ph('UH', 440, 1020, 2240, 1, 0, 0, 110, 'V'); ph('UW', 300, 870, 2240, 1, 0, 0, 150, 'V'); ph('AH', 640, 1190, 2390, 1, 0, 0, 110, 'V');
ph('ER', 490, 1350, 1690, 1, 0, 0, 150, 'V'); ph('AX', 500, 1500, 2500, 1, 0, 0, 70, 'V'); ph('OW', 500, 900, 2300, 1, 0, 0, 130, 'V');
ph('W', 300, 610, 2200, 0.7, 0, 0, 70, 'S'); ph('Y', 280, 2250, 3000, 0.7, 0, 0, 70, 'S'); ph('R', 310, 1060, 1380, 0.7, 0, 0, 70, 'S'); ph('L', 360, 1050, 2800, 0.7, 0, 0, 70, 'S');
ph('M', 480, 1270, 2130, 0.45, 0, 0, 80, 'N'); ph('N', 480, 1340, 2470, 0.45, 0, 0, 80, 'N'); ph('NG', 480, 2000, 2900, 0.45, 0, 0, 80, 'N');
ph('F', null, null, null, 0, 0.25, 7000, 100, 'F'); ph('TH', null, null, null, 0, 0.2, 6000, 100, 'F'); ph('S', null, null, null, 0, 0.6, 6000, 110, 'F');
ph('SH', null, null, null, 0, 0.6, 2800, 110, 'F'); ph('H', null, null, null, 0, 0.35, -1, 70, 'F');
ph('V', null, null, null, 0.4, 0.2, 7000, 80, 'F'); ph('DH', null, null, null, 0.4, 0.15, 6000, 60, 'F'); ph('Z', null, null, null, 0.4, 0.45, 6000, 90, 'F'); ph('ZH', null, null, null, 0.4, 0.45, 2800, 90, 'F');
ph('_', null, null, null, 0, 0, 0, 90, 'P');
M.PH = PH;
M.VOWEL_CHART = ['IY', 'IH', 'EH', 'AE', 'AA', 'AO', 'UH', 'UW', 'AH', 'ER'];
const VOWEL_ARC = ['IY', 'EH', 'AA', 'AO', 'UW'];
const STOPS = { P: [900, 0], B: [900, 1], T: [4500, 0], D: [4500, 1], K: [2000, 0], G: [2000, 1] };
function expand(code) {
  if (STOPS[code]) { const [fn, voiced] = STOPS[code]; return [{ ...PH._, k: code, dur: 45 }, { k: code, f1: null, f2: null, f3: null, av: 0, an: 0.55, fn, dur: 14, kind: 'B' }, voiced ? { k: code, f1: null, f2: null, f3: null, av: 0.5, an: 0, fn: 0, dur: 20, kind: 'B' } : { k: code, f1: null, f2: null, f3: null, av: 0, an: 0.3, fn: -1, dur: 35, kind: 'B' }]; }
  if (code === 'CH') return [...expand('T').slice(0, 2), { ...PH.SH, k: 'CH', dur: 70 }];
  if (code === 'J') return [...expand('D').slice(0, 2), { ...PH.ZH, k: 'J', dur: 60 }];
  const di = { AY: ['AA', 'IY'], EY: ['EH', 'IY'], AW: ['AA', 'UW'], OY: ['AO', 'IY'], OH: ['OW', 'UW'] }[code];
  if (di) return [{ ...PH[di[0]], k: code }, { ...PH[di[1]], k: code, kind: 'G', dur: 85 }];
  return PH[code] ? [{ ...PH[code] }] : [];
}
const DICT = { the: 'DH AX', a: 'AX', i: 'AY', you: 'Y UW', to: 'T UW', do: 'D UW', of: 'AX V', is: 'IH Z', was: 'W AA Z', one: 'W AH N', two: 'T UW',
  hello: 'H EH L OH', world: 'W ER L D', love: 'L AH V', my: 'M AY', computer: 'K AX M P Y UW T ER', sound: 'S AW N D', music: 'M Y UW Z IH K',
  multi: 'M AH L T IY', eighty: 'EY T IY', six: 'S IH K S', we: 'W IY', are: 'AA R', what: 'W AH T', your: 'Y AO R', heart: 'H AA R T', machine: 'M AX SH IY N',
  says: 'S EH Z', said: 'S EH D', nineteen: 'N AY N T IY N', water: 'W AO T ER', there: 'DH EH R', their: 'DH EH R', here: 'H IY R', come: 'K AH M',
  some: 'S AH M', voice: 'V OY S', night: 'N AY T', light: 'L AY T', eye: 'AY', eyes: 'AY Z', fire: 'F AY ER', rain: 'R EY N', and: 'AE N D', be: 'B IY',
  me: 'M IY', he: 'H IY', she: 'SH IY', no: 'N OH', go: 'G OH', so: 'S OH', oh: 'OH', ah: 'AA', ooh: 'UW', la: 'L AA', dream: 'D R IY M', home: 'H OH M',
  shadow: 'SH AE D OH', drum: 'D R AH M', drums: 'D R AH M Z', rhythm: 'R IH DH AX M', from: 'F R AH M', river: 'R IH V ER', listen: 'L IH S AX N' };
function letters(w) {
  const out = []; let i = 0;
  const at = s => w.startsWith(s, i), vowel = c => 'aeiou'.includes(c);
  const rules = [['tion', 'SH AX N'], ['igh', 'AY'], ['ch', 'CH'], ['sh', 'SH'], ['th', 'TH'], ['ph', 'F'], ['ng', 'NG'], ['ck', 'K'], ['qu', 'K W'], ['wh', 'W'],
    ['ee', 'IY'], ['ea', 'IY'], ['oo', 'UW'], ['ou', 'AW'], ['ow', 'OH'], ['oi', 'OY'], ['oy', 'OY'], ['ai', 'EY'], ['ay', 'EY'], ['er', 'ER'], ['ir', 'ER'], ['ur', 'ER'], ['ar', 'AA R'], ['or', 'AO R']];
  while (i < w.length) {
    const c = w[i], n = w[i + 1] || '', magic = vowel(c) && n && !vowel(n) && w[i + 2] === 'e' && i + 3 === w.length;
    const r = rules.find(([s]) => at(s));
    if (r) { out.push(...r[1].split(' ')); i += r[0].length; continue; }
    if (magic) { out.push({ a: 'EY', e: 'IY', i: 'AY', o: 'OH', u: 'UW' }[c], ...letters(n)); i += 3; continue; }
    if (c === 'e' && i === w.length - 1 && i > 1) { ++i; continue; }
    if (c === 'y') { out.push(i === 0 ? 'Y' : (w.length <= 3 ? 'AY' : 'IY')); ++i; continue; }
    if (c === 'c') { out.push('eiy'.includes(n) ? 'S' : 'K'); ++i; continue; }
    if (c === 'x') { out.push('K', 'S'); ++i; continue; }
    const m = { a: 'AE', e: 'EH', i: 'IH', o: 'AA', u: 'AH', b: 'B', d: 'D', f: 'F', g: 'G', h: 'H', j: 'J', k: 'K', l: 'L', m: 'M', n: 'N', p: 'P', q: 'K', r: 'R', s: 'S', t: 'T', v: 'V', w: 'W', z: 'Z' }[c];
    if (m && !(out.length && out[out.length - 1] === m && !vowel(c))) out.push(m);
    ++i;
  }
  return out;
}
M.wordPhonemes = word => { const w = word.toLowerCase().replace(/[^a-z']/g, ''); if (!w) return []; return DICT[w] ? DICT[w].split(' ') : letters(w); };
M.wordSegments = word => M.wordPhonemes(word).flatMap(expand);
M.lyricWords = s => (s || '').trim().split(/\s+/).filter(Boolean);

// ======================================================================= song
const note = ([s, n, l, v, p, c, r, o]) => ({ s, n, l: l || 1, v: v || 100, p: p == null ? 100 : p, c: c || 0, r: r || 1, o: o || 0 });
M.pattern = (name, len, notes, lane) => ({ name, len, notes: notes.map(note), lane: lane || { dst: 0, vals: Array(len).fill(-1) } });
M.newPattern = (name, len = 16) => M.pattern(name, len, []);
M.COLORS = ['RED', 'ORANGE', 'YELLOW', 'GREEN', 'TEAL', 'SKY', 'PURPLE', 'PINK'];
M.newTrack = (i, o) => Object.assign({ name: 'TRACK ' + (i + 1), color: M.COLORS[i], mode: 0, patch: M.patch({}), kit: null, lyric: '', word: 0, level: 80, pan: 0,
  sends: [0, 0, 0], mute: 0, solo: 0, patterns: [M.newPattern('A')], cur: 0, div: 1, groove: 0, human: 0, snap: 1, midiCh: i + 1 }, o);

function demo() {
  const smp = (name, o) => M.op(Object.assign({ type: 'SAMPLE', sample: name, keytrack: 0, rrMode: 1, env: env(0, 3000, 100, 150) }, o));
  const osc = (o) => M.op(Object.assign({ type: 'OSC' }, o));
  const drumKit = [
    M.patch({ name: 'KICK', note: 36, ops: [smp('KICK'), osc({ wave: 0, fixed: 1, hz: 48, keytrack: 0, level: 75, env: env(0, 220, 0, 90) })], mod: [route({ src: 1, dst: 1, amt: 35 })], menv: env(0, 50, 0, 50), filter: 0 }),
    M.patch({ name: 'SNARE', note: 38, ops: [smp('SNARE'), osc({ wave: 6, fixed: 1, hz: 3000, keytrack: 0, level: 30, env: env(0, 160, 0, 120) })], filter: 0 }),
    M.patch({ name: 'HAT', note: 42, choke: 1, ops: [smp('HAT CLOSED', { level: 85 })], filter: 0 }),
    M.patch({ name: 'OPEN HAT', note: 46, choke: 1, ops: [smp('HAT OPEN', { level: 75 })], filter: 0 }),
    M.patch({ name: 'CLAP', note: 39, ops: [smp('CLAP', { rrMode: 3 })], filter: 0 }),
    M.patch({ name: 'FRAME', note: 41, ops: [smp('FRAME DRUM')], filter: 0 }),
    M.patch({ name: 'METAL', algo: 2, note: 60, ops: [osc({ wave: 3, fixed: 1, hz: 540, keytrack: 0, level: 80, env: env(0, 300, 0, 200) }), osc({ wave: 3, fixed: 1, hz: 800, keytrack: 0, level: 60, env: env(0, 260, 0, 200) })], filter: 3, cut: 92, res: 40 }),
    M.patch({ name: 'GONG', note: 43, ops: [smp('GONG', { level: 70, rrMode: 3 })], filter: 1, cut: 90, res: 20 }),
  ];
  const percKit = ['CONGA', 'BONGO', 'SHAKER', 'AGOGO', 'LOG DRUM', 'CLAVES', 'TAMBOURINE', 'GUIRO'].map((n, i) =>
    M.patch({ name: n, note: 60, ops: [smp(n, { rrMode: n === 'CONGA' ? 1 : 3, pan: [-40, 30, 50, -20, 10, -55, 45, -30][i] })], filter: 0, level: 85 }));
  const T = [
    M.newTrack(0, { name: 'DRUMS', mode: 3, kit: drumKit, level: 100, sends: [12, 0, 0], groove: 0 }),
    M.newTrack(1, { name: 'BASS', mode: 1, patch: M.patch({ name: 'FM BASS', algo: 2, glide: 40, glideMode: 1, ops: [
      osc({ wave: 0, ratio: 3, level: 62, env: env(0, 260, 20, 120) }), osc({ wave: 0, ratio: 3, level: 95, env: env(1, 600, 70, 90) }),
      osc({ wave: 2, ratio: 1, level: 40, unison: 2, detune: 10, env: env(1, 500, 60, 90) })],
      filter: 2, cut: 64, res: 30, drive: 40, fenv: 30, menv: env(0, 220, 0, 150) }), level: 92 }),
    M.newTrack(2, { name: 'KEYS', mode: 0, patch: M.patch({ name: 'EP 86', algo: 2, ops: [
      osc({ wave: 0, ratio: 13, level: 30, env: env(0, 500, 0, 300), vel: 90 }), osc({ wave: 0, ratio: 3, level: 90, pan: -25, env: env(1, 1800, 30, 500) }),
      osc({ wave: 0, ratio: 3, level: 45, env: env(0, 900, 0, 400), vel: 80 }), osc({ wave: 0, ratio: 3, fine: 6, level: 85, pan: 25, env: env(1, 1800, 30, 500) })],
      filter: 1, cut: 105, res: 8, lfo: [lfo({ shape: 0, rate: 55 }), lfo({ shape: 7, rate: 20 })], mod: [route({ src: 2, dst: 11, amt: 25 })], width: 50 }), level: 78, pan: -10, sends: [35, 0, 20] }),
    M.newTrack(3, { name: 'PAD', mode: 0, patch: M.patch({ name: 'GLASS PAD', algo: 7, ops: [
      M.op({ type: 'TABLE', table: 'SAW', pos: 30, unison: 4, detune: 18, level: 70, env: env(900, 2000, 85, 1800) }),
      smp('WINE GLASS', { keytrack: 1, rrMode: 0, level: 45, env: env(1200, 2000, 90, 2000) }),
      osc({ wave: 2, ratio: 1, unison: 3, detune: 25, level: 35, env: env(1500, 2000, 80, 2000) })],
      filter: 1, cut: 80, res: 20, lfo: [lfo({ shape: 1, rate: 22 }), lfo({ shape: 7, rate: 15 })], mod: [route({ src: 1, dst: 5, amt: 45 }), route({ src: 2, dst: 5, amt: 30 }), route({ src: 3, dst: 2, amt: 15 })],
      menv: env(1500, 4000, 30, 2000), width: 90 }), level: 70, sends: [55, 0, 30] }),
    M.newTrack(4, { name: 'PERC', mode: 3, kit: percKit, level: 80, sends: [25, 15, 0], human: 25, groove: -10 }),
    M.newTrack(5, { name: 'LEAD', mode: 1, patch: M.patch({ name: 'BEND LEAD', algo: 5, glide: 60, ops: [
      osc({ wave: 0, ratio: 9, level: 45, env: env(0, 700, 30, 300) }), osc({ wave: 2, ratio: 3, level: 85, unison: 2, detune: 8, bend: 30, env: env(5, 900, 75, 300) }),
      osc({ wave: 3, ratio: 5, pw: 30, level: 40, env: env(5, 900, 70, 300) })],
      filter: 2, cut: 88, res: 35, drive: 30, lfo: [lfo({ shape: 0, rate: 62, delay: 400 }), lfo()], mod: [route({ src: 2, dst: 1, amt: 8 }), route({ src: 1, dst: 2, amt: 30 })], menv: env(0, 500, 20, 300) }), level: 70, pan: 15, sends: [20, 35, 0] }),
    M.newTrack(6, { name: 'SINGER', mode: 0, patch: M.patch({ name: 'CHOIR BOT', ops: [M.op({ type: 'VOICE', choir: 3, detune: 14, env: env(20, 500, 90, 250) })], filter: 0, width: 70 }),
      lyric: 'listen to the rhythm of the river in the night', level: 82, sends: [45, 0, 25] }),
    M.newTrack(7, { name: 'TEXTURE', mode: 0, patch: M.patch({ name: 'KALIMBA ECHO', ops: [smp('KALIMBA', { keytrack: 1, rrMode: 0, env: env(0, 3000, 100, 600) }), M.op({ type: 'TABLE', table: 'SAW', pos: 10, level: 30, env: env(0, 800, 0, 400) })], filter: 0, panMode: 1, width: 60 }),
      level: 70, sends: [20, 50, 0] }),
  ];
  const D = 50; // D3, in D dorian
  const P = M.pattern;
  T[0].patterns = [P('BEAT', 16, [[0, 0], [6, 0, 1, 80, 70], [8, 0], [4, 1], [12, 1], [12, 4, 1, 70], ...[0, 2, 4, 6, 8, 10, 12].map(s => [s, 2, 1, s % 4 ? 70 : 100]), [14, 3, 2, 85], [15, 2, 1, 60, 100, 0, 2], [11, 5, 1, 70, 50], [7, 6, 1, 80, 100, 2]]),
    P('FILL', 16, [[0, 0], [4, 1], [8, 0], [10, 5], [11, 5, 1, 80], [12, 1, 1, 90, 100, 0, 3], [13, 1, 1, 70], [14, 1, 1, 85, 100, 0, 2], [15, 1], [0, 7, 4, 90]]),
    P('SPARSE', 16, [[0, 0], [10, 0, 1, 80], [8, 1, 1, 70], [0, 7, 16, 70], ...[2, 6, 10, 14].map(s => [s, 2, 1, 60])])];
  T[4].patterns = [P('GROOVE', 32, [[0, 0], [3, 0, 1, 70], [6, 1], [10, 0], [12, 1, 1, 80], [16, 0], [19, 1], [22, 0, 1, 70], [26, 1], [28, 0], [30, 1, 1, 60],
    ...Array.from({ length: 16 }, (_, k) => [k * 2, 2, 1, k % 2 ? 55 : 85, 90]), [4, 3], [14, 3, 1, 70], [20, 3], [8, 4], [24, 4, 1, 80], [12, 5, 1, 90, 70], [28, 7, 2, 70, 50]]),
    P('SEVEN', 7, [[0, 0], [2, 1, 1, 80], [3, 0, 1, 60], [5, 1], [6, 5, 1, 70]])];
  T[1].patterns = [P('RIFF', 32, [[0, D - 12, 3], [3, D - 12, 1, 80], [4, D, 2], [7, D - 2, 1], [8, D - 12, 4], [12, D - 5, 2], [14, D - 2, 2], [16, D - 12, 3], [19, D - 12, 1, 70], [20, D + 3, 2], [22, D, 2], [24, D - 7, 4], [28, D - 9, 2], [30, D - 7, 2]],
    { dst: 1, vals: Array.from({ length: 32 }, (_, k) => 40 + Math.round(40 * Math.sin(k / 32 * Math.PI))) })];
  const ch = (s, notes, l, v) => notes.map(n => [s, n, l, v || 85]);
  T[2].patterns = [P('CHORDS', 64, [...ch(0, [62, 65, 69, 72], 14), ...ch(16, [58, 62, 65, 69], 14), ...ch(32, [60, 64, 67, 71], 14), ...ch(48, [57, 60, 64, 67], 12), ...ch(60, [57, 61, 64, 67], 4, 70)])];
  T[3].patterns = [P('SWELL', 64, [[0, 50, 32, 80], [0, 57, 32, 70], [0, 62, 32, 70], [32, 48, 32, 80], [32, 55, 32, 70], [32, 64, 32, 70]])];
  T[5].patterns = [P('HOOK', 32, [[0, 74, 3], [3, 72, 1], [4, 69, 4], [10, 67, 2], [12, 69, 4], [16, 74, 2], [18, 76, 2], [20, 77, 6], [28, 76, 2], [30, 74, 2]])];
  T[6].patterns = [P('SING', 64, [[0, 62, 3], [4, 62, 2], [6, 65, 2], [8, 69, 6], [16, 67, 3], [20, 65, 3], [24, 64, 6], [32, 62, 3], [36, 60, 2], [38, 62, 6], [48, 57, 3], [52, 60, 8]])];
  T[7].patterns = [P('DRIP', 32, [[0, 74, 2, 80], [3, 81, 2, 60, 70], [6, 77, 2, 70], [11, 72, 2, 60, 60], [16, 69, 2, 80], [21, 76, 2, 60], [26, 74, 4, 70, 80]])];
  const clips = [];
  const put = (t, bar, n, len, p = 0) => { for (let b = bar; b < bar + n; b += len) clips.push({ t, bar: b, p, len }); };
  put(4, 0, 16, 2); put(7, 0, 4, 2); put(0, 2, 6, 1); put(0, 8, 7, 1); put(0, 15, 1, 1, 1); put(1, 4, 12, 2); put(3, 4, 12, 4); put(2, 8, 8, 4); put(6, 8, 8, 4); put(5, 12, 4, 2);
  const scenes = [{ name: 'INTRO', pats: [2, 0, 0, 0, 0, 0, 0, 0], on: [1, 0, 0, 1, 1, 0, 0, 1] }, { name: 'GROOVE', pats: [0, 0, 0, 0, 0, 0, 0, 0], on: [1, 1, 0, 1, 1, 0, 0, 1] },
    { name: 'SONG', pats: [0, 0, 0, 0, 0, 0, 0, 0], on: [1, 1, 1, 1, 1, 0, 1, 0] }, { name: 'PEAK', pats: [0, 0, 0, 0, 1, 0, 0, 0], on: [1, 1, 1, 1, 1, 1, 1, 1] }];
  return { v: 2, name: 'RIVER', bpm: 104, swing: 56, swingDiv: 16, key: 2, scale: 'DORIAN', tracks: T, clips, loop: [0, 16], scenes, fx: [
    { type: 'HALL', p: [70, 25, 50, 80], ret: 80, sync: 0 }, { type: 'PING-PONG', p: [45, 45, 50, 70], ret: 70, sync: 1, div: 2 }, { type: 'ENSEMBLE', p: [30, 50, 80, 60], ret: 60, sync: 0 }], master: 85 };
}
M.newSong = () => { M.song = demo(); return M.song; };
M.songJSON = () => JSON.stringify(M.song);
M.loadSong = json => {
  M.song = JSON.parse(json);
  const v1 = !M.song.v;
  M.song.tracks.forEach(t => {
    if (v1) { // version 1: migrate the patches; LEGATO tracks are MONO with LEGATO glide
      if (t.patch) M.migratePatch(t.patch);
      if (t.kit) t.kit.forEach(M.migratePatch);
      if (t.mode === 2) { t.mode = 1; if (t.patch) t.patch.glideMode = 1; }
    }
    if (t.patch) t.patch = M.patch(t.patch); if (t.kit) t.kit = t.kit.map(M.patch);
  });
  if (v1) M.song.v = 2;
  if (!M.song.tables) M.song.tables = [];
};

// ======================================================================= LFO shapes (pure; the engine uses them too)
function lfoValue(L, rateAdd, v, k, dt, bpm) {
  const hz = L.sync ? bpm / 60 / SYNC_BEATS[L.sync] : 0.02 * 2 ** (clamp(L.rate + rateAdd, 0, 127) / 127 * 12);
  const prev = v.lfoPh[k]; const p = v.lfoPh[k] = (v.lfoPh[k] + hz * dt) % 1;
  if (p < prev) { v.lfoHold[k + 2] = v.lfoHold[k]; v.lfoHold[k] = Math.random() * 2 - 1; }
  let y;
  switch (L.shape) {
    case 0: y = Math.sin(2 * Math.PI * p); break;
    case 1: y = p < 0.5 ? 4 * p - 1 : 3 - 4 * p; break;
    case 2: y = 2 * p - 1; break;
    case 3: y = 1 - 2 * p; break;
    case 4: y = p < 0.5 ? 1 : -1; break;
    case 5: y = p < 0.2 ? 1 : -1; break;
    case 6: y = v.lfoHold[k]; break;
    case 7: { const a = v.lfoHold[k + 2], b = v.lfoHold[k], s = p * p * (3 - 2 * p); y = a + (b - a) * s; break; }
    case 8: y = [-1, 0.33, -0.33, 1, 0, -0.66, 0.66, -0.2][Math.floor(p * 8)]; break;
    case 9: y = Math.abs(Math.sin(Math.PI * p)) * 2 - 1; break;
    case 10: y = (Math.exp(p * 4) - 1) / (Math.exp(4) - 1) * 2 - 1; break;
    case 11: y = M.tables[16][Math.floor(p * 256)]; break;
  }
  if (L.uni) y = (y + 1) / 2;
  return y * (L.delay ? clamp(v.lfoT * 1000 / L.delay, 0, 1) : 1);
}
M.lfoShapeAt = (shape, p) => { const v = { lfoPh: [0], lfoHold: [0.6, 0, -0.4, 0], lfoT: 1 }; v.lfoPh[0] = p - 1e-9; return lfoValue({ shape, rate: 0, sync: 0, delay: 0, uni: 0 }, 0, v, 0, 1e-9, 120); };
const vowelArc = x => { // -1 (IY) .. +1 (UW) along the vowel arc
  const p = (clamp(x, -1, 1) + 1) / 2 * (VOWEL_ARC.length - 1), i = Math.floor(p), f = p - i, a = PH[VOWEL_ARC[i]], b = PH[VOWEL_ARC[Math.min(i + 1, VOWEL_ARC.length - 1)]];
  return [a.f1 + (b.f1 - a.f1) * f, a.f2 + (b.f2 - a.f2) * f, a.f3 + (b.f3 - a.f3) * f];
};
// internals the sound engine shares
M._internal = { W_NOISE, W_METAL, W_TABLE, SYNC_BEATS, DIV_STEPS, ECHO_BEATS, PH, synthSample, lfoValue, vowelArc, lfo, route };
})();
