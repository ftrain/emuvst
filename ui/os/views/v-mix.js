// STELLATE 88 page: MIX. A strip a track, each the same width however many tracks there are (blank to the right
// when there are few; scrolled when they do not fit): up to three inserts in series, the strip EQ, the sends, the pan,
// the level and the meter, all bars played like PERFORM (a move RECORDs into the pattern as a lane), and the MXA-88's view of the track (its role, five bands, the drive and resonance
// compensation), live from the engine's status. The selected insert slot's editor (with
// the trance gate's sixteen steps), the MXA-88 master (song.mix: glue, tape, mono bass, the limiter, and
// the loudness, true peak and limiter readouts above), the DSP-88's three send effects as a chain (docs/STELLATE88.md
// 3.1: drawn in the chain's order, each feeding the next by its FEED; dragged by the title to reorder).
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops, Doc = window.S88Doc;
const clamp = Host.clamp;
V.add({ key: 'mix', name: 'MIX', icon: 'pMix', tip: 'Levels, sends, inserts, effects and the master', draw });
const SEND_COL = ['t3', 't5', 't6'];
// a strip's width: the room for the machine's eight, the same however many there are (MIX has no track list beside
// it: the strips are the tracks, V.WIDE). Never under 48, the narrowest a strip reads at
let STRIP = 48;
const STRIP_MIN = 48, STRIP_MAX = 120;
const rnd = (r, n) => Math.floor(r() * n);
const T = (c, a) => c.s.tracks[a.t];
// (section 35: an insert of a track {t, slot}, a GROUP {g, slot} or a pad's strip {t, pad, slot 0}: v-desk.js)
const ins = (c, a) => V.insOwner(c, a) ? V.insList(c.s, a)[a.slot] : undefined;
const trackOnly = a => a.g == null && a.pad == null;
const tg = (c, r) => rnd(r, c.s.tracks.length);
// every insert that has a KEY (a VOCODER), as {t, slot}
const withSlot = (c, r) => { const t = tg(c, r), n = V.inserts(c.s.tracks[t]).length; return n ? { t, slot: rnd(r, n) } : null; };
const editSlot = (a, fn) => V.insOps(M.song, a, list => { list[a.slot] = fn(Object.assign({}, list[a.slot])); return list; });
const COL = { OFF: 'g8', 'TRANCE GATE': 't3', CHOPPER: 't0', FILTER: 't4', DRIVE: 't1', CRUSHER: 't5', AUTOPAN: 't6', COMPRESSOR: 't2', TRANSIENT: 't7', 'NOISE GATE': 'amber' };
const SHORT = { 'TRANCE GATE': 'GATE', CHOPPER: 'CHOP', FILTER: 'FILT', DRIVE: 'DRIV', CRUSHER: 'CRSH', AUTOPAN: 'PAN', COMPRESSOR: 'COMP', TRANSIENT: 'TRNS', 'NOISE GATE': 'NGATE', OFF: 'OFF' };
V.insCol = type => COL[type] || 'g8';
V.insShort = (type, w) => G.tw(type, 'small') <= w ? type : SHORT[type] || type;
const S = window.S88Schema;
const ROLES = () => M.ROLES || ['AUTO', 'DRUMS', 'BASS', 'LEAD', 'VOICE', 'PAD', 'KEYS', 'OTHER'];
const ROLE_SHORT = { AUTO: 'AUTO', DRUMS: 'DRUMS', BASS: 'BASS', LEAD: 'LEAD', VOICE: 'VOICE', PAD: 'PAD', KEYS: 'KEYS', OTHER: 'OTHER' };
const mixOf = s => Object.assign(M.MIX_DEFAULTS ? M.MIX_DEFAULTS() : {}, s.mix || {});
// the engine's MXA-88 status (M.status.mix), for a track or the master
const mixStat = (k, t) => { const m = M.status && M.status.mix; if (!m || m[k] == null) return null; return t == null ? m[k] : m[k][t]; };
const dbf = v => (v > 0 ? '+' : '') + (Math.round(v * 10) / 10).toFixed(1);
// song.mix's values: [key, label, short, tip, fmt]; and its switches
const MIXV = [
  ['glue', 'GLUE', 'GLUE', 'Glue compressor on the master', K.pct],
  ['tape', 'TAPE', 'TAPE', 'Tape saturation on the master', K.pct],
  ['gain', 'MIX GAIN', 'GAIN', 'Gain into the master, in dB', dbf],
  ['monoHz', 'MONO BELOW', 'HZ', 'Below this the bass is mono', v => Math.round(v) + ' Hz'],
  ['ceiling', 'CEILING', 'CEIL', 'Limiter ceiling, dB true peak', v => dbf(v)],
  ['bits', 'OUTPUT BITS', 'BITS', 'Output bit depth', v => String(v)],
];
const MIXB = [
  ['monoBass', 'MONO BASS', 'MONO', 'Bass in mono below the set frequency'],
  ['comp', 'COMPENSATION', 'COMP', 'Keeps the level steady as drive and resonance change'],
  ['limiter', 'LIMITER', 'LIMIT', 'True-peak limiter on the output'],
  ['dither', 'DITHER', 'DITH', 'Dither the output'],
];
const cutOf = tr => ((tr && tr.eq) || {}).cut || 0;
V.cutText = v => v > 0 ? (M.eqCutHz(v) >= 99.5 ? Math.round(M.eqCutHz(v)) : Math.round(M.eqCutHz(v) * 10) / 10) + ' HZ' : 'OFF';
// a VOCODER's KEY choices: NONE, then every track (its own refused: it cannot hear itself)
const newInsert = type => Object.assign(M.insert ? M.insert({ type }) : { type, p: [50, 50, 50, 50], steps: 0xFFFF, mix: 100 }, { on: 1 });
// a control bound to an insert's value (the inserts are written whole: the list, and the first as insert)
const ib = (id, args, get, extra) => Object.assign({ cmd: id, args, get, set: v => C.exec(id, Object.assign({}, args, { value: v })), tip: C.tipOf(id, args), dest: V.destFor ? V.destFor(id, args) : null }, extra);

