// STELLATE 88 page: DRIVER (spec sections 24 and 38). The OS's music driver, the way a STELLATE 84 player ran its instruments:
// four tick tables side by side (ARP, WAVE, PULSE, FILTER), each drawn as what it does over the ticks (the ARP a
// staircase of notes, the WAVE a strip of the waves it sets, the PULSE the pulse narrowing and widening, the FILTER
// the cutoff's curve; a LOOP an arrow back, an END a bar) over its rows, tracker style, which stay the precise editor.
// Each table says what it drives: the note (every operator), the operators WAVE and PULSE set (A to D, a link to their
// cards on SOUND, which mark them DRIVEN), the filter. AUDITION holds a note with the tables running; STARTS sets them
// from a program. Below: the rate, vibrato, portamento, hard restart, chord folding, the 4-bit digi mode, and the chip
// tricks of each operator. The row each table plays and the tick are lit on both while a note sounds (the status).
// No tab: SOUND opens it (its parent).
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops;
const clamp = Host.clamp, rnd = (r, n) => Math.floor(r() * n);
V.add({ key: 'driver', name: 'DRIVER', icon: 'driver', parent: 'sound', tip: 'The music driver: arps, waves, pulse and filter, a tick at a time', draw });

// ======================================================================= the driver's shape (the song's patch.drv)
const TABS = ['arp', 'wave', 'pulse', 'filter'], TNAME = ['ARP', 'WAVE', 'PULSE', 'FILTER'];
const TTIP = ['Notes over the played one, a row a tick: fast arps fake chords', 'The wave each tick: a noise hit, then a tone, the STELLATE 84 drum',
  'The pulse width each tick: set it, or sweep it up and down', 'The cutoff each tick: set it or sweep it, and the resonance'];
const TCOL = ['plus', 'opOSC', 'link', 'warn']; // each table's colour in its picture
const RATES = ['50 HZ', '60 HZ', '2X', '4X', 'SYNC'];
const OPN = ['A', 'B', 'C', 'D'];
const MAXROWS = 32;
D.DRV_RATES = RATES;
const table = () => ({ ops: 1, rows: [] });
D.newDriver = () => ({ rate: 0, sync: 6, speed: 100, vib: { depth: 0, speed: 8, delay: 0 }, porta: 0, hr: 0, chord: 0, digi: 0, arp: table(), wave: table(), pulse: table(), filter: table() });
const row = (t, v, o) => Object.assign({ t, c: 0, m: 0, v, f: 0, r: -1 }, o || {});
const loop = to => ({ t: 1, c: 1, m: 0, v: to, f: 0, r: -1 });
const end = () => ({ t: 1, c: 2, m: 0, v: 0, f: 0, r: -1 });
// what a table can drive: WAVE the wave of an OSC or a PD (its shapes), PULSE the width of an OSC's pulse waves
const DRIVES = { 1: ['OSC', 'PD'], 2: ['OSC'] };
const drivable = (pt, tab, k) => !!DRIVES[tab] && DRIVES[tab].includes(((pt.ops || [])[k] || {}).type);
const allMask = (pt, tab) => [0, 1, 2, 3].reduce((m, k) => m | (drivable(pt, tab, k) ? 1 << k : 0), 0);
// STARTS: a whole driver each (the factory patches carry fuller ones). WAVE and PULSE start on every operator they can drive
const arpOf = (...n) => ({ ops: 1, rows: n.map(x => row(1, x)).concat([loop(0)]) });
D.DRV_PRESETS = [
  { name: 'CHORD ARP', tip: 'A major chord on one voice: 0 4 7 round at 50 Hz', drv: { arp: arpOf(0, 4, 7) } },
  { name: 'MINOR ARP', tip: 'A minor chord on one voice: 0 3 7 round at 50 Hz', drv: { arp: arpOf(0, 3, 7) } },
  { name: 'OCTAVE BOUNCE', tip: 'Up an octave and down again, two ticks each', drv: { arp: { ops: 1, rows: [row(2, 0), row(2, 12), row(2, 24), row(2, 12), loop(0)] } } },
  { name: 'S84 DRUM', tip: 'A noise hit high up, then a tone that falls', drv: { wave: { ops: 1, rows: [row(2, 6), row(1, 3), row(1, 1)] }, arp: { ops: 1, rows: [row(2, 100, { m: 1 }), row(1, 0), row(1, -3), row(1, -6), row(1, -9), row(1, -12)] } } },
  { name: 'S84 KICK', tip: 'A pulse that drops two octaves in a few ticks', drv: { wave: { ops: 1, rows: [row(1, 3), row(1, 1)] }, arp: { ops: 1, rows: [row(1, 12), row(1, 0), row(1, -8), row(1, -16), row(1, -24)] } } },
  { name: 'PWM SWEEP', tip: 'A pulse whose width goes up and down, round and round', drv: { wave: { ops: 1, rows: [row(1, 3), end()] }, pulse: { ops: 1, rows: [row(1, 512), row(48, 32, { m: 1 }), row(48, -32, { m: 1 }), loop(1)] } } },
  { name: 'FILTER PLUCK', tip: 'The cutoff opens wide, then shuts in a few ticks', drv: { filter: { ops: 1, rows: [row(1, 112, { r: 50 }), row(14, -6, { m: 1 }), end()] } } },
  { name: 'FILTER SWEEP', tip: 'The cutoff opens from low, then closes slowly', drv: { filter: { ops: 1, rows: [row(1, 24, { r: 70 }), row(30, 3, { m: 1 }), row(60, -1, { m: 1 }), end()] } } },
  { name: 'VIBRATO', tip: 'Vibrato after a moment, the lead way', drv: { vib: { depth: 35, speed: 8, delay: 20 } } },
];
const PP = c => c.drum ? ['tracks', c.t, 'kit', Math.min(U.pad, (c.tr.kit || []).length - 1)] : ['tracks', c.t, 'patch'];
const patchOf = c => O.get(c.s, PP(c)) || { ops: [] };
const drvOf = c => patchOf(c).drv || null;
const hasDrv = c => !!drvOf(c);
const rowsOf = (c, k) => { const d = drvOf(c); return d && d[TABS[k]] && Array.isArray(d[TABS[k]].rows) ? d[TABS[k]].rows : []; };
const DP = (c, ...rest) => PP(c).concat('drv', ...rest);
const needDrv = () => ['drv.add', {}];
const selOf = (c, k) => clamp(U.drv.row[k] | 0, 0, Math.max(0, rowsOf(c, k).length - 1));
const maskOf = (c, tab) => { const d = drvOf(c); return d && d[TABS[tab]] ? d[TABS[tab]].ops | 0 : 1; };
// the waves a WAVE row can name: those of the first operator it drives (an OSC's, or a PD's shapes)
const waveKind = c => { const mask = maskOf(c, 1), ops = patchOf(c).ops || []; let q = 0; while (q < 3 && !((mask >> q) & 1)) ++q; return (ops[q] || {}).type === 'PD' ? 'PD' : 'OSC'; };
const waveNames = c => ['KEEP'].concat(waveKind(c) === 'PD' ? D.PD_SHAPES : D.WAVES);
const waveVals = c => [-1].concat(waveKind(c) === 'PD' ? D.PD_SHAPES.map((_, i) => i) : D.WAVE_VALS);
const SHORTW = { 'TRI&SAW': 'T&S', 'PULSE&SAW': 'P&S', 'PULSE&TRI': 'P&T', 'PULSE&TRI&SAW': 'P&T&S', TRIANGLE: 'TRI', 'DOUBLE SINE': 'DBL SIN', 'SAW-PULSE': 'SAW PUL' };
const FLAGS = /** @type {any[]} */ ([['S', 1, 'Sync: restart it with the operator before'], ['R', 2, 'Ring: its sign follows the operator before'], ['T', 4, 'Test: held at zero, silent'], ['M', 8, 'Mute: silent this row, still running']]);
// a row's value range, by its table and mode (LOOP: a row number)
const vRange = (k, r) => r.c === 1 ? [0, MAXROWS - 1] : k === 0 ? (r.m ? [0, 127] : [-48, 48]) : k === 1 ? [-1, 12] : k === 2 ? (r.m ? [-512, 512] : [0, 4095]) : (r.m ? [-32, 32] : [0, 127]);
const ROWKEYS = { t: [1, 64, 1], v: null, m: [0, 1, 0], r: [-1, 127, -1] };
// the value a row's mode change starts from (a note near the middle, a width at the middle, a gentle sweep)
const modeStart = (k, m, v) => k === 0 ? (m ? clamp(60 + v, 0, 127) : clamp(v - 60, -48, 48)) : k === 2 ? (m ? 32 : 2048) : (m ? 2 : 64);
const fmtV = (k, r) => r.c === 1 ? 'LOOP ' + hex(r.v) : r.c === 2 ? 'END' : k === 0 ? (r.m ? M.noteName(r.v) : (r.v > 0 ? '+' : '') + r.v) : k === 2 || k === 3 ? (r.m ? (r.v > 0 ? '+' : '') + r.v : String(r.v)) : String(r.v);
const hex = n => (n < 16 ? '0' : '') + n.toString(16).toUpperCase();
// the settings' ranges on the screen (the song's may be wider): [min, max, default]
const DRV_RANGE = { rate: [0, 4, 0], sync: [1, 24, 6], speed: [25, 400, 100], digi: [0, 1, 0], 'vib.depth': [0, 400, 0], 'vib.speed': [2, 64, 8], 'vib.delay': [0, 255, 0],
  porta: [0, 400, 0], hr: [0, 3, 0], chord: [0, 8, 0] };
