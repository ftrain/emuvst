// STELLATE 88 page: MOD. Four LFOs (their shapes drawn; bars, no knobs), the mod envelope, and the mod matrix: up to
// sixteen routes from a source to a destination, listed by what they move (Paul: "clustered by voice": each operator,
// A B C D, then the whole voice, the filter, the amp, the envelopes, the LFOs, the DAC, the singer, the track's strip,
// the inserts: M.DEST_GROUPS), a + for each group to add a route there. Everything continuous is a destination
// (section 15, M.DESTS): a route's destination is picked as a group, then a parameter in it. The selected track's
// sound (on a drum track, the selected pad's).
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops;
V.add({ key: 'mod', name: 'MOD', icon: 'pMod', tip: 'Modulation: four LFOs, the mod envelope and the mod matrix, by what each route moves', draw });
const rnd = (r, n) => Math.floor(r() * n);
const NL = () => M.NUM_LFOS || 4, NR = () => M.MAX_ROUTES || 16;
const PP = c => c.drum ? ['tracks', c.t, 'kit', Math.min(U.pad, (c.tr.kit || []).length - 1)] : ['tracks', c.t, 'patch'];
const patchOf = c => O.get(c.s, PP(c)) || {};
const lfoV = (key, extra) => Object.assign({ path: (c, a) => PP(c).concat('lfo', a.k, key) }, extra);
const routeV = (key, extra) => Object.assign({ path: (c, a) => PP(c).concat('mod', a.k, key) }, extra);
const hasLfo = (c, a) => !!(patchOf(c).lfo || [])[a.k];
const hasRoute = (c, a) => !!(patchOf(c).mod || [])[a.k];
const GROUPS = () => M.MOD_GROUPS || [];
const groupOf = m => (M.modGroupOf ? M.modGroupOf(m.dst) : -1);
const dstId = m => M.destId ? M.destId(m.dst) : m.dst;
const assigned = m => !!m && (dstId(m) !== 'OFF' || m.src > 0 || m.amt !== 0); // a route in use (an empty one is a free slot)
const SRC_SHORT = ['OFF', 'MENV', 'LFO1', 'LFO2', 'GLFO', 'VEL', 'KEY', 'WHEEL', 'RAND', 'AENV', 'LANE', 'SING', 'LFO3', 'LFO4'];
const groupDests = g => (GROUPS()[g] || { dsts: [] }).dsts;
const GSHORT = { 'OP A': 'OP A', 'OP B': 'OP B', 'OP C': 'OP C', 'OP D': 'OP D', VOICE: 'VOICE', FILTER: 'FILTER', AMP: 'AMP', ENVELOPES: 'ENVS', LFOS: 'LFOS', DAC: 'DAC', SPEECH: 'SING', 'TRACK/MIX': 'MIX', INSERTS: 'INS' };
// where a new route goes: the first free slot, else a new one (twelve at most)
const freeSlot = c => { const mod = patchOf(c).mod || []; const k = mod.findIndex(m => !assigned(m)); return k >= 0 ? k : mod.length < NR() ? mod.length : -1; };
C.defs('mod', [
  { id: 'mod.init', label: 'INIT MODULATION', short: 'INIT', icon: 'init', tip: 'Init the modulation: LFOs, envelope and routes back to plain', gen: () => ({}),
    run: c => { const f = D.initPatch(), P = PP(c); return [O.set(P.concat('lfo'), M.patch({}).lfo), O.set(P.concat('mod'), f.mod), O.set(P.concat('menv'), f.menv)]; } },
  { id: 'lfo.shape', label: 'LFO SHAPE', short: 'SHAPE', noIcon: 'a choice', when: hasLfo, tip: 'The shape', value: lfoV('shape', { choices: () => M.LFO_SHAPES }), gen: (c, r) => ({ k: rnd(r, NL()), value: rnd(r, 12) }) },
  { id: 'lfo.sync', label: 'LFO SYNC', short: 'SYNC', noIcon: 'a choice', when: hasLfo, tip: 'FREE runs at its rate; anything else locks to the tempo', value: lfoV('sync', { choices: () => D.SYNCS }), gen: (c, r) => ({ k: rnd(r, NL()), value: rnd(r, 13) }) },
  { id: 'lfo.rate', label: 'LFO RATE', short: 'RATE', noIcon: 'a slider', when: hasLfo, tip: 'Rate (free): 0.02 Hz to 80 Hz', value: lfoV('rate'), gen: (c, r) => ({ k: rnd(r, NL()), value: rnd(r, 128) }) },
  { id: 'lfo.delay', label: 'LFO DELAY', short: 'DELAY', noIcon: 'a slider', when: hasLfo, tip: 'Fade in after the note starts', value: lfoV('delay', { max: 5000, step: 10, fmt: K.ms }), gen: (c, r) => ({ k: rnd(r, NL()), value: rnd(r, 5000) }) },
  { id: 'lfo.retrig', label: 'KEY SYNC', short: 'KEY', noIcon: 'its label', when: hasLfo, on: (c, a) => !!O.get(c.s, PP(c).concat('lfo', a.k, 'retrig')), tip: 'Restart with each note', gen: (c, r) => ({ k: rnd(r, NL()) }), run: (c, a) => { const p = PP(c).concat('lfo', a.k, 'retrig'); return [O.set(p, O.get(c.s, p) ? 0 : 1)]; } },
  { id: 'lfo.uni', label: 'UNIPOLAR', short: 'UNI', noIcon: 'its label', when: hasLfo, on: (c, a) => !!O.get(c.s, PP(c).concat('lfo', a.k, 'uni')), tip: 'Unipolar: 0 to 1 instead of -1 to 1', gen: (c, r) => ({ k: rnd(r, NL()) }), run: (c, a) => { const p = PP(c).concat('lfo', a.k, 'uni'); return [O.set(p, O.get(c.s, p) ? 0 : 1)]; } },
  { id: 'mod.src', label: 'ROUTE SOURCE', noIcon: 'a choice', when: hasRoute, tip: (c, a) => 'Route ' + (a.k + 1) + ': the source', value: routeV('src', { choices: () => M.MOD_SRCS }), gen: (c, r) => ({ k: rnd(r, 6), value: rnd(r, M.MOD_SRCS.length) }) },
  { id: 'mod.group', label: 'ROUTE DESTINATION GROUP', noIcon: 'a choice', when: hasRoute, tip: (c, a) => 'Route ' + (a.k + 1) + ': what it moves, the group (an operator, the voice, the filter ... the track, the inserts)',
    gen: (c, r) => ({ k: rnd(r, 6), value: rnd(r, GROUPS().length) }), run: (c, a) => { const ds = groupDests(a.value); return ds.length ? [O.set(PP(c).concat('mod', a.k, 'dst'), ds[0])] : []; } },
  { id: 'mod.dst', label: 'ROUTE DESTINATION', noIcon: 'a choice', when: (c, a) => hasRoute(c, a) && !!(M.destOf && M.destOf(a.value)),
    tip: (c, a) => { const d = M.destOf && M.destOf(dstId((patchOf(c).mod || [])[a.k] || {})); return 'Route ' + (a.k + 1) + ': what it moves' + (d && d.scope === 'track' ? ' (the track\'s: a voice\'s source reads its most recent voice)' : ''); },
    gen: (c, r) => ({ k: rnd(r, 6), value: M.DESTS[1 + rnd(r, M.DESTS.length - 1)].id }), run: (c, a) => [O.set(PP(c).concat('mod', a.k, 'dst'), a.value)] },
  { id: 'mod.amt', label: 'ROUTE AMOUNT', short: 'AMOUNT', noIcon: 'a slider', when: hasRoute, tip: 'How much, either way', value: routeV('amt', { fmt: v => K.signed(Math.round(v)) }), gen: (c, r) => ({ k: rnd(r, 6), value: rnd(r, 201) - 100 }) },
  { id: 'mod.add', label: 'ADD A ROUTE', icon: 'plus', when: (c, a) => !!GROUPS()[a.g] && freeSlot(c) >= 0,
    tip: (c, a) => 'A new route to ' + (GROUPS()[a.g] ? GROUPS()[a.g].name : '') + ' (from LFO 1; set its source and amount)', gen: (c, r) => ({ g: rnd(r, GROUPS().length) }),
    run: (c, a) => {
      const k = freeSlot(c), mod = patchOf(c).mod || [], P = PP(c).concat('mod');
      const r = { src: 2, dst: groupDests(a.g)[0] || 'OFF', amt: 0 };
      return k < mod.length ? [O.set(P.concat(k), r)] : [O.insert(P, k, r)];
    } },
  { id: 'mod.remove', label: 'REMOVE THE ROUTE', icon: 'trash', when: (c, a) => assigned((patchOf(c).mod || [])[a.k]), tip: (c, a) => 'Remove route ' + (a.k + 1) + ' (undo brings it back)',
    gen: (c, r) => { const mod = patchOf(c).mod || []; const ks = mod.map((m, k) => assigned(m) ? k : -1).filter(k => k >= 0); return { k: ks.length ? ks[rnd(r, ks.length)] : 0 }; },
    run: (c, a) => [O.set(PP(c).concat('mod', a.k), { src: 0, dst: 'OFF', amt: 0 })] },
]);

