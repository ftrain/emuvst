// STELLATE 88 system software: LO-RES (spec 13.6). The VDP-88's second video mode, the TV mode a 1988 home machine
// would have: 320 x 200, 16:10, Silkscreen 8 px. On an iPhone in landscape it is a whole-number scale (x5 is 1600 x
// 1000 device pixels, a logical pixel about 1.7 pt, so 26 px is a 44 pt finger); on a desktop, a playful TV mode and
// the layout for a small window. The same command registry and the same toolkit as HI-RES; only the arrangement
// changes: one thing at a time (one track, one strip, one pad), a tab bar of icons at the bottom, the transport
// always at the top, every target at least 26 logical px on its short side, nothing that only a hover tells (a long
// press, or the ? button and a tap, says what a thing does). This file: the frame, its commands, the tab bar and the
// transport, the sheet (a full-screen list: tracks, patterns, presets), the tip card, the lints. The pages are
// ui/os/lores/lo-*.js. Defines V.lo.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U, C = window.S88C, X = window.S88Transport, E = window.S88Edits;
const clamp = K.clamp;
const LO = V.lo = {};
const W = 320, H = 200, TOP = 29, TABY = 172; // the transport 0..28, the page 29..171, the tabs 172..199
LO.R = { x: 0, y: TOP, w: W, h: TABY - TOP }; // the page's rect
LO.MIN = 26; // the smallest target, logical px on its short side (a 44 pt finger at x5)
LO.pages = [];
LO.add = p => { LO.pages.push(p); return p; };
LO.page = key => LO.pages.find(p => p.key === key);
const lo = () => U.lo;

// ======================================================================= the tabs and the HI-RES pages they stand for
// PLAY is ARRANGE's PERFORM view for one track; SCENES is ARRANGE's scenes; NOTES and MIX are theirs; MORE lists the
// rest (each a LO-RES card: a summary and its key commands, or HI-RES only for now)
const TABS = [
  { key: 'play', name: 'PLAY', icon: 'pPerform', hi: 'arrange', tip: 'PLAY: one track at a time, its patterns and its bars, played live (PERFORM)' },
  { key: 'notes', name: 'NOTES', icon: 'pPattern', hi: 'notes', tip: "NOTES: the track's pattern: the steps of a drum, a piano roll for the rest" },
  { key: 'mix', name: 'MIX', icon: 'pMix', hi: 'mix', tip: 'MIX: one strip at a time, its level, pan, EQ and sends; past the last, the master' },
  { key: 'scenes', name: 'SCENES', icon: 'scene', hi: 'arrange', tip: 'SCENES: launch a scene with a tap; it plays from the next bar' },
  { key: 'more', name: 'MORE', icon: 'more16', hi: null, tip: 'MORE: the other pages (SOUND, FILES, KEYS ...): a summary each, and what they do most' },
];
LO.TABS = TABS;
// the tab a HI-RES page is shown on
const tabOf = page => page === 'notes' ? 'notes' : page === 'mix' ? 'mix' : page === 'arrange' ? (lo().tab === 'scenes' ? 'scenes' : 'play') : 'more';
// U.page is the truth (a command that goes to a page, such as NEW SONG, shows it here too): when it moves, the tab follows
function sync() {
  const l = lo();
  if (U.page === l.last) return;
  l.last = U.page; l.tab = tabOf(U.page);
  if (l.tab === 'more') l.card = U.page;
}
LO.goTab = tab => {
  const l = lo(), T = TABS.find(t => t.key === tab); if (!T) return;
  l.tab = tab; l.sheet = null;
  if (tab === 'play') U.arrange.view = 1;
  if (tab === 'scenes') { U.arrange.view = 0; l.scene = Math.floor((M.song.curScene || 0) / 6); } // (the page with the scene you are on)
  if (T.hi) V.go(T.hi); else l.card = '';
  l.last = U.page;
};
// MORE's cards: the HI-RES pages without a LO-RES page, and two of LO-RES's own (KEYS, SONG)
LO.cards = () => [{ key: 'keys', name: 'KEYS', icon: 'piano', own: true }, { key: 'song', name: 'SONG', icon: 'pSong', own: true }]
  .concat(V.pages.filter(p => !['notes', 'mix', 'arrange'].includes(p.key)).map(p => ({ key: p.key, name: p.name, icon: p.icon })));