// lanes and routes that address an insert by its place ('INSERT 2 P3'): when inserts move, they follow (a new
// number), and those of an insert that leaves the track go: its routes with it to the other track, its lanes away
const INS_RE = /^INSERT (\d) (P\d|MIX)$/;
const MAX_INS = 3; // a track's insert slots: INSERT 1..3 are the destinations there are (Dests.cpp, M.DESTS)
function remapRefs(s, t, map0) {
  const ops = [], tr = s.tracks[t], gone = { lanes: 0, routes: [] };
  // a reference renumbered past the last slot (a stale lane or route on a slot the track no longer fills, pushed along by
  // an insert put in before it) has no destination to address: it goes, as one on a removed insert does
  const map = n => { const nn = map0(n); return nn > MAX_INS ? 0 : nn; };
  tr.patterns.forEach((p, pi) => { let ch = false; const l2 = [];
    (p.lanes || []).forEach(l => { const m = INS_RE.exec(l.dst || ''); if (!m) { l2.push(l); return; } const nn = map(+m[1]); if (!nn) { ch = true; gone.lanes++; return; } if (nn !== +m[1]) { ch = true; l2.push(Object.assign({}, l, { dst: 'INSERT ' + nn + ' ' + m[2] })); } else l2.push(l); });
    if (ch) ops.push(O.set(['tracks', t, 'patterns', pi, 'lanes'], l2)); });
  const pp = tr.mode === 3 ? (tr.kit || []).map((k, i) => ['kit', i]) : [['patch']];
  for (const path of pp) { const P = O.get(tr, path); if (!P || !Array.isArray(P.mod)) continue; let ch = false;
    const mod2 = P.mod.map(r => { const m = INS_RE.exec(typeof r.dst === 'string' ? r.dst : ''); if (!m) return r; const nn = map(+m[1]); if (nn === +m[1]) return r; ch = true; if (!nn) { gone.routes.push(Object.assign({}, r, { part: m[2] })); return { src: 0, dst: 'OFF', amt: 0 }; } return Object.assign({}, r, { dst: 'INSERT ' + nn + ' ' + m[2] }); });
    if (ch) ops.push(O.set(['tracks', t].concat(path, 'mod'), mod2)); }
  return { ops, gone };
}
// routes that came with an insert, into the other track's sound (its free route slots), addressing it where it lands
function carryRoutes(s, t, n, routes) {
  if (!routes.length) return { ops: [], n: 0 };
  const tr = s.tracks[t], path = tr.mode === 3 ? ['kit', Math.min(U.pad, (tr.kit || []).length - 1)] : ['patch'], P = O.get(tr, path); if (!P) return { ops: [], n: 0 };
  const mod = (P.mod || []).slice(); let moved = 0;
  for (const r of routes) { let k = mod.findIndex(m => !m || ((m.dst === 'OFF' || m.dst === 0 || !m.dst) && !m.src)); if (k < 0 && mod.length < (M.MAX_ROUTES || 32)) k = mod.length; if (k < 0) break; const x = Object.assign({}, r, { dst: 'INSERT ' + n + ' ' + r.part }); delete x.part; mod[k] = x; moved++; }
  return { ops: moved ? [O.set(['tracks', t].concat(path, 'mod'), mod)] : [], n: moved };
}
const saidGone = (g, where) => (g.lanes ? g.lanes + ' lane' + (g.lanes > 1 ? 's' : '') + ' removed' : '') + (g.lanes && g.routes.length ? ', ' : '') + (g.routes.length ? g.routes.length + ' route' + (g.routes.length > 1 ? 's' : '') + ' ' + where : '');
const full = (c, t) => V.inserts(c.s.tracks[t]).length >= MAX_INS;
// an insert from one track (or slot) to another: moved (or copied); the references follow
function moveInsert(c, a, copy) {
  const from = a.t, to = a.toT != null ? a.toT : a.t, src = V.inserts(c.s.tracks[from]), x = Object.assign({}, src[a.slot]);
  if (to === from && !copy) { // within the track: the order, and every reference renumbered
    const order = src.map((_, i) => i); const [mv] = order.splice(a.slot, 1); order.splice(a.to, 0, mv);
    U.mix.slot = a.to; return V.insertOps(from, l => order.map(i => l[i])).concat(remapRefs(c.s, from, n => order.indexOf(n - 1) + 1).ops);
  }
  const at = clamp(a.to != null ? a.to : V.inserts(c.s.tracks[to]).length, 0, V.inserts(c.s.tracks[to]).length);
  let ops = [], msg = '';
  if (!copy) { const r = remapRefs(c.s, from, n => n === a.slot + 1 ? 0 : n > a.slot + 1 ? n - 1 : n); ops = ops.concat(V.insertOps(from, l => l.filter((_, i) => i !== a.slot)), r.ops);
    const cr = carryRoutes(c.s, to, at + 1, r.gone.routes); ops = ops.concat(cr.ops); msg = saidGone({ lanes: r.gone.lanes, routes: r.gone.routes }, cr.n === r.gone.routes.length ? 'moved' : 'freed, ' + cr.n + ' moved'); }
  const rt = remapRefs(c.s, to, n => n > at ? n + 1 : n);
  ops = ops.concat(V.insertOps(to, l => { l.splice(at, 0, x); return l; }), rt.ops);
  V.selectTrack(to); U.mix.slot = at;
  Host.say((copy ? 'Copied ' : 'Moved ') + x.type + ' to ' + c.s.tracks[to].name + ', slot ' + (at + 1) + (msg ? ': ' + msg : ''));
  return ops;
}
C.defs('mix', [
  { id: 'mix.slot', args: { slot: 'int', t: 'int?', pad: 'int?', g: 'int?' }, label: 'AN INSERT SLOT', icon: 'link', tip: (c, a) => { const x = ins(c, a); return x ? (D.INSERT_TIP[x.type] || x.type) + (x.on === 0 ? ' (bypassed)' : '') : 'Add an insert'; },
    when: (c, a) => V.insOwner(c, a), gen: withSlot, run: (c, a) => { if (a.g != null) U.mix.sel = { g: a.g }; else { V.selectTrack(a.t); U.mix.sel = a.pad != null ? { t: a.t, pad: a.pad } : null; } U.mix.slot = a.slot; } },
  { id: 'insert.add', args: { t: 'int?', type: 'str', pad: 'int?', g: 'int?' }, whyNot: (c, a) => a.pad != null ? 'A pad holds one insert' : 'Three inserts at most', label: 'ADD AN INSERT', icon: 'plus', when: (c, a) => V.insOwner(c, a) && V.insList(c.s, a).length < V.insMax(a) && !(a.pad != null && a.type === 'CHOPPER'), tip: (c, a) => a.pad != null ? 'Add an insert to the pad (one)' : 'Add an insert (three at most)',
    gen: (c, r) => ({ t: tg(c, r), type: D.INSERTS[1 + rnd(r, D.INSERTS.length - 1)] }),
    run: (c, a) => { const n = V.insList(c.s, a).length; if (trackOnly(a)) { V.selectTrack(a.t); U.mix.sel = null; } U.mix.slot = n; return V.insOps(c.s, a, l => l.concat(newInsert(a.type || 'TRANCE GATE'))); } },
  { id: 'insert.remove', args: { slot: 'int?', t: 'int?', pad: 'int?', g: 'int?' }, label: 'REMOVE THE INSERT', icon: 'trash', keys: ['delete', 'backspace'], keyArgs: () => Object.assign({ slot: U.mix.slot }, V.deskSel()), when: (c, a) => !!ins(c, a), tip: 'Remove this insert and its lanes', gen: withSlot,
    run: (c, a) => { U.mix.slot = Math.max(0, a.slot - 1); if (!trackOnly(a)) return V.insOps(c.s, a, l => l.filter((_, i) => i !== a.slot));
      const r = remapRefs(c.s, a.t, n => n === a.slot + 1 ? 0 : n > a.slot + 1 ? n - 1 : n); const msg = saidGone(r.gone, 'freed'); if (msg) Host.say('Removed ' + ins(c, a).type + ' (' + msg + ')'); return V.insertOps(a.t, l => l.filter((_, i) => i !== a.slot)).concat(r.ops); } },
  { id: 'insert.copy', args: { slot: 'int?', t: 'int?', to: 'int?', toT: 'int?', pad: 'int?', g: 'int?' }, label: 'COPY THE INSERT', icon: 'dup', when: (c, a) => trackOnly(a) && !!ins(c, a) && !!c.s.tracks[a.toT != null ? a.toT : a.t] && !full(c, a.toT != null ? a.toT : a.t) && !(a.to >= MAX_INS),
    tip: (c, a) => 'Copy this insert to ' + ((c.s.tracks[a.toT != null ? a.toT : a.t] || c.tr).name),
    gen: (c, r) => { const x = withSlot(c, r); if (!x) return null; const ts = c.s.tracks.map((t, i) => i).filter(i => V.inserts(c.s.tracks[i]).length < 3); return ts.length ? Object.assign(x, { toT: ts[rnd(r, ts.length)] }) : null; }, run: (c, a) => moveInsert(c, a, true) },
  { id: 'insert.move', args: { slot: 'int?', t: 'int?', to: 'int?', toT: 'int?', pad: 'int?', g: 'int?' }, label: 'MOVE THE INSERT', icon: 'hand', when: (c, a) => { if (!trackOnly(a) || !ins(c, a)) return false; const to = a.toT != null ? a.toT : a.t; if (!c.s.tracks[to]) return false; return to === a.t ? a.to >= 0 && a.to < V.inserts(T(c, a)).length && a.to !== a.slot : !full(c, to); },
    tip: (c, a) => (a.toT != null && a.toT !== a.t ? 'Move this insert to ' + (c.s.tracks[a.toT] || c.tr).name : 'Move this insert along the chain'),
    gen: (c, r) => { const x = withSlot(c, r); if (!x) return null; const n = V.inserts(c.s.tracks[x.t]).length; if (r() < 0.5 && n > 1) return Object.assign(x, { to: (x.slot + 1 + rnd(r, n - 1)) % n }); const ts = c.s.tracks.map((t, i) => i).filter(i => i !== x.t && V.inserts(c.s.tracks[i]).length < 3); return ts.length ? Object.assign(x, { toT: ts[rnd(r, ts.length)] }) : null; },
    run: (c, a) => moveInsert(c, a, false) },
  { id: 'menu.insertSlot', args: { open: 'fn?' }, label: 'THIS INSERT', icon: 'caret', tip: 'Remove, move or copy this insert', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'insert.bypass', args: { slot: 'int?', t: 'int?', pad: 'int?', g: 'int?' }, label: 'BYPASS', icon: 'power', on: (c, a) => { const x = ins(c, a); return !!x && x.on !== 0; }, when: (c, a) => !!ins(c, a), tip: 'Bypass the insert', gen: withSlot, run: (c, a) => editSlot(a, x => Object.assign(x, { on: x.on === 0 ? 1 : 0 })) },
  { id: 'insert.type', args: { slot: 'int?', t: 'int?', value: 'int', pad: 'int?', g: 'int?' }, label: 'INSERT TYPE', short: 'TYPE', noIcon: 'a choice', when: (c, a) => !!ins(c, a) && !(a.pad != null && D.INSERTS[a.value] === 'CHOPPER'), tip: 'Insert type', gen: (c, r) => { const x = withSlot(c, r); return x ? Object.assign(x, { value: rnd(r, D.INSERTS.length) }) : null; },
    run: (c, a) => editSlot(a, x => Object.assign(newInsert(D.INSERTS[a.value]), { steps: x.steps, mix: x.mix, on: x.on }, V.hasKey({ type: D.INSERTS[a.value] }) && x.key != null ? { key: x.key, keyPad: x.keyPad, keyHp: x.keyHp } : {})) },
  { id: 'insert.mix', args: { slot: 'int?', t: 'int?', value: 'int', pad: 'int?', g: 'int?' }, label: 'INSERT MIX', short: 'MIX', noIcon: 'a slider', when: (c, a) => !!ins(c, a), tip: 'Dry and wet', gen: (c, r) => { const x = withSlot(c, r); return x ? Object.assign(x, { value: rnd(r, 101) }) : null; }, run: (c, a) => editSlot(a, x => Object.assign(x, { mix: clamp(a.value, 0, 100) })) },
  { id: 'insert.param', args: { k: 'int', slot: 'int?', t: 'int?', value: 'int', pad: 'int?', g: 'int?' }, label: 'INSERT SETTING', noIcon: 'a slider', when: (c, a) => !!ins(c, a) && a.k >= 0 && a.k < 4, tip: (c, a) => { const x = ins(c, a); const q = x && (D.insertDef(x.type).params || [])[a.k]; return x && q ? (q.help ? D.sentence(q.help) : x.type + ' ' + q.label) : 'Insert setting'; },
    gen: (c, r) => { const x = withSlot(c, r); if (!x) return null; const q = (D.insertDef(V.inserts(c.s.tracks[x.t])[x.slot].type).params || []); return q.length ? Object.assign(x, { k: rnd(r, q.length), value: rnd(r, 101) }) : null; },
    run: (c, a) => editSlot(a, x => { const q = (D.insertDef(x.type).params || [])[a.k] || {}, p = (x.p || []).slice(); p[a.k] = clamp(a.value, q.min != null ? q.min : 0, q.max != null ? q.max : 100); return Object.assign(x, { p }); }) },
  { id: 'insert.gate', args: { k: 'int', slot: 'int?', t: 'int?', pad: 'int?', g: 'int?' }, label: 'GATE STEP', noIcon: 'a step', when: (c, a) => !!ins(c, a) && a.k >= 0 && a.k < 16, tip: (c, a) => 'Gate step ' + (a.k + 1) + ', open or closed', gen: (c, r) => { const x = withSlot(c, r); return x ? Object.assign(x, { k: rnd(r, 16) }) : null; },
    on: (c, a) => { const x = ins(c, a); return !!x && !!((x.steps >> a.k) & 1); }, run: (c, a) => editSlot(a, x => Object.assign(x, { steps: ((x.steps == null ? 0xFFFF : x.steps) ^ (1 << a.k)) & 0xFFFF })) },
  { id: 'menu.insertPreset', args: { open: 'fn?' }, label: 'INSERT PRESETS', short: 'PRESET', icon: 'star', tip: 'Load an insert preset into this slot', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'track.send', args: { k: 'int', t: 'int' }, label: 'SEND', noIcon: 'a bar', tip: (c, a) => (T(c, a) || c.tr).name + ' send to effect ' + 'ABC'[a.k] + ' (' + (c.s.fx[a.k] || {}).type + ')', when: (c, a) => !!T(c, a), value: { path: (c, a) => ['tracks', a.t, 'sends', a.k] }, gen: (c, r) => ({ t: tg(c, r), k: rnd(r, 3), value: rnd(r, 101) }) },
  { id: 'track.pan', args: { t: 'int' }, label: 'PAN', noIcon: 'a bar', tip: (c, a) => (T(c, a) || c.tr).name + ' pan', when: (c, a) => !!T(c, a), value: { path: (c, a) => ['tracks', a.t, 'pan'], fmt: K.pan }, gen: (c, r) => ({ t: tg(c, r), value: rnd(r, 201) - 100 }) },
  // the strip EQ's LOW CUT (14.1): a 12 dB high-pass before the shelves, 0 off (a strip with no EQ yet gets a flat one)
  { id: 'track.eqCut', args: { t: 'int', value: 'int' }, label: 'LOW CUT', short: 'CUT', noIcon: 'a bar', when: (c, a) => !!T(c, a), tip: (c, a) => { const v = cutOf(T(c, a) || c.tr); return (T(c, a) || c.tr).name + ' low cut: ' + (v > 0 ? Math.round(M.eqCutHz(v)) + ' Hz' : 'off'); },
    get: (c, a) => cutOf(T(c, a) || c.tr), gen: (c, r) => ({ t: tg(c, r), value: rnd(r, 128) }),
    run: (c, a) => { const tr = T(c, a), v = clamp(Math.round((+a.value || 0) * 10) / 10, 0, 127); if (cutOf(tr) === v) return [];
      return tr.eq ? [O.set(['tracks', a.t, 'eq', 'cut'], v)] : [O.set(['tracks', a.t, 'eq'], Object.assign({}, V.EQ_DEF || M.EQ_DEFAULTS(), { cut: v }))]; } },
  { id: 'track.level', args: { t: 'int' }, label: 'LEVEL', noIcon: 'a bar', tip: (c, a) => (T(c, a) || c.tr).name + ' level, ' + K.db((T(c, a) || c.tr).level), when: (c, a) => !!T(c, a), value: { path: (c, a) => ['tracks', a.t, 'level'] }, gen: (c, r) => ({ t: tg(c, r), value: rnd(r, 101) }) },
  // MXA-88 (src/stellate88/Mix.h): a track's role; the master section (song.mix)
  { id: 'track.role', args: { t: 'int' }, label: 'ROLE', noIcon: 'a choice', when: (c, a) => !!T(c, a), tip: (c, a) => { const t = T(c, a) || c.tr, res = mixStat('role', a.t); return t.name + "'s role in the mix: " + (t.role || 'AUTO') + ((t.role || 'AUTO') === 'AUTO' && res ? ' (as ' + res + ')' : ''); },
    value: { path: (c, a) => ['tracks', a.t, 'role'], show: v => Math.max(0, ROLES().indexOf(v || 'AUTO')), unshow: i => ROLES()[i] || 'AUTO', choices: () => ROLES() }, gen: (c, r) => ({ t: tg(c, r), value: ROLES()[rnd(r, ROLES().length)] }) },
  ...MIXV.map(([k, label, short, tip, fmt]) => ({ id: 'mix.' + k, args: {}, label, short, noIcon: 'a slider', tip, value: { path: () => ['mix', k], fmt }, gen: (c, r) => { const n = S.at(['mix', k]); return { value: n.min + rnd(r, n.max - n.min + 1) }; } })),
  ...MIXB.map(([k, label, short, tip]) => ({ id: 'mix.' + k, args: {}, label, short, noIcon: 'its label', tip, on: c => mixOf(c.s)[k] !== 0, gen: () => ({}), run: c => [O.set(['mix', k], mixOf(c.s)[k] !== 0 ? 0 : 1)] })),
  { id: 'song.master', args: {}, label: 'MASTER', short: 'MASTER', noIcon: 'a number', tip: 'Master level', value: { path: () => ['master'] }, gen: (c, r) => ({ value: rnd(r, 101) }) },
  { id: 'mix.flat', args: {}, label: 'FLAT MIX', short: 'FLAT MIX', icon: 'init', tip: 'Every level 80, centred, no sends', confirm: { title: 'FLAT MIX', text: 'Set every track to level 80, centred, with no sends?', ok: 'FLAT' }, gen: () => ({}),
    run: c => c.s.tracks.flatMap((q, i) => [O.set(['tracks', i, 'level'], 80), O.set(['tracks', i, 'pan'], 0), O.set(['tracks', i, 'sends'], [0, 0, 0])]) },
  { id: 'mix.scroll', args: { by: 'int' }, label: 'SCROLL THE STRIPS', icon: 'right', tip: 'Scroll the strips', gen: (c, r) => ({ by: rnd(r, 5) - 2 }), run: (c, a) => { U.mix.scroll = clamp(U.mix.scroll + a.by, 0, Math.max(0, mixCols(c.s).length - 1)); } },
  // the effects
  { id: 'fx.type', args: { k: 'int', value: 'int' }, label: 'EFFECT TYPE', noIcon: 'a choice', tip: (c, a) => 'The effect in slot ' + 'ABC'[a.k], gen: (c, r) => ({ k: rnd(r, 3), value: rnd(r, D.FX_TYPES.length) }),
    run: (c, a) => { const fx = Object.assign({}, c.s.fx[a.k], { type: D.FX_TYPES[a.value] }); if (D.SYNCED_FX.includes(fx.type) && fx.sync == null) { fx.sync = 1; fx.div = 5; }
      const qd = (M.FX_PARAM_DEFS || {})[fx.type]; if (qd) fx.p = [0, 1, 2, 3].map(j => qd[j] ? qd[j].def : 50); // (the effects pack's own: its settings start where they should; four always)
      return V.fxSlotOps(c.s, a.k, fx); } },
  { id: 'menu.fxPreset', args: { k: 'int?', open: 'fn?' }, label: 'EFFECT PRESETS', icon: 'star', tip: (c, a) => 'Load an effect preset into slot ' + 'ABC'[a.k || 0], gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'fx.init', args: { k: 'int' }, label: 'INIT THE EFFECT', icon: 'init', tip: 'Turn this effect off', gen: (c, r) => ({ k: rnd(r, 3) }), run: (c, a) => V.fxSlotOps(c.s, a.k, V.INIT.fx()) },
  { id: 'fx.ret', args: { k: 'int' }, label: 'RETURN', short: 'RETURN', noIcon: 'a slider', tip: 'Effect return level', value: { path: (c, a) => ['fx', a.k, 'ret'] }, gen: (c, r) => ({ k: rnd(r, 3), value: rnd(r, 101) }) },
  { id: 'fx.sync', args: { k: 'int' }, whyNot: 'This effect has no time to lock to the tempo', label: 'SYNC', short: 'SYNC', icon: 'metro', on: (c, a) => !!(c.s.fx[a.k] || {}).sync, when: (c, a) => !!D.FX_SYNC[(c.s.fx[a.k] || {}).type], tip: 'Lock the time to the tempo', gen: (c, r) => ({ k: rnd(r, 3) }),
    run: (c, a) => { const fx = c.s.fx[a.k], ops = [O.set(['fx', a.k, 'sync'], fx.sync ? 0 : 1)]; if (fx.div == null) ops.push(O.set(['fx', a.k, 'div'], 5)); return ops; } },
  { id: 'fx.div', args: { k: 'int' }, label: 'SYNCED TIME', noIcon: 'a choice', tip: 'Synced time', when: (c, a) => !!(c.s.fx[a.k] || {}).sync, value: { path: (c, a) => ['fx', a.k, 'div'], max: (c, a) => ((D.FX_SYNC[c.s.fx[a.k].type] === 'RATE' ? D.RATE_SYNC : D.ECHO_SYNC).length - 1) }, gen: (c, r) => ({ k: rnd(r, 3), value: rnd(r, 8) }) },
  // the chain (3.1): each slot's FEED into the next slot that is on; the order (by hand: pinned), or the reverbs last
  { id: 'fx.feed', args: { k: 'int' }, label: 'FEED', short: 'FEED', noIcon: 'a slider', when: (c, a) => M.fxNext(c.s, a.k) >= 0,
    tip: (c, a) => { const n = M.fxNext(c.s, a.k); return 'How much of effect ' + 'ABC'[a.k] + ' goes on into ' + (n >= 0 ? 'effect ' + 'ABC'[n] + ' (' + c.s.fx[n].type + '), the next in the chain' : 'the next effect in the chain'); },
    value: { path: (c, a) => ['fx', a.k, 'feed'], fmt: K.pct, def: 0 }, gen: (c, r) => { const ks = [0, 1, 2].filter(k => M.fxNext(c.s, k) >= 0); return ks.length ? { k: ks[rnd(r, ks.length)], value: rnd(r, 101) } : null; } },
  { id: 'fx.order', args: { from: 'int', to: 'int' }, label: 'MOVE THE EFFECT', icon: 'hand', when: (c, a) => a.from >= 0 && a.from < 3 && a.to >= 0 && a.to < 3 && a.from !== a.to,
    tip: (c, a) => a.to < a.from ? 'Earlier in the chain: it feeds the effects after it' : 'Later in the chain: the effects before it feed it', gen: (c, r) => { const from = rnd(r, 3); return { from, to: (from + 1 + rnd(r, 2)) % 3 }; },
    run: (c, a) => { const o = M.fxOrderOf(c.s), [k] = o.splice(a.from, 1); o.splice(a.to, 0, k); return [O.set(['fxOrder'], o), O.set(['fxPin'], 1)]; } },
  { id: 'fx.reverbLast', args: {}, label: 'REVERB LAST', short: 'REVERB LAST', icon: 'pMix', on: c => !c.s.fxPin, tip: c => c.s.fxPin ? 'The order was set by hand: put the reverbs last again' : 'The reverbs are last in the chain (the order follows the effects)',
    gen: () => ({}), run: c => { const o = M.fxReverbLast(c.s.fx), ops = []; if (c.s.fxPin) ops.push(O.set(['fxPin'], 0)); if (o.join() !== M.fxOrderOf(c.s).join()) ops.push(O.set(['fxOrder'], o)); return ops; } },
  { id: 'machine.dsp', args: {}, label: 'DSP-88 REV C', short: 'REV C', noIcon: 'its label', on: c => ((c.s.machine || {}).dsp || 'B') === 'C',
    tip: c => ((c.s.machine || {}).dsp || 'B') === 'C' ? 'DSP-88 rev C: a lusher SHIMMER and ENSEMBLE (older songs stay rev B)' : 'DSP-88 rev B, as older songs sounded: rev C is a lusher SHIMMER and ENSEMBLE',
    gen: () => ({}), run: c => [O.set(['machine'], Object.assign({}, c.s.machine || {}, { dsp: ((c.s.machine || {}).dsp || 'B') === 'C' ? 'B' : 'C' }))] },
  { id: 'track.width', args: { t: 'int' }, label: 'WIDTH', short: 'WIDTH', noIcon: 'a bar', when: (c, a) => !!T(c, a), tip: (c, a) => (T(c, a) || c.tr).name + ' width: 0 mono, 100 as is, 200 wide (mono sum kept)',
    value: { path: (c, a) => ['tracks', a.t, 'width'], def: 100 }, gen: (c, r) => ({ t: tg(c, r), value: rnd(r, 201) }) },
  { id: 'fx.param', args: { j: 'int', k: 'int' }, label: 'EFFECT SETTING', noIcon: 'a slider', tip: (c, a) => (c.s.fx[a.k] || {}).type + ' ' + ((D.FX_PARAMS[(c.s.fx[a.k] || {}).type] || [])[a.j] || ''), value: { path: (c, a) => ['fx', a.k, 'p', a.j] }, gen: (c, r) => ({ k: rnd(r, 3), j: rnd(r, 4), value: rnd(r, 101) }) },
]);