function draw(r) {
  const pt = V.patch();
  const c = V.header(r, 'MOD', 'pMod', G.tc(U.track, 'd'));
  K.label('md.p', r.x + 120, r.y + 13, 300, pt.name + (V.drum() ? ' · PAD ' + (U.pad + 1) : ''), 'white');
  K.button('md.init', r.x + r.w - 96, r.y + 4, 90, 18, { cmd: 'mod.init' });
  const n = NL(), cs = K.cols(c.x + 6, c.w - 12, Array(n).fill('1fr').concat(['1.15fr']), 6), ph = 168;
  for (let k = 0; k < n; ++k) lfo(pt, k, cs[k][0], c.y, cs[k][1], ph);
  const er = K.panel(cs[n][0], c.y, cs[n][1], ph, 'MOD ENVELOPE', { col: 'g3', icon: 'pMod' });
  V.envBox(pt.menv, 'md.env', er.x, er.y, er.w, er.h - 4, 't3', 'menv');
  matrix(pt, c.x + 6, c.y + ph + 8, c.w - 12, c.h - ph - 12);
}
// who reads LFO k (a dot on its title when a route does)
const readers = (pt, k) => (pt.mod || []).filter(m => m.amt && dstId(m) !== 'OFF' && m.src === M.MOD_SRCS.indexOf('LFO ' + (k + 1))).length;
function lfo(pt, k, x, y, w, h) {
  const L = (pt.lfo || [])[k] || M.lfo(), used = readers(pt, k);
  const r = K.panel(x, y, w, h, 'LFO ' + (k + 1) + (used ? ' · ' + used + (used > 1 ? ' ROUTES' : ' ROUTE') : ''), { col: used ? 't3' : 'g3', icon: 'pMod' });
  const gh = 30; G.well(r.x, r.y, r.w, gh, 'well');
  const pts = []; for (let i = 0; i <= 80; ++i) { const p = (i / 80 * 2) % 1; let v = 0; try { v = M.lfoShapeAt ? M.lfoShapeAt(L.shape, p || 0.0001) : Math.sin(p * 6.28); } catch (e) { v = 0; } pts.push([Math.round(r.x + 3 + i / 80 * (r.w - 6)), Math.round(r.y + gh / 2 - v * (gh / 2 - 4))]); }
  G.fill(r.x, r.y + gh / 2, r.w, 1, 'wellLine2'); G.poly(pts, used ? 't3' : 'g6', 2);
  K.region(r.x, r.y, r.w, gh, { id: 'md.lfo' + k + '.g', tip: 'Two cycles of LFO ' + (k + 1) });
  const A = { k }, rh = 20; let yy = r.y + gh + 5;
  K.pick('md.l' + k + '.shape', r.x, yy, r.w, 18, Object.assign(C.bind('lfo.shape', A, { lw: 42 }), { cols: 2 })); yy += rh;
  K.pick('md.l' + k + '.sync', r.x, yy, r.w, 18, Object.assign(C.bind('lfo.sync', A, { lw: 42 }), { cols: 2 })); yy += rh;
  if (!L.sync) K.slider('md.l' + k + '.rate', r.x, yy, r.w, 18, C.bind('lfo.rate', A, { lw: 42, vw: 28, col: 't3' }));
  else K.label('md.l' + k + '.rl', r.x + 4, yy + 9, r.w - 8, 'RATE: ' + D.SYNCS[L.sync], 'g4', 'small');
  yy += rh;
  K.slider('md.l' + k + '.delay', r.x, yy, r.w, 18, C.bind('lfo.delay', A, { lw: 42, vw: 40, col: 't3' })); yy += rh;
  K.button('md.l' + k + '.retrig', r.x, yy, r.w / 2 - 2, 18, { cmd: 'lfo.retrig', args: A });
  K.button('md.l' + k + '.uni', r.x + r.w / 2 + 2, yy, r.w / 2 - 2, 18, { cmd: 'lfo.uni', args: A });
}
// the matrix: a column of groups (each a header with its + and its routes), flowing into a second column
// the matrix over the panel's whole width: a card for each group (its header, its +, its routes), OP A..D across the
// top as four columns (as the operators on SOUND), the other groups below, each into the shortest column
function matrix(pt, x, y, w, h) {
  const used = (pt.mod || []).filter(assigned).length;
  const r = K.panel(x, y, w, h, 'MOD MATRIX · ' + used + ' OF ' + NR() + ' ROUTES, BY WHAT THEY MOVE', { col: 'g3', icon: 'link' });
  const gs = GROUPS(), mod = pt.mod || [];
  const byGroup = gs.map(() => []), loose = [];
  mod.forEach((m, k) => { if (!assigned(m)) return; const g = groupOf(m); (g >= 0 ? byGroup[g] : loose).push(k); });
  const ncol = 4, gap = 8, cw = (r.w - gap * (ncol - 1)) / ncol, hh = 16, rh = 38, cg = 4, bottom = r.y + r.h - 1;
  const colY = Array(ncol).fill(r.y), X = c => r.x + c * (cw + gap);
  const shortest = (not = -1) => { let c = -1; for (let i = 0; i < ncol; ++i) if (i !== not && (c < 0 || colY[i] < colY[c])) c = i; return c; };
  const group = (gi, force) => { // its header, then its routes (a long group goes on in the next column)
    const ks = gi < 0 ? loose : byGroup[gi];
    let c = force != null ? force : shortest();
    if (colY[c] + hh > bottom) return;
    header(gi, X(c), colY[c], cw, ks.length); colY[c] += hh;
    ks.forEach(k => {
      if (colY[c] + rh > bottom) { const n = shortest(c); if (colY[n] + hh + rh > bottom) return; c = n; cont(gi, X(c), colY[c], cw); colY[c] += hh; }
      route(mod[k], k, X(c), colY[c], cw); colY[c] += rh;
    });
    colY[c] += cg;
  };
  gs.forEach((g, gi) => { if (gi < 4) group(gi, gi); }); // OP A..D, one a column
  gs.forEach((g, gi) => { if (gi >= 4) group(gi); });
  if (loose.length) group(-1);
}
function cont(gi, x, y, w) { // a group going on in another column
  const g = GROUPS()[gi];
  G.fill(x, y + 1, w, 14, 'g11');
  K.label('md.gc' + gi, x + 5, y + 8, w - 10, (gi < 0 ? 'NOT ROUTED' : g.name) + ' (ON)', 'white', 'small');
}
function header(gi, x, y, w, n) {
  const g = GROUPS()[gi];
  G.fill(x, y + 1, w, 14, n ? 'g11' : 'g12');
  K.label('md.gh' + gi, x + 5, y + 8, w - 40, gi < 0 ? 'NOT ROUTED' : g.name, n ? 'white' : 'g5', 'small');
  if (gi >= 0) K.button('md.add' + gi, x + w - 28, y + 1, 28, 14, { cmd: 'mod.add', args: { g: gi }, icon: 'plus', iconSize: 12, label: '' });
}
// a route, two lines: its source to its parameter; its group, its amount, its remove
function route(m, k, x, y, w) {
  const A = { k }, on = m.src && dstId(m) !== 'OFF' && m.amt, id = dstId(m), gi = groupOf(m), ds = gi >= 0 ? groupDests(gi) : [];
  G.fill(x, y + 1, w, 36, on ? 'g13' : 'g12');
  if (U.modFocus === k) G.frame(x - 1, y, w + 2, 38, 'amber', 2); // (the route a MODULATE just made)
  K.label('md.mn' + k, x + 3, y + 10, 14, String(k + 1), 'g5', 'small');
  const c1 = K.cols(x + 17, w - 19, ['1fr', 10, '1.3fr'], 3), c2 = K.cols(x + 17, w - 19, ['0.8fr', '1.4fr', 16], 3), y1 = y + 2, y2 = y + 20;
  K.pick('md.src' + k, c1[0][0], y1, c1[0][1], 16, Object.assign(C.bind('mod.src', A), { label: undefined, cols: 2, short: v => SRC_SHORT[v] || '' }));
  G.icon('right', c1[1][0] - 1, y1 + 2, 'g4');
  K.pick('md.dst' + k, c1[2][0], y1, c1[2][1], 16, { cmd: 'mod.dst', args: A, tip: C.tipOf('mod.dst', Object.assign({ value: id }, A)), opts: ds.map(x => V.destLabel(x, null, true)), get: () => ds.indexOf(id),
    set: i => C.exec('mod.dst', { k, value: ds[i] }), cols: ds.length > 12 ? 3 : 2, none: '—', menuW: 170, short: i => (M.destShort(ds[i] || '') || '').replace('SAMPLE ', '').slice(0, 6) });
  K.pick('md.grp' + k, c2[0][0], y2, c2[0][1], 16, { cmd: 'mod.group', args: A, tip: C.tipOf('mod.group', A), opts: GROUPS().map(g => GSHORT[g.id] || g.id), get: () => gi, set: i => C.exec('mod.group', { k, value: i }), cols: 2, none: '—', menuW: 120, short: i => (GSHORT[(GROUPS()[i] || {}).id] || '').slice(0, 4) });
  K.slider('md.amt' + k, c2[1][0], y2, c2[1][1], 16, C.bind('mod.amt', A, { lw: 0, vw: 28, col: 't3', label: undefined }));
  K.button('md.rm' + k, c2[2][0], y2 + 1, c2[2][1], 14, { cmd: 'mod.remove', args: A, icon: 'trash', iconSize: 12, label: '' });
}