// ======================================================================= the commands (scope 'lores': in force in LO-RES)
const rnd = (r, n) => Math.floor(r() * n);
LO.SETS = [['TONE', ['CUTOFF', 'RES', 'DECAY'], 'The sound: cutoff, resonance, decay'], ['DRIVE', ['DRIVE', 'ENV', 'AGE'], 'Drive, the filter envelope, age'],
  ['MIX', ['LEVEL', 'PAN', 'SENDA'], 'Level, pan, send A'], ['SENDS', ['SENDA', 'SENDB', 'SENDC'], 'The three sends'], ['EQ', ['EQLO', 'EQMID', 'EQHI'], 'The strip EQ: low, mid, high']];
C.def({ id: 'view.lores', scope: 'global', lores: true, label: 'LO-RES', noIcon: 'a video mode: its label', on: () => !!U.lo.on,
  tip: () => U.lo.on ? 'Back to HI-RES: 1024 x 640, every page at once' : 'LO-RES: 320 x 200, the TV mode (and the phone): one thing at a time, finger-sized',
  gen: (c, r) => ({ on: rnd(r, 2) }), run: (c, a) => { U.lo.on = a.on != null ? (a.on ? 1 : 0) : (U.lo.on ? 0 : 1); U.lo.last = ''; K.say(U.lo.on ? 'LO-RES: 320 x 200' : 'HI-RES: 1024 x 640'); } });