let mixBar = null; // the strips' scroll bar, this frame's (a trackpad over the strips moves it)
// the strips in order (section 35): each track's, a DRUMS track's pad strips after it when they are open, then the
// GROUPs (before the master) and a + GROUP while there is room for one
function mixCols(s) {
  const cols = [];
  s.tracks.forEach((tr, t) => { cols.push({ t }); if (tr.mode === 3 && U.mix.pads && U.mix.pads[t] && Array.isArray(tr.kit)) for (let p = 0; p < Math.min(8, tr.kit.length); ++p) cols.push({ t, pad: p }); });
  (s.groups || []).forEach((g, i) => cols.push({ g: i }));
  return cols;
}
V.mixCols = () => mixCols(M.song);
// a strip's bars: one height and one gap everywhere (MIX and PERFORM, V.BAR_GAP); a stage's caption; the master's width
const BAR = 12, ROW = BAR + V.BAR_GAP, CAP = 8, MASTER_W = 120;
// the header and the role: where a strip's stages begin. compact (more strips than room, the scroll bar under them):
// the DAC's caption goes and the trim's bands are lower, so the strips keep their rows
const TOP = 34;
V.MIX_STRIP = { BAR, ROW, CAP, TOP, compact: false };
function draw(r) {
  const s = M.song, n = s.tracks.length;
  const c = V.header(r, 'MIX', 'pMix');
  K.button('mx.reset', r.x + r.w - 104, r.y + 4, 98, 18, { cmd: 'mix.flat' });
  K.button('mx.smart', r.x + r.w - 208, r.y + 4, 100, 18, { cmd: 'mix.smart', label: U.mix.busy ? 'MIXING…' : 'SMART MIX', icon: U.mix.busy ? 'loop' : 'smartmix', face: U.mix.busy ? 'amber' : 'plus', disabled: !!U.mix.busy });
  const gAdd = (s.groups || []).length < (M.MAX_GROUPS || 2); // (section 35: + GROUP, in the header while there is room for one)
  if (gAdd) K.button('mx.gadd', r.x + r.w - 296, r.y + 4, 84, 18, { cmd: 'group.add', primary: true, label: 'GROUP' });
  readouts(r.x + 96, r.y + 4, r.w - 208 - 96 - 8 - (gAdd ? 88 : 0));
  // the strips, then the master's at the right end of the row (a console's master section); the insert editor under them
  const fxW = 250, areaW = c.w - 12 - fxW - 8, bottomH = 128, sh = c.h - bottomH - 8, stripsW = areaW - MASTER_W - 6;
  STRIP = clamp(Math.floor(stripsW / V.maxTracks()), STRIP_MIN, STRIP_MAX);
  // the columns (section 35): the tracks (and a kit's pads when they are open), + TRACK when there is room, the GROUPs
  const fit = Math.floor(stripsW / STRIP), cols = mixCols(s), lay = [];
  cols.forEach(q => { if (q.g == null) lay.push(q); });
  if (n < V.maxTracks()) lay.push({ addTrack: true });
  cols.forEach(q => { if (q.g != null) lay.push(q); });
  const nc = lay.length;
  U.mix.scroll = clamp(U.mix.scroll, 0, Math.max(0, nc - fit));
  // more strips than room: the machine's scroll bar under them (a strip a step), the strips that much shorter
  const more = nc > fit, ssh = more ? sh - K.SB() - 2 : sh, first = more ? U.mix.scroll : 0, shown = Math.min(nc - first, fit);
  V.MIX_STRIP.compact = more;
  K.region(c.x + 6, c.y, stripsW, sh, { id: 'mx.scrollbg', cmd: 'mix.scroll', tip: 'Scroll the strips', hwheel: px => { if (mixBar) mixBar.hwheel(px); } });
  G.clip(c.x + 6, c.y - 1, stripsW, ssh + 2);
  geo.x0 = c.x + 6; geo.first = first; geo.shown = shown; geo.y0 = c.y + TOP + (more ? 1 : 2) * CAP; geo.n = n; geo.lay = lay;
  for (let k = first; k < first + shown; ++k) {
    const q = lay[k], x = c.x + 6 + (k - first) * STRIP, w = STRIP - 3;
    if (q.addTrack) { // room for another: a strip's worth of + TRACK, where the next strip would stand
      for (let p = 0; p < w; p += 2) { G.fill(x + p, c.y, 1, 1, 'g6'); G.fill(x + p, c.y + ssh - 1, 1, 1, 'g6'); }
      for (let p = 0; p < ssh; p += 2) { G.fill(x, c.y + p, 1, 1, 'g6'); G.fill(x + w - 1, c.y + p, 1, 1, 'g6'); }
      K.menuButton('mx.add', x + 3, c.y + 3, w - 6, 22, { cmd: 'menu.addTrack', primary: true, label: w >= 70 ? undefined : '', menuW: 190, items: () => V.addTrackItems() });
    } else if (q.g != null) V.groupStripDraw(q.g, x, c.y, w, ssh);
    else if (q.pad != null) V.padStripDraw(q.t, q.pad, x, c.y, w, ssh);
    else strip(s.tracks[q.t], q.t, x, c.y, w, ssh);
  }
  dragGhost();
  G.unclip();
  mixBar = more ? K.scrollbar('mx.sb', c.x + 6, c.y + ssh + 2, stripsW, K.SB(), { pos: first, view: fit, total: nc, cmd: 'mix.scroll', tip: 'Scroll the strips', area: { x: c.x + 6, y: c.y, w: stripsW, h: ssh },
    set: v => C.exec('mix.scroll', { by: v - U.mix.scroll }) }) : null;
  masterStrip(c.x + 6 + areaW - MASTER_W, c.y, MASTER_W, sh);
  const dw = 268; // (section 35: the master EQ, MONO, A/B and the phase meter, beside the insert editor)
  if (U.mix.smart) smartPanel(c.x + 6, c.y + sh + 8, areaW, c.h - sh - 14);
  else { insert(V.tr(), c.x + 6, c.y + sh + 8, areaW - dw - 6, c.h - sh - 14); deskPanel(c.x + 6 + areaW - dw, c.y + sh + 8, dw, c.h - sh - 14); }
  // how a move of a bar is timed (as on ARRANGE's panel: one state): RECORD, how it plays, SMOOTH, LATCH or HOLD
  const fx0 = c.x + c.w - fxW - 6, mvH = 98;
  { const pr = K.panel(fx0, c.y, fxW, mvH, 'MOVES', { col: 'amberDk', icon: 'smooth' }); V.movesBlock(pr.x, pr.y, pr.w, true); }
  // the DSP-88's chain: its header, then the three effects in the chain's order, the feed between each and the next
  const chY = c.y + mvH + 6, gapEnd = () => K.panels.push({ stop: true, at: K.hits.length }); // (what lies between the panels is no panel's)
  gapEnd(); chainHead(fx0, chY, fxW);
  const fy0 = chY + 22, gap = 17, fh = (c.y + c.h - fy0 - 10 - 2 * gap) / 3, order = M.fxOrderOf(s);
  fxGeo.y = []; fxGeo.h = fh; fxGeo.gap = gap;
  order.forEach((k, i) => { const y = fy0 + i * (fh + gap); fxGeo.y[i] = y; fxSlot(k, i, fx0, y, fxW, fh); gapEnd(); if (i < 2) feedArrow(k, fx0, y + fh, fxW, gap); });
  fxGhost(fx0, fxW);
}