// ======================================================================= MODULATE and AUTOMATE, from any control (section 15)
// A control bound to a command whose value is a destination says so (C.bind asks V.destFor): {id: a M.DESTS id, t: the
// track it belongs to}. A right-click on it: MODULATE (a route to it, from the first free LFO, a modest amount; MOD
// opens on it) and AUTOMATE (a lane for it in the track's pattern; NOTES opens on it). A cyan M marks a control that a
// route moves; its tooltip says which.
const OPKEY = { level: 'LEVEL', fine: 'FINE', ratio: 'RATIO', hz: 'HZ', fb: 'FB', detune: 'DETUNE', pan: 'PAN', pw: 'PW', bend: 'BEND', pos: 'TABLE X', posY: 'TABLE Y', posZ: 'TABLE Z',
  start: 'SAMPLE START', vel: 'VELOCITY', vowel: 'VOWEL', cons: 'CONSONANTS', breath: 'BREATH', damp: 'DAMP', snap: 'SNAP' };
const PATCHKEY = { cut: 'CUTOFF', res: 'RESONANCE', drive: 'DRIVE', fenv: 'ENV', keytrack: 'KEYTRACK', grit: 'GRIT', glide: 'GLIDE', width: 'WIDTH', accent: 'ACCENT', slop: 'SLOP',
  level: 'PATCH LEVEL', age: 'AGE', bits: 'BITS', rate: 'RATE', crush: 'CRUSH' };