C.defs('lores', [
  { id: 'lo.tab', label: (c, a) => (TABS.find(t => t.key === a.tab) || TABS[0]).name, icon: (c, a) => (TABS.find(t => t.key === a.tab) || TABS[0]).icon, on: (c, a) => lo().tab === a.tab, when: (c, a) => !!TABS.find(t => t.key === a.tab),
    tip: (c, a) => (TABS.find(t => t.key === a.tab) || TABS[0]).tip, gen: (c, r) => ({ tab: TABS[rnd(r, TABS.length)].key }), run: (c, a) => { LO.goTab(a.tab); } },
  { id: 'lo.track', label: (c, a) => a.d < 0 ? 'THE TRACK BEFORE' : 'THE NEXT TRACK', icon: (c, a) => a.d < 0 ? 'left' : 'right', keys: ['left', 'right'], keyArgs: (c, key) => ({ d: key === 'left' ? -1 : 1 }),
    when: (c, a) => ['play', 'mix'].includes(lo().tab) && !lo().sheet && (a.d === -1 || a.d === 1),
    tip: (c, a) => lo().tab === 'mix' ? (a.d < 0 ? 'The strip before' : 'The next strip (after the last: the master)') : a.d < 0 ? 'The track before (or swipe right on its name)' : 'The next track (or swipe left on its name)',
    gen: (c, r) => ({ d: r() < 0.5 ? -1 : 1 }), run: (c, a) => LO.step(a.d) },
  { id: 'lo.set', label: 'WHICH BARS', noIcon: 'its label', short: (c, a) => (LO.SETS[a.v] || LO.SETS[0])[0], on: (c, a) => lo().set === a.v, when: (c, a) => a.v >= 0 && a.v < LO.SETS.length,
    tip: (c, a) => 'The bars PLAY shows: ' + (LO.SETS[a.v] || LO.SETS[0])[2] + '. Tap for the next set', gen: (c, r) => ({ v: rnd(r, LO.SETS.length) }), run: (c, a) => { lo().set = a.v; } },
  { id: 'lo.card', label: (c, a) => a.card ? ((LO.cards().find(k => k.key === a.card) || {}).name || a.card) : 'MORE', icon: (c, a) => a.card ? (LO.cards().find(k => k.key === a.card) || {}).icon || 'more16' : 'left',
    when: (c, a) => !a.card || !!LO.cards().find(k => k.key === a.card),
    tip: (c, a) => a.card ? 'Open ' + ((LO.cards().find(k => k.key === a.card) || {}).name || a.card) : 'Back to the list of pages', gen: (c, r) => { const k = LO.cards(); return r() < 0.2 ? { card: '' } : { card: k[rnd(r, k.length)].key }; },
    run: (c, a) => { const l = lo(), k = LO.cards().find(q => q.key === a.card); l.tab = 'more'; l.card = a.card || ''; if (k && !k.own && !V.pageWhy(k.key)) V.go(k.key); l.last = U.page; } },
  { id: 'lo.explain', label: 'WHAT IS THIS?', noIcon: 'its label, a question mark', on: () => !!lo().explain, tip: () => lo().explain ? 'Info is on: tap anything to learn what it does; tap ? again to use them' : 'Info: then tap anything to learn what it does (or press and hold it)',
    gen: () => ({}), run: () => { const l = lo(); l.explain = l.explain ? 0 : 1; l.tip = l.explain ? { text: 'Tap anything to learn what it does. Tap ? again when you are done', id: 'lo.info' } : null; } },
  { id: 'lo.tipClose', label: 'CLOSE', icon: 'del', when: () => !!lo().tip, tip: 'Close the card', gen: () => ({}), run: () => { lo().tip = null; } },
  { id: 'lo.sheet', label: (c, a) => ({ tracks: 'TRACKS', patterns: 'PATTERNS', presets: 'PRESETS', songs: 'OPEN A SONG', grooves: 'GROOVES', inserts: 'INSERTS', slot: 'THIS INSERT', slotTo: (a.mode === 'copy' ? 'COPY' : 'MOVE') + ' TO…', smooth: 'SMOOTH', subs: 'SUBS' })[a.kind] || 'A LIST', icon: (c, a) => ({ tracks: 'hand', patterns: 'pPattern', presets: 'star', songs: 'open', grooves: 'star', inserts: 'link', slot: 'link', slotTo: a.mode === 'copy' ? 'dup' : 'hand', smooth: 'stairs', subs: 'sub' })[a.kind] || 'more16',
    when: (c, a) => !!SHEETS[a.kind], tip: (c, a) => ({ tracks: 'Choose a track (or add one)', patterns: "The track's patterns: choose one, or a new one", presets: 'Load a preset into the track', songs: 'Open a song: the demo, or one you saved', grooves: 'Load a groove into the pattern', inserts: "The strip's inserts: tap one to remove it, move it or copy it", slot: 'This insert: remove it, move it or copy it', slotTo: (a.mode === 'copy' ? 'Copy' : 'Move') + ' the insert: to which slot or strip', smooth: 'SMOOTH: how long a move of a bar takes to arrive', subs: 'The SUBs of the pattern. Choose a variant to see it, or set how often it plays' })[a.kind] || 'A list',
    gen: (c, r) => { const kind = Object.keys(SHEETS)[rnd(r, Object.keys(SHEETS).length)]; return Object.assign({ kind }, /^slot/.test(kind) ? { slot: rnd(r, 3), mode: r() < 0.5 ? 'move' : 'copy' } : {}); }, run: (c, a) => { lo().sheet = Object.assign({}, a, { scroll: 0 }); } },
  { id: 'lo.sheetClose', label: 'CLOSE THE LIST', icon: 'del', when: () => !!lo().sheet, tip: 'Close the list', gen: () => ({}), run: () => { lo().sheet = null; } },
  { id: 'lo.sheetScroll', label: 'SCROLL THE LIST', icon: (c, a) => a.d < 0 ? 'up' : 'down', when: () => !!lo().sheet, tip: (c, a) => a.d < 0 ? 'Up the list' : 'Down the list', gen: (c, r) => ({ d: r() < 0.5 ? -1 : 1 }),
    run: (c, a) => { const s = lo().sheet; s.scroll = Math.max(0, s.scroll + a.d * 8); } },
]);
// next and previous: a track (PLAY), a strip (MIX: past the last track, the master)
LO.step = d => {
  const l = lo(), n = M.song.tracks.length;
  if (l.tab === 'mix') {
    if (l.master) { if (d < 0) { l.master = 0; V.selectTrack(n - 1); } else { l.master = 0; V.selectTrack(0); } return; }
    if (d > 0 && U.track >= n - 1) { l.master = 1; return; }
    if (d < 0 && U.track === 0) { l.master = 1; return; }
  }
  V.selectTrack((U.track + d + n) % n);
};