// ======================================================================= the DSP-88's chain (3.1)
const fxGeo = { y: [], h: 0, gap: 0 };
// the chain's header: REVERB LAST (lit while the order follows the effects), the DSP-88's revision, its load (22.8)
function chainHead(x, y, w) {
  const s = M.song;
  G.fill(x, y, w, 20, 'g3'); G.frame(x - 1, y - 1, w + 2, 22, 'ink');
  K.label('fx.chain', x + 6, y + 10, 40, 'CHAIN', 'white', 'head');
  K.button('fx.rl', x + 48, y + 2, 86, 16, { cmd: 'fx.reverbLast', font: 'small', icon: null, col: 'select' });
  K.button('fx.rev', x + 137, y + 2, 44, 16, { cmd: 'machine.dsp', font: 'small', icon: null, col: 'select' });
  const d = M.dspLoad(s), pc = Math.round(d.load / M.DSP_CAPACITY * 100);
  K.label('fx.dsp', x + 184, y + 10, w - 188, d.bypassed ? d.bypassed + ' OFF' : 'DSP ' + pc + '%', d.bypassed ? 'rec' : pc > 85 ? 'amber' : 'white', 'small', 'right');
}
// the feed from one effect into the next, in the gap between them: an arrow down (lit by how much goes on) and its
// FEED bar (none when nothing after it is on)
function feedArrow(k, x, y, w, gap) {
  const s = M.song, n = M.fxNext(s, k), f = (s.fx[k] || {}).feed || 0, live = n >= 0 && s.fx[k].type !== 'OFF', col = live && f > 0 ? 'amber' : 'g6', cx = x + 12;
  G.fill(cx, y + 1, 2, gap - 5, col);
  for (let q = 0; q < 3; ++q) G.fill(cx - 2 + q, y + gap - 4 + q, 6 - 2 * q, 1, col);
  if (live) K.slider('fx.feed' + k, x + 24, y + 4, w - 24, gap - 5, C.bind('fx.feed', { k }, { label: 'FEED ' + 'ABC'[k] + ' INTO ' + 'ABC'[n] + ' ' + s.fx[n].type, inside: true, col: 'amber' }));
  else K.label('fx.fa' + k, x + 24, y + gap / 2, w - 28, s.fx[k].type === 'OFF' ? 'OFF: IT FEEDS NOTHING' : 'NOTHING AFTER IT IS ON', 'g6', 'small');
}
// which place in the chain a y falls on (a dragged effect lands there)
const fxPlaceAt = my => { let best = 0; fxGeo.y.forEach((y, i) => { if (my >= y - fxGeo.gap / 2) best = i; }); return best; };
// while an effect is dragged by its title: where it would land is framed
function fxGhost(x, w) {
  const d = K.drag; if (!d || !d.moved || d.fx == null) return;
  const to = fxPlaceAt(K.mouse.y);
  G.frame(x - 2, fxGeo.y[to] - 2, w + 4, fxGeo.h + 4, to === d.fx ? 'g6' : 'amber', 2);
}
// a stage of the signal's way down a strip: a small caption and a rule, a mark pointing down (the signal goes on below);
// right: a reading at the rule's end
V.mixStage = (...a) => stage(...a); // (v-desk.js: the pad and GROUP strips' stages)
function stage(id, x, y, w, s, right) {
  G.fill(x + 1, y + 2, 5, 1, 'g6'); G.fill(x + 2, y + 3, 3, 1, 'g6'); G.fill(x + 3, y + 4, 1, 1, 'g6');
  const rw = right ? Math.ceil(G.tw(right, 'small')) + 2 : 0, tw = Math.min(Math.ceil(G.tw(s, 'small')), w - 10 - rw);
  K.elide(id, x + 8, y + CAP / 2, w - 10 - rw, s, 'g5', 'small');
  if (right) K.elide(id + '.r', x + w - rw, y + CAP / 2, rw, right, 'g6', 'small');
  const rx = x + 11 + tw, re = x + w - rw - 3;
  if (re > rx) G.fill(rx, y + 3, re - rx, 1, 'faceLo');
}

