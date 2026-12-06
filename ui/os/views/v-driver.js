// STELLATE 88 page: DRIVER (spec section 20). The OS's music driver, the way a C64 player ran its instruments: four
// tick tables side by side, tracker style (ARP, WAVE, PULSE, FILTER), each a list of rows that last some ticks, with
// LOOP and END; below them the driver's rate, vibrato, portamento, hard restart, chord folding and the 4-bit digi mode,
// and the chip tricks (hard sync and SID ring) of each operator. Rows are edited with drag fields and pickers; the row
// each table plays now is lit while a note sounds (the engine's status). No tab: SOUND opens it (its parent).
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops;
const clamp = K.clamp, rnd = (r, n) => Math.floor(r() * n);
V.add({ key: 'driver', name: 'DRIVER', icon: 'mg:ARP', parent: 'sound', tip: 'The music driver: arps, waves, pulse and filter, a tick at a time', draw });

// ======================================================================= the driver's shape (the song's patch.drv)
const TABS = ['arp', 'wave', 'pulse', 'filter'], TNAME = ['ARP', 'WAVE', 'PULSE', 'FILTER'];
const TTIP = ['Notes over the played one, a row a tick: fast arps fake chords', 'The wave each tick: a noise hit, then a tone, the SID drum',
  'The pulse width each tick: set it, or sweep it up and down', 'The cutoff each tick: set it or sweep it, and the resonance'];