// ======================================================================= the widgets: the toolkit's, in Silkscreen
// a button (K.button, its label in Silkscreen 8)
LO.btn = (id, x, y, w, h, o) => K.button(id, x, y, w, h, Object.assign({ font: 'small', iconSize: o.icon && /16$/.test(o.icon) ? 16 : 12 }, o));
// a number dragged up and down (or turned with a wheel; a double tap resets), its value large: o is C.bind's
LO.num = (id, x, y, w, h, o) => {
  const v = o.get(), hv = K.isHover(id) || K.isDrag(id), act = K.isDrag(id) && K.drag.moved;
  K.sunken(x, y, w, h, act ? 'select' : hv ? 'white' : 'paper');
  if (o.label) K.label(id + '.l', x + 3, y + 6, w - 6, o.label, act ? 'white' : 'g5', 'small');
  K.label(id + '.v', x + 3, y + h / 2 + (o.label ? 3 : 0), w - 6, o.fmt ? o.fmt(v) : String(v), act ? 'white' : 'ink', 'title', 'center');
  const step = o.step || 1, set = nv => { nv = clamp(Math.round(nv / step) * step, o.min, o.max); if (nv !== o.get()) o.set(nv); };
  return K.region(x, y, w, h, { id, cursor: 'ns', kind: 'field', cmd: o.cmd, tip: o.tip + '. Drag up or down; double-tap resets',
    move: (mx, my, dx, dy) => { const d = K.drag; d.acc -= dy * Math.max(step, (o.max - o.min) / 100); const k = Math.trunc(d.acc / step); if (k) { d.acc -= k * step; set(o.get() + k * step); } },
    wheel: dd => set(o.get() + dd * step), dbl: o.def != null ? () => set(o.def) : null });
};
// a heading in a page: the name large, a line under it
LO.title = (x, y, w, s, c = 'ink') => K.label('lo.h:' + s, x, y, w, s, c, 'title');

// ======================================================================= the transport: always at the top
function transport() {
  G.fill(0, 0, W, TOP - 1, 'face'); G.fill(0, 0, W, 1, 'faceHi'); G.fill(0, TOP - 1, W, 1, 'black');
  const y = 1, h = 26, f = K.flow(2, y, 2), T = M.transport || {}, st = V.chart();
  LO.btn('lo.t.play', f.take(30), y, 30, h, { cmd: 'transport.play', label: '', col: 'play', ink: 'ink' });
  LO.btn('lo.t.loop', f.take(30), y, 30, h, { cmd: 'transport.loop', label: '', col: 'select' });
  LO.btn('lo.t.stop', f.take(30), y, 30, h, { cmd: 'transport.stop', label: '' });
  LO.btn('lo.t.rec', f.take(30), y, 30, h, { cmd: 'transport.rec', label: '', col: 'rec', acc: 'rec', ink: 'white', inkOff: 'recDk' });
  // where it is, and what plays, on the little LCD
  const lx = f.take(62); G.well(lx, y, 62, h, 'lcd');
  const pos = T.playing ? Math.max(0, Math.floor(T.posSteps || 0)) : 0, bar = Math.floor(pos / 16) + 1, beat = Math.floor(pos % 16 / 4) + 1;
  K.label('lo.t.pos', lx + 3, y + 8, 40, bar + '.' + beat, T.playing ? 'lcdText' : 'lcdDim', 'small');
  K.label('lo.t.state', lx + 3, y + 19, 40, X.LABEL[st.state], st.state === 'RECORDING' ? 'rec' : T.playing ? 'lcdText' : 'lcdDim', 'small');
  K.region(lx, y, 44, h, { id: 'lo.t.posr', tip: 'Where the song is (bar and beat) and what plays: ' + st.state });
  if (V.budgetGauge) V.budgetGauge('lo.t.budget', lx + 45, y + 2, 15, h - 4, { tell: true }); // the slots, ROM and RAM (section 20)
  LO.num('lo.t.bpm', f.take(58), y, 58, h, Object.assign(C.bind('song.bpm'), { label: 'BPM' }));
  LO.btn('lo.t.undo', f.take(30), y, 30, h, { cmd: 'edit.undo', label: '' });
  const ix = W - 2 - 30;
  LO.btn('lo.info', ix, y, 30, h, { cmd: 'lo.explain', label: '?', font: 'title', col: 'amber', ink: 'ink' });
}

// ======================================================================= the tab bar: icons, at the bottom (where a thumb is)
function tabBar() {
  G.fill(0, TABY - 1, W, H - TABY + 1, 'g3'); G.fill(0, TABY - 1, W, 1, 'black');
  const tw = W / TABS.length, l = lo();
  TABS.forEach((T, i) => {
    const x = Math.round(i * tw), w = Math.round((i + 1) * tw) - x, on = l.tab === T.key && !l.sheet, id = 'lo.tab.' + T.key, hv = K.isHover(id) || K.isDrag(id);
    if (on) { G.fill(x, TABY - 1, w - 1, H - TABY + 1, 'g13'); G.fill(x, H - 1, w - 1, 1, 'white'); G.fill(x + w - 1, TABY, 1, H - TABY, 'black'); }
    else K.bevel3(x + 2, TABY + 2, w - 4, H - TABY - 3, K.isDrag(id), hv ? 'g13' : 'g11');
    G.icon(T.icon, x + Math.round((w - 16) / 2), TABY + 2, on ? 'ink' : 'g3', on ? 'amber' : null, 16);
    K.label(id + '.l', x + 2, TABY + 22, w - 4, T.name, on ? 'ink' : 'g3', 'small', 'center');
    K.region(x, TABY, w, H - TABY, { id, cursor: 'finger', cmd: 'lo.tab', tip: C.tipOf('lo.tab', { tab: T.key }), click: () => C.exec('lo.tab', { tab: T.key }) });
  });
}

