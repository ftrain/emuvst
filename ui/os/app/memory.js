// STELLATE 88 core: MEMORY, the ROM, the RAM and the disk (docs/STELLATE88.md 22 and 45) (spec 48): the page's logic and commands, no drawing. Moved from os/hires/pages/v-memory.js, which draws them.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88;
const C = window.S88C;
const A = window.S88App;
const VIEWS = ['MEMORY', 'CPU', 'SYSTEM'], MS = { view: 0 };
C.defs('memory', [
  { id: 'memory.view', args: { value: 'int' }, label: 'MEMORY VIEW', noIcon: 'a choice', tip: (c, a) => a.value != null ? 'Show ' + VIEWS[Host.clamp(a.value | 0, 0, 2)] : 'The memory, the CPU, or the whole machine reviewed',
    get: () => MS.view, gen: (c, r) => ({ value: Math.floor(r() * 3) }), run: (c, a) => { MS.view = Host.clamp(a.value | 0, 0, 2); } },
]);
// the kinds, as the engine names them (Studio::budgetJson), their names on the screen and their colours
const KINDS = [['library', 'LIBRARY', 'g5'], ['tablesRom', 'ROM TABLES', 't5'], ['userSamples', 'SAMPLES', 't3'], ['longSamples', 'LONG SAMPLES', 't4'],
  ['tablesDrawn', 'DRAWN TABLES', 't2'], ['audio', 'AUDIO', 'amber'], ['cubes', 'CUBES', 't6']];
A.MEM_KINDS = KINDS;
const KNAME = Object.fromEntries(KINDS.map(k => [k[0], k[1]])), KCOL = Object.fromEntries(KINDS.map(k => [k[0], k[2]]));
// where each kind lives (Model.h memStoreOf): audio and long samples on the disk with the card, else RAM
/** @type {(k: string, ex: boolean) => 'rom' | 'ram' | 'disk'} */
const storeOf = (k, ex) => k === 'library' || k === 'tablesRom' ? 'rom' : (k === 'audio' || k === 'longSamples' || k === 'cubes') && ex ? 'disk' : 'ram';
A.memStoreOf = storeOf;
const B = (/** @type {number | undefined} */ n) => M.bytesText(n || 0);
// the lines a list of items shows: name, kind, size, where
const itemLine = (/** @type {EngineBudget['items'][number]} */ it) => [it.name || '?', KNAME[it.kind] || it.kind, B(it.bytes), (it.store || '').toUpperCase()];
A.memWithout = (/** @type {Partial<EngineBudget>} */ r) => (r.period && r.period.out || []).map(o => (o.name || '?') + ' · ' + B(o.bytes) + ' · ' + (o.why === 'long' ? 'LONGER THAN 12 S' : 'NO ROOM IN 2 MB'));
// ======================================================================= CPU and SYSTEM (section 22.10)
// the engine's report once a second while a view shows it (a cheap call: a copy of sums the audio thread kept), and the
// last minute of them for the graph; the screen's own from V.perf (main.js)
/** @type {{ at: number, last: EngineCpu | null, hist: { load: number, peak: number }[], lateAll: number, lateAt: number, waiting: boolean }} */
const CPU = { at: 0, last: null, hist: [], lateAll: 0, lateAt: 0, waiting: false };
A.memCpu = CPU;
/** @typedef {EngineCpu} Cpu */
const win = (/** @type {Cpu} */ r) => Math.max(1e-6, r.seconds * 1000);
const pct = (/** @type {Cpu} */ r, /** @type {number | undefined} */ ms) => 100 * (ms || 0) / win(r);
const sum = (/** @type {number[] | undefined} */ a) => (a || []).reduce((x, y) => x + (y || 0), 0);
// the audio thread's load: the worklet's whole block where there is one (the engine and the page's copies), else the engine's
const load = (/** @type {Cpu} */ r) => r.worklet && r.worklet.blocks ? 100 * r.worklet.ms / (r.worklet.blocks * r.blockMs) : pct(r, r.total);
const peakPct = (/** @type {Cpu} */ r) => 100 * Math.max(r.peak || 0, r.worklet ? r.worklet.peak || 0 : 0) / (r.blockMs || 1);
const late = (/** @type {Cpu} */ r) => r.worklet && r.worklet.blocks ? r.worklet.late : r.late || 0;
const P = (/** @type {number} */ v) => (v < 10 ? v.toFixed(1) : String(Math.round(v))) + ' %';
const heat = (/** @type {number} */ v) => v < 50 ? 'play' : v < 80 ? 'amber' : 'rec';
// the parts, as the chips are named (the spec's): each its ms in the window
/** @type {(r: Cpu) => [string, number, string][]} */
const parts = r => {
  const voices = sum(r.voices), desk = sum(r.inserts) + (r.strips || 0) + (r.groups || 0), known = voices + desk + (r.sends || 0) + (r.master || 0);
  /** @type {[string, number, string][]} */
  const rows = [['ISD-88 VOICES', voices, 'The voices: every operator, filter and DAC of every note'], ['MXA-88 DESK', desk, 'The desk: inserts, EQ, strips, groups'],
    ['DSP-88 SENDS', r.sends || 0, 'The three send effects'], ['MASTER', r.master || 0, 'The master section and its limiter'],
    ['SEQUENCER AND ROUTES', Math.max(0, (r.total || 0) - known), 'The rest of the engine: the sequencer, routes, lanes, the clock']];
  if (r.worklet && r.worklet.blocks) rows.push(['THE PAGE\'S COPIES', Math.max(0, r.worklet.ms - (r.total || 0) * r.worklet.blocks / Math.max(1, r.blocks)), 'The browser\'s part: the sound copied out, the status in']);
  return rows;
};
// what the page's drawing reads
A.memoryParts = { VIEWS, MS, KINDS, KCOL, storeOf, B, itemLine, CPU, pct, load, peakPct, late, P, heat, parts };
})();
