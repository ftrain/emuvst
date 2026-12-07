// STELLATE 88: LO-RES MIX (spec 13.6, 13.7; 14.2's MIX without knobs). STRIP: one track's strip, its bars played as
// PERFORM plays them (with RECORD GESTURES on, written into the pattern as lanes): LEVEL and PAN, the strip EQ, the
// three sends; its role. INSERTS: the track's three slots (a type each, on or bypassed, moved or
// copied to another strip), the one chosen opened: its mix, its settings, a trance gate's steps, presets. EFFECTS: the
// DSP-88's chain (3.1): the three effects in the chain's order, each feeding the next, moved up and down, REVERB LAST,
// the revision; the one chosen opened. MASTER: SMART MIX, the master level, the MXA-88's settings and what it measures.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U, C = window.S88C, LO = V.lo;
const clamp = K.clamp;
const SEND_COL = ['t3', 't5', 't6'];
const B = (cmd, args, label, icon, o) => ({ btn: Object.assign({ cmd, args, label, icon: icon || null }, o || {}) });
const perf = (t, k, label, col) => ({ draw: (x, y, w, h) => LO.perfBar('lo.mx.' + k + '.' + t, t, k, x, y, w, h, { label, col }) });
C.defs('lores', [
  { id: 'lo.fx', label: (c, a) => 'EFFECT ' + 'ABC'[a.k] , noIcon: 'its letter', on: (c, a) => (U.lo.fx | 0) === a.k, when: (c, a) => a.k >= 0 && a.k < 3, tip: (c, a) => 'Effect ' + 'ABC'[a.k] + ': ' + ((M.song.fx[a.k] || {}).type || 'OFF'), gen: (c, r) => ({ k: Math.floor(r() * 3) }), run: (c, a) => { U.lo.fx = a.k; } },
]);
const head = (r, p, title) => { const b = LO.header(r, p); return b; };

// ======================================================================= STRIP
LO.opts['track.role'] = () => (M.ROLES || ['AUTO', 'DRUMS', 'BASS', 'LEAD', 'VOICE', 'PAD', 'KEYS', 'OTHER']).slice();
function strip(r, p) {
  const b = head(r, p), t = U.track, tr = M.song.tracks[t], col = G.TRACK[t % 8], eqOn = (tr.eq || {}).on !== 0, roles = LO.opts['track.role']();
  LO.trackHeader(b.x + 2, b.y, b.w - 4, 26);
  LO.form('lo.mx.st', { x: b.x + 2, y: b.y + 28, w: b.w - 4, h: b.h - 28 }, [
    { row: [perf(t, 'LEVEL', 'LEVEL', col), perf(t, 'PAN', 'PAN', 'g3')] },
    { row: [B('track.eqOn', { t }, 'EQ', null, { col: 'select', w: 40 }), perf(t, 'EQLO', 'EQ LOW', eqOn ? col : 'g6')].map(c => c.btn && c.btn.w ? Object.assign({ w: c.btn.w }, c) : c) },
    perf(t, 'EQMID', 'EQ MID', eqOn ? col : 'g6'), perf(t, 'EQMIDF', 'MID FREQ', eqOn ? col : 'g6'), perf(t, 'EQHI', 'EQ HIGH', eqOn ? col : 'g6'),
    { bar: 'track.eqCut', args: { t }, label: 'LOW CUT', col: eqOn ? col : 'g6', o: { min: 0, max: 127, def: 0, step: 1, fmt: V.cutText } },
    ...[0, 1, 2].map(k => perf(t, 'SEND' + 'ABC'[k], 'SEND ' + 'ABC'[k] + ' ' + ((M.song.fx[k] || {}).type || 'OFF'), SEND_COL[k])),
    { bar: 'track.width', args: { t }, label: 'WIDTH', col: 'g3' },
    { pick: 'track.role', args: { t }, label: 'ROLE', opts: roles },
  ]);
}
LO.gets['track.role'] = a => Math.max(0, LO.opts['track.role']().indexOf((M.song.tracks[a.t] || {}).role || 'AUTO'));