// ======================================================================= the sheet: a full-screen list (two columns of big rows)
// SHEETS[kind]() -> {title, items: [{label, hint, cmd, args, on, col}]}: a row runs its command and the sheet closes
const SHEETS = LO.SHEETS = {
  tracks: () => ({ title: 'TRACKS', items: M.song.tracks.map((t, i) => ({ label: (i + 1) + ' ' + t.name, cmd: 'track.select', args: { t: i }, on: i === U.track, col: G.TRACK[i % 8] }))
    .concat(C.when('track.add', { mode: 0 }) ? [{ label: '+ POLY', cmd: 'track.add', args: { mode: 0 } }, { label: '+ MONO', cmd: 'track.add', args: { mode: 1 } }, { label: '+ DRUMS', cmd: 'track.add', args: { mode: 3 } }] : []) }),
  patterns: () => { const tr = V.tr(); return { title: tr.name + ': PATTERNS', items: tr.patterns.map((p, i) => ({ label: p.name + ' · ' + p.len + ' STEPS', cmd: 'pattern.queue', args: { t: U.track, value: i }, on: i === tr.cur, col: G.TRACK[U.track % 8] }))
    .concat(LO.newNotes(), [{ label: '+ NEW PATTERN', cmd: 'pattern.new' }, { label: 'DUPLICATE ' + V.pattern().name, cmd: 'pattern.dup' }, { label: 'INIT ' + V.pattern().name, cmd: 'pattern.clear' }]) }; },
  // the track's inserts (MIX): a slot opens its sheet
  inserts: () => { const tr = V.tr(), l = V.inserts(tr); return { title: tr.name + ': INSERTS', items: l.map((x, i) => ({ label: (i + 1) + ' ' + x.type, hint: x.on === 0 ? 'BYPASSED' : '', cmd: 'lo.sheet', args: { kind: 'slot', slot: i } })) }; },
  // a slot: remove it, or move it or copy it (the next sheet says where)
  slot: () => { const s = lo().sheet, tr = V.tr(), x = V.inserts(tr)[s.slot]; if (!x) return { title: tr.name + ': NO INSERT ' + (s.slot + 1), items: [] };
    const a = { t: U.track, slot: s.slot };
    return { title: tr.name + ' · ' + (s.slot + 1) + ' ' + x.type, items: [{ label: 'REMOVE', cmd: 'insert.remove', args: a }, { label: 'MOVE TO…', cmd: 'lo.sheet', args: { kind: 'slotTo', slot: s.slot, mode: 'move' } }, { label: 'COPY TO…', cmd: 'lo.sheet', args: { kind: 'slotTo', slot: s.slot, mode: 'copy' } }] }; },
  // where it goes: another slot of this strip (move), or the end of another strip's (a full one says so)
  slotTo: () => { const s = lo().sheet, t = U.track, tr = V.tr(), x = V.inserts(tr)[s.slot], copy = s.mode === 'copy'; if (!x) return { title: tr.name + ': NO INSERT ' + (s.slot + 1), items: [] };
    const cmd = copy ? 'insert.copy' : 'insert.move', here = copy ? [] : V.inserts(tr).map((q, j) => j === s.slot ? null : { label: 'SLOT ' + (j + 1) + ' HERE', hint: q.type, cmd, args: { t, slot: s.slot, to: j } }).filter(Boolean);
    return { title: (copy ? 'COPY ' : 'MOVE ') + x.type + ' TO', items: here.concat(M.song.tracks.map((q, i) => (i === t && !copy) ? null : { label: (i + 1) + ' ' + q.name, hint: V.inserts(q).length >= 3 ? 'FULL' : V.inserts(q).length + '/3', col: G.TRACK[i % 8], cmd, args: { t, slot: s.slot, toT: i } }).filter(Boolean)) }; },
  // SMOOTH (PLAY): how long a move takes to arrive
  smooth: () => ({ title: 'SMOOTH: A MOVE ARRIVES', items: D.SMOOTH.map((n, v) => ({ label: n, hint: v === 0 ? 'AT ONCE' : '', cmd: 'perform.smooth', args: { v }, on: LO.smoothNow() === n })) }),
  // the pattern's SUBs (section 19): each variant (a tap shows it; the one playing says so), and its repeats
  subs: () => { const c = C.ctx(), subs = c.pat.subs || [], items = [];
    subs.forEach((u, k) => {
      const pv = V.subPlaying ? V.subPlaying(c, k) : null, sel = u.sel || 0, rep = u.vars[sel].rep, nm = 'SUB ' + (k + 1) + ' · ' + String.fromCharCode(65 + sel);
      u.vars.forEach((v, i) => items.push({ label: 'SUB ' + (k + 1) + ' · ' + String.fromCharCode(65 + i), hint: (pv === i ? 'ON · ' : '') + v.rep + 'X', cmd: 'sub.show', args: { k, v: i }, on: i === sel, col: 'amber' }));
      items.push({ label: nm + ' MORE', hint: rep + 'X', cmd: 'sub.rep', args: { k, v: sel, value: Math.min(16, rep + 1) } }, { label: nm + ' FEWER', hint: rep + 'X', cmd: 'sub.rep', args: { k, v: sel, value: Math.max(1, rep - 1) } });
    });
    return { title: subs.length ? c.pat.name + ': SUBS' : c.pat.name + ': NO SUBS', items }; },
  presets: () => { const pk = V.presetPicker({}); return { title: pk.title, items: pk.items.map(it => ({ label: it.name, hint: it.cat, cmd: 'preset.load', args: { name: it.name } })) }; },
  grooves: () => { const pk = V.presetPicker({ for: 'grooves' }); return { title: 'GROOVES', items: pk.items.map(it => ({ label: it.name, hint: it.cat, cmd: 'preset.load', args: { for: 'grooves', name: it.name } })) }; },
  songs: () => {
    const F = U.files; if (!F.songs && !F.loading) { F.loading = true; window.S88L.api('listSongs').then(l => { F.songs = Array.isArray(l) ? l.map(x => ({ name: x.name, modified: x.modified, png: x.png })) : []; F.loading = false; }, () => { F.songs = []; F.loading = false; }); }
    return { title: 'OPEN A SONG', items: [{ label: 'THE DEMO: RIVER', cmd: 'song.demo' }, { label: 'INIT SONG', cmd: 'song.init' }]
      .concat((F.songs || []).map(s => ({ label: s.name, hint: 'SAVED', cmd: 'disk.open', args: { name: s.name, kind: 'saved' } })))
      .concat(window.S88L.loadSongIndex().map(t => ({ label: t.name, hint: 'DEMO', cmd: 'disk.open', args: { name: t.name, kind: 'demo', file: t.file } }))) };
  },
};
// NEW NOTES (ARRANGE's cell menu, here in a track's PATTERNS): a new empty pattern for the scene you are on (its first
// section; else the section chosen), as long as it, played there; NOTES opens on it
LO.newNotes = () => {
  const s = M.song, sc = s.scenes[s.curScene], k0 = sc ? s.sections.findIndex(q => q.scene === sc.id) : -1, k = k0 >= 0 ? k0 : (U.arrange.at | 0), a = { k, t: U.track };
  return C.when('cell.newNotes', a) ? [{ label: '+ NEW NOTES · ' + ((E.sceneOf(s, k) || {}).name || 'HERE'), cmd: 'cell.newNotes', args: a }] : [];
};
const ROWH = 26, GAP = 2;
function sheet() {
  const s = lo().sheet, def = SHEETS[s.kind] && SHEETS[s.kind](); if (!def) { lo().sheet = null; return; }
  const x0 = 0, y0 = TOP, w = W, h = H - TOP;
  G.fill(x0, y0, w, h, 'g2');
  // the title row: the name, up and down, close
  K.elide('lo.sh.title', 6, y0 + 15, w - 110, def.title, 'white', 'title'); // (it may hold a name: cut, not a lint)
  const per = 2, rows = Math.floor((h - 30) / (ROWH + GAP)), vis = rows * per, n = def.items.length, maxS = Math.max(0, Math.ceil((n - vis) / per) * per);
  s.scroll = clamp(s.scroll, 0, maxS);
  LO.btn('lo.sh.up', w - 98, y0 + 1, 30, 26, { cmd: 'lo.sheetScroll', args: { d: -1 }, label: '', disabled: s.scroll <= 0 });
  LO.btn('lo.sh.dn', w - 66, y0 + 1, 30, 26, { cmd: 'lo.sheetScroll', args: { d: 1 }, label: '', disabled: s.scroll >= maxS });
  LO.btn('lo.sh.x', w - 32, y0 + 1, 30, 26, { cmd: 'lo.sheetClose', label: '' });
  const cw = Math.floor((w - 6) / per);
  for (let k = 0; k < vis; ++k) {
    const i = s.scroll + k, it = def.items[i]; if (!it) break;
    const x = x0 + 2 + (k % per) * (cw + 2), y = y0 + 30 + Math.floor(k / per) * (ROWH + GAP), id = 'lo.sh.' + k;
    const pr = K.isDrag(id) && !K.drag.moved, on = !!it.on, ok = C.when(it.cmd, it.args || {});
    K.bevel3(x, y, cw - 1, ROWH, pr, on ? 'select' : pr ? 'g11' : 'g12');
    let tx = x + 5;
    if (it.col) { G.fill(x + 3, y + 3, 4, ROWH - 6, it.col); tx += 6; }
    const hw = it.hint ? Math.min(60, Math.ceil(G.tw(it.hint, 'small')) + 4) : 0;
    K.elide(id + '.l', tx, y + ROWH / 2, cw - (tx - x) - hw - 6, it.label, !ok ? 'g7' : on ? 'white' : 'ink', 'small');
    if (hw) K.elide(id + '.h', x + cw - hw - 4, y + ROWH / 2, hw, it.hint, on ? 'white' : 'g6', 'small', 'right');
    // a tap chooses; a drag up or down scrolls the list
    K.region(x, y, cw - 1, ROWH, { id, cursor: 'finger', cmds: [it.cmd, 'lo.sheetScroll'], tip: C.tipOf(it.cmd, it.args || {}),
      move: () => { const d = K.drag; if (Math.abs(d.ly - d.y0) > ROWH) { const by = d.ly < d.y0 ? 1 : -1; d.y0 = d.ly; s.scroll = clamp(s.scroll + by * per, 0, maxS); } },
      wheel: d => { s.scroll = clamp(s.scroll - d * per, 0, maxS); },
      click: (mx, my, d) => { if (d && d.moved) return; if (!ok) { K.say('Not here'); return; } lo().sheet = null; C.exec(it.cmd, it.args || {}); } });
  }
  if (!n) K.label('lo.sh.none', 8, y0 + 44, w - 16, 'NOTHING HERE YET', 'g9', 'small');
}