const RATES = ['50 HZ', '60 HZ', '2X', '4X', 'SYNC'];
const OPN = ['A', 'B', 'C', 'D'];
const MAXROWS = 32;
D.DRV_RATES = RATES;
const table = () => ({ ops: 1, rows: [] });
D.newDriver = () => ({ rate: 0, sync: 6, speed: 100, vib: { depth: 0, speed: 8, delay: 0 }, porta: 0, hr: 0, chord: 0, digi: 0, arp: table(), wave: table(), pulse: table(), filter: table() });
const row = (t, v, o) => Object.assign({ t, c: 0, m: 0, v, f: 0, r: -1 }, o || {});
const loop = to => ({ t: 1, c: 1, m: 0, v: to, f: 0, r: -1 });
const end = () => ({ t: 1, c: 2, m: 0, v: 0, f: 0, r: -1 });
// starting points: a whole driver each (the factory patches carry fuller ones)
const arpOf = (...n) => ({ ops: 1, rows: n.map(x => row(1, x)).concat([loop(0)]) });
D.DRV_PRESETS = [
  { name: 'MAJOR CHORD', tip: 'A major chord on one voice: 0 4 7 round at 50 Hz', drv: { arp: arpOf(0, 4, 7) } },
  { name: 'MINOR CHORD', tip: 'A minor chord on one voice: 0 3 7 round at 50 Hz', drv: { arp: arpOf(0, 3, 7) } },
  { name: 'OCTAVES', tip: 'The note and its octave, a tick each', drv: { arp: arpOf(0, 12) } },
  { name: 'SID SNARE', tip: 'A noise hit high up, then a tone that falls', drv: { wave: { ops: 1, rows: [row(2, 6), row(1, 3), row(1, 1)] }, arp: { ops: 1, rows: [row(2, 100, { m: 1 }), row(1, 0), row(1, -3), row(1, -6), row(1, -9), row(1, -12)] } } },
  { name: 'SID KICK', tip: 'A pulse that drops two octaves in a few ticks', drv: { wave: { ops: 1, rows: [row(1, 3), row(1, 1)] }, arp: { ops: 1, rows: [row(1, 12), row(1, 0), row(1, -8), row(1, -16), row(1, -24)] } } },
  { name: 'PWM SWEEP', tip: 'The pulse width up and down, round and round', drv: { pulse: { ops: 1, rows: [row(1, 512), row(48, 32, { m: 1 }), row(48, -32, { m: 1 }), loop(1)] } } },
  { name: 'FILTER SWEEP', tip: 'The cutoff opens from low, then closes slowly', drv: { filter: { ops: 1, rows: [row(1, 24, { r: 70 }), row(30, 3, { m: 1 }), row(60, -1, { m: 1 }), end()] } } },
  { name: 'DELAYED VIBRATO', tip: 'Vibrato after a moment, the lead way', drv: { vib: { depth: 35, speed: 8, delay: 20 } } },
];
const PP = c => c.drum ? ['tracks', c.t, 'kit', Math.min(U.pad, (c.tr.kit || []).length - 1)] : ['tracks', c.t, 'patch'];
const patchOf = c => O.get(c.s, PP(c)) || { ops: [] };
const drvOf = c => patchOf(c).drv || null;
const hasDrv = c => !!drvOf(c);
const rowsOf = (c, k) => { const d = drvOf(c); return d && d[TABS[k]] && Array.isArray(d[TABS[k]].rows) ? d[TABS[k]].rows : []; };
const DP = (c, ...rest) => PP(c).concat('drv', ...rest);
const needDrv = () => ['drv.add', {}];
const selOf = (c, k) => clamp(U.drv.row[k] | 0, 0, Math.max(0, rowsOf(c, k).length - 1));
// the waves a WAVE row can name: those of the first operator it drives (an OSC's, or a PD's shapes)
const waveKind = c => { const d = drvOf(c), mask = d && d.wave ? d.wave.ops | 0 : 1, ops = patchOf(c).ops || []; let q = 0; while (q < 3 && !((mask >> q) & 1)) ++q; return (ops[q] || {}).type === 'PD' ? 'PD' : 'OSC'; };
const waveNames = c => ['KEEP'].concat(waveKind(c) === 'PD' ? D.PD_SHAPES : D.WAVES);
const waveVals = c => [-1].concat(waveKind(c) === 'PD' ? D.PD_SHAPES.map((_, i) => i) : D.WAVE_VALS);
const SHORTW = { 'TRI&SAW': 'T&S', 'PULSE&SAW': 'P&S', 'PULSE&TRI': 'P&T', 'PULSE&TRI&SAW': 'P&T&S', TRIANGLE: 'TRI', 'DOUBLE SINE': 'DBL SIN', 'SAW-PULSE': 'SAW PUL' };
const FLAGS = [['S', 1, 'Sync: restart it with the operator before'], ['R', 2, 'Ring: its sign follows the operator before'], ['T', 4, 'Test: held at zero, silent'], ['M', 8, 'Mute: silent this row, still running']];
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
const DRV_KEYS = { rate: 'How fast it ticks: 50 or 60 a second, twice or four times that, or with the tempo',
  sync: 'With SYNC: ticks a sixteenth note', speed: 'Every tick faster or slower, in percent', digi: 'The 4 bit digi trick: sixteen levels, about 8 kHz',
  'vib.depth': 'Vibrato depth, in cents each way', 'vib.speed': 'Vibrato speed: ticks a cycle', 'vib.delay': 'Ticks before the vibrato starts',
  porta: 'Portamento: cents a tick, in a straight line', hr: 'Hard restart: the note before lets go this many ticks early', chord: 'Notes struck together share one voice and cycle, ticks a note' };