// ======================================================================= INSERTS
const insArgs = slot => ({ t: U.track, slot });
function inserts(r, p) {
  const b = head(r, p), t = U.track, tr = M.song.tracks[t], list = V.inserts(tr), col = G.TRACK[t % 8];
  LO.trackHeader(b.x + 2, b.y, b.w - 4, 26);
  if (U.mix.slot >= list.length) U.mix.slot = Math.max(0, list.length - 1);
  const rows = [];
  list.forEach((x, s) => {
    const A = insArgs(s), on = x.on !== 0;
    rows.push({ row: [B('mix.slot', A, (s + 1) + ' ' + x.type, null, { on: U.mix.slot === s, col: 'select', w: '2fr', tip: 'Insert ' + (s + 1) + ', ' + x.type + ': tap to open it' }), B('insert.bypass', A, on ? 'ON' : 'OFF', 'power', { col: 'play', ink: 'ink' }), B('lo.sheet', { kind: 'slot', slot: s }, '…', null, { font: 'title', w: 30 })] });
  });
  if (list.length < 3) rows.push({ row: [B('lo.sheet', { kind: 'insertAdd' }, 'ADD AN INSERT', 'plus', { primary: true })] });
  const it = list[U.mix.slot];
  if (it) {
    const s = U.mix.slot, A = insArgs(s), def = D.insertDef(it.type), ps = def.params || [];
    rows.push({ head: (s + 1) + ' ' + it.type });
    rows.push({ row: [{ pick: 'insert.type', args: A, label: 'TYPE' }, B('lo.sheet', { kind: 'insertPresets', slot: s }, 'PRESETS', 'star'), B('insert.move', Object.assign({ to: s - 1 }, A), '', 'up', { w: 30 }), B('insert.move', Object.assign({ to: s + 1 }, A), '', 'down', { w: 30 })] });
    rows.push({ draw: (x, y, w, h) => LO.bar('lo.mx.imix', x, y, w, h, { cmd: 'insert.mix', args: A, get: () => it.mix == null ? 100 : it.mix, set: v => C.exec('insert.mix', Object.assign({ value: v }, A)), min: 0, max: 100, def: 100, step: 1, fmt: K.pct, tip: C.tipOf('insert.mix', A), dest: V.destFor ? V.destFor('insert.mix', A) : null }, 'MIX', col) });
    ps.forEach((q, k) => { const a = Object.assign({ k }, A), get = () => it.p && it.p[k] != null ? it.p[k] : q.def != null ? q.def : 50;
      if (q.list) rows.push({ pick: 'insert.param', args: a, label: q.label, opts: q.list });
      else rows.push({ draw: (x, y, w, h) => LO.bar('lo.mx.ip' + k, x, y, w, h, { cmd: 'insert.param', args: a, get, set: v => C.exec('insert.param', Object.assign({ value: v }, a)), min: q.min != null ? q.min : 0, max: q.max != null ? q.max : 100, def: q.def != null ? q.def : 50, step: 1, tip: C.tipOf('insert.param', a), dest: V.destFor ? V.destFor('insert.param', a) : null }, q.label, col) }); });
    if (def.key) { // (the VOCODER's key: the track it hears)
      rows.push({ pick: 'insert.key', args: A, label: 'KEY' }); }
    if (it.type === 'TRANCE GATE') { rows.push({ head: 'GATE' }); const ps2 = V.playStep(t);
      for (let h = 0; h < 2; ++h) rows.push({ row: Array.from({ length: 8 }, (_, j) => { const k = h * 8 + j; return B('insert.gate', Object.assign({ k }, A), String(k + 1), null, { col: ps2 != null && ps2 % 16 === k ? 'play' : col, ink: 'ink' }); }) }); }
  }
  LO.form('lo.mx.in', { x: b.x + 2, y: b.y + 28, w: b.w - 4, h: b.h - 28 }, rows.map(rw => rw.row ? Object.assign(rw, { row: rw.row.map(c => c && c.btn && c.btn.w ? Object.assign({ w: c.btn.w }, c) : c) }) : rw));
}
// (the pickers: each effect's icon and its name; an icon only where it has its two-dot drawing, 24)
const fxIconOf = n => n === 'OFF' ? 'del' : G.hasIcon(G.fxIcon(n)) && G.iconSizes(G.fxIcon(n)).includes(24) ? G.fxIcon(n) : null;
LO.opts['insert.type'] = () => D.INSERTS.map(n => ({ label: n, icon: fxIconOf(n) }));
LO.gets['insert.type'] = a => Math.max(0, D.INSERTS.indexOf((V.inserts(M.song.tracks[a.t] || {})[a.slot] || {}).type));
LO.opts['insert.key'] = () => V.keyOpts();
LO.gets['insert.key'] = a => { const x = V.inserts(M.song.tracks[a.t] || {})[a.slot]; return x && x.key != null && x.key >= 0 ? x.key + 1 : 0; };
LO.opts['insert.param'] = a => { const x = V.inserts(M.song.tracks[a.t] || {})[a.slot], q = x && (D.insertDef(x.type).params || [])[a.k]; return q && q.list ? q.list.slice() : []; };
LO.gets['insert.param'] = a => { const x = V.inserts(M.song.tracks[a.t] || {})[a.slot], q = x && (D.insertDef(x.type).params || [])[a.k]; return x && x.p && x.p[a.k] != null ? x.p[a.k] | 0 : q && q.def != null ? q.def : 0; };
LO.SHEETS.insertAdd = () => ({ title: 'ADD AN INSERT', items: D.INSERTS.filter(n => n !== 'OFF').map(type => ({ label: type, hint: '', icon: fxIconOf(type), cmd: 'insert.add', args: { t: U.track, type }, leads: type === 'TRANCE GATE' ? ['insert.gate'] : null,
  act: () => { const n = V.inserts(M.song.tracks[U.track]).length; C.exec('insert.add', { t: U.track, type }); if (V.inserts(M.song.tracks[U.track]).length > n) U.mix.slot = n; } })) }); // (the one added is the one opened)