const PERFKEY = { LEVEL: 'LEVEL', PAN: 'PAN', CUTOFF: 'CUTOFF', RES: 'RESONANCE', DRIVE: 'DRIVE', ENV: 'ENV', AGE: 'AGE', SENDA: 'SEND A', SENDB: 'SEND B', SENDC: 'SEND C',
  EQLO: 'EQ LOW', EQMID: 'EQ MID', EQMIDF: 'EQ MID FREQ', EQHI: 'EQ HIGH' };
const VOICEKEY = { 'voice.vowel': 'VOWEL', 'voice.cons': 'CONSONANTS', 'voice.breath': 'BREATH', 'voice.wavePos': 'TABLE Z' };
const SPEECHKEY = { 'voice.rate': 'SPEECH RATE', 'voice.vib': 'SPEECH VIB' };
// the singing voice's (section 21): the patch's first VOICE operator's
const SINGKEY = { 'voice.len': 'TRACT LENGTH', 'voice.rd': 'RD', 'voice.effort': 'EFFORT', 'voice.ring': 'RING', 'voice.open': 'OPEN', 'voice.tongue': 'TONGUE', 'voice.nasal': 'NASAL',
  'voice.growl': 'GROWL', 'voice.fry': 'FRY', 'voice.vibRate': 'VIB RATE', 'voice.vibDelay': 'VIB DELAY', 'voice.vibReg': 'VIB REGULARITY', 'voice.scoop': 'SCOOP', 'voice.overshoot': 'OVERSHOOT',
  'voice.diction': 'DICTION', 'voice.legato': 'LEGATO', 'voice.shape': 'SHAPE', 'voice.engine': 'ENGINE', 'voice.pull': 'VOWEL PULL', 'voice.inhale': 'BREATH SYNC', 'voice.whistle': 'WHISTLE',
  'voice.wharm': 'WHISTLE N', 'voice.just': 'JUST', 'voice.scatter': 'SCATTER', 'voice.spread': 'SPREAD', 'voice.blend': 'BLEND', 'voice.stage': 'STAGE' };