// a track's strip, top to bottom in the order the engine runs it (src/stellate88/Process.cpp, Engine::mix): the voices
// through the converter (DAC), the inserts in series, the strip EQ (its low cut first), the MXA-88 trim, the pan and the
// level (and mute), the sends (after the fader), and so to the master
function strip(t, i, x, y, w, h) {
  const col = G.TRACK[i % 8], sel = U.track === i;
  G.bevel(x, y, w, h, true, sel ? 'g13' : 'face'); G.frame(x - 1, y - 1, w + 2, h + 2, sel ? 'ink' : 'g5');
  // the track: its colour, its kind and its name (a click selects it, a double-click renames it), as the track list was
  G.fill(x + 1, y + 1, w - 2, 16, col);
  const wide = w >= 70, silent = t.mute || (M.song.tracks.some(q => q.solo) && !t.solo);
  if (wide) G.icon(D.MODE_ICON[t.mode] || 'mPOLY', x + 4, y + 3, silent ? 'g6' : 'ink');
  const drum = t.mode === 3 && Array.isArray(t.kit), pw = drum ? 15 : 0; // (section 35: a DRUMS track's PADS at the name's end)
  K.elide('mx.n' + i, x + (wide ? 18 : 2), y + 9, w - (wide ? 21 : 4) - pw, t.name, silent ? 'g4' : 'ink', wide ? 'ui' : 'small', wide ? 'left' : 'center');
  if (drum) K.button('mx.pads' + i, x + w - 15, y + 3, 12, 12, { cmd: 'mix.pads', args: { t: i }, label: '', flat: true, face: col, iconSize: 12 });
  K.region(x, y, w - pw, 18, { id: 'mx.sel' + i, cursor: 'finger', cmds: ['track.select', 'track.rename'], tip: `${t.name}, ${D.MODE_NAME(t.mode)} track on MIDI channel ${t.midiCh || i + 1}`,
    click: () => C.exec('track.select', { t: i }), dbl: () => C.exec('track.rename', { t: i }) });
  // the MXA-88 role (AUTO shows, in grey, what the engine hears it as)
  const role = t.role || 'AUTO', res = mixStat('role', i) || '';
  K.pick('mx.role' + i, x + 2, y + 19, w - 22, 14, Object.assign(C.bind('track.role', { t: i }), { label: undefined, opts: ROLES().map(n => ({ label: n === 'AUTO' && res ? 'AUTO: ' + res : n })), menuW: 110,
    short: v => v === 0 ? (ROLE_SHORT[res] || 'AUTO') : ROLE_SHORT[ROLES()[v]] || '?', ink: role === 'AUTO' ? 'g6' : 'ink' }));
  // the polarity (section 35), at the input
  K.button('mx.ph' + i, x + w - 18, y + 19, 16, 14, { cmd: 'track.phase', args: { t: i }, label: 'Ø', icon: null, font: 'small', col: 'amber', ink: 'ink' });
  let yy = y + TOP;
  const dac = D.trackDac(M.song, t), own = !!(t.dac && t.dac !== 'SONG');
  if (!V.MIX_STRIP.compact) { stage('mx.st.dac' + i, x + 1, yy, w - 2, 'DAC', w >= 70 ? dac : dac.slice(0, 3));
    K.region(x + 1, yy, w - 2, CAP, { id: 'mx.dac' + i, tip: 'The voices come in through the converter: ' + dac + (own ? ', the track\'s own' : ', the song\'s') + ' (on VOICE)' }); yy += CAP; }
  stage('mx.st.ins' + i, x + 1, yy, w - 2, 'INSERTS'); yy += CAP;
  // the three insert slots: the type's colour and short name, or an empty + slot
  const list = V.inserts(t);
  for (let k = 0; k < 3; ++k) {
    const it = list[k], id = 'mx.ins' + i + '.' + k, on = sel && U.mix.slot === k, sy = yy + k * 17;
    if (it) {
      G.fill(x + 2, sy, w - 4, 15, it.on === 0 ? 'g10' : COL[it.type] || 'g8'); G.frame(x + 2, sy, w - 4, 15, on ? 'white' : 'black');
      G.icon(it.type === 'OFF' ? 'del' : G.hasIcon(G.fxIcon(it.type)) ? G.fxIcon(it.type) : 'link', x + 3, sy + 1, it.on === 0 ? 'g6' : 'ink');
      const lw = w - 19 - (on ? 12 : 0), full = G.tw(it.type, 'small') <= lw; // (the whole name when the strip has room)
      K.elide('mx.inl' + i + '.' + k, x + 16, sy + 8, lw, full ? it.type : SHORT[it.type] || it.type, it.on === 0 ? 'g6' : 'ink', 'small');
      if (V.hasKey(it) && it.key >= 0) G.fill(x + w - 5 - (on ? 12 : 0), sy + 3, 2, 9, 'white'); // (keyed: listening to another part)
      K.region(x + 2, sy, w - 4, 15, { id, cursor: 'hand', cursorDrag: 'grabbing', ownMenu: true, cmds: ['mix.slot', 'insert.move', 'insert.copy', 'menu.insertSlot'], tip: C.tipOf('mix.slot', { t: i, slot: k }),
        down: (mx, my, e) => { if (e && e.button === 2) { K.drag = null; slotMenu(i, k, mx, my); return; } C.exec('mix.slot', { t: i, slot: k }); K.drag.ins = { t: i, slot: k }; },
        move: () => { const d = K.drag; if (d && d.moved) d.h.cursorDrag = K.mouse.alt ? 'grabcopy' : 'grabbing'; },
        up: (mx, my, d) => { if (!d.moved) return; const tg = dropAt(mx, my); if (!tg) return; dropInsert({ t: i, slot: k }, tg, K.mouse.alt); } });
      if (sel && U.mix.slot === k) K.button('mx.irm' + i + '.' + k, x + w - 13, sy + 2, 10, 11, { cmd: 'insert.remove', args: { t: i, slot: k }, label: '', icon: 'del', iconSize: 12, flat: true, face: 'g12' });
    } else if (k === list.length) {
      const hv = K.isHover(id);
      G.fill(x + 2, sy, w - 4, 15, hv ? 'plus' : 'g11'); for (let q = 0; q < w - 4; q += 2) { G.fill(x + 2 + q, sy, 1, 1, 'g6'); G.fill(x + 2 + q, sy + 14, 1, 1, 'g6'); }
      G.icon('plus', x + w / 2 - 6, sy + 1, hv ? 'white' : 'g6');
      K.region(x + 2, sy, w - 4, 15, { id, cursor: 'finger', cmd: 'insert.add', tip: 'Add an insert', click: () => C.exec('insert.add', { t: i, type: 'TRANCE GATE' }) });
    } else G.fill(x + 2, sy, w - 4, 15, 'g12');
  }
  yy += 3 * 17;
  // the strip played like PERFORM (14.2): every value a bar (drag, the wheel; RECORD writes it into the pattern as a
  // lane), each BAR high with V.BAR_GAP under it, the same in every stage
  const bx = x + 2, bw0 = w - 4, cell = (k, label, colr) => { V.perfCell(i, k, bx, yy, bw0, BAR, { idp: 'mx', label, col: colr }); yy += ROW; };
  const eqOff = (t.eq || {}).on === 0;
  stage('mx.st.eq' + i, x + 1, yy, w - 2, 'EQ'); yy += CAP;
  K.button('mx.eq' + i, bx, yy, bw0, BAR, { cmd: 'track.eqOn', args: { t: i }, font: 'small', col: 'select', icon: null, label: 'EQ' }); yy += ROW;
  // (the low cut, a slider: its well drawn the bars' height, so the rows line up)
  K.slider('mx.cut' + i, bx, yy - 1, bw0, BAR + 2, C.bind('track.eqCut', { t: i }, { label: 'LC', inside: true, min: 0, max: 127, def: 0, fmt: v => v > 0 ? String(Math.round(M.eqCutHz(v))) : 'OFF', col: eqOff ? 'g6' : col })); yy += ROW;
  [['EQLO', 'LO'], ['EQMID', 'MID'], ['EQMIDF', 'MF'], ['EQHI', 'HI']].forEach(([k, l]) => cell(k, l, eqOff ? 'g6' : col));
  stage('mx.st.trim' + i, x + 1, yy, w - 2, 'TRIM'); yy += CAP;
  { const mh = V.MIX_STRIP.compact ? 12 : 20; mxa(i, x + 2, yy, w - 4, mh); yy += mh + V.BAR_GAP; }
  stage('mx.st.lev' + i, x + 1, yy, w - 2, 'LEVEL'); yy += CAP;
  // the pan and, beside it, WIDTH (3.1: from the middle, 100 as it is; 0 mono, 200 wider)
  { const hw = Math.floor((bw0 - V.BAR_GAP) / 2) - 2; // (W the wider: "W 200")
    // (no room for a label and a number: the pan says itself, L10, C, R10)
    V.perfCell(i, 'PAN', bx, yy, hw, BAR, { idp: 'mx', label: '', fmt: K.pan, col: 'g3' });
    K.slider('mx.w' + i, bx + hw + V.BAR_GAP, yy - 1, bw0 - hw - V.BAR_GAP, BAR + 2, Object.assign(C.bind('track.width', { t: i }), { label: 'W', inside: true, col: 'g3', min: -100, max: 100,
      get: () => (t.width == null ? 100 : t.width) - 100, set: v => C.exec('track.width', { t: i, value: v + 100 }), fmt: v => String(Math.round(v + 100)) }));
    yy += ROW; }
  cell('LEVEL', 'LEV', col);
  K.meter(bx, yy, bw0, 5, M.meters && M.meters[i], { segs: 12 }); yy += 5 + V.BAR_GAP;
  stage('mx.st.snd' + i, x + 1, yy, w - 2, 'SENDS'); yy += CAP;
  [['SENDA', 'A'], ['SENDB', 'B'], ['SENDC', 'C']].forEach(([k, l], j) => { // each with its P (section 35: before the fader)
    V.perfCell(i, k, bx, yy, bw0 - 13, BAR, { idp: 'mx', label: l, col: SEND_COL[j] });
    K.button('mx.pre' + j + '.' + i, bx + bw0 - 12, yy, 12, BAR, { cmd: 'track.sendPre', args: { t: i, k: j }, label: 'P', icon: null, font: 'small', col: 'amber', ink: 'ink' }); yy += ROW; });
  // MUTE and SOLO at the foot, as on a desk; and then the master
  const bw = (w - 9) / 2, my = y + h - 22 - CAP;
  K.muteSolo(['mx.m' + i, 'mx.s' + i], i, x + 3, my, bw, 18, { gap: 3 });
  // where it goes (section 35): the master or a GROUP, a choice where the caption was
  { const outs = ['MASTER'].concat((M.song.groups || []).map(g => g.name)), lw = w >= 70 ? 16 : 0;
    if (lw) K.label('mx.to' + i, x + 4, y + h - 6, lw - 2, 'TO', 'g5', 'small');
    K.pick('mx.out' + i, x + 2 + lw, y + h - 11, w - 4 - lw, 10, Object.assign(C.bind('track.out', { t: i }), { label: undefined, opts: outs, menuW: 120, short: v => outs[v] || 'MASTER', ink: (t.out | 0) > 0 ? 'ink' : 'g5' })); }
}