// ======================================================================= what a thing does: a long press, or ? then a tap
// (in the words of a finger: a tap, a double tap; a right-click and the shift key are a mouse's, said as they are)
const touchWords = s => String(s).replace(/[Dd]ouble-click/g, m => m[0] === 'D' ? 'Double-tap' : 'double-tap').replace(/\b([Cc])lick(s?)\b/g, (m, c, p) => (c === 'C' ? 'Tap' : 'tap') + p);
LO.tipOf = h => touchWords((h && (h.tip || (h.cmd && C.tipOf(h.cmd)))) || '');
K.tapHook = (h, x, y, e) => {
  LO.pointer = (e && e.pointerType) || 'mouse';
  if (!U.lo.on) return false;
  const l = lo();
  if (l.tip && !(h && /^lo\.(tip|info)/.test(h.id))) l.tip = null; // any tap closes the card
  if (l.explain && h && h.id !== 'lo.info' && !/^lo\.tab\./.test(h.id)) { const t = LO.tipOf(h); if (t) l.tip = { text: t, id: h.id }; return true; }
  return false;
};
function tipCard() {
  const l = lo(), fresh = K.now() - K.toast.t < 3000;
  // a hover still for a while with a mouse (never on a touch screen): the same card
  const hover = !l.tip && LO.pointer !== 'touch' && K.hover && !K.drag && K.mouse.inside && K.now() - K.mouse.still > 900 && !K.tipHide ? LO.tipOf(K.hover) : '';
  const text = l.tip ? l.tip.text : hover || (fresh ? K.toast.text : '');
  if (!text) return;
  const w = W - 12, lines = G.wrap(text, w - 16, 'small').slice(0, 5), h = Math.max(LO.MIN, lines.length * 10 + 10), x = 6, y = TABY - 4 - h, ty = y + (h - lines.length * 10) / 2 + 5;
  G.fill(x + 3, y + 3, w, h, 'black'); G.fill(x, y, w, h, l.tip || hover ? 'tip' : 'paper'); G.frame(x, y, w, h, 'ink');
  lines.forEach((s, i) => K.elide('lo.tip.' + i, x + 7, ty + i * 10, w - 14, s, fresh && !l.tip && !hover ? 'recDk' : 'ink', 'small'));
  // (a card floats over the page: it is meant to cover what is under it, until a tap closes it)
  if (l.tip) K.region(x, y, w, h, { id: 'lo.tip', cursor: 'finger', float: true, cmd: 'lo.tipClose', tip: 'Tap to close', click: () => C.exec('lo.tipClose') });
}
// a press held still for half a second: the card says what it does (and the release does not click it)
function longPress() {
  const d = K.drag; if (!d || d.long || d.moved || K.now() - d.t0 < 550) return;
  const t = LO.tipOf(d.h); if (!t) return;
  d.long = true; lo().tip = { text: t, id: d.h.id };
}