LO.SHEETS.insertPresets = sh => { const pk = V.presetPicker({ for: 'insert', slot: sh.slot }); return { title: 'INSERT PRESETS', items: pk.items.map(it => ({ label: it.name, hint: it.cat, cmd: 'preset.load', args: { for: 'insert', slot: sh.slot, name: it.name } })) }; };

// ======================================================================= EFFECTS: A, B and C
LO.opts['fx.type'] = () => D.FX_TYPES.map(n => ({ label: n, icon: fxIconOf(n) }));
// a send slot's setting that is a list (the effects pack's): its options and its index
const fxDef = a => ((M.FX_PARAM_DEFS || {})[(M.song.fx[a.k] || {}).type] || [])[a.j];
LO.opts['fx.param'] = a => { const q = fxDef(a); return q && q.list ? q.list.slice() : []; };
LO.gets['fx.param'] = a => { const q = fxDef(a), v = ((M.song.fx[a.k] || {}).p || [])[a.j]; return v != null ? v | 0 : q ? q.def : 0; };
LO.gets['fx.type'] = a => Math.max(0, D.FX_TYPES.indexOf((M.song.fx[a.k] || {}).type));
LO.opts['fx.div'] = a => (D.FX_SYNC[(M.song.fx[a.k] || {}).type] === 'RATE' ? D.RATE_SYNC : D.ECHO_SYNC).slice();
function effects(r, p) {
  const b = head(r, p), k = clamp(U.lo.fx | 0, 0, 2), fx = M.song.fx[k] || {}, A = { k }, s = M.song, order = M.fxOrderOf(s), d = M.dspLoad(s);
  // the chain in one row (each effect in its place, the open one lit; EARLIER and LATER move it), what each feeds under it
  const at = order.indexOf(k), sm = c => Object.assign({ w: c.btn.w }, c);
  const chain = [
    { row: order.map(j => B('lo.fx', { k: j }, 'ABC'[j] + ' ' + ((s.fx[j] || {}).type || 'OFF'), null, { col: SEND_COL[j], ink: 'ink' }))
      .concat([sm(B('fx.order', { from: at, to: at - 1 }, '', 'up', { w: 30, disabled: at === 0 })), sm(B('fx.order', { from: at, to: at + 1 }, '', 'down', { w: 30, disabled: at === 2 }))]) },
    { text: order.slice(0, 2).map(j => { const q = M.fxNext(s, j); return q < 0 || (s.fx[j] || {}).type === 'OFF' ? null : 'ABC'[j] + ' INTO ' + 'ABC'[q] + ' ' + Math.round((s.fx[j] || {}).feed || 0) + '%'; }).filter(Boolean).join(' · ') || 'NOTHING FEEDS ON', col: 'g4' },
  ];
  const n = M.fxNext(s, k);
  const rows = [
    ...chain,
    { head: 'EFFECT ' + 'ABC'[k] },
    { row: [{ pick: 'fx.type', args: A, label: 'TYPE', w: '2fr' }, B('lo.sheet', { kind: 'fxPresets', k }, 'PRESETS', 'star'), B('fx.init', A, '', 'init', { w: 30 })].map(c => c.btn && c.btn.w ? Object.assign({ w: c.btn.w }, c) : c) },
    { bar: 'fx.ret', args: A, label: 'RETURN', col: SEND_COL[k] },
    n >= 0 && fx.type !== 'OFF' ? { bar: 'fx.feed', args: A, label: 'FEED INTO ' + 'ABC'[n] + ' ' + s.fx[n].type, col: 'amber' } : null,
    D.FX_SYNC[fx.type] ? { row: [B('fx.sync', A, 'SYNC', 'metro', { col: 'select' }), fx.sync ? { pick: 'fx.div', args: A, label: 'TIME', w: '2fr' } : { label: 'FREE TIME', col: 'g5', w: '2fr' }] } : null,
    ...(D.FX_PARAMS[fx.type] || []).slice(0, 4).map((nm, j) => fxDef({ k, j }) && fxDef({ k, j }).list ? { pick: 'fx.param', args: { k, j }, label: nm } : { bar: 'fx.param', args: { k, j }, label: nm, col: SEND_COL[k] }),
    { head: 'THE CHAIN' },
    { row: [B('fx.reverbLast', {}, 'REVERB LAST', null, { col: 'select', w: '2fr' }), B('machine.dsp', {}, 'REV C', null, { col: 'select' })] },
    { text: 'DSP-88 ' + Math.round(d.load / M.DSP_CAPACITY * 100) + '%' + (d.bypassed ? ' · ' + d.bypassed + ' INSERT' + (d.bypassed > 1 ? 'S' : '') + ' OFF' : ''), col: d.bypassed ? 'rec' : 'g4' },
  ];
  LO.form('lo.mx.fx', b, rows);
}
LO.SHEETS.fxPresets = sh => { const pk = V.presetPicker({ for: 'fx', slot: sh.k }); return { title: 'EFFECT ' + 'ABC'[sh.k] + ' PRESETS', items: pk.items.map(it => ({ label: it.name, hint: it.cat, cmd: 'preset.load', args: { for: 'fx', slot: sh.k, name: it.name } })) }; };