// the MXA-88 on a strip, its trim: five bands (SUB LOW MID PRESENCE AIR, dB) after the trim, and the level the trim made
// up for the drive and resonance (dB, at the right)
const BANDS = ['SUB', 'LOW', 'MID', 'PRESENCE', 'AIR'];
function mxa(i, x, y, w, H = 20) {
  const b = mixStat('bands', i), comp = mixStat('comp', i);
  G.well(x, y, w, H, 'well');
  const short = v => Math.abs(v) >= 9.95 ? (v > 0 ? '+' : '') + Math.round(v) : dbf(v), cs = comp == null ? '' : short(comp);
  const cw = cs ? Math.ceil(G.tw(cs, 'small')) + 4 : 0, bw = (w - 2 - cw) / 5;
  BANDS.forEach((nm, k) => { const v = b ? b[k] : -100, f = clamp((v + 66) / 54, 0, 1), hh = Math.round(f * (H - 4));
    G.fill(Math.round(x + 1 + k * bw), y + H - 2 - hh, Math.max(1, Math.round(bw) - 1), hh, k === 0 ? 't6' : k === 4 ? 't4' : 'play'); });
  // its dynamics now (section 35: a keyed COMPRESSOR pumping, a NOISE GATE shut), dB taken off, over the bands
  const dyn = mixStat('dyn', i);
  if (dyn != null && dyn > 0.05) G.fill(x + 1, y + 1, (w - 2 - cw) * clamp(dyn / 18, 0, 1), 2, 'amber');
  K.region(x, y, w - cw, H, { id: 'mx.bands' + i, tip: M.song.tracks[i].name + ' by band, SUB to AIR' + (dyn != null && dyn > 0.05 ? ', its dynamics taking ' + dyn.toFixed(1) + ' dB off' : '') });
  if (cs) { K.label('mx.cmp' + i, x + w - cw, y + H / 2, cw - 2, cs, 'wellText', 'small', 'right'); K.region(x + w - cw, y, cw, H, { id: 'mx.dip' + i, tip: 'Level made up for drive and resonance, dB' }); }
}
// the loudness, the true peak and the limiter, in the header (live)
function readouts(x, y, w) {
  const v = k => mixStat(k), items = [
    ['S', v('lufsS'), 'Short-term loudness', 'LUFS'], ['I', v('lufsI'), 'Integrated loudness since play', 'LUFS'],
    ['TP', v('truePeak'), 'True peak', 'dB'], ['LIM', v('limiter') == null ? null : -v('limiter'), 'Limiter gain reduction', 'dB']];
  const iw = Math.min(92, Math.floor((w - 3 * 4) / 4));
  if (iw < 60) return;
  items.forEach(([k, val, tip, unit], n) => {
    const ix = x + n * (iw + 4), hot = k === 'TP' && val != null && val > -1.05 || k === 'LIM' && val != null && val < -3;
    G.well(ix, y, iw, 18, 'lcd');
    K.label('mx.ro' + k, ix + 4, y + 9, 22, k, 'lcdDim', 'small');
    K.label('mx.rv' + k, ix + 24, y + 9, iw - 28, val == null || val < -99 ? '--' : dbf(val) + ' ' + unit, hot ? 'amber' : 'lcdText', 'small', 'right');
    K.region(ix, y, iw, 18, { id: 'mx.ro.' + k, tip });
  });
}
// the master's strip, at the right end of the row: what the strips and the three returns sum into, top to bottom in the
// order the engine runs it (Process.cpp, then Master.cpp): the master level, the song's trim (GAIN; COMP is the
// tracks' drive and resonance compensation), mono bass, the glue compressor, the true-peak limiter, the tape, the DAC
// (its bits and dither); then the output's meters (left, right) beside the limiter's gain reduction
function masterStrip(x, y, w, h) {
  const m = mixOf(M.song), glue = mixStat('glue'), RH = 16, RS = RH + V.BAR_GAP;
  G.bevel(x, y, w, h, true, 'g12'); G.frame(x - 1, y - 1, w + 2, h + 2, 'ink');
  G.fill(x + 1, y + 1, w - 2, 16, 'g3'); G.icon('pMix', x + 4, y + 3, 'white');
  K.label('mx.mst', x + 18, y + 9, w - 21, 'MASTER', 'white', 'ui');
  K.region(x, y, w, 18, { id: 'mx.mhead', tip: 'The master: the tracks and returns, through each stage below in turn' });
  K.pick('mx.chips', x + 3, y + 19, w - 6, 14, Object.assign(C.bind('machine.dac'), { label: 'CHIPS', lw: 40, opts: D.DAC_MODES.map(n => ({ label: n, tip: D.DAC_TIP[n] })) })); // the song's converter, for every track on SONG
  let yy = y + 34;
  const ix = x + 3, iw = w - 6, bt = 38, rest = iw - bt - V.BAR_GAP;
  const row = () => { const r0 = yy; yy += RS; return r0; };
  stage('mx.ms.lev', x + 1, yy, w - 2, 'LEVEL'); yy += CAP;
  V.masterBar(ix, row(), iw, RH, { id: 'mx.mlev', label: 'LEV' });
  stage('mx.ms.trim', x + 1, yy, w - 2, 'TRIM'); yy += CAP;
  { const ry = row(); K.button('mx.comp', ix, ry, bt, RH, { cmd: 'mix.comp', font: 'small', col: 'select' }); K.field('mx.gain', ix + bt + V.BAR_GAP, ry, rest, RH, Object.assign(C.bind('mix.gain'), { label: undefined, step: 0.5, fmt: v => dbf(v) + ' DB' })); }
  stage('mx.ms.mono', x + 1, yy, w - 2, 'MONO BASS'); yy += CAP;
  { const ry = row(); K.button('mx.mono', ix, ry, bt, RH, { cmd: 'mix.monoBass', font: 'small', col: 'select' }); K.field('mx.monoHz', ix + bt + V.BAR_GAP, ry, rest, RH, Object.assign(C.bind('mix.monoHz'), { label: undefined, dim: !m.monoBass })); }
  stage('mx.ms.glue', x + 1, yy, w - 2, 'GLUE'); yy += CAP;
  K.slider('mx.glue', ix, row(), iw, RH, C.bind('mix.glue', {}, { label: 'GLUE', inside: true, col: 't3', tip: C.tipOf('mix.glue') + (glue ? ', now ' + glue.map(g => g.toFixed(1)).join(' / ') + ' dB' : '') }));
  stage('mx.ms.lim', x + 1, yy, w - 2, 'LIMITER'); yy += CAP;
  { const ry = row(); K.button('mx.lim', ix, ry, bt, RH, { cmd: 'mix.limiter', font: 'small', col: 'select' }); K.field('mx.ceil', ix + bt + V.BAR_GAP, ry, rest, RH, Object.assign(C.bind('mix.ceiling'), { label: undefined, step: 0.1, dim: !m.limiter })); }
  stage('mx.ms.tape', x + 1, yy, w - 2, 'TAPE'); yy += CAP;
  K.slider('mx.tape', ix, row(), iw, RH, C.bind('mix.tape', {}, { label: 'TAPE', inside: true, col: 't1' }));
  stage('mx.ms.dac', x + 1, yy, w - 2, 'DAC'); yy += CAP;
  { const ry = row(); K.button('mx.dith', ix, ry, bt, RH, { cmd: 'mix.dither', font: 'small', col: 'select' }); K.field('mx.bits', ix + bt + V.BAR_GAP, ry, rest, RH, Object.assign(C.bind('mix.bits'), { label: undefined, fmt: v => v + ' BITS' })); }
  stage('mx.ms.out', x + 1, yy, w - 2, 'OUT', 'GR'); yy += CAP;
  // the output's meter and the limiter's gain reduction (0 to 12 dB, down from the top), as tall as the strip has room
  const mh = y + h - 4 - yy, segs = Math.max(4, Math.floor((mh - 2) / 4)), mw = iw - 22;
  const gr = clamp((mixStat('limiter') || 0) / 12, 0, 1);
  K.meterLR(ix, yy, mw, segs * 4 + 1, M.masterLR, { up: true, segs }); // (the toolkit's meters, standing: left, right)
  G.fill(ix + iw - 18, yy, 18, segs * 4 + 1, 'well');
  for (let k = 0; k < segs; ++k) if (k / segs < gr) G.fill(ix + iw - 16, yy + 1 + k * 4, 14, 3, 'amber'); // (k from the top here)
  K.region(ix, yy, mw, segs * 4 + 1, { id: 'mx.mout', tip: 'The output level, left and right' });
  K.region(ix + iw - 18, yy, 18, segs * 4 + 1, { id: 'mx.mgr', tip: 'The limiter\'s gain reduction, 0 to 12 dB' });
}
// the desk's master rows (section 35): the master EQ, MONO, A/B and the phase meter, a panel beside the insert editor
function deskPanel(x, y, w, h) {
  const r = K.panel(x, y, w, h, 'MASTER EQ · LISTEN', { col: 'g3', icon: 'pMix' });
  V.masterDesk(r.x, r.y, r.w);
}
// ======================================================================= SMART MIX
// One click: the engine's smartMix(opts) -> {ops, report} (src/stellate88/SmartMix.h: each track's loudness estimated
// from the song's model and set against its role's place, the master gain for the target; ui/bridge.js says the shape)
// applied as one undo step, and what it did, track by track. An engine without the command (an old build): a stand-in
// here sets each track's level by its role (and says it is a stand-in).
const ROLE_LEVEL = { DRUMS: 88, BASS: 80, LEAD: 78, VOICE: 82, PAD: 60, KEYS: 68, OTHER: 66 };
V.smartMixStub = song => {
  const roles = (M.status && M.status.mix && M.status.mix.role) || [], ops = [], report = [];
  song.tracks.forEach((t, i) => {
    const role = (t.role && t.role !== 'AUTO' ? t.role : roles[i]) || (t.mode === 3 ? 'DRUMS' : t.mode === 1 ? 'BASS' : 'KEYS'), to = ROLE_LEVEL[role] || 70;
    if (Math.round(t.level) !== to) ops.push(O.set(['tracks', i, 'level'], to));
    report.push({ t: i, role, before: Math.round(t.level), after: to, lufs: null, dr: null });
  });
  return { ops, report, stub: true };
};
// the report as the panel shows it: a row a track {t, role, before, after, lufs, dr, why, eq, ins}, the master's line, and
// the EQ's notes (who owns the low end, the mix's build-up). eq and ins: what changed, [{what, text, why}] (kept: not)
const smartReport = rep => {
  if (Array.isArray(rep)) return { rows: rep, master: null, notes: null };
  const r = rep || {}, n = v => v == null || !isFinite(v) ? null : +v;
  const eqOf = q => (q.eq || []).filter(x => !x.kept).map(x => ({ what: x.what, text: x.what === 'LOW CUT' ? 'CUT ' + x.to : x.what + ' ' + String(x.to || '').replace(' DB AT ', ' @ '), why: x.why }));
  const insOf = q => (q.inserts || []).map(x => ({ what: x.type, text: (x.what === 'added' ? '+' : '') + (SHORT[x.type] || x.type), why: (x.what === 'added' ? 'Added ' : 'Set ') + x.type + ': ' + x.why }));
  return { rows: (r.tracks || []).map(q => ({ t: q.t, role: q.role, before: Math.round(n(q.levelBefore) ?? 0), after: Math.round(n(q.levelAfter) ?? 0), lufs: n(q.loudnessAfter ?? q.loudness), dr: n(q.dr), why: q.why, eq: eqOf(q), ins: insOf(q) })),
    master: r.master || null, notes: r.eq || null };
};
V.smartReport = smartReport;
// a row's changes as one line, and as a tooltip (each with its reason)
V.smartItems = q => [].concat((q.eq || []).map(x => ({ text: x.text, tip: D.sentence ? x.what.charAt(0) + x.what.slice(1).toLowerCase() + ': ' + x.why : x.why })), (q.ins || []).map(x => ({ text: x.text, tip: x.why })));
V.smartLine = q => [].concat((q.eq || []).map(x => x.text), (q.ins || []).map(x => x.text)).join(' · ');
// the genre SMART MIX mixes the song for: its BAND genre (a MORE LIKE's destination), as the band's profile says
V.smartProfile = song => {
  const band = L.band(), b = (song && song.band) || {}, g = (b.moreLike && b.moreLike.to) || b.genre;
  return g && band.smartProfile ? band.smartProfile(g) : undefined;
};
const goodOps = ops => (Array.isArray(ops) ? ops : []).filter(o => o && (o.op === 'set' || o.op === 'splice' || o.op === 'move') && Array.isArray(o.path));
C.defs('mix', [
  { id: 'mix.smart', args: {}, whyNot: 'SMART MIX is working', label: 'SMART MIX', short: 'SMART MIX', icon: 'smartmix', when: () => !U.mix.busy, tip: 'Set each track\'s level, pan, EQ and sends by its role', gen: () => ({}),
    run: c => { U.mix.busy = 1; Host.say('Mixing…');
      const prof = V.smartProfile ? V.smartProfile(M.song) : undefined;
      const ask = M.smartMix ? Promise.resolve(M.smartMix(prof ? { profile: prof } : {})).catch(() => null) : Promise.resolve(null);
      return ask.then(r => {
        if (typeof r === 'string') { try { r = JSON.parse(r); } catch (e) { r = null; } }
        const res = r && Array.isArray(r.ops) ? r : V.smartMixStub(M.song);
        const rp = smartReport(res.report);
        U.mix.busy = 0; U.mix.smart = { report: rp.rows, master: rp.master, notes: rp.notes, stub: !!res.stub, n: goodOps(res.ops).length };
        Host.say('SMART MIX: ' + U.mix.smart.n + ' change' + (U.mix.smart.n === 1 ? '' : 's') + (res.stub ? ', levels only' : ''));
        return goodOps(res.ops);
      }); } },
  { id: 'mix.smartUndo', args: {}, whyNot: 'Nothing of SMART MIX to undo', label: 'UNDO SMART MIX', short: 'UNDO', icon: 'undo', when: () => !!U.mix.smart && Doc.canUndo(), tip: 'Undo every SMART MIX change', gen: () => ({}),
    run: () => { const h = Doc.history[Doc.history.length - 1]; if (h && /SMART MIX/.test(h.label || '')) V.undo(); U.mix.smart = null; } },
  { id: 'mix.smartClose', args: {}, label: 'CLOSE THE REPORT', icon: 'del', when: () => !!U.mix.smart, tip: 'Close the report', gen: () => ({}), run: () => { U.mix.smart = null; } },
]);
function smartPanel(x, y, w, h) {
  // (it covers INSERTS while it is open: a press anywhere outside it closes it, so a slot of a strip is one click away)
  K.transient = { x, y, w, h, close: () => C.exec('mix.smartClose') };
  const S = U.mix.smart, ms = S.master, f1 = v => v == null || !isFinite(v) ? '—' : (Math.round(v * 10) / 10).toFixed(1);
  const r = K.panel(x, y, w, h, 'SMART MIX · ' + S.n + ' CHANGE' + (S.n === 1 ? '' : 'S') + (S.stub ? ' · LEVELS ONLY' : ms ? ' · ' + f1(ms.before) + ' > ' + f1(ms.after) + ' LUFS' + (ms.limited ? ' · LIMITED' : '') : ''), { col: 'plusDk', icon: 'smartmix' });
  // UNDO and CLOSE in the panel, a row of their own over the table (nothing on the title bar, nothing past the panel)
  K.button('mx.smundo', r.x + r.w - 144, r.y - 2, 70, 14, { cmd: 'mix.smartUndo', label: 'UNDO', icon: null, font: 'small' });
  K.button('mx.smclose', r.x + r.w - 70, r.y - 2, 70, 14, { cmd: 'mix.smartClose', label: 'CLOSE', icon: null, font: 'small' });
  K.label('mx.smhint', r.x, r.y + 5, r.w - 152, 'Each change says why in its tooltip', 'g4', 'small');
  // (one column when the rows fit in it, so each has room for its changes; two when not)
  const rows = S.report, two = rows.length * 11 > r.h - 28, per = two ? Math.ceil(rows.length / 2) : rows.length, cw = two ? (r.w - 10) / 2 : r.w, rh = Math.min(13, Math.floor((r.h - 28) / Math.max(1, per)));
  const heads = ['TRACK', 'ROLE', 'LEVEL', 'LUFS', 'EQ AND INSERTS'], cols = [0, 0.17, 0.27, 0.39, 0.53];
  (two ? [0, 1] : [0]).forEach(side => heads.forEach((hd, j) => K.label('mx.smh' + side + j, r.x + side * (cw + 10) + cols[j] * cw, r.y + 19, cw * ((cols[j + 1] || 1) - cols[j]) - 4, hd, 'g4', 'small')));
  rows.forEach((q, i) => {
    const side = i < per ? 0 : 1, yy = r.y + 26 + (i % per) * rh + rh / 2, bx = r.x + side * (cw + 10), t = M.song.tracks[q.t] || {}, line = V.smartLine(q);
    const cells = [t.name || '?', q.role || '', q.before === q.after ? String(q.after) : q.before + ' > ' + q.after, q.lufs == null ? '—' : String(Math.round(q.lufs * 10) / 10)];
    cells.forEach((v, j) => K.elide('mx.sm' + i + '.' + j, bx + cols[j] * cw, yy, cw * ((cols[j + 1] || 1) - cols[j]) - 4, v, j === 2 && q.before !== q.after ? 'ink' : 'g3', 'small'));
    // each change of its EQ and inserts, its reason in its tooltip
    const items = V.smartItems(q), x1 = bx + cw - 2;
    let x = bx + cols[4] * cw;
    if (!items.length) K.label('mx.sm' + i + '.4', x, yy, 20, '—', 'g3', 'small');
    items.forEach((it, k) => {
      const w = Math.ceil(G.tw(it.text, 'small')) + 8, last = x + w > x1;
      if (last && k < items.length) { K.label('mx.smm' + i, x, yy, x1 - x, '+' + (items.length - k), 'g3', 'small'); K.region(x, yy - rh / 2, x1 - x, rh, { id: 'mx.smm' + i + '.r', tip: items.slice(k).map(z => z.text).join(', ').slice(0, 78) }); x = 1e9; }
      if (x > x1) return;
      K.label('mx.smi' + i + '.' + k, x, yy, w - 4, it.text, 'ink', 'small');
      K.region(x, yy - rh / 2, w - 2, rh, { id: 'mx.smi' + i + '.' + k + '.r', tip: it.tip });
      x += w;
    });
  });
}