// ======================================================================= the lints, LO-RES's: every target finger-sized, nothing off its page
LO.targetLint = (from = 0) => {
  for (let i = from; i < K.hits.length; ++i) {
    const h = K.hits[i]; if (h.layer || h.small || !(h.down || h.click || h.move || h.dbl || h.wheel || h.hwheel)) continue;
    const s = Math.min(h.w, h.h); if (s < LO.MIN - 0.01) K.lint.set('target:' + h.id, { id: h.id, text: '(a target ' + Math.round(h.w) + 'x' + Math.round(h.h) + ': smaller than ' + LO.MIN + ' px)', need: LO.MIN, have: Math.floor(s) });
  }
};
const boundsLint = (from, R) => {
  for (let i = from; i < K.hits.length; ++i) { const h = K.hits[i]; if (h.layer) continue; if (h.x < R.x - 0.5 || h.y < R.y - 0.5 || h.x + h.w > R.x + R.w + 0.5 || h.y + h.h > R.y + R.h + 0.5) K.lint.set('bounds:' + h.id, { id: h.id, text: '(outside the page: ' + Math.round(h.x) + ',' + Math.round(h.y) + ' ' + Math.round(h.w) + 'x' + Math.round(h.h) + ')', need: Math.round(h.x + h.w), have: R.x + R.w }); }
};