const DRV_KEYS = { rate: 'Ticks a second: 50, 60, twice or four times 50, or with the tempo',
  sync: 'With SYNC: ticks a sixteenth note', speed: 'Every tick faster or slower, in percent', digi: 'The 4 bit digi trick: sixteen levels, about 8 kHz',
  'vib.depth': 'Vibrato depth, in cents each way', 'vib.speed': 'Vibrato speed: ticks a cycle', 'vib.delay': 'Ticks before the vibrato starts',
  porta: 'Portamento: cents a tick, in a straight line', hr: 'Hard restart: the note before lets go this many ticks early', chord: 'Notes struck together share one voice and cycle, ticks a note' };
// the note AUDITION holds: the pad's on a drum track, else C on the keyboard's octave
const auditionNote = c => c.drum ? (patchOf(c).note != null ? patchOf(c).note : 36 + U.pad) : clamp(60 + (U.oct | 0) * 12, 24, 96);

C.need('driver.on', hasDrv, 'the music driver on the sound');
C.defs('driver', [
  { id: 'drv.add', args: {}, label: 'ADD A DRIVER', short: 'ADD A DRIVER', icon: 'plus', when: c => !hasDrv(c), tip: 'Give this sound a driver: four tick tables, all empty', gen: () => ({}),
    run: c => { Host.say('A driver for ' + (patchOf(c).name || 'the sound')); return [O.set(DP(c), D.newDriver())]; } },
  { id: 'drv.remove', args: {}, label: 'REMOVE THE DRIVER', short: 'REMOVE', icon: 'del', requires: ['driver.on'], needs: needDrv, tip: 'Take the driver off: the sound plays as it did before', gen: () => ({}),
    run: c => { Host.say('The driver is off'); return [O.set(DP(c), undefined)]; } },
  { id: 'menu.drvPreset', args: { open: 'fn?' }, label: 'STARTS', short: 'STARTS', icon: 'star', tip: 'Start from a program: chord arps, drums, sweeps, vibrato', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'drv.preset', args: { name: 'str' }, label: (c, a) => a.name || 'A START', icon: 'star', when: (c, a) => !!D.DRV_PRESETS.find(p => p.name === a.name),
    tip: (c, a) => (D.DRV_PRESETS.find(p => p.name === a.name) || {}).tip || 'A driver program', gen: (c, r) => ({ name: D.DRV_PRESETS[rnd(r, D.DRV_PRESETS.length)].name }),
    run: (c, a) => {
      const p = D.DRV_PRESETS.find(x => x.name === a.name), pt = patchOf(c), d = Object.assign(D.newDriver(), O.clone(p.drv));
      [1, 2].forEach(tab => { if (d[TABS[tab]].rows.length && allMask(pt, tab)) d[TABS[tab]].ops = allMask(pt, tab); }); // (on the operators it can drive)
      Host.say('Driver: ' + p.name); return [O.set(DP(c), d)];
    } },
  { id: 'drv.value', args: { key: 'str' }, label: 'A DRIVER SETTING', noIcon: 'a field', when: (c, a) => hasDrv(c) && !!DRV_KEYS[a.key], needs: needDrv, tip: (c, a) => DRV_KEYS[a.key] || 'A driver setting',
    value: { path: (c, a) => DP(c, ...String(a.key).split('.')), min: (c, a) => (DRV_RANGE[a.key] || [0])[0], max: (c, a) => (DRV_RANGE[a.key] || [0, 1])[1], def: (c, a) => (DRV_RANGE[a.key] || [0, 1, 0])[2] },
    gen: (c, r) => { if (!hasDrv(c)) return null; const keys = Object.keys(DRV_KEYS), key = keys[rnd(r, keys.length)], [lo, hi] = DRV_RANGE[key]; return { key, value: lo + rnd(r, hi - lo + 1) }; } },
  // a table's target: the operators WAVE and PULSE drive (k 0..3 one of them, 4 every one it can drive)
  { id: 'drv.ops', args: { k: 'int', tab: 'int' }, label: 'THE OPERATORS IT DRIVES', noIcon: 'its letter', needs: needDrv,
    when: (c, a) => hasDrv(c) && (a.tab === 1 || a.tab === 2) && (a.k === 4 ? allMask(patchOf(c), a.tab) > 0 : a.k >= 0 && a.k < 4 && (drivable(patchOf(c), a.tab, a.k) || !!((maskOf(c, a.tab) >> a.k) & 1))),
    whyNot: (c, a) => { const op = (patchOf(c).ops || [])[a.k] || {}; return a.k === 4 ? 'No operator here has a ' + (a.tab === 1 ? 'wave' : 'pulse') + ' for it to drive'
      : 'Operator ' + OPN[a.k | 0] + ' is ' + (op.type || 'OFF') + '. ' + TNAME[a.tab | 0] + ' drives ' + DRIVES[a.tab === 2 ? 2 : 1].join(' and ') + ' operators'; },
    on: (c, a) => { const m = maskOf(c, a.tab); return a.k === 4 ? m === allMask(patchOf(c), a.tab) && m > 0 : !!((m >> a.k) & 1); },
    tip: (c, a) => a.k === 4 ? TNAME[a.tab] + ' drives every operator it can' : TNAME[a.tab] + ' drives operator ' + OPN[a.k] + ', ' + (((patchOf(c).ops || [])[a.k] || {}).type || 'OFF'),
    gen: (c, r) => hasDrv(c) ? { tab: 1 + rnd(r, 2), k: rnd(r, 5) } : null,
    run: (c, a) => { const cur = maskOf(c, a.tab), nv = a.k === 4 ? allMask(patchOf(c), a.tab) : cur ^ (1 << a.k); return nv === cur ? [] : [O.set(DP(c, TABS[a.tab], 'ops'), nv)]; } },
  { id: 'drv.row.sel', args: { i: 'int', tab: 'int' }, label: 'A ROW', noIcon: 'its number', when: (c, a) => a.i >= 0 && a.i < rowsOf(c, a.tab).length, needs: (c) => hasDrv(c) ? ['drv.row.add', { tab: 0, c: 0 }] : needDrv(),
    tip: (c, a) => 'Row ' + hex(a.i | 0) + ' of ' + TNAME[a.tab | 0] + ': click to pick it', gen: (c, r) => { const k = rnd(r, 4), n = rowsOf(c, k).length; return n ? { tab: k, i: rnd(r, n) } : null; },
    run: (c, a) => { U.drv.row[a.tab] = a.i; U.drv.tab = a.tab; } },
  { id: 'drv.row.add', args: { c: 'int', tab: 'int' }, label: (c, a) => ['ADD A ROW', 'ADD A LOOP', 'ADD AN END'][a.c | 0], short: (c, a) => ['ROW', 'LOOP', 'END'][a.c | 0], icon: (c, a) => ['plus', 'loop', 'stop'][a.c | 0],
    when: (c, a) => hasDrv(c) && a.tab >= 0 && a.tab < 4 && rowsOf(c, a.tab).length < MAXROWS, needs: needDrv,
    tip: (c, a) => ['A row after the one picked: a tick of the same', 'Go back to a row from here: the table loops', 'Stop here and hold the last row'][a.c | 0],
    gen: (c, r) => hasDrv(c) ? { tab: rnd(r, 4), c: rnd(r, 3) } : null,
    run: (c, a) => {
      const rows = rowsOf(c, a.tab), at = rows.length ? selOf(c, a.tab) + 1 : 0, prev = rows[at - 1];
      const it = a.c === 1 ? loop(0) : a.c === 2 ? end() : prev && !prev.c ? O.clone(prev) : row(1, a.tab === 1 ? (patchOf(c).ops[0] || {}).wave || 0 : a.tab === 2 ? 2048 : a.tab === 3 ? 64 : 0);
      U.drv.row[a.tab] = at; U.drv.tab = a.tab;
      return [O.insert(DP(c, TABS[a.tab], 'rows'), at, it)];
    } },
  { id: 'drv.row.del', args: { tab: 'int' }, label: 'DELETE THE ROW', short: 'DEL', icon: 'del', when: (c, a) => hasDrv(c) && a.tab >= 0 && a.tab < 4 && rowsOf(c, a.tab).length > 0,
    needs: (c) => hasDrv(c) ? ['drv.row.add', { tab: 0, c: 0 }] : needDrv(), tip: 'Delete the row picked', gen: (c, r) => { const k = rnd(r, 4); return rowsOf(c, k).length ? { tab: k } : null; },
    run: (c, a) => { const at = selOf(c, a.tab); U.drv.row[a.tab] = Math.max(0, at - 1); return [O.remove(DP(c, TABS[a.tab], 'rows'), at)]; } },
  { id: 'drv.clear', args: { tab: 'int' }, label: 'CLEAR THE TABLE', short: 'CLEAR', icon: 'init', when: (c, a) => hasDrv(c) && a.tab >= 0 && a.tab < 4 && rowsOf(c, a.tab).length > 0,
    needs: (c) => hasDrv(c) ? ['drv.row.add', { tab: 0, c: 0 }] : needDrv(), tip: (c, a) => 'Clear the ' + TNAME[a.tab | 0] + ' table: no rows', gen: (c, r) => { const k = rnd(r, 4); return rowsOf(c, k).length ? { tab: k } : null; },
    run: (c, a) => { U.drv.row[a.tab] = 0; return [O.set(DP(c, TABS[a.tab], 'rows'), [])]; } },
  { id: 'drv.row.value', args: { i: 'int', key: 'str', tab: 'int' }, label: 'A ROW SETTING', noIcon: 'a field', when: (c, a) => { const r = rowsOf(c, a.tab)[a.i]; return !!r && ROWKEYS.hasOwnProperty(a.key); },
    needs: (c) => hasDrv(c) ? ['drv.row.add', { tab: 0, c: 0 }] : needDrv(),
    tip: (c, a) => ({ t: 'How many ticks the row lasts', m: ['Semitones over the note, or a note of its own', '', 'Set the width, or add to it each tick', 'Set the cutoff, or add to it each tick'][a.tab | 0] || 'Its mode',
      r: 'The resonance from this row on (KEEP leaves it)', v: ['Semitones, or the note', 'The wave from this row on', 'The width, or how much a tick', 'The cutoff, or how much a tick'][a.tab | 0] })[a.key] || 'A row setting',
    value: { path: (c, a) => DP(c, TABS[a.tab], 'rows', a.i, a.key), min: (c, a) => a.key === 'v' ? vRange(a.tab, rowsOf(c, a.tab)[a.i] || {})[0] : ROWKEYS[a.key][0],
      max: (c, a) => a.key === 'v' ? vRange(a.tab, rowsOf(c, a.tab)[a.i] || {})[1] : ROWKEYS[a.key][1], def: (c, a) => a.key === 'v' ? (a.tab === 2 ? 2048 : a.tab === 3 ? 64 : 0) : ROWKEYS[a.key][2],
      also: (c, a, v) => { const r = rowsOf(c, a.tab)[a.i]; return a.key === 'm' && r && v !== r.m ? [O.set(DP(c, TABS[a.tab], 'rows', a.i, 'v'), modeStart(a.tab, v, r.v | 0))] : []; } },
    gen: (c, r) => { const k = rnd(r, 4), rows = rowsOf(c, k); if (!rows.length) return null; const i = rnd(r, rows.length), w = rows[i], key = ['t', 'v', k === 0 || k >= 2 ? 'm' : 't', k === 3 ? 'r' : 'v'][rnd(r, 4)];
      const rg = key === 'v' ? vRange(k, w) : ROWKEYS[key]; return { tab: k, i, key, value: rg[0] + rnd(r, rg[1] - rg[0] + 1) }; } },
  { id: 'drv.row.flag', args: { bit: 'int', i: 'int' }, label: 'A WAVE FLAG', noIcon: 'its letter', when: (c, a) => !!rowsOf(c, 1)[a.i] && [1, 2, 4, 8].includes(a.bit),
    needs: (c) => hasDrv(c) ? ['drv.row.add', { tab: 1, c: 0 }] : needDrv(), on: (c, a) => !!(((rowsOf(c, 1)[a.i] || {}).f | 0) & a.bit),
    tip: (c, a) => (FLAGS.find(f => f[1] === a.bit) || ['', 0, 'A flag'])[2], gen: (c, r) => { const n = rowsOf(c, 1).length; return n ? { i: rnd(r, n), bit: [1, 2, 4, 8][rnd(r, 4)] } : null; },
    run: (c, a) => { const w = rowsOf(c, 1)[a.i]; return [O.set(DP(c, 'wave', 'rows', a.i, 'f'), (w.f | 0) ^ a.bit)]; } },
  { id: 'drv.scroll', args: { d: 'int', tab: 'int' }, label: 'SCROLL THE TABLE', icon: (c, a) => a.d < 0 ? 'up' : 'down', when: (c, a) => a.tab >= 0 && a.tab < 4 && (a.d < 0 ? U.drv.scroll[a.tab] > 0 : U.drv.scroll[a.tab] < rowsOf(c, a.tab).length - 1),
    tip: (c, a) => a.d < 0 ? 'Up the table' : 'Down the table', gen: (c, r) => ({ tab: rnd(r, 4), d: r() < 0.5 ? -1 : 1 }), needs: (c) => hasDrv(c) ? ['drv.row.add', { tab: 0, c: 0 }] : needDrv(),
    run: (c, a) => { U.drv.scroll[a.tab] = Math.max(0, (U.drv.scroll[a.tab] | 0) + a.d * 4); } },
  { id: 'op.trick', args: { k: 'int', key: 'str' }, label: 'A CHIP TRICK', noIcon: 'a choice', when: (c, a) => !!(patchOf(c).ops || [])[a.k] && (a.key === 'sync' || a.key === 'ring'),
    tip: (c, a) => a.key === 'sync' ? 'Hard sync: it restarts when that operator comes round' : 'Ring: its sign flips with that operator, the STELLATE 84 way',
    value: { path: (c, a) => PP(c).concat('ops', a.k, a.key), min: 0, max: 4, def: 0 }, gen: (c, r) => ({ k: rnd(r, 4), key: r() < 0.5 ? 'sync' : 'ring', value: rnd(r, 5) }) },
  // AUDITION: a note held with the tables running (down plays it, up lets it go into its release); not an edit
  { id: 'sound.audition', args: { on: 'bool?', tap: 'bool?' }, label: 'AUDITION', short: 'AUDITION', icon: 'speaker', tip: 'Hold to hear a note as it plays now. Let go to hear its release',
    gen: () => ({ tap: true }),
    run: (c, a) => { const n = auditionNote(c); if (M.start) M.start(); if (a.on || a.tap) { U.drv.held = { t: c.t, n }; if (M.noteOn) M.noteOn(c.t, n, 100); }
      if (a.tap || a.on === false) { const h = U.drv.held || { t: c.t, n }; U.drv.held = null; if (M.noteOff) M.noteOff(h.t, h.n); } } },
]);
// the walk reaches the page from SOUND's button too
C.def({ id: 'sound.toDriver', args: {}, scope: 'sound', label: 'OPEN THE DRIVER', short: 'DRIVER', icon: 'driver', tip: 'The driver: arps, waves, pulse and filter, a tick at a time', gen: () => ({}), run: () => V.go('driver') });