C.defs('driver', [
  { id: 'drv.add', label: 'ADD A DRIVER', short: 'ADD A DRIVER', icon: 'plus', when: c => !hasDrv(c), tip: 'Give this sound a driver: four tick tables, all empty', gen: () => ({}),
    run: c => { K.say('A driver for ' + (patchOf(c).name || 'the sound')); return [O.set(DP(c), D.newDriver())]; } },
  { id: 'drv.remove', label: 'REMOVE THE DRIVER', short: 'REMOVE', icon: 'del', when: hasDrv, needs: needDrv, tip: 'Take the driver off: the sound plays as it did before', gen: () => ({}),
    run: c => { K.say('The driver is off'); return [O.set(DP(c), undefined)]; } },
  { id: 'menu.drvPreset', label: 'DRIVER PROGRAMS', short: 'PROGRAMS', icon: 'star', tip: 'Start from a program: chords, drums, sweeps', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'drv.preset', label: (c, a) => a.name || 'A PROGRAM', icon: 'star', when: (c, a) => !!D.DRV_PRESETS.find(p => p.name === a.name),
    tip: (c, a) => (D.DRV_PRESETS.find(p => p.name === a.name) || {}).tip || 'A driver program', gen: (c, r) => ({ name: D.DRV_PRESETS[rnd(r, D.DRV_PRESETS.length)].name }),
    run: (c, a) => { const p = D.DRV_PRESETS.find(x => x.name === a.name); K.say('Driver: ' + p.name); return [O.set(DP(c), Object.assign(D.newDriver(), O.clone(p.drv)))]; } },
  { id: 'drv.value', label: 'A DRIVER SETTING', noIcon: 'a field', when: (c, a) => hasDrv(c) && !!DRV_KEYS[a.key], needs: needDrv, tip: (c, a) => DRV_KEYS[a.key] || 'A driver setting',
    value: { path: (c, a) => DP(c, ...String(a.key).split('.')), min: (c, a) => (DRV_RANGE[a.key] || [0])[0], max: (c, a) => (DRV_RANGE[a.key] || [0, 1])[1], def: (c, a) => (DRV_RANGE[a.key] || [0, 1, 0])[2] },
    gen: (c, r) => { if (!hasDrv(c)) return null; const keys = Object.keys(DRV_KEYS), key = keys[rnd(r, keys.length)], [lo, hi] = DRV_RANGE[key]; return { key, value: lo + rnd(r, hi - lo + 1) }; } },
  { id: 'drv.ops', label: 'THE OPERATORS IT DRIVES', noIcon: 'its letter', when: (c, a) => hasDrv(c) && (a.tab === 1 || a.tab === 2) && a.k >= 0 && a.k < 4, needs: needDrv,
    on: (c, a) => { const d = drvOf(c); return !!(d && d[TABS[a.tab]] && ((d[TABS[a.tab]].ops | 0) >> a.k) & 1); },
    tip: (c, a) => 'Whether the ' + TNAME[a.tab] + ' table drives operator ' + OPN[a.k], gen: (c, r) => hasDrv(c) ? { tab: 1 + rnd(r, 2), k: rnd(r, 4) } : null,
    run: (c, a) => { const d = drvOf(c), cur = (d[TABS[a.tab]] || table()).ops | 0; return [O.set(DP(c, TABS[a.tab], 'ops'), cur ^ (1 << a.k))]; } },
  { id: 'drv.row.sel', label: 'A ROW', noIcon: 'its number', when: (c, a) => a.i >= 0 && a.i < rowsOf(c, a.tab).length, needs: (c) => hasDrv(c) ? ['drv.row.add', { tab: 0, c: 0 }] : needDrv(),
    tip: (c, a) => 'Row ' + hex(a.i | 0) + ' of ' + TNAME[a.tab | 0] + ': click to pick it', gen: (c, r) => { const k = rnd(r, 4), n = rowsOf(c, k).length; return n ? { tab: k, i: rnd(r, n) } : null; },
    run: (c, a) => { U.drv.row[a.tab] = a.i; U.drv.tab = a.tab; } },
  { id: 'drv.row.add', label: (c, a) => ['ADD A ROW', 'ADD A LOOP', 'ADD AN END'][a.c | 0], short: (c, a) => ['ROW', 'LOOP', 'END'][a.c | 0], icon: (c, a) => ['plus', 'loop', 'stop'][a.c | 0],
    when: (c, a) => hasDrv(c) && a.tab >= 0 && a.tab < 4 && rowsOf(c, a.tab).length < MAXROWS, needs: needDrv,
    tip: (c, a) => ['A row after the one picked: a tick of the same', 'Go back to a row from here: the table loops', 'Stop here and hold the last row'][a.c | 0],
    gen: (c, r) => hasDrv(c) ? { tab: rnd(r, 4), c: rnd(r, 3) } : null,
    run: (c, a) => {
      const rows = rowsOf(c, a.tab), at = rows.length ? selOf(c, a.tab) + 1 : 0, prev = rows[at - 1];
      const it = a.c === 1 ? loop(0) : a.c === 2 ? end() : prev && !prev.c ? O.clone(prev) : row(1, a.tab === 1 ? (patchOf(c).ops[0] || {}).wave || 0 : a.tab === 2 ? 2048 : a.tab === 3 ? 64 : 0);
      U.drv.row[a.tab] = at; U.drv.tab = a.tab;
      return [O.insert(DP(c, TABS[a.tab], 'rows'), at, it)];
    } },
  { id: 'drv.row.del', label: 'DELETE THE ROW', short: 'DEL', icon: 'del', when: (c, a) => hasDrv(c) && a.tab >= 0 && a.tab < 4 && rowsOf(c, a.tab).length > 0,
    needs: (c) => hasDrv(c) ? ['drv.row.add', { tab: 0, c: 0 }] : needDrv(), tip: 'Delete the row picked', gen: (c, r) => { const k = rnd(r, 4); return rowsOf(c, k).length ? { tab: k } : null; },
    run: (c, a) => { const at = selOf(c, a.tab); U.drv.row[a.tab] = Math.max(0, at - 1); return [O.remove(DP(c, TABS[a.tab], 'rows'), at)]; } },
  { id: 'drv.clear', label: 'CLEAR THE TABLE', short: 'CLEAR', icon: 'init', when: (c, a) => hasDrv(c) && a.tab >= 0 && a.tab < 4 && rowsOf(c, a.tab).length > 0,
    needs: (c) => hasDrv(c) ? ['drv.row.add', { tab: 0, c: 0 }] : needDrv(), tip: (c, a) => 'Clear the ' + TNAME[a.tab | 0] + ' table: no rows', gen: (c, r) => { const k = rnd(r, 4); return rowsOf(c, k).length ? { tab: k } : null; },
    run: (c, a) => { U.drv.row[a.tab] = 0; return [O.set(DP(c, TABS[a.tab], 'rows'), [])]; } },
  { id: 'drv.row.value', label: 'A ROW SETTING', noIcon: 'a field', when: (c, a) => { const r = rowsOf(c, a.tab)[a.i]; return !!r && ROWKEYS.hasOwnProperty(a.key); },
    needs: (c) => hasDrv(c) ? ['drv.row.add', { tab: 0, c: 0 }] : needDrv(),
    tip: (c, a) => ({ t: 'How many ticks the row lasts', m: ['Semitones over the note, or a note of its own', '', 'Set the width, or add to it each tick', 'Set the cutoff, or add to it each tick'][a.tab | 0] || 'Its mode',
      r: 'The resonance from this row on (KEEP leaves it)', v: ['Semitones, or the note', 'The wave from this row on', 'The width, or how much a tick', 'The cutoff, or how much a tick'][a.tab | 0] })[a.key] || 'A row setting',
    value: { path: (c, a) => DP(c, TABS[a.tab], 'rows', a.i, a.key), min: (c, a) => a.key === 'v' ? vRange(a.tab, rowsOf(c, a.tab)[a.i] || {})[0] : ROWKEYS[a.key][0],
      max: (c, a) => a.key === 'v' ? vRange(a.tab, rowsOf(c, a.tab)[a.i] || {})[1] : ROWKEYS[a.key][1], def: (c, a) => a.key === 'v' ? (a.tab === 2 ? 2048 : a.tab === 3 ? 64 : 0) : ROWKEYS[a.key][2],
      also: (c, a, v) => { const r = rowsOf(c, a.tab)[a.i]; return a.key === 'm' && r && v !== r.m ? [O.set(DP(c, TABS[a.tab], 'rows', a.i, 'v'), modeStart(a.tab, v, r.v | 0))] : []; } },
    gen: (c, r) => { const k = rnd(r, 4), rows = rowsOf(c, k); if (!rows.length) return null; const i = rnd(r, rows.length), w = rows[i], key = ['t', 'v', k === 0 || k >= 2 ? 'm' : 't', k === 3 ? 'r' : 'v'][rnd(r, 4)];
      const rg = key === 'v' ? vRange(k, w) : ROWKEYS[key]; return { tab: k, i, key, value: rg[0] + rnd(r, rg[1] - rg[0] + 1) }; } },
  { id: 'drv.row.flag', label: 'A WAVE FLAG', noIcon: 'its letter', when: (c, a) => !!rowsOf(c, 1)[a.i] && [1, 2, 4, 8].includes(a.bit),
    needs: (c) => hasDrv(c) ? ['drv.row.add', { tab: 1, c: 0 }] : needDrv(), on: (c, a) => !!(((rowsOf(c, 1)[a.i] || {}).f | 0) & a.bit),
    tip: (c, a) => (FLAGS.find(f => f[1] === a.bit) || ['', 0, 'A flag'])[2], gen: (c, r) => { const n = rowsOf(c, 1).length; return n ? { i: rnd(r, n), bit: [1, 2, 4, 8][rnd(r, 4)] } : null; },
    run: (c, a) => { const w = rowsOf(c, 1)[a.i]; return [O.set(DP(c, 'wave', 'rows', a.i, 'f'), (w.f | 0) ^ a.bit)]; } },
  { id: 'drv.scroll', label: 'SCROLL THE TABLE', icon: (c, a) => a.d < 0 ? 'up' : 'down', when: (c, a) => a.tab >= 0 && a.tab < 4 && (a.d < 0 ? U.drv.scroll[a.tab] > 0 : U.drv.scroll[a.tab] < rowsOf(c, a.tab).length - 1),
    tip: (c, a) => a.d < 0 ? 'Up the table' : 'Down the table', gen: (c, r) => ({ tab: rnd(r, 4), d: r() < 0.5 ? -1 : 1 }), needs: (c) => hasDrv(c) ? ['drv.row.add', { tab: 0, c: 0 }] : needDrv(),
    run: (c, a) => { U.drv.scroll[a.tab] = Math.max(0, (U.drv.scroll[a.tab] | 0) + a.d * 4); } },
  { id: 'op.trick', label: 'A CHIP TRICK', noIcon: 'a choice', when: (c, a) => !!(patchOf(c).ops || [])[a.k] && (a.key === 'sync' || a.key === 'ring'),
    tip: (c, a) => a.key === 'sync' ? 'Hard sync: it restarts when that operator comes round' : 'Ring: its sign flips with that operator, the SID way',
    value: { path: (c, a) => PP(c).concat('ops', a.k, a.key), min: 0, max: 4, def: 0 }, gen: (c, r) => ({ k: rnd(r, 4), key: r() < 0.5 ? 'sync' : 'ring', value: rnd(r, 5) }) },
]);
// the walk reaches the page from SOUND's button too
C.def({ id: 'sound.toDriver', scope: 'sound', label: 'OPEN THE DRIVER', short: 'DRIVER', icon: 'mg:ARP', tip: 'The driver: arps, waves, pulse and filter, a tick at a time', gen: () => ({}), run: () => V.go('driver') });