// ======================================================================= the frame
let booted = false;
LO.query = search => /[?&]lores=1(&|$)/.test(search || ''); // a browser opens in LO-RES with ?lores=1
LO.frame = () => {
  if (!booted) { booted = true; if (typeof location !== 'undefined' && LO.query(location.search)) U.lo.on = 1; }
  const on = !!U.lo.on;
  G.setMode(on ? 'lores' : 'hires');
  if (!on) return false;
  G.begin();
  G.dither(0, 0, W, H, 'desk', 'desk2');
  if (!M.song) { G.text(8, 20, 'STARTING…', 'white', 'title'); return true; }
  V.followEngine();
  if (U.track >= M.song.tracks.length) U.track = M.song.tracks.length - 1;
  sync();
  const l = lo(), R = LO.R;
  if (l.sheet && !SHEETS[l.sheet.kind]) l.sheet = null;
  try {
    if (l.sheet) { const h0 = K.hits.length; sheet(); boundsLint(h0, { x: 0, y: TOP, w: W, h: H - TOP }); }
    else {
      const page = LO.page(l.tab) || LO.pages[0];
      G.fill(R.x, R.y, R.w, R.h, 'face');
      G.clip(R.x, R.y, R.w, R.h);
      const h0 = K.hits.length;
      try { page.draw(R); } finally { G.unclip(); }
      boundsLint(h0, R);
      tabBar();
    }
  } catch (err) { G.text(8, 60, 'ERROR: ' + err.message, 'rec', 'small'); V.errors.push(String(err && err.stack || err)); if (typeof console !== 'undefined') console.error(err); }
  try { transport(); } catch (err) { V.errors.push(String(err && err.stack || err)); }
  longPress();
  tipCard();
  K.drawMenu();
  K.drawDialog();
  LO.targetLint();
  if (LO.pointer === 'touch' && !K.drag) K.mouse.inside = false; // a finger lifted: nothing is under it, no pointer drawn
  K.hover = K.drag ? K.drag.h : K.mouse.inside ? K.find(K.mouse.x, K.mouse.y) : null;
  K.drawCursor();
  return true;
};
})();