// ======================================================================= the driver, run on the screen
// The engine's driverTick (src/stellate88/Synth.cpp), tick by tick, for the pictures: each table's row, where it entered
// each row, where it looped and ended; the pitch, wave, width and cutoff it leaves. The engine's status says the ticks
// a note has run (drvRow[5]), so the pictures put their cursor where the note is.
function sim(drv, pt, n) {
  const ops = (pt && pt.ops) || [], cut0 = pt && typeof pt.cut === 'number' ? pt.cut : 64;
  const S = TABS.map(() => ({ cur: -1, next: 0, left: 0, done: false }));
  const d = { arpRow: 0, arpAbs: false, wave: -1, flags: 0, pw: -1, cut: 0, cutOn: false, res: -1 };
  const out = { ticks: [], enter: [[], [], [], []], loops: [[], [], [], []], end: [-1, -1, -1, -1], cut0 };
  for (let tk = 0; tk < n; ++tk) {
    for (let k = 0; k < 4; ++k) {
      const T = (drv && drv[TABS[k]]) || {}, rows = Array.isArray(T.rows) ? T.rows.slice(0, MAXROWS) : [], s = S[k];
      if (!rows.length || s.done) continue;
      if (s.left <= 0) {
        let r = s.next, found = false, from = -1;
        for (let g = 0; g <= MAXROWS && r >= 0 && r < rows.length; ++g) { const w = rows[r]; if ((w.c | 0) === 1) { from = r; r = w.v | 0; continue; } found = (w.c | 0) === 0; break; }
        if (!found) { s.done = true; if (out.end[k] < 0) out.end[k] = tk; continue; }
        if (from >= 0) out.loops[k].push({ tick: tk, from, to: r });
        s.cur = r; s.next = r + 1; s.left = clamp(rows[r].t | 0, 1, 255);
        out.enter[k].push({ tick: tk, row: r });
        const w = rows[r], v = w.v | 0;
        if (k === 0) { d.arpRow = v; d.arpAbs = (w.m | 0) === 1; }
        else if (k === 1) { d.wave = v; d.flags = w.f | 0; }
        else if (k === 2) { if (!(w.m | 0)) d.pw = clamp(v, 0, 4095); }
        else { if (!(w.m | 0)) { d.cut = v - cut0; d.cutOn = true; } if (w.r != null && w.r >= 0) d.res = w.r; }
      }
      const w = rows[s.cur], v = w.v | 0;
      if ((w.m | 0) === 1 && k === 2) { if (d.pw < 0) { let q = 0; while (q < 3 && !(((T.ops == null ? 1 : T.ops) >> q) & 1)) ++q; d.pw = ((ops[q] || {}).pw != null ? ops[q].pw : 50) * 40.95; } d.pw = clamp(d.pw + v, 0, 4095); }
      if ((w.m | 0) === 1 && k === 3) { d.cut = clamp(d.cut + v, -cut0 - 64, 191 - cut0); d.cutOn = true; }
      --s.left;
    }
    out.ticks.push({ row: S.map(s => s.done ? -2 : s.cur), arp: d.arpAbs ? d.arpRow - 60 : S[0].cur >= 0 ? d.arpRow : 0, wave: d.wave, flags: d.flags, pw: d.pw, cut: d.cutOn ? cut0 + d.cut : cut0, res: d.res });
  }
  return out;
}
// how many ticks a table's picture shows: its first time through and one more round of its loop, or to its END and a
// little after (the last row holding), 8 to 128
function spanOf(S, k) {
  const lp = S.loops[k][0], e = S.end[k];
  if (lp) { const st = (S.enter[k].find(q => q.row === lp.to) || { tick: 0 }).tick; return clamp(lp.tick + (lp.tick - st), 8, 128); }
  if (e >= 0) return clamp(e + Math.max(4, Math.round(e / 3)), 8, 128);
  const n = S.enter[k].length; return n ? clamp(S.enter[k][n - 1].tick + 8, 8, 128) : 16;
}
// the tick a note is on, mapped into the picture (a looping table goes round its loop; past its END it stays at the end)
function cursorOf(S, k, tick, span) {
  if (tick == null || tick < 0) return -1;
  if (tick < span) return tick;
  const lp = S.loops[k][0];
  if (lp) { const st = (S.enter[k].find(q => q.row === lp.to) || { tick: 0 }).tick, L = Math.max(1, lp.tick - st); let t = st + (tick - st) % L; while (t >= span) t -= L; return Math.max(0, t); }
  return span - 1;
}
// the rows as stretches of ticks: [{row, t0, t1}]
const segsOf = (S, k, span) => { const en = S.enter[k], out = []; en.forEach((e, i) => { if (e.tick >= span) return; const t1 = Math.min(span, i + 1 < en.length ? en[i + 1].tick : S.end[k] >= 0 ? S.end[k] : span); out.push({ row: e.row, t0: e.tick, t1: Math.max(e.tick + 1, t1) }); }); return out; };
// a wave by its number, as the screen draws it (a pulse at its width, 0..1)
const PD_FN = [p => 1 - 2 * p, p => p < 0.5 ? 1 : -1, p => p < 0.25 ? 1 : -1, p => Math.sin(4 * Math.PI * p), p => p < 0.5 ? 1 - 4 * p : -1,
  p => Math.sin(2 * Math.PI * p * 3) * (1 - p), p => Math.sin(2 * Math.PI * p * 5) * (1 - p), p => Math.sin(2 * Math.PI * p * 7) * (1 - p)];