// ======================================================================= drawing
function draw(r) {
  const c0 = C.ctx(), pt = patchOf(c0), drv = pt.drv;
  const c = V.header(r, 'DRIVER', 'mg:ARP', G.tc(U.track, 'd'));
  const hx = r.x + 140, hy = r.y + 4;
  K.elide('drv.name', hx, hy + 9, 150, (c0.drum ? 'PAD ' + (U.pad + 1) + ' · ' : '') + (pt.name || 'INIT'), 'white', 'ui');
  K.menuButton('drv.presets', hx + 156, hy, 108, 18, { cmd: 'menu.drvPreset', menuW: 200, items: () => D.DRV_PRESETS.map(p => ({ cmd: 'drv.preset', args: { name: p.name } })) });
  if (drv) K.button('drv.remove', hx + 270, hy, 96, 18, { cmd: 'drv.remove' });
  K.button('drv.back', r.x + r.w - 96, hy, 90, 18, { cmd: 'go.sound', label: 'SOUND', icon: 'pSound' });
  if (!drv) return empty(c, pt);
  const BH = 120, by = c.y + c.h - BH, th = by - c.y - 8;
  const cols = K.cols(c.x + 6, c.w - 12, ['1fr', '1fr', '1fr', '1fr'], 8);
  cols.forEach(([x, w], k) => tablePanel(c0, drv, k, x, c.y, w, th));
  const bc = K.cols(c.x + 6, c.w - 12, ['1fr', 300], 8);
  settings(c0, drv, bc[0][0], by, bc[0][1], BH);
  tricks(c0, pt, bc[1][0], by, bc[1][1], BH);
}
function empty(c, pt) {
  const w = 460, x = c.x + (c.w - w) / 2, y = c.y + 60;
  const p = K.panel(x, y, w, 170, 'NO DRIVER YET', { col: 'g3', icon: 'mg:ARP' });
  const lines = ['The driver plays this sound a tick at a time, as a C64 player did.', 'Fast arps fake chords on one voice. A wave table makes drums.',
    'Pulse and filter tables sweep. Vibrato waits, notes slide and always attack.'];
  lines.forEach((s, i) => K.elide('drv.none' + i, p.x, p.y + 10 + i * 16, p.w, s, 'ink'));
  K.button('drv.add', p.x, p.y + 70, 200, 24, { cmd: 'drv.add' });
  K.menuButton('drv.presets2', p.x + 210, p.y + 70, 200, 24, { cmd: 'menu.drvPreset', label: 'START FROM A PROGRAM', menuW: 200, items: () => D.DRV_PRESETS.map(q => ({ cmd: 'drv.preset', args: { name: q.name } })) });
  K.label('drv.none.s', p.x, p.y + 116, p.w, 'Without a driver the sound plays exactly as before.', 'g4', 'small');
}