// where an insert dropped lands: a strip, and the slot under the pointer (or the end of its list)
const geo = { x0: 0, first: 0, shown: 0, y0: 0, n: 0 };
function dropAt(mx, my) {
  const k = Math.floor((mx - geo.x0) / STRIP), q = (geo.lay || [])[geo.first + k]; if (k < 0 || !q || q.t == null || q.pad != null) return null;
  const t = q.t; if (my < geo.y0 - 20 || my > geo.y0 + 3 * 17 + 20) return null;
  return { t, slot: clamp(Math.floor((my - geo.y0) / 17), 0, 2) };
}
function dropInsert(from, tg, copy) {
  const tr = M.song.tracks[tg.t], n = V.inserts(tr).length;
  if (tg.t === from.t && !copy) { const to = clamp(tg.slot, 0, n - 1); if (to !== from.slot) C.exec('insert.move', { t: from.t, slot: from.slot, to }); return; }
  if (n >= 3) { Host.say(tr.name + ' has three inserts already'); return; }
  C.exec(copy ? 'insert.copy' : 'insert.move', { t: from.t, slot: from.slot, toT: tg.t, to: Math.min(tg.slot, n) });
}
// while an insert is dragged: it follows the pointer, and where it would land is lit (red: that strip is full)
function dragGhost() {
  const d = K.drag; if (!d || !d.moved || !d.ins) return;
  const it = V.inserts(M.song.tracks[d.ins.t])[d.ins.slot]; if (!it) return;
  const tg = dropAt(K.mouse.x, K.mouse.y);
  if (tg) { const k = (geo.lay || []).findIndex(q => q.t === tg.t && q.pad == null) - geo.first, n = V.inserts(M.song.tracks[tg.t]).length, same = tg.t === d.ins.t && !K.mouse.alt, ok = same || n < 3, slot = same ? clamp(tg.slot, 0, n - 1) : Math.min(tg.slot, n);
    G.frame(geo.x0 + k * STRIP + 1, geo.y0 + slot * 17 - 1, STRIP - 5, 17, ok ? 'amber' : 'rec', 2); }
  const gx = K.mouse.x + 14, gy = K.mouse.y + 12; // (beside the hand, not under it)
  G.alpha(0.85); G.fill(gx, gy, 41, 15, COL[it.type] || 'g8'); G.alpha(1); G.frame(gx, gy, 41, 15, 'white');
  K.elide('mx.ghost', gx + 3, gy + 8, 36, (K.mouse.alt ? '+ ' : '') + (SHORT[it.type] || it.type), 'ink', 'small');
}
// an insert's right-click menu: remove, move to a track, copy to a track
function slotMenu(t, k, x, y) {
  const tracks = (copy) => M.song.tracks.map((tr, i) => ({ cmd: copy ? 'insert.copy' : 'insert.move', args: { t, slot: k, toT: i }, label: tr.name, disabled: (i === t && !copy) || V.inserts(tr).length >= 3, hint: V.inserts(tr).length >= 3 ? 'FULL' : '' }));
  const sub = (copy, mx, my) => { const items = tracks(copy).filter(it => !(it.args.toT === t && !copy)); K.openMenu('mx.instracks', mx, my, 170, items.map(it => Object.assign(C.itemOpts(it.cmd, it.args), it)), -1, i => { if (items[i] && !items[i].disabled) C.exec(items[i].cmd, items[i].args); }, null, copy ? 'insert.copy' : 'insert.move'); };
  const items = [{ cmd: 'insert.remove', args: { t, slot: k } }, { label: 'MOVE TO…', icon: 'hand', tip: 'Move to another track', act: () => sub(false, x + 20, y) }, { label: 'COPY TO…', icon: 'dup', tip: 'Copy to another track', act: () => sub(true, x + 20, y) }];
  C.exec('menu.insertSlot', { open: () => K.openMenu('mx.insmenu', x, y, 170, items.map(it => it.cmd ? Object.assign(C.itemOpts(it.cmd, it.args), it) : it), -1, i => { const it = items[i]; if (it.cmd) C.exec(it.cmd, it.args); else if (it.act) it.act(); }, null, 'menu.insertSlot') });
}