function waveFn(kind, v, pw) {
  if (kind === 'PD') return PD_FN[clamp(v | 0, 0, PD_FN.length - 1)];
  const name = D.waveName(v | 0) || 'SINE', f = D.waveFn(v | 0) || G.WAVE_FN.SINE, // (every OSC wave, section 31)
    w = clamp(pw == null ? 0.5 : pw, 0.02, 0.98);
  if (!/PULSE/.test(name) || Math.abs(w - 0.5) < 0.01) return f;
  return p => f(p < w ? p / w * 0.5 : 0.5 + (p - w) / (1 - w) * 0.5); // (the pulse's high part w long: the wave stretched to fit)
}
const firstOp = (pt, mask) => { let q = 0; while (q < 3 && !((mask >> q) & 1)) ++q; return (pt.ops || [])[q] || {}; };

// ======================================================================= the pictures
// A table as what it does, in a well (x, y, w, h): over its ticks (ARP, PULSE, FILTER) or a row a cell (WAVE). o: {id,
// play (the row the note plays, -1 none), tick (the note's ticks, -1 none), sel (the row picked), tab, small}. A click
// on a stretch picks its row.
function picture(drv, pt, k, x, y, w, h, o) {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  const id = o.id, T = drv[TABS[k]] || table(), rows = T.rows || [];
  G.well(x, y, w, h, 'well');
  if (!rows.length) { K.label(id + '.none', x + 6, y + h / 2, w - 12, ['NO NOTES YET', 'NO WAVES YET', 'NO WIDTHS YET', 'NO CUTOFFS YET'][k], 'wellDim', 'small'); return; }
  if (k === 1) return waveStrip(drv, pt, x, y, w, h, o);
  const S = sim(drv, pt, 256), span = spanOf(S, k), cur = o.play >= -1 && o.tick >= 0 ? cursorOf(S, k, o.tick, span) : -1;
  const gx = x + 3, gw = w - 6, tx = t => Math.round(gx + t / span * gw), top = y + 13, bot = y + h - 4;
  const segs = segsOf(S, k, span), loop0 = S.loops[k][0], loopAt = loop0 ? loop0.tick : span + 1;
  G.clip(x + 1, y + 1, w - 2, h - 2);
  // the rows: alternate bands; the row picked a lighter one; the stretch playing amber along the top
  segs.forEach((sg, i) => { const a = tx(sg.t0), b = tx(sg.t1); if (sg.row === o.sel) G.fill(a, y + 1, Math.max(1, b - a), h - 2, 'well2'); else if (i % 2) G.dither(a, y + 1, Math.max(1, b - a), h - 2, 'well', 'well2');
    if (cur >= sg.t0 && cur < sg.t1) G.fill(a, y + 1, Math.max(1, b - a), 3, 'amber');
    const rn = hex(sg.row); if (!o.small && b - a - 3 >= Math.ceil(G.tw(rn, 'small'))) K.label(id + '.rn' + i, a + 2, y + 8, b - a - 3, rn, sg.row === o.sel ? 'wellHi' : 'wellDim', 'small'); }); // (a row's number where it fits: a short stretch has none)
  const col = TCOL[k];
  if (k === 0) { // ARP: a staircase of semitones over the note (an absolute row: from C4), the note itself dotted
    const vs = S.ticks.slice(0, span).map(q => q.arp), lo0 = Math.min(0, ...vs), hi0 = Math.max(0, ...vs), pad = Math.max(0, 12 - (hi0 - lo0)) / 2, lo = lo0 - pad, hi = hi0 + pad;
    const vy = v => Math.round(bot - (v - lo) / ((hi - lo) || 1) * (bot - top));
    G.dots([[gx, vy(0)], [gx + gw, vy(0)]], 'wellLine2', 1, 2);
    passes(span, loopAt, (a, b) => { const pts = []; for (let t = a; t < b; ++t) { pts.push([tx(t), vy(vs[t])]); pts.push([tx(t + 1), vy(vs[t])]); } if (pts.length) G.poly(pts, col, 2); });
    if (!o.small) K.label(id + '.rg', x + w - 34, top + 2, 30, (hi0 > 0 ? '+' : '') + hi0, 'wellText', 'small', 'right');
  } else if (k === 2) { // PULSE: the pulse itself, a cycle every few ticks, its high part as wide as the width then
    const per = Math.max(1, Math.round(14 / (gw / span))), lo = bot - 2, hi = top + 4;
    passes(span, loopAt, (a, b) => { for (let t = a; t < b; t += per) {
      const q = S.ticks[t], pw = q.pw >= 0 ? q.pw : ((firstOp(pt, T.ops == null ? 1 : T.ops).pw || 50) * 40.95), x0 = tx(t), x1 = tx(Math.min(b, t + per)), xm = Math.round(x0 + (x1 - x0) * clamp(pw / 4095, 0.02, 0.98));
      G.poly([[x0, lo], [x0, hi], [xm, hi], [xm, lo], [x1, lo]], col, 1); } });
  } else { // FILTER: the cutoff over the ticks, filled; where the resonance is set, its peak
    const vy = v => Math.round(bot - clamp(v, 0, 127) / 127 * (bot - top));
    passes(span, loopAt, (a, b) => { const pts = []; for (let t = a; t <= Math.min(b, span - 1); ++t) pts.push([tx(t), vy(S.ticks[t].cut)]); if (pts.length > 1) { G.fillPoly(pts.concat([[pts[pts.length - 1][0], bot], [pts[0][0], bot]]), 'wellLine'); G.poly(pts, col, 2); } });
    segs.forEach((sg, i) => { const q = S.ticks[sg.t0], rw = rows[sg.row] || {}; if (rw.r != null && rw.r >= 0 && !o.small) { const px = tx(sg.t0) + 1, py = vy(q.cut); G.fill(px, py - 4, 1, 4, 'white'); if (tx(sg.t1) - px > 20) K.label(id + '.q' + i, px + 3, py - 4, 24, 'Q' + rw.r, 'wellText', 'small'); } });
  }
  // a LOOP: an arrow back along the top to where it goes; an END: a bar, the last row holding after it
  if (loop0 && loop0.tick < span) { const b = tx(loop0.tick), st = (S.enter[k].find(q => q.row === loop0.to) || { tick: 0 }).tick, a = tx(st);
    G.dots([[b, y + 4], [b, bot]], 'wellText', 1, 1); G.line(a, y + 5, b, y + 5, 'wellText'); G.fill(a + 1, y + 4, 1, 3, 'wellText'); G.fill(a + 2, y + 3, 1, 5, 'wellText'); }
  if (S.end[k] >= 0 && S.end[k] < span) { const b = tx(S.end[k]); G.fill(b, y + 3, 2, h - 6, 'white'); if (!o.small && x + w - b > 26) K.label(id + '.end', b + 4, y + 9, 24, 'END', 'wellText', 'small'); }
  // the tick the note is on
  if (cur >= 0) { const cx = tx(cur); G.fill(cx, y + 1, 1, h - 2, 'amber'); G.fill(cx - 1, y + h - 4, 3, 3, 'amber'); }
  G.unclip();
  // a click on a stretch picks its row
  K.region(x, y, w, h, { id: id + '.pic', cursor: 'finger', cmd: 'drv.row.sel', tip: TNAME[k] + ' over ' + span + ' ticks. Click a stretch to pick its row',
    click: mx => { const t = clamp(Math.floor((mx - gx) / gw * span), 0, span - 1), sg = segs.find(q => t >= q.t0 && t < q.t1); if (sg) C.exec('drv.row.sel', { tab: k, i: sg.row }); } });
}
// a table's ticks, its first time through bright and the rounds after its loop fainter
function passes(span, loopAt, f) { f(0, Math.min(span, loopAt)); if (loopAt < span) { G.alpha(0.55); f(loopAt, span); G.alpha(1); } }
// WAVE: a row a cell, the wave it sets drawn in it (at the PULSE table's width there), its ticks under it; a LOOP an
// arrow back, an END a bar; the row playing amber with how far through its ticks it is
function waveStrip(drv, pt, x, y, w, h, o) {
  const id = o.id, T = drv.wave, rows = T.rows, n = rows.length, mask = T.ops == null ? 1 : T.ops, op = firstOp(pt, mask), kind = op.type === 'PD' ? 'PD' : 'OSC';
  const cw = Math.max(o.cell || 16, Math.floor((w - 4) / Math.max(4, n))), vis = Math.max(1, Math.floor((w - 4) / cw)), s0 = clamp((o.sel | 0) - vis + 1, 0, Math.max(0, n - vis));
  const S = o.tick >= 0 ? sim(drv, pt, Math.min(4096, o.tick)) : null, last = S && S.enter[1].length ? S.enter[1][S.enter[1].length - 1] : null;
  const pwOf = () => { const P = drv.pulse; if (!P || !P.rows || !P.rows.length || !((P.ops == null ? 1 : P.ops) & mask)) return (op.pw != null ? op.pw : 50) / 100; const q = sim(drv, pt, 1).ticks[0]; return q.pw >= 0 ? q.pw / 4095 : 0.5; };
  const pw = pwOf();
  for (let j = 0; j < vis && s0 + j < n; ++j) {
    const i = s0 + j, rw = rows[i], cx = x + 2 + j * cw, play = i === o.play || (o.play === -2 && last && last.row === i), sel = i === o.sel; // (past the END: the last row holds)
    G.fill(cx, y + 2, cw - 2, h - 4, play ? 'well2' : sel ? 'wellLine' : 'well'); G.frame(cx, y + 2, cw - 2, h - 4, play ? 'amber' : sel ? 'wellHi' : 'wellLine2');
    if (rw.c === 1) { const ax = cx + 3, aw = cw - 8, my = y + h / 2; G.line(ax, my, ax + aw, my, 'wellText'); G.fill(ax + 1, my - 1, 1, 3, 'wellText'); G.fill(ax + 2, my - 2, 1, 5, 'wellText'); if (cw >= 26) K.label(id + '.l' + i, cx + 2, y + h - 9, cw - 5, 'TO ' + hex(rw.v | 0), 'wellText', 'small'); }
    else if (rw.c === 2) { G.fill(cx + Math.round(cw / 2) - 2, y + 6, 2, h - 12, 'white'); }
    else {
      const v = (rw.v | 0) < 0 ? (op.wave | 0) : rw.v | 0, f = waveFn(kind, v, pw), dim = (rw.f | 0) & 12;
      G.waveArt(f, cx + 2, y + 6, cw - 6, h - 22, dim ? 'wellDim' : play ? 'amber' : TCOL[1], cw >= 30 ? 2 : 1);
      const nm = (rw.v | 0) < 0 ? 'KEEP' : (kind === 'PD' ? D.PD_SHAPES[v] : D.WAVES[D.waveIndex(v)]) || '', fl = FLAGS.filter(q => (rw.f | 0) & q[1]).map(q => q[0]).join('');
      if (cw >= 26) K.elide(id + '.n' + i, cx + 2, y + h - 9, cw - 5, (SHORTW[nm] || nm).slice(0, Math.max(1, Math.floor((cw - 6) / 6))) + (fl ? ' ' + fl : ''), play ? 'amber' : 'wellText', 'small');
      if (play && last && last.row === i) { const done = clamp((o.tick - last.tick) / Math.max(1, rw.t | 0), 0, 1); G.fill(cx + 1, y + h - 4, Math.max(1, Math.round((cw - 4) * done)), 2, 'amber'); }
    }
    K.region(cx, y + 2, cw - 2, h - 4, { id: id + '.c' + i, cursor: 'finger', cmd: 'drv.row.sel', tip: 'Row ' + hex(i) + ', ' + (rw.c === 1 ? 'a loop back to ' + hex(rw.v | 0) : rw.c === 2 ? 'the end' : (rw.t | 0) + ' ticks') + '. Click to pick it',
      click: () => C.exec('drv.row.sel', { tab: 1, i }) });
  }
}
// what a table drives, in words (ARP and FILTER), or the operators (WAVE and PULSE: a toggle each, ALL)
const filterName = pt => (pt.filter | 0) ? D.FILTERS[pt.filter | 0] || 'ITS FILTER' : 'LOW 12, ADDED';
function targets(c0, pt, k, x, y, w, h, idp, lo) {
  if (k === 0 || k === 3) {
    G.fill(x, y, w, h, 'g12'); G.frame(x, y, w, h, 'g9');
    const s = k === 0 ? 'TO THE NOTE: EVERY OPERATOR' : 'TO THE FILTER: ' + filterName(pt);
    K.elide(idp + '.to', x + 4, y + h / 2, w - 8, s, 'ink', 'small');
    K.region(x, y, w, h, { id: idp + '.toh', tip: k === 0 ? 'ARP moves the pitch of the whole note, every operator' : 'FILTER moves the sound\'s filter. A sound without one gets LOW 12' });
    return;
  }
  const lw = 20, bw = Math.floor((w - lw - 4 * 2 - 30) / 4);
  K.label(idp + '.to', x + 2, y + h / 2, lw, 'TO', 'ink', 'small');
  for (let q = 0; q < 4; ++q) { const op = (pt.ops || [])[q] || {}, ty = op.type || 'OFF';
    K.button(idp + '.op' + q, x + lw + q * (bw + 2), y, bw, h, { cmd: 'drv.ops', args: { tab: k, k: q }, label: G.tw(OPN[q] + ' ' + ty.slice(0, 3), 'small') <= bw - 8 ? OPN[q] + ' ' + ty.slice(0, 3) : OPN[q], font: 'small', col: 'op' + ty, ink: 'ink' }); }
  K.button(idp + '.all', x + w - 30, y, 30, h, { cmd: 'drv.ops', args: { tab: k, k: 4 }, label: 'ALL', font: 'small', col: 'select' });
  void c0; void lo;
}
// the row a track's newest driven voice plays, its ticks (status drvRow), for the sound shown (a pad on a drum track)
const liveOf = c0 => { const p = M.drvRow && M.drvRow[U.track]; return p && (!c0.drum || p[4] === U.pad) ? p : null; };
V.drv = { sim, picture, targets, waveFn, liveOf, TNAME, TCOL, DRIVES, drivable,
  // the tables that reach operator k of a patch: ARP (the note) and, by their targets, WAVE and PULSE
  drivenBy: (pt, k) => { const d = pt && pt.drv; if (!d || !((pt.ops || [])[k] || {}).type || pt.ops[k].type === 'OFF') return [];
    return [0, 1, 2].filter(t => { const T = d[TABS[t]]; return T && Array.isArray(T.rows) && T.rows.length && (t === 0 || (((T.ops == null ? 1 : T.ops) >> k) & 1)); }).map(t => TNAME[t]); } };