const OPN = 'ABCD';
V.destFor = (cmd, a = {}) => {
  if (!M.destOf || !M.song) return null;
  let id = null, t = a.t != null ? a.t : U.track;
  if (cmd === 'op.value' && OPKEY[a.key]) id = 'OP ' + OPN[a.k | 0] + ' ' + OPKEY[a.key];
  else if (cmd === 'env.value' && a.where === 'op') id = 'OP ' + OPN[a.k | 0] + ' ENV ' + String(a.key).toUpperCase();
  else if (cmd === 'env.value' && a.where === 'menv') id = 'MOD ENV ' + String(a.key).toUpperCase();
  else if (cmd === 'patch.value' && PATCHKEY[a.key]) id = PATCHKEY[a.key];
  else if (cmd === 'perform.gesture' && PERFKEY[a.k]) id = PERFKEY[a.k];
  else if (cmd === 'track.level' || cmd === 'track.pan') id = cmd === 'track.level' ? 'LEVEL' : 'PAN';
  else if (cmd === 'track.send') id = 'SEND ' + 'ABC'[a.k | 0];
  else if (cmd === 'insert.param' && a.k >= 0 && a.k < 4) id = 'INSERT ' + ((a.slot | 0) + 1) + ' P' + (a.k + 1);
  else if (cmd === 'insert.mix') id = 'INSERT ' + ((a.slot | 0) + 1) + ' MIX';
  else if (cmd === 'lfo.rate' || cmd === 'lfo.delay') id = 'LFO ' + ((a.k | 0) + 1) + (cmd === 'lfo.rate' ? ' RATE' : ' DELAY');
  else if (VOICEKEY[cmd]) { const k = (V.patch().ops || []).findIndex(o => o && o.type === 'VOICE'); if (k >= 0) id = 'OP ' + OPN[k] + ' ' + VOICEKEY[cmd]; }
  else if (SPEECHKEY[cmd]) id = SPEECHKEY[cmd];
  else if (SINGKEY[cmd]) id = SINGKEY[cmd];
  return id && M.destOf(id) ? { id, t } : null;
};
// a destination as a person reads it: an insert's parameter by the insert it is (INSERT 1 · TRANCE GATE · RATE)
V.destLabel = (id, t, short) => {
  const m = /^INSERT (\d) (P(\d)|MIX)$/.exec(id || ''), tr = M.song && M.song.tracks[t != null ? t : U.track];
  if (m && tr) { const ins = (V.inserts ? V.inserts(tr) : tr.inserts || [])[+m[1] - 1]; if (ins) { const q = m[3] ? ((D.insertDef(ins.type).params || [])[+m[3] - 1] || {}).label : 'MIX'; return (short ? 'INS ' + m[1] : 'INSERT ' + m[1]) + ' · ' + ins.type + ' · ' + (q || 'P' + m[3]); } }
  return short && M.destShort ? M.destShort(id) : id;
};
const patchOfT = t => { const tr = M.song.tracks[t]; return tr ? (tr.mode === 3 && tr.kit ? tr.kit[Math.min(U.pad, tr.kit.length - 1)] : tr.patch) : null; };
const PPt = t => { const tr = M.song.tracks[t]; return tr.mode === 3 ? ['tracks', t, 'kit', Math.min(U.pad, (tr.kit || []).length - 1)] : ['tracks', t, 'patch']; };
const routesTo = dest => { const p = patchOfT(dest.t); return ((p && p.mod) || []).map((m, k) => [m, k]).filter(([m]) => assigned(m) && dstId(m) === dest.id && m.src > 0 && m.amt !== 0); };
V.routesTo = routesTo;
const LFO_SRCS = [2, 3, 12, 13]; // LFO 1 .. 4 in M.MOD_SRCS
K.destHook = {
  routes: dest => routesTo(dest).map(([m, k]) => M.MOD_SRCS[m.src] + ' ' + K.signed(Math.round(m.amt)) + ' (route ' + (k + 1) + ')'),
  menu: (dest, x, y) => V.destMenu(dest, x, y, []),
};
// the menu a right-click opens on a destination: MODULATE, AUTOMATE (and what the control adds of its own)
V.destMenu = (dest, x, y, extra) => {
  const items = extra.concat([{ cmd: 'mod.modulate', args: { dst: dest.id, t: dest.t } }, { cmd: 'lane.automate', args: { dst: dest.id, t: dest.t } }]);
  C.exec('menu.dest', { open: () => K.openMenu('dest.menu', x, y, 240, items.map(it => it.sep ? it : Object.assign(C.itemOpts(it.cmd, it.args), it)), -1, i => { const it = items[i]; if (it && it.cmd) C.exec(it.cmd, it.args); }, null, 'menu.dest') });
};
const okDest = (c, a) => !!M.destOf(a.dst) && a.dst !== 'OFF' && !!c.s.tracks[a.t != null ? a.t : c.t];
const anyDest = (c, r) => { const ds = M.DESTS.filter(x => x.id !== 'OFF'); return { dst: ds[rnd(r, ds.length)].id, t: rnd(r, c.s.tracks.length) }; };
C.defs('global', [
  { id: 'menu.dest', label: 'MODULATE OR AUTOMATE', icon: 'caret', tip: 'Right-click a control: modulate it (a route) or automate it (a lane)', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'mod.modulate', label: (c, a) => 'MODULATE ' + V.destLabel(a.dst, a.t) + '…', icon: 'pMod', when: (c, a) => okDest(c, a) && (patchOfT(a.t != null ? a.t : c.t) || {}).mod != null,
    tip: (c, a) => 'A route that moves ' + V.destLabel(a.dst, a.t) + ', from the first free LFO, a little; then MOD opens to shape it', gen: anyDest,
    run: (c, a) => {
      const t = a.t != null ? a.t : c.t; if (t !== U.track) V.selectTrack(t);
      const p = patchOfT(t), mod = p.mod || [], used = new Set(mod.filter(assigned).map(m => m.src)), src = LFO_SRCS.find(x => !used.has(x)) || 2;
      const k = mod.findIndex(m => !assigned(m)), at = k >= 0 ? k : mod.length; if (at >= NR()) { K.say('Sixteen routes is the most: free one on MOD'); return []; }
      const r = { src, dst: a.dst, amt: 25 }, P = PPt(t).concat('mod');
      K.say(M.MOD_SRCS[src] + ' now moves ' + V.destLabel(a.dst, t) + ' (route ' + (at + 1) + ', +25): shape it here on MOD');
      V.go('mod'); U.modFocus = at;
      return at < mod.length ? [O.set(P.concat(at), r)] : [O.insert(P, at, r)];
    } },
  { id: 'lane.automate', label: (c, a) => 'AUTOMATE ' + V.destLabel(a.dst, a.t), icon: 'pPattern', when: okDest,
    tip: (c, a) => 'A lane in the pattern playing that moves ' + V.destLabel(a.dst, a.t) + ' step by step; NOTES opens on it', gen: anyDest,
    run: (c, a) => {
      const t = a.t != null ? a.t : c.t; if (t !== U.track) V.selectTrack(t);
      const tr = c.s.tracks[t], pi = tr.cur, pat = tr.patterns[pi], j = pat.lanes.findIndex(l => l.dst === a.dst);
      V.go('notes');
      if (j >= 0) { U.roll.lane = j; K.say('Its lane is here'); return []; }
      if (pat.lanes.length >= 32) { K.say('Thirty-two lanes is the most'); return []; }
      U.roll.lane = pat.lanes.length; K.say('A lane for ' + V.destLabel(a.dst, t) + ': draw it');
      return window.S88Edits.addLane(c.s, t, pi, a.dst);
    } },
]);
V.modLo = { GROUPS, groupOf, groupDests, assigned, dstId, SRC_SHORT, NL, NR }; // (LO-RES's MOD lists the same routes)
})();