// ======================================================================= MASTER
// SMART MIX's report: a track a line (its level), then each change of its EQ and inserts with its reason
function smartRows(S) {
  if (!S || !S.report) return [];
  const out = [{ head: 'WHAT SMART MIX DID' }];
  S.report.forEach(q => {
    const t = M.song.tracks[q.t] || {}, items = V.smartItems ? V.smartItems(q) : [];
    if (q.before === q.after && !items.length) return;
    out.push({ text: (t.name || '?') + ' · ' + (q.role || '') + ' · ' + (q.before === q.after ? 'LEVEL ' + q.after : 'LEVEL ' + q.before + ' > ' + q.after), col: 'ink' });
    items.forEach(it => out.push({ text: '  ' + it.text + ' · ' + it.tip, col: 'g3' }));
  });
  if (out.length === 1) out.push({ text: 'NOTHING TO CHANGE', col: 'g4' });
  return out;
}
function master(r, p) {
  const b = head(r, p), m = M.status && M.status.mix, f1 = v => v == null ? '—' : v.toFixed(1), S = U.mix.smart;
  const smart = S ? [B('mix.smartUndo', {}, 'UNDO SMART MIX', 'undo'), B('mix.smartClose', {}, 'KEEP IT', 'del')] : [B('mix.smart', {}, U.mix.busy ? 'MIXING…' : 'SMART MIX', U.mix.busy ? null : 'smartmix', { face: U.mix.busy ? 'amber' : 'plus', inkOff: 'white' }), B('mix.flat', {}, 'FLAT MIX', 'init')];
  LO.form('lo.mx.ms', b, [
    { row: smart },
    { text: S ? S.n + ' CHANGE' + (S.n === 1 ? '' : 'S') + (S.stub ? ', LEVELS ONLY' : '') + '' : 'LUFS ' + f1(m && m.lufsS) + ' · TRUE PEAK ' + f1(m && m.truePeak) + ' DB' + (m && m.limiter ? ' · LIMITING ' + f1(m.limiter) : ''), col: 'g4' },
    ...smartRows(S),
    { bar: 'song.master', label: 'MASTER', col: 'g3' },
    ...[0, 1, 2].map(k => ({ bar: 'fx.ret', args: { k }, label: 'RETURN ' + 'ABC'[k] + ' ' + ((M.song.fx[k] || {}).type || 'OFF'), col: SEND_COL[k] })),
    { head: 'THE MXA-88' },
    ...['glue', 'tape', 'gain', 'monoHz', 'ceiling', 'bits'].map(k => ({ bar: 'mix.' + k, col: 'g3' })),
    { row: ['monoBass', 'comp', 'limiter', 'dither'].map(k => B('mix.' + k, {}, null, null, { col: 'select' })) },
  ]);
}

LO.add({ key: 'mix', name: 'MIX', icon: 'pMix', tab: 'mix', hi: 'mix', covers: ['lo.track', 'track.mute', 'track.solo', 'track.select', 'lo.sheet'],
  views: [{ key: 'strip', name: 'STRIP', covers: ['perform.gesture', 'track.eqOn', 'track.eqCut', 'track.role', 'track.width'] },
    { key: 'inserts', name: 'INSERTS', covers: ['mix.slot', 'insert.*', 'preset.load'] },
    { key: 'fx', name: 'EFFECTS', covers: ['lo.fx', 'fx.*', 'preset.load', 'machine.dsp'] },
    { key: 'master', name: 'MASTER', covers: ['mix.*', 'song.master', 'fx.ret'] }],
  draw(r, p) { const v = LO.viewOf('mix'); if (v === 'inserts') inserts(r, p); else if (v === 'fx') effects(r, p); else if (v === 'master') master(r, p); else strip(r, p); } });
})();