// a table: its toolbar, the column heads, the rows (the one picked framed, the one playing lit)
function tablePanel(c0, drv, k, x, y, w, h) {
  const T = drv[TABS[k]] || table(), rows = T.rows || [], sel = selOf(c0, k);
  const play = M.drvRow && M.drvRow[U.track], playing = play && (!c0.drum || play[4] === U.pad) ? play[k] : -1;
  const p = K.panel(x, y, w, h, TNAME[k] + ' · ' + rows.length + (rows.length === 1 ? ' ROW' : ' ROWS'), { col: 'g3', icon: ['mg:ARP', 'loop', 'stairs', 'pSound'][k] });
  K.region(x, y, w, 19, { id: 'drv.t' + k + '.title', tip: TTIP[k] });
  // the toolbar
  const tb = K.cols(p.x, p.w, ['1fr', '1fr', '1fr', '1fr'], 3);
  [['add', 'drv.row.add', { tab: k, c: 0 }], ['loop', 'drv.row.add', { tab: k, c: 1 }], ['end', 'drv.row.add', { tab: k, c: 2 }], ['del', 'drv.row.del', { tab: k }]]
    .forEach(([id, cmd, args], i) => K.button('drv.t' + k + '.' + id, tb[i][0], p.y, tb[i][1], 18, { cmd, args, font: 'small', iconSize: 12 }));
  // the column heads
  const hy = p.y + 26, ly = hy + 12;
  const heads = [['ROW', 0], ['TICKS', 20], [['NOTE', 'WAVE', 'WIDTH', 'CUTOFF'][k], 54]];
  heads.forEach(([s, dx], i) => K.label('drv.t' + k + '.h' + i, p.x + dx, hy + 4, i === 2 ? 60 : 32, s, 'g4', 'small'));
  G.fill(p.x, ly - 2, p.w, 1, 'faceLo');
  // the rows
  const pitch = 19, vis = Math.max(1, Math.floor((p.y + p.h - 22 - ly) / pitch)), sc = clamp(U.drv.scroll[k] | 0, 0, Math.max(0, rows.length - vis));
  if (sc !== (U.drv.scroll[k] | 0)) U.drv.scroll[k] = sc;
  G.well(p.x, ly, p.w, vis * pitch + 2, 'paper');
  if (!rows.length) K.label('drv.t' + k + '.empty', p.x + 6, ly + 10, p.w - 12, 'NO ROWS: ADD ONE', 'g5', 'small');
  for (let j = 0; j < vis && sc + j < rows.length; ++j) {
    const i = sc + j, rw = rows[i], ry = ly + 1 + j * pitch, id = 'drv.t' + k + '.r' + i;
    if (i === playing) G.fill(p.x + 1, ry, p.w - 2, pitch - 1, 'amber');
    else if (i === sel) G.fill(p.x + 1, ry, p.w - 2, pitch - 1, 'g13');
    if (i === sel) G.frame(p.x + 1, ry, p.w - 2, pitch - 1, 'ink');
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
  const Fd = (id, cell, key, label, extra) => K.field('drv.s.' + id, cell.x, cell.y, cell.w, 18, Object.assign(C.bind('drv.value', { key }), { label, lw: 62 }, extra || {}));
  K.pick('drv.s.rate', g(0, 0).x, g(0, 0).y, g(0, 0).w, 18, Object.assign(C.bind('drv.value', { key: 'rate' }), { label: 'RATE', lw: 62, opts: RATES }));
  Fd('sync', g(1, 0), 'sync', 'A 16TH', { dim: drv.rate !== 4 });
  Fd('speed', g(2, 0), 'speed', 'SPEED', { fmt: K.pct });
  K.toggle('drv.s.digi', g(3, 0).x, g(3, 0).y, g(3, 0).w, 18, Object.assign(C.bind('drv.value', { key: 'digi' }), { label: 'DIGI 4 BIT', col: 'select' }));
  Fd('vd', g(0, 1), 'vib.depth', 'VIBRATO', { fmt: v => v + 'C' });
  Fd('vs', g(1, 1), 'vib.speed', 'VIB SPEED');
  Fd('vl', g(2, 1), 'vib.delay', 'VIB DELAY');
  Fd('porta', g(3, 1), 'porta', 'PORTA', { fmt: v => v + 'C' });
  Fd('hr', g(0, 2), 'hr', 'RESTART');
  Fd('chord', g(1, 2), 'chord', 'CHORD', { fmt: v => v ? v + ' T' : 'OFF' });
  // which operators the WAVE and PULSE tables drive
  [[1, g(2, 2)], [2, g(3, 2)]].forEach(([tab, cell]) => {
    K.label('drv.s.ops' + tab, cell.x, cell.y + 9, 46, TNAME[tab], 'ink', 'small');
    const bw = Math.floor((cell.w - 48) / 4) - 2;
    for (let q = 0; q < 4; ++q) K.button('drv.s.ops' + tab + q, cell.x + 48 + q * (bw + 2), cell.y, bw, 18, { cmd: 'drv.ops', args: { tab, k: q }, label: OPN[q], font: 'small', col: 'select' });
  });
  K.label('drv.s.note', g(0, 3).x, g(0, 3).y + 9, p.w, 'A TICK IS ' + tickMs(drv) + ' MS NOW. RESTART AND CHORD COUNT IN TICKS.', 'g4', 'small');
}
const tickMs = d => { const hz = d.rate === 4 ? (M.song.bpm || 120) / 15 * (d.sync || 6) : [50, 60, 100, 200][d.rate | 0]; return (1000 / (hz * (d.speed || 100) / 100)).toFixed(1); };
// hard sync and SID ring, from another operator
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