// ======================================================================= drawing
function draw(r) {
  const c0 = C.ctx(), pt = patchOf(c0), drv = pt.drv;
  const c = V.header(r, 'DRIVER', 'driver', G.tc(U.track, 'd'));
  const hx = r.x + 140, hy = r.y + 4;
  K.elide('drv.name', hx, hy + 9, 140, (c0.drum ? 'PAD ' + (U.pad + 1) + ' · ' : '') + (pt.name || 'INIT'), 'white', 'ui');
  K.menuButton('drv.presets', hx + 146, hy, 92, 18, { cmd: 'menu.drvPreset', menuW: 200, items: () => D.DRV_PRESETS.map(p => ({ cmd: 'drv.preset', args: { name: p.name } })) });
  K.button('drv.hear', hx + 244, hy, 108, 18, { cmd: 'sound.audition', hold: on => C.exec('sound.audition', { on }), on: !!U.drv.held, col: 'amber', ink: 'ink' });
  if (drv) K.button('drv.remove', hx + 358, hy, 90, 18, { cmd: 'drv.remove' });
  K.button('drv.back', r.x + r.w - 96, hy, 90, 18, { cmd: 'go.sound', label: 'SOUND', icon: 'pSound' });
  if (!drv) return empty(c, pt);
  const BH = 120, by = c.y + c.h - BH, th = by - c.y - 8;
  const cols = K.cols(c.x + 6, c.w - 12, ['1fr', '1fr', '1fr', '1fr'], 8);
  cols.forEach(([x, w], k) => tablePanel(c0, pt, drv, k, x, c.y, w, th));
  const bc = K.cols(c.x + 6, c.w - 12, ['1fr', 250], 8);
  settings(c0, drv, bc[0][0], by, bc[0][1], BH);
  tricks(c0, pt, bc[1][0], by, bc[1][1], BH);
}
function empty(c, pt) {
  const w = 460, x = c.x + (c.w - w) / 2, y = c.y + 60;
  const p = K.panel(x, y, w, 170, 'NO DRIVER YET', { col: 'g3', icon: 'driver' });
  const lines = ['The driver plays this sound a tick at a time, as a STELLATE 84 player did.', 'Fast arps fake chords on one voice. A wave table makes drums.',
    'Pulse and filter tables sweep. Vibrato waits, notes slide and always attack.'];
  lines.forEach((s, i) => K.elide('drv.none' + i, p.x, p.y + 10 + i * 16, p.w, s, 'ink'));
  K.button('drv.add', p.x, p.y + 70, 200, 24, { cmd: 'drv.add' });
  K.menuButton('drv.presets2', p.x + 210, p.y + 70, 200, 24, { cmd: 'menu.drvPreset', label: 'START FROM A PRESET', menuW: 200, items: () => D.DRV_PRESETS.map(q => ({ cmd: 'drv.preset', args: { name: q.name } })) });
  K.label('drv.none.s', p.x, p.y + 116, p.w, 'Without a driver the sound plays exactly as before.', 'g4', 'small');
}

