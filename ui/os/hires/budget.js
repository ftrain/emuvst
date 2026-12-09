// STELLATE 88 system software: the budget (docs/STELLATE88.md section 22). The ISD-88's pool of operator slots in use
// (live, from the engine's status), the ROM and the RAM (and with EXPANDED the disk) from the engine's memory tally
// (Studio::memory, the command 'budget'); a small gauge HI-RES and LO-RES both draw (HI-RES's opens MEMORY, section 45); a track flashes when the budget
// takes one of its notes; EXPANDED, the memory card, as a machine setting. Defines V.budget, V.budgetGauge,
// V.stealFlash.
(function () {
'use strict';
const Host = window.S88Host;
/** @type {S88Model} */
const M = window.S88;
const G = window.S88G, K = window.S88K, V = window.S88V, C = window.S88C;
const B = M.BUDGET || { pool: 256, poolExpanded: 512, rom: 16 << 20, ram: 2 << 20, ramExpanded: 8 << 20 };
/** @type {{ at: number, busy: boolean, r: EngineBudget | null }} */
const mem = { at: 0, busy: false, r: null }; // the engine's tally, asked for once a second at most
/** @type {{ seen: number[], at: number[] }} */
const flash = { seen: [], at: [] };          // the budget's steals per track as last seen, and when each was last flashed
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
V.budget = () => {
  const st = M.status || /** @type {Partial<EngineStatus>} */ ({}), t = now();
  if (M.call && !mem.busy && t - mem.at > 1000) {
    mem.busy = true; mem.at = t;
    Promise.resolve(M.call('budget')).then(r => { if (r && typeof r === 'object') mem.r = r; }).catch(() => {}).then(() => { mem.busy = false; });
  }
  const ex = !!(M.song && M.song.machine && M.song.machine.expanded), r = mem.r && !!mem.r.expanded === ex ? mem.r : /** @type {Partial<EngineBudget>} */ ({}); // (a tally of the other machine: not yet)
  // a steal since the last look: that track flashes
  (st.stolen || []).forEach((n, i) => { if (flash.seen[i] != null && n > flash.seen[i]) flash.at[i] = t; flash.seen[i] = n; });
  // (the status's pool lags a card's change by a block or so: when it is the other machine's, the song's machine says)
  const stPool = st.slotsMax && (st.slotsMax > B.pool) === ex ? st.slotsMax : 0;
  return { slots: (st.slots || 0) | 0, pool: stPool || r.pool || (ex ? B.poolExpanded : B.pool), expanded: ex,
    rom: r.rom || B.rom, romUsed: r.romUsed || 0, ram: r.ram || (ex ? B.ramExpanded : B.ram), ramUsed: r.ramUsed || 0, disk: r.disk || 0, diskUsed: r.diskUsed || 0 };
};
// the tally as the engine last gave it, whole (the MEMORY page: items, cards, the period machine); V.budgetAsk: ask now
/** @returns {Partial<EngineBudget>} */
V.budgetRaw = () => { V.budget(); return mem.r || {}; };
if (window.S88Web) window.S88Web.budgetRaw = V.budgetRaw; // (the web engine asks it, SMART MIX off the audio thread)
V.budgetAsk = () => { mem.at = 0; };
// the track had a note taken by the budget in the last 300 ms
V.stealFlash = (/** @type {number} */ t) => now() - (flash.at[t] || -1e9) < 300;
const MB = (/** @type {number} */ b) => (b / 1048576).toFixed(b < 10485760 ? 1 : 0);
// three thin bars (four with the disk): the slots, the ROM, the RAM; red when the slots run out
/** @param {string} id @param {number} x @param {number} y @param {number} w @param {number} h @param {{ tell?: boolean }} [o] */
V.budgetGauge = (id, x, y, w, h, o = {}) => {
  const b = V.budget();
  /** @type {[number, string][]} */
  const rows = [[b.slots / Math.max(1, b.pool), 'play'], [b.romUsed / b.rom, 'g5'], [b.ramUsed / b.ram, 'select']];
  if (b.disk) rows.push([b.diskUsed / b.disk, 'select']);
  G.fill(x, y, w, h, 'well');
  const rh = Math.max(2, Math.floor((h - 2) / rows.length) - 1), stolen = (M.status && M.status.stolen || []).some((_, i) => V.stealFlash(i));
  rows.forEach(([f, col], i) => {
    const ry = y + 1 + i * (rh + 1), fw = Math.round((w - 2) * Math.min(1, Math.max(0, f)));
    G.fill(x + 1, ry, w - 2, rh, 'g8');
    G.fill(x + 1, ry, fw, rh, i === 0 ? (stolen || f >= 1 ? 'rec' : f > 0.8 ? 'amber' : col) : i >= 2 && f > 0.95 ? 'amber' : col);
  });
  const tip = 'Slots ' + b.slots + ' of ' + b.pool + ', ROM ' + MB(b.romUsed) + ' of ' + MB(b.rom) + ' MB, RAM ' + MB(b.ramUsed) + ' of ' + MB(b.ram) + ' MB' + (b.disk ? ', disk ' + MB(b.diskUsed) + ' of ' + MB(b.disk) + ' MB' : '');
  // (LO-RES: too small for a finger, so it only tells; the card is in the song menu)
  if (o.tell) K.region(x, y, w, h, { id, tip });
  else K.region(x, y, w, h, { id, cursor: 'finger', cmd: 'go.memory', tip, click: () => C.exec('go.memory') }); // (the MEMORY page: what is where)
};
// what a note of a patch takes, said
V.patchCost = (/** @type {Partial<Patch> | null | undefined} */ p) => M.patchCost ? M.patchCost(p) : 0;
C.defs('global', [
  // the card is the song's machine (song.machine.expanded): a song made with it plays with it anywhere; one undo step
  { id: 'machine.expanded', args: {}, label: 'EXPANDED', noIcon: 'a card: its label', on: c => !!(c.s.machine && c.s.machine.expanded),
    tip: c => (c.s.machine && c.s.machine.expanded) ? 'EXPANDED is in: twice the slots, 8 MB of RAM and a disk' : 'The EXPANDED card: twice the slots, 8 MB of RAM and a disk',
    gen: () => ({}), run: c => {
      const on = !(c.s.machine && c.s.machine.expanded); mem.at = 0;
      Host.say(on ? 'EXPANDED: ' + B.poolExpanded + ' slots, ' + MB(B.ramExpanded) + ' MB RAM' : 'PERIOD: ' + B.pool + ' slots, ' + MB(B.ram) + ' MB RAM');
      return [window.S88Ops.set(['machine'], Object.assign({}, c.s.machine || {}, { expanded: on ? 1 : 0 }))];
    } },
]);
})();