function insert(t, x, y, w, h) {
  // (section 35: the track's inserts, or a GROUP's, or a pad's one, as picked on its strip)
  const sel = V.deskSel(), ti = U.track, list = V.insList(M.song, sel), slot = U.mix.slot = clamp(U.mix.slot, 0, Math.max(0, list.length - 1)), it = list[slot], A = Object.assign({ slot }, sel);
  const who = sel.g != null ? (M.song.groups[sel.g] || {}).name : sel.pad != null ? V.padName(t, sel.pad) : t.name, tc = sel.g != null ? V.GROUP_COL[sel.g % 2] : G.TRACK[U.track % 8];
  const r = K.panel(x, y, w, h, '', /* (the track: the strip lit above) */ { col: tc + 'd' });
  // the title bar: a tab an insert of the track (its type's icon and name, in the order they run), and + for another
  { const tabW = Math.min(170, Math.floor((w - 140) / 3)), ty = y + 2;
    G.icon('link', x + 5, y + 4, 'white'); K.elide('mx.itn', x + 20, y + 10, 92, who, 'white', 'small');
    list.forEach((q, k) => { const tx = x + 116 + k * (tabW + 2), on = k === slot, ink = on ? 'ink' : 'white', off = q.on === 0;
      G.fill(tx, ty, tabW, on ? 18 : 16, on ? 'face' : 'g3'); G.frame(tx, ty, tabW, on ? 18 : 16, 'ink'); if (on) G.fill(tx + 1, ty + 16, tabW - 2, 3, 'face');
      G.fill(tx + 1, ty + 1, 3, 14, off ? 'g8' : COL[q.type] || 'g8');
      G.icon(q.type === 'OFF' ? 'del' : G.hasIcon(G.fxIcon(q.type)) ? G.fxIcon(q.type) : 'link', tx + 7, ty + 2, off ? 'g7' : ink);
      K.elide('mx.itab' + k, tx + 22, ty + 8, tabW - 26, (k + 1) + ' ' + q.type + (off ? ' (OFF)' : ''), off ? 'g7' : ink, 'small');
      K.region(tx, ty, tabW, 16, { id: 'mx.itab.' + k, cursor: 'finger', cmd: 'mix.slot', tip: C.tipOf('mix.slot', Object.assign({ slot: k }, sel)), click: () => C.exec('mix.slot', Object.assign({ slot: k }, sel)) }); });
    if (list.length < V.insMax(sel)) K.button('mx.iadd', x + 116 + list.length * (tabW + 2), ty, list.length ? 22 : 130, 16, { cmd: 'insert.add', args: Object.assign({ type: list.length ? 'FILTER' : sel.g != null ? 'COMPRESSOR' : sel.pad != null ? 'TRANSIENT' : 'TRANCE GATE' }, sel), label: list.length ? '' : 'ADD AN INSERT', primary: true, font: 'small' }); }
  if (!it) return;
  // one row that fits the panel: the TYPE takes what the five small buttons leave; MIX joins the settings below
  const tw = Math.max(90, r.w - 5 * 20 - 5 * 3), f = K.flow(r.x, r.y, 3);
  K.pick('mx.itype', f.take(tw), r.y, tw, 18, ib('insert.type', A, () => Math.max(0, D.INSERTS.indexOf(it.type)), { label: 'TYPE', opts: D.INSERTS.map(n => ({ label: n, tip: D.INSERT_TIP[n], icon: n === 'OFF' ? 'del' : G.hasIcon(G.fxIcon(n)) ? G.fxIcon(n) : null, disabled: sel.pad != null && n === 'CHOPPER' })), def: 0, cols: 2, menuW: 260 }));
  K.menuButton('mx.ipre', f.take(20), r.y, 20, 18, { cmd: 'menu.insertPreset', label: '', menuW: 200, disabled: sel.g != null || sel.pad != null, items: () => { const pk = V.presetPicker({ for: 'insert', t: ti, slot }); return pk.items.length ? pk.items.map(p => ({ cmd: 'preset.load', args: { for: 'insert', t: ti, slot, name: p.name }, hint: p.rec.insert.type })) : [{ label: 'NONE YET', disabled: true }]; } });
  K.button('mx.ion', f.take(20), r.y, 20, 18, { cmd: 'insert.bypass', args: A, label: '', col: 'play', ink: 'ink' });
  K.button('mx.iup', f.take(20), r.y, 20, 18, { cmd: 'insert.move', args: Object.assign({ to: slot - 1 }, A), label: '', icon: 'left' });
  K.button('mx.idn', f.take(20), r.y, 20, 18, { cmd: 'insert.move', args: Object.assign({ to: slot + 1 }, A), label: '', icon: 'right' });
  K.button('mx.idel', f.take(20), r.y, 20, 18, { cmd: 'insert.remove', args: A, label: '' });
  const def = D.insertDef(it.type), ps = def.params || [];
  if (!ps.length) return;
  const rows = Math.ceil((ps.length + 1) / 2), g = K.grid(r.x, r.y + 22, r.w, rows * 19 - 3, 2, rows, 3);
  { const cell = g(ps.length % 2, Math.floor(ps.length / 2)); K.slider('mx.imix', cell.x, cell.y, cell.w, 16, ib('insert.mix', A, () => it.mix == null ? 100 : it.mix, { label: 'MIX', lw: 76, vw: 30, min: 0, max: 100, def: 100, fmt: K.pct })); }
  ps.forEach((q, k) => { const cell = g(k % 2, Math.floor(k / 2)), get = () => it.p && it.p[k] != null ? it.p[k] : q.def != null ? q.def : 50, a = Object.assign({ k }, A);
    if (q.list) K.pick('mx.ip' + k, cell.x, cell.y, cell.w, 16, ib('insert.param', a, () => clamp(get() | 0, 0, q.list.length - 1), { label: q.label, lw: 76, opts: q.list, def: q.def }));
    else K.slider('mx.ip' + k, cell.x, cell.y, cell.w, 16, ib('insert.param', a, get, { label: q.label, lw: 76, vw: 30, min: q.min != null ? q.min : 0, max: q.max != null ? q.max : 100, def: q.def != null ? q.def : 50, col: G.TRACK[U.track % 8] })); });
  if (V.hasKey(it)) V.keyRow(A, it, r.x, r.y + 22 + rows * 19, r.w); // (section 35: what it listens to; section 37: a VOCODER's voice)
  if (it.type === 'TRANCE GATE') {
    const sy = r.y + 22 + rows * 19 + 1, sw = (r.w - 60) / 16, psn = V.playStep(U.track);
    K.label('mx.gl', r.x, sy + 9, 56, 'GATE', 'ink', 'small');
    for (let k = 0; k < 16; ++k) K.button('mx.g' + k, r.x + 56 + k * sw, sy, sw - 2, 18, { cmd: 'insert.gate', args: Object.assign({ k }, A), label: '', col: psn != null && psn % 16 === k ? 'play' : G.TRACK[U.track % 8], ink: 'ink' });
  }
}

function fxSlot(k, i, x, y, w, h) {
  const s = M.song, fx = s.fx[k];
  const r = K.panel(x, y, w, h, 'EFFECT ' + 'ABC'[k] + ' · ' + fx.type, { col: SEND_COL[k] + 'd', icon: 'pMix' });
  // its title is the handle: drag it above or below another to move it along the chain
  K.region(x + 1, y + 1, w - 2, 18, { id: 'fx.drag' + k, cursor: 'hand', cursorDrag: 'grabbing', cmd: 'fx.order', tip: 'Drag to move effect ' + 'ABC'[k] + ' along the chain',
    down: () => { if (K.drag) K.drag.fx = i; }, up: (mx, my, d) => { if (!d.moved) return; const to = fxPlaceAt(my); if (to !== i) C.exec('fx.order', { from: i, to }); } });
  K.pick('fx.type' + k, r.x, r.y, 140, 18, { cmd: 'fx.type', opts: D.FX_TYPES.map(n => ({ label: n, icon: n === 'OFF' ? 'del' : G.hasIcon(G.fxIcon(n)) ? G.fxIcon(n) : null })), get: () => Math.max(0, D.FX_TYPES.indexOf(fx.type)), set: v => C.exec('fx.type', { k, value: v }), def: 0, tip: C.tipOf('fx.type', { k }), menuW: 150, cols: 2 });
  K.menuButton('fx.pre' + k, r.x + 144, r.y, 26, 18, { cmd: 'menu.fxPreset', args: { k }, label: '', menuW: 180, items: () => { const pk = V.presetPicker({ for: 'fx' }); return pk.items.length ? pk.items.map(p => ({ cmd: 'preset.load', args: { for: 'fx', slot: k, name: p.name }, hint: p.rec.slot.type })) : [{ label: 'NONE YET', disabled: true }]; } });
  K.button('fx.init' + k, r.x + 174, r.y, 26, 18, { cmd: 'fx.init', args: { k }, label: '' });
  K.button('fx.up' + k, r.x + 203, r.y, 17, 18, { cmd: 'fx.order', args: { from: i, to: i - 1 }, label: '', icon: 'up', disabled: i === 0 });
  K.button('fx.dn' + k, r.x + 221, r.y, 17, 18, { cmd: 'fx.order', args: { from: i, to: i + 1 }, label: '', icon: 'down', disabled: i === 2 });
  // under the type, two columns: the return and the sync (when it has one), then its four settings (its FEED is under it)
  const g = K.grid(r.x, r.y + 22, r.w, Math.min(3 * 19 - 3, r.h - 22), 2, 3, 3), cell = (c2, row) => g(c2, row);
  { const c0 = cell(0, 0); K.slider('fx.ret' + k, c0.x, c0.y, c0.w, Math.min(16, c0.h), C.bind('fx.ret', { k }, { label: 'RETURN', inside: true, col: SEND_COL[k] })); }
  if (fx.type === 'OFF') return;
  const sk = D.FX_SYNC[fx.type], syncList = sk === 'RATE' ? D.RATE_SYNC : D.ECHO_SYNC, c1 = cell(1, 0);
  if (sk) {
    K.button('fx.sync' + k, c1.x, c1.y, 40, Math.min(16, c1.h), { cmd: 'fx.sync', args: { k }, font: 'small', icon: null });
    if (fx.sync) K.pick('fx.div' + k, c1.x + 43, c1.y, c1.w - 43, Math.min(16, c1.h), Object.assign(C.bind('fx.div', { k }), { label: undefined, opts: syncList, get: () => clamp(fx.div == null ? 5 : fx.div, 0, syncList.length - 1), def: 5 }));
  }
  const qd = (M.FX_PARAM_DEFS || {})[fx.type] || []; // (the effects pack's: a list is a pick)
  (D.FX_PARAMS[fx.type] || []).slice(0, 4).forEach((nm, j) => { const c2 = cell(j % 2, 1 + (j >> 1)), q = qd[j];
    if (q && q.list) K.pick('fx.p' + k + '.' + j, c2.x, c2.y, c2.w, Math.min(16, c2.h), Object.assign(C.bind('fx.param', { k, j }), { label: nm, opts: q.list, short: v => String(q.list[v]).split(' ')[0], get: () => clamp(((fx.p || [])[j] == null ? q.def : fx.p[j]) | 0, 0, q.list.length - 1), def: q.def }));
    else K.slider('fx.p' + k + '.' + j, c2.x, c2.y, c2.w, Math.min(16, c2.h), C.bind('fx.param', { k, j }, { label: nm, inside: true, col: SEND_COL[k] })); });
}
})();