// a table: its toolbar, what it drives, its picture, the column heads, the rows (the one picked framed, the one playing
// lit, how far through its ticks under it)
function tablePanel(c0, pt, drv, k, x, y, w, h) {
  const T = drv[TABS[k]] || table(), rows = T.rows || [], sel = selOf(c0, k);
  const live = liveOf(c0), playing = live ? live[k] : -1, tick = live && live.length > 5 ? live[5] : -1;
  const p = K.panel(x, y, w, h, TNAME[k] + ' · ' + rows.length + (rows.length === 1 ? ' ROW' : ' ROWS'), { col: 'g3', icon: ['mg:ARP', 'loop', 'stairs', 'pSound'][k] });
  K.region(x, y, w, 19, { id: 'drv.t' + k + '.title', tip: TTIP[k] });
  // the toolbar
  const tb = K.cols(p.x, p.w, ['1fr', '1fr', '1fr', '1fr'], 3);
  [['add', 'drv.row.add', { tab: k, c: 0 }], ['loop', 'drv.row.add', { tab: k, c: 1 }], ['end', 'drv.row.add', { tab: k, c: 2 }], ['del', 'drv.row.del', { tab: k }]]
    .forEach(([id, cmd, args], i) => K.button('drv.t' + k + '.' + id, tb[i][0], p.y, tb[i][1], 18, { cmd, args, label: '', iconSize: 12 }));
  // what it drives, and what it does
  targets(c0, pt, k, p.x, p.y + 22, p.w, 16, 'drv.t' + k);
  const PH = 66;
  picture(drv, pt, k, p.x, p.y + 42, p.w, PH, { id: 'drv.t' + k + '.p', play: playing, tick: live ? tick : -1, sel });
  // the column heads
  const hy = p.y + 42 + PH + 2, ly = hy + 12;
  const heads = [['#', 4], ['TICKS', 22], [['NOTE', 'WAVE', 'WIDTH', 'CUTOFF'][k], 54]];
  heads.forEach(([s, dx], i) => K.label('drv.t' + k + '.h' + i, p.x + dx, hy + 4, i === 2 ? 60 : 32, s, 'g4', 'small'));
  G.fill(p.x, ly - 2, p.w, 1, 'faceLo');
  // the rows
  const pitch = 19, vis = Math.max(1, Math.floor((p.y + p.h - 22 - ly) / pitch));
  const sc = clamp(U.drv.scroll[k] | 0, 0, Math.max(0, rows.length - vis));
  if (sc !== (U.drv.scroll[k] | 0)) U.drv.scroll[k] = sc;
  G.well(p.x, ly, p.w, vis * pitch + 2, 'paper');
  if (!rows.length) K.label('drv.t' + k + '.empty', p.x + 6, ly + 10, p.w - 12, 'NO ROWS: ADD ONE', 'g5', 'small');
  const S = live && tick >= 0 ? sim(drv, pt, Math.min(4096, tick)) : null, entered = S ? S.enter[k][S.enter[k].length - 1] : null;
  const lit = playing >= 0 ? playing : playing === -2 && entered ? entered.row : -1; // (past the END: the last row holds)
  for (let j = 0; j < vis && sc + j < rows.length; ++j) {
    const i = sc + j, rw = rows[i], ry = ly + 1 + j * pitch, id = 'drv.t' + k + '.r' + i, playing = lit;
    if (i === playing) G.fill(p.x + 1, ry, p.w - 2, pitch - 1, 'amber');
    else if (i === sel) G.fill(p.x + 1, ry, p.w - 2, pitch - 1, 'g13');
    if (i === sel) G.frame(p.x + 1, ry, p.w - 2, pitch - 1, 'ink');
    if (i === playing && entered && entered.row === i && !rw.c) { const done = clamp((tick - entered.tick) / Math.max(1, rw.t | 0), 0, 1); G.fill(p.x + 2, ry + pitch - 3, Math.max(1, Math.round(16 * done)), 2, 'ink'); } // (the tick: how far through the row)
    K.label(id + '.n', p.x + 4, ry + 9, 14, hex(i), i === playing ? 'ink' : 'g4', 'small');
    K.region(p.x + 1, ry, 18, pitch - 1, { id: id + '.pick', cursor: 'finger', cmd: 'drv.row.sel', tip: C.tipOf('drv.row.sel', { tab: k, i }), click: () => C.exec('drv.row.sel', { tab: k, i }) });
    const fx = p.x + 20, fw = p.x + p.w - 2 - fx;
    rowFields(c0, k, i, rw, fx, ry + 1, fw, pitch - 3);
  }
  // scroll, when the rows run past the panel
  const sy = p.y + p.h - 18;
  if (rows.length > vis) {
    K.button('drv.t' + k + '.up', p.x, sy, 30, 16, { cmd: 'drv.scroll', args: { tab: k, d: -1 }, label: '' });
    K.button('drv.t' + k + '.dn', p.x + 34, sy, 30, 16, { cmd: 'drv.scroll', args: { tab: k, d: 1 }, label: '' });
  }
  K.button('drv.t' + k + '.clear', p.x + p.w - 60, sy, 60, 16, { cmd: 'drv.clear', args: { tab: k }, font: 'small' });
}
// a row's fields: its ticks, then by the table (LOOP and END rows: what they do)
function rowFields(c0, k, i, rw, x, y, w, h) {
  const id = 'drv.t' + k + '.r' + i, bind = (key, extra) => Object.assign(C.bind('drv.row.value', { tab: k, i, key }), { bare: true }, extra || {});
  if (rw.c === 1) {
    K.label(id + '.lp', x + 2, y + h / 2, 70, 'LOOP TO', 'ink', 'small');
    K.field(id + '.to', x + 74, y, 40, h, bind('v', { fmt: hex }));
    return;
  }
  if (rw.c === 2) { K.label(id + '.end', x + 2, y + h / 2, w - 4, 'END: HOLD THE LAST', 'ink', 'small'); return; }
  K.field(id + '.t', x, y, 30, h, bind('t'));
  const vx = x + 34, vw = w - 34;
  if (k === 1) { // the wave, and the flags
    const names = waveNames(c0), vals = waveVals(c0), fw = 14, ww = vw - FLAGS.length * (fw + 2) - 2, b = C.bind('drv.row.value', { tab: 1, i, key: 'v' });
    K.pick(id + '.w', vx, y, ww, h, Object.assign(b, { opts: names.map(s => SHORTW[s] || s), get: () => Math.max(0, vals.indexOf(rw.v)), set: j => C.exec('drv.row.value', { tab: 1, i, key: 'v', value: vals[j] }), short: j => (SHORTW[names[j]] || names[j]).slice(0, 4), def: 0 }));
    FLAGS.forEach(([s, bit], q) => K.button(id + '.f' + bit, vx + ww + 2 + q * (fw + 2), y, fw, h, { cmd: 'drv.row.flag', args: { i, bit }, label: s, font: 'small', col: 'select' }));
    return;
  }
  // ARP, PULSE, FILTER: the mode, then the value (FILTER: and the resonance)
  const mopts = k === 0 ? ['REL', 'NOTE'] : ['SET', 'ADD'], mw = 40;
  K.pick(id + '.m', vx, y, mw, h, Object.assign(C.bind('drv.row.value', { tab: k, i, key: 'm' }), { opts: mopts, short: j => mopts[j] }));
  const rx = vx + mw + 3, rwid = k === 3 ? Math.floor((vw - mw - 6) / 2) : vw - mw - 3;
  K.field(id + '.v', rx, y, rwid, h, bind('v', { fmt: v => fmtV(k, Object.assign({}, rw, { v })) }));
  if (k === 3) K.field(id + '.r', rx + rwid + 3, y, vw - mw - 6 - rwid, h, bind('r', { fmt: v => v < 0 ? 'KEEP' : 'Q' + v }));
}
// the driver's own settings
function settings(c0, drv, x, y, w, h) {
  const p = K.panel(x, y, w, h, 'TICKS · VIBRATO · GLIDE · TRICKS', { col: 'g3', icon: 'smooth' });
  const g = K.grid(p.x, p.y, p.w, 20 * 4, 4, 4, 8);
  const Fd = (id, cell, key, label, extra) => K.field('drv.s.' + id, cell.x, cell.y, cell.w, 18, Object.assign(C.bind('drv.value', { key }), { label, lw: 74 }, extra || {}));
  K.pick('drv.s.rate', g(0, 0).x, g(0, 0).y, g(0, 0).w, 18, Object.assign(C.bind('drv.value', { key: 'rate' }), { label: 'RATE', lw: 40, opts: RATES }));
  Fd('sync', g(1, 0), 'sync', 'A 16TH', { dim: drv.rate !== 4 });
  Fd('speed', g(2, 0), 'speed', 'SPEED', { fmt: K.pct });
  K.toggle('drv.s.digi', g(3, 0).x, g(3, 0).y, g(3, 0).w, 18, Object.assign(C.bind('drv.value', { key: 'digi' }), { label: 'DIGI 4 BIT', col: 'select' }));
  Fd('vd', g(0, 1), 'vib.depth', 'VIBRATO', { fmt: v => v + 'C' });
  Fd('vs', g(1, 1), 'vib.speed', 'VIB SPEED');
  Fd('vl', g(2, 1), 'vib.delay', 'VIB DELAY');
  Fd('porta', g(3, 1), 'porta', 'PORTA', { fmt: v => v + 'C' });
  Fd('hr', g(0, 2), 'hr', 'RESTART');
  Fd('chord', g(1, 2), 'chord', 'CHORD', { fmt: v => v ? v + ' T' : 'OFF' });
  K.label('drv.s.note', g(0, 3).x, g(0, 3).y + 9, p.w, 'A TICK IS ' + tickMs(drv) + ' MS NOW. RESTART AND CHORD COUNT IN TICKS.', 'g4', 'small');
}
const tickMs = d => { const hz = d.rate === 4 ? (M.song.bpm || 120) / 15 * (d.sync || 6) : [50, 60, 100, 200][d.rate | 0]; return (1000 / (hz * (d.speed || 100) / 100)).toFixed(1); };
// hard sync and STELLATE 84 ring, from another operator
function tricks(c0, pt, x, y, w, h) {
  const p = K.panel(x, y, w, h, 'CHIP TRICKS', { col: 'g3', icon: 'link' });
  const opts = ['OFF'].concat(OPN);
  const cs = K.cols(p.x, p.w, [28, '1fr', '1fr'], 6);
  K.label('drv.k.h1', cs[1][0], p.y + 4, cs[1][1], 'SYNC FROM', 'g4', 'small');
  K.label('drv.k.h2', cs[2][0], p.y + 4, cs[2][1], 'RING FROM', 'g4', 'small');
  for (let k = 0; k < 4; ++k) {
    const yy = p.y + 12 + k * 20, op = pt.ops[k] || {};
    K.label('drv.k.op' + k, cs[0][0], yy + 9, cs[0][1], OPN[k], (op.type || 'OFF') === 'OFF' ? 'g6' : 'ink', 'ui');
    ['sync', 'ring'].forEach((key, q) => K.pick('drv.k.' + key + k, cs[1 + q][0], yy, cs[1 + q][1], 18, Object.assign(C.bind('op.trick', { k, key }), { opts })));
  }
}
})();
