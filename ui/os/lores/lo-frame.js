// STELLATE 88 system software: LO-RES (spec 13.6, 13.7). The VDP-88's second video mode, the TV mode a 1988 home
// machine would have: 320 x 200, 16:10, Silkscreen 8 px. On an iPhone in landscape it is a whole-number scale (x5 is
// 1600 x 1000 device pixels, a logical pixel about 1.7 pt, so 26 px is a 44 pt finger); on a desktop, a playful TV
// mode and the layout for a small window. The same command registry and the same toolkit as HI-RES; only the
// arrangement changes: one thing at a time (one track, one strip, one operator), a tab bar of icons at the bottom, the
// transport always at the top, every target at least 26 logical px on its short side, nothing that only a hover tells.
// This file: the frame, its commands, the pages' registry and how they are reached (LO.add: each LO-RES page names the
// HI-RES page it stands for and the commands it reaches, spec 13.7), the tab bar and the transport, the sheets, the
// long press, the lints. The widgets are lo-kit.js; the pages ui/os/lores/lo-*.js; what LO-RES leaves out, lo-parity.js.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U, C = window.S88C, X = window.S88Transport, E = window.S88Edits;
const clamp = K.clamp;
const LO = V.lo;
const W = 320, H = 200;
let TOP = 29, TABY = 172; // the transport 0..28, the page 29..171, the tabs 172..199
LO.R = { x: 0, y: TOP, w: W, h: TABY - TOP }; // the page's rect
LO.TOP = TOP; LO.TABY = TABY;
// HALF (an exploration, spec 13.8): the secondary rows drawn half height, their targets kept as large as their rows
// allow. The bar on top holds the transport and the page's views at once (BAR px); a page's own row of tools is ROW
// px; the tabs TABS px; a button in them is drawn DRAWN px tall, centred in its target. What is played or dragged
// (bars, steps, pads, keys, the notes) stays full height. LO.MIN_HALF: the smallest target of a half-height control
LO.HALF = { BAR: 24, ROW: 22, TABS: 22, DRAWN: 14 };
LO.MIN_HALF = 22;
LO.half = () => !!U.lo.half;
LO.ROWH = () => LO.half() ? LO.HALF.ROW : 26; // a page's row of tools: its height
LO.ROWS = () => LO.half() ? LO.HALF.ROW : 28; // and its pitch
LO.INSET = () => LO.half() ? (LO.HALF.ROW - LO.HALF.DRAWN) / 2 : 0; // a half-height button's inset in its row
const layout = () => { const half = LO.half(); TOP = half ? LO.HALF.BAR : 29; TABY = half ? H - LO.HALF.TABS : 172; Object.assign(LO.R, { y: TOP, h: TABY - TOP }); LO.TOP = TOP; LO.TABY = TABY; };
const lo = () => U.lo;

// ======================================================================= the pages, and how each is reached
// LO.add({ key, name, icon, tab ('more' for a card of MORE, else the page is a tab itself), hi (the HI-RES page it
// stands for, or null), views ([{key, name}]: a page of several views, one at a time), covers (the commands it
// reaches: ids, or 'prefix.*'; per view as views[i].covers), draw(r) }). tests/ui/lores.js fails when a command has
// no page here and no reason in lo-parity.js; the touch walk then has to reach it with a finger.
LO.pages = [];
LO.add = p => { if (LO.pages.some(q => q.key === p.key)) throw new Error('two LO-RES pages called ' + p.key); LO.pages.push(p); return p; };
LO.page = key => LO.pages.find(p => p.key === key);
const TABS = [
  { key: 'play', name: 'PLAY', icon: 'pPerform', hi: 'arrange', tip: 'PLAY: one track at a time, its patterns and its bars, played live' },
  { key: 'notes', name: 'NOTES', icon: 'pPattern', hi: 'notes', tip: "NOTES: the track's pattern. Steps for drums, a piano roll for the rest" },
  { key: 'arrange', name: 'ARRANGE', icon: 'pSong', hi: 'arrange', tip: 'ARRANGE: the song as sections, the scenes to launch' },
  { key: 'mix', name: 'MIX', icon: 'pMix', hi: 'mix', tip: 'MIX: one strip at a time, its inserts, the effects, the master' },
  { key: 'more', name: 'MORE', icon: 'more16', hi: null, tip: 'MORE: the other pages. SOUND, TABLE, FILES and the rest' },
];
LO.TABS = TABS;
// MORE's cards: every page of tab 'more', in the order they were added
LO.cards = () => LO.pages.filter(p => p.tab === 'more');
// the view a page shows now
// (a view may want a kind of track: 'drum', 'mono', 'pitched')
LO.kindOk = kind => !kind || (kind === 'drum' ? V.drum() : kind === 'mono' ? V.mono() : kind === 'pitched' ? !V.drum() : true);
LO.viewsOk = p => (p.views || []).filter(v => LO.kindOk(v.track));
LO.viewOf = key => { const p = LO.page(key); if (!p || !p.views) return null; const v = lo().view[key], ok = LO.viewsOk(p); return ok.find(x => x.key === v) ? v : (ok[0] || p.views[0]).key; };
// a button that shows the view and lists the others (a page of more views than a row holds: NOTES)
LO.viewBtn = (id, x, y, w, key) => { if (LO.half()) { LO.barPage = { p: LO.page(key), title: (LO.page(key) || {}).name }; return; } const p = LO.page(key), v = (p.views || []).find(q => q.key === LO.viewOf(key)) || {};
  LO.btn(id, x, y, w, 26, { cmd: 'lo.sheet', args: { kind: 'views', page: key }, label: v.name || 'VIEW', icon: 'caret', col: 'select', tip: 'This page shows ' + (v.name || '') + '. Tap for its other views' }); };
// the LO-RES page a HI-RES page is shown on: a tab's, else MORE's card (PLAY and ARRANGE are both ARRANGE's)
const pageFor = hi => { const l = lo(); if (hi === 'arrange') return l.tab === 'play' ? 'play' : 'arrange'; const p = LO.pages.find(q => q.hi === hi && q.tab !== 'more') || LO.pages.find(q => q.hi === hi); return p ? p.key : null; };
LO.pageFor = pageFor;
// U.page is the truth (a command that goes to a page, such as NEW SONG, shows it here too): when it moves, LO-RES follows
function sync() {
  const l = lo();
  if (U.page === l.last) return;
  l.last = U.page;
  const k = pageFor(U.page), p = LO.page(k); if (!p) return;
  if (p.tab === 'more') { l.tab = 'more'; l.card = k; } else l.tab = k;
  l.sheet = null;
}
LO.go = key => {
  const l = lo(), p = LO.page(key); if (!p) return;
  l.sheet = null;
  if (p.tab === 'more') { l.tab = 'more'; l.card = key; } else { l.tab = key; }
  if (key === 'play') U.arrange.view = 1;
  if (key === 'arrange') U.arrange.view = 0;
  if (p.hi && !V.pageWhy(p.hi)) V.go(p.hi);
  l.last = U.page;
};
// (MORE again: back to its list)
LO.goTab = tab => { if (tab === 'more') { const l = lo(); if (l.tab === 'more' && !l.sheet) l.card = ''; l.tab = 'more'; l.sheet = null; if (l.card && LO.page(l.card) && LO.page(l.card).hi && !V.pageWhy(LO.page(l.card).hi)) V.go(LO.page(l.card).hi); l.last = U.page; return; } LO.go(tab); };

// ======================================================================= the commands (scope 'lores': in force in LO-RES)
const rnd = (r, n) => Math.floor(r() * n);
const inBrowser = () => typeof location !== 'undefined' && !M.plugin && !(typeof navigator !== 'undefined' && /\(native\)/.test(navigator.userAgent || ''));
const store = () => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; } };
LO.SETS = [['TONE', ['CUTOFF', 'RES', 'DECAY'], 'Cutoff, resonance and decay'], ['DRIVE', ['DRIVE', 'ENV', 'AGE'], 'Drive, filter envelope and age'],
  ['MIX', ['LEVEL', 'PAN', 'SENDA'], 'Level, pan and send A'], ['SENDS', ['SENDA', 'SENDB', 'SENDC'], 'The three sends'], ['EQ', ['EQLO', 'EQMID', 'EQHI'], 'The strip EQ, low, mid and high']];
C.def({ id: 'view.lores', scope: 'global', lores: true, label: 'LO-RES', noIcon: 'a video mode: its label', on: () => !!U.lo.on,
  tip: () => U.lo.on ? 'Back to HI-RES: 1024 x 640, every page at once' : 'LO-RES: 320 x 200, one thing at a time, finger-sized. For a phone or a small window',
  gen: (c, r) => ({ on: rnd(r, 2) }), run: (c, a) => { U.lo.on = a.on != null ? (a.on ? 1 : 0) : (U.lo.on ? 0 : 1); U.lo.last = ''; if (inBrowser() && store()) try { store().setItem('s88.lores', String(U.lo.on)); } catch (e) { /* private mode */ } K.say(U.lo.on ? 'LO-RES: 320 x 200' : 'HI-RES: 1024 x 640'); } });
const tabArg = a => TABS.find(t => t.key === a.tab) || TABS[0];
C.defs('lores', [
  { id: 'lo.tab', label: (c, a) => tabArg(a).name, icon: (c, a) => tabArg(a).icon, on: (c, a) => lo().tab === a.tab && !lo().sheet, when: (c, a) => !!TABS.find(t => t.key === a.tab),
    tip: (c, a) => tabArg(a).tip, gen: (c, r) => ({ tab: TABS[rnd(r, TABS.length)].key }), run: (c, a) => { LO.goTab(a.tab); } },
  { id: 'lo.card', label: (c, a) => a.card ? ((LO.page(a.card) || {}).name || a.card) : 'MORE', icon: (c, a) => a.card ? (LO.page(a.card) || {}).icon || 'more16' : 'left',
    on: (c, a) => lo().tab === 'more' && lo().card === (a.card || ''), when: (c, a) => !a.card || !!LO.cards().find(k => k.key === a.card),
    tip: (c, a) => a.card ? ((LO.page(a.card) || {}).tip || 'Open ' + ((LO.page(a.card) || {}).name || a.card)) : 'Back to the list of pages',
    gen: (c, r) => { const k = LO.cards(); return r() < 0.2 ? { card: '' } : { card: k[rnd(r, k.length)].key }; },
    run: (c, a) => { const l = lo(); if (!a.card) { l.tab = 'more'; l.card = ''; l.sheet = null; return; } LO.go(a.card); } },
  { id: 'lo.view', label: (c, a) => ((((LO.page(a.page) || {}).views || []).find(v => v.key === a.v)) || {}).name || 'A VIEW', noIcon: 'its label',
    on: (c, a) => LO.viewOf(a.page) === a.v, when: (c, a) => !!(((LO.page(a.page) || {}).views || []).find(v => v.key === a.v)),
    tip: (c, a) => ((((LO.page(a.page) || {}).views || []).find(v => v.key === a.v)) || {}).tip || 'Show this',
    gen: (c, r) => { const ps = LO.pages.filter(p => p.views); const p = ps[rnd(r, ps.length)]; return { page: p.key, v: p.views[rnd(r, p.views.length)].key }; },
    run: (c, a) => { lo().view[a.page] = a.v; lo().sheet = null; } },
  { id: 'lo.track', label: (c, a) => a.d < 0 ? 'THE TRACK BEFORE' : 'THE NEXT TRACK', icon: (c, a) => a.d < 0 ? 'left' : 'right', keys: ['left', 'right'], keyArgs: (c, key) => ({ d: key === 'left' ? -1 : 1 }),
    when: (c, a) => (a.d === -1 || a.d === 1) && !lo().sheet,
    tip: (c, a) => lo().tab === 'mix' ? (a.d < 0 ? 'The strip before' : 'The next strip. After the last, the master') : a.d < 0 ? 'The track before. Or swipe right on its name' : 'The next track. Or swipe left on its name',
    gen: (c, r) => ({ d: r() < 0.5 ? -1 : 1 }), run: (c, a) => LO.step(a.d) },
  { id: 'lo.set', label: 'WHICH BARS', noIcon: 'its label', short: (c, a) => (LO.SETS[a.v] || LO.SETS[0])[0], on: (c, a) => lo().set === a.v, when: (c, a) => a.v >= 0 && a.v < LO.SETS.length,
    tip: (c, a) => 'PLAY shows ' + (LO.SETS[a.v] || LO.SETS[0])[2].toLowerCase() + '. Tap for the next', gen: (c, r) => ({ v: rnd(r, LO.SETS.length) }), run: (c, a) => { lo().set = a.v; } },
  { id: 'lo.explain', label: 'WHAT IS THIS?', noIcon: 'its label, a question mark', on: () => !!lo().explain, tip: () => lo().explain ? 'Tap anything to learn what it does. Tap ? again to use them' : 'Tap ?, then tap anything to learn what it does. Or press and hold it',
    gen: () => ({}), run: () => { const l = lo(); l.explain = l.explain ? 0 : 1; l.tip = l.explain ? { text: 'Tap anything to learn what it does. Tap ? again when you are done', id: 'lo.info' } : null; } },
  { id: 'lo.half', label: 'HALF-HEIGHT ROWS', noIcon: 'its label', on: () => !!lo().half, tip: () => lo().half ? 'Half-height rows: more room for the page. Tap for full height' : 'Full-height rows. Tap for half height, more room for the page',
    gen: () => ({}), run: () => { lo().half = lo().half ? 0 : 1; } },
  { id: 'lo.tipClose', label: 'CLOSE', icon: 'del', when: () => !!lo().tip, tip: 'Close the card', gen: () => ({}), run: () => { lo().tip = null; } },
  { id: 'lo.sheet', label: (c, a) => (SHEET_NAMES[a.kind] || [])[0] || 'A LIST', icon: (c, a) => (SHEET_NAMES[a.kind] || [])[1] || 'more16',
    when: (c, a) => !!SHEETS[a.kind] && (a.kind !== 'pick' || !!C.get(a.cmd)) && (a.kind !== 'views' || !!(LO.page(a.page) || {}).views), tip: (c, a) => (SHEET_NAMES[a.kind] || [])[2] || 'A list',
    gen: (c, r) => { const ks = Object.keys(SHEETS).filter(k => k !== 'pick' && k !== 'views'), kind = ks[rnd(r, ks.length)]; return Object.assign({ kind }, /^slot/.test(kind) ? { slot: rnd(r, 3), mode: r() < 0.5 ? 'move' : 'copy' } : {}); },
    run: (c, a) => { lo().sheet = Object.assign({}, a, { sc: { y: 0, v: 0 } }); } },
  { id: 'lo.sheetClose', label: 'CLOSE THE LIST', icon: 'del', when: () => !!lo().sheet, tip: 'Close the list', gen: () => ({}), run: () => { lo().sheet = null; } },
]);
// next and previous: a track (PLAY, NOTES), a strip (MIX: past the last track, the master)
LO.step = d => {
  const l = lo(), n = M.song.tracks.length;
  if (l.tab === 'mix') {
    if (l.master) { l.master = 0; V.selectTrack(d < 0 ? n - 1 : 0); return; }
    if ((d > 0 && U.track >= n - 1) || (d < 0 && U.track === 0)) { l.master = 1; return; }
  }
  V.selectTrack((U.track + d + n) % n);
};

// ======================================================================= the transport: always at the top
function transport() {
  if (LO.half()) return halfBar();
  G.fill(0, 0, W, TOP - 1, 'face'); G.fill(0, 0, W, 1, 'faceHi'); G.fill(0, TOP - 1, W, 1, 'black');
  const y = 1, h = 26, f = K.flow(2, y, 2), T = M.transport || {}, st = V.chart();
  LO.btn('lo.t.play', f.take(30), y, 30, h, { cmd: 'transport.play', label: '', col: 'play', ink: 'ink' });
  LO.btn('lo.t.loop', f.take(30), y, 30, h, { cmd: 'transport.loop', label: '', col: 'select' });
  LO.btn('lo.t.stop', f.take(30), y, 30, h, { cmd: 'transport.stop', label: '' });
  LO.btn('lo.t.rec', f.take(30), y, 30, h, { cmd: 'transport.rec', label: '', col: 'rec', acc: 'rec', ink: 'white', inkOff: 'recDk' });
  // where it is, and what plays, on the little LCD
  const lx = f.take(62); G.well(lx, y, 62, h, 'lcd');
  const pos = T.playing ? Math.max(0, Math.floor(T.posSteps || 0)) : 0, bar = Math.floor(pos / 16) + 1, beat = Math.floor(pos % 16 / 4) + 1;
  K.label('lo.t.pos', lx + 3, y + 8, 50, bar + '.' + beat, T.playing ? 'lcdText' : 'lcdDim', 'small');
  K.label('lo.t.state', lx + 3, y + 19, 50, X.LABEL[st.state], st.state === 'RECORDING' ? 'rec' : T.playing ? 'lcdText' : 'lcdDim', 'small');
  K.region(lx, y, 62, h, { id: 'lo.t.posr', tip: 'Where the song is, bar and beat, and what plays: ' + st.state });
  LO.num('lo.t.bpm', f.take(58), y, 58, h, Object.assign(C.bind('song.bpm'), { label: 'BPM' }));
  LO.btn('lo.t.undo', f.take(30), y, 30, h, { cmd: 'edit.undo', label: '' });
  LO.btn('lo.info', W - 32, y, 30, h, { cmd: 'lo.explain', label: '?', font: 'title', col: 'amber', ink: 'ink' });
}

// HALF: one bar, the transport on the left and the page (back, its views or its name) on the right; each button drawn
// DRAWN px tall in a target BAR px tall
LO.barPage = null; // what the page asked the bar to show (LO.header, LO.viewBtn): {p, title, back}
function halfBar() {
  const B = LO.HALF, ins = (B.BAR - B.DRAWN) / 2, h = B.BAR, f = K.flow(1, 0, 1), T = M.transport || {}, st = V.chart(), o = { inset: ins, iconSize: 12 };
  G.fill(0, 0, W, h, 'face'); G.fill(0, h - 1, W, 1, 'black');
  LO.btn('lo.t.play', f.take(23), 0, 23, h, Object.assign({ cmd: 'transport.play', label: '', col: 'play', ink: 'ink' }, o));
  LO.btn('lo.t.loop', f.take(23), 0, 23, h, Object.assign({ cmd: 'transport.loop', label: '', col: 'select' }, o));
  LO.btn('lo.t.stop', f.take(23), 0, 23, h, Object.assign({ cmd: 'transport.stop', label: '' }, o));
  LO.btn('lo.t.rec', f.take(23), 0, 23, h, Object.assign({ cmd: 'transport.rec', label: '', col: 'rec', acc: 'rec', ink: 'white', inkOff: 'recDk' }, o));
  const lx = f.take(34); G.well(lx, ins, 34, B.DRAWN, 'lcd');
  const pos = T.playing ? Math.max(0, Math.floor(T.posSteps || 0)) : 0;
  K.elide('lo.t.pos', lx + 3, h / 2, 30, (Math.floor(pos / 16) + 1) + '.' + (Math.floor(pos % 16 / 4) + 1), st.state === 'RECORDING' ? 'rec' : T.playing ? 'lcdText' : 'lcdDim', 'small');
  K.region(lx, 0, 34, h, { id: 'lo.t.posr', tip: 'Where the song is, bar and beat: ' + st.state, drawn: { x: lx, y: ins, w: 34, h: B.DRAWN } });
  LO.numHalf('lo.t.bpm', f.take(30), 0, 30, h, Object.assign(C.bind('song.bpm'), { label: 'BPM' }), ins);
  LO.btn('lo.t.undo', f.take(23), 0, 23, h, Object.assign({ cmd: 'edit.undo', label: '' }, o));
  LO.btn('lo.info', f.take(22), 0, 22, h, Object.assign({ cmd: 'lo.explain', label: '?', col: 'amber', ink: 'ink' }, o));
  // the page's part: back, then its views (one button that lists them) or its name
  const bp = LO.barPage, x0 = f.x + 2; LO.barPage = null; if (!bp) return;
  let x = x0;
  if (bp.back) { LO.btn('lo.back', x, 0, 23, h, Object.assign({ cmd: 'lo.card', args: { card: '' }, label: '' }, o)); x += 24; }
  const p = bp.p, vs = p && p.views && LO.viewsOk(p).length > 1;
  if (vs) { const v = (p.views || []).find(q => q.key === LO.viewOf(p.key)) || {};
    LO.btn('lo.v.' + p.key, x, 0, W - 1 - x, h, Object.assign({ cmd: 'lo.sheet', args: { kind: 'views', page: p.key }, label: G.fit(v.name || 'VIEW', W - 1 - x - 26, 'small'), icon: 'caret', col: 'select', tip: (p.name || '') + ' shows ' + (v.name || '') + '. Tap for its other views' }, o)); }
  else if (bp.title) K.elide('lo.bar.t', x + 3, h / 2, W - 4 - x, bp.title, 'ink', 'small');
}

// ======================================================================= the tab bar: icons, at the bottom (where a thumb is)
function tabBar() {
  if (LO.half()) return halfTabs();
  G.fill(0, TABY - 1, W, H - TABY + 1, 'g3'); G.fill(0, TABY - 1, W, 1, 'black');
  const tw = W / TABS.length, l = lo();
  TABS.forEach((T, i) => {
    const x = Math.round(i * tw), w = Math.round((i + 1) * tw) - x, on = l.tab === T.key && !l.sheet, id = 'lo.tab.' + T.key;
    if (on) { G.fill(x, TABY - 1, w - 1, H - TABY + 1, 'g13'); G.fill(x, H - 1, w - 1, 1, 'white'); G.fill(x + w - 1, TABY, 1, H - TABY, 'black'); }
    else K.bevel3(x + 2, TABY + 2, w - 4, H - TABY - 3, K.isDrag(id), 'g11');
    G.icon(T.icon, x + Math.round((w - 16) / 2), TABY + 2, on ? 'ink' : 'g3', on ? 'amber' : null, 16);
    K.label(id + '.l', x + 2, TABY + 22, w - 4, T.name, on ? 'ink' : 'g3', 'small', 'center');
    K.region(x, TABY, w, H - TABY, { id, cursor: 'finger', cmd: 'lo.tab', args: { tab: T.key }, tip: C.tipOf('lo.tab', { tab: T.key }), click: () => C.exec('lo.tab', { tab: T.key }) });
  });
}

// HALF: the tabs as words, drawn DRAWN px tall in targets TABS px tall
function halfTabs() {
  const B = LO.HALF, ins = (B.TABS - B.DRAWN) / 2, tw = W / TABS.length, l = lo();
  G.fill(0, TABY, W, H - TABY, 'g3'); G.fill(0, TABY, W, 1, 'black');
  TABS.forEach((T, i) => { const x = Math.round(i * tw), w = Math.round((i + 1) * tw) - x, on = l.tab === T.key && !l.sheet;
    LO.btn('lo.tab.' + T.key, x, TABY, w, H - TABY, { cmd: 'lo.tab', args: { tab: T.key }, label: T.name, icon: null, on, col: 'g13', ink: 'ink', inkOff: 'g3', face: on ? null : 'g11', inset: ins, tip: C.tipOf('lo.tab', { tab: T.key }) }); });
}

// ======================================================================= a page's header: back (a card), its views
// A card of MORE: back to the list, its icon and name; a page of several views: one button a view (the one shown lit).
// o.right: px kept on the right for the page's own buttons. Returns the rect under it.
LO.header = (r, p, o = {}) => {
  if (LO.half()) { LO.barPage = { p, back: p.tab === 'more', title: o.title || p.name }; return { x: r.x, y: r.y + 1, w: r.w, h: r.h - 1 }; } // (HALF: in the bar)
  const x = r.x + 2, w = r.w - 4 - (o.right || 0), y = r.y + 1, card = p.tab === 'more';
  let cx = x;
  if (card) { LO.btn('lo.back', cx, y, 28, 26, { cmd: 'lo.card', args: { card: '' }, label: '' }); cx += 30; }
  if (p.views && p.views.length > 1) {
    const cs = K.cols(cx, x + w - cx, p.views.map(v => v.w || '1fr'), 2), cur = LO.viewOf(p.key);
    p.views.forEach((v, i) => LO.btn('lo.v.' + p.key + '.' + v.key, cs[i][0], y, cs[i][1], 26, { cmd: 'lo.view', args: { page: p.key, v: v.key }, label: v.name, icon: v.icon || null, on: cur === v.key, col: 'select' }));
  } else if (card) { G.icon(p.icon, cx + 2, y + 5, 'ink', 'amber', 16); LO.title(cx + 22, y + 13, x + w - cx - 24, o.title || p.name); }
  return { x: r.x, y: r.y + 29, w: r.w, h: r.h - 29 };
};

// ======================================================================= the sheets: full-screen lists
// SHEETS[kind](sheet) -> {title, items: [{label, hint, icon, col, on, cmd, args, act}]}: a row runs its command (or
// act) and the sheet closes
const SHEET_NAMES = { tracks: ['TRACKS', 'hand', 'Choose a track, or add one'], patterns: ['PATTERNS', 'pPattern', "The track's patterns: choose one, or a new one"], presets: ['PRESETS', 'star', 'Load a preset into the track'],
  songs: ['OPEN A SONG', 'open', 'Open a song: the demo, or one you saved'], grooves: ['GROOVES', 'star', 'Load a groove into the pattern'], inserts: ['INSERTS', 'link', "The strip's inserts: tap one to remove it, move it or copy it"],
  slot: ['THIS INSERT', 'link', 'This insert: remove it, move it or copy it'], slotTo: ['MOVE OR COPY TO', 'hand', 'Where the insert goes: another slot or strip'], smooth: ['SMOOTH', 'stairs', 'SMOOTH: how long a move of a bar takes to arrive'],
  pick: ['CHOOSE', 'caret', 'The choices'], views: ['VIEWS', 'more16', "The page's views: choose one"] };
const SHEETS = LO.SHEETS = {
  tracks: () => ({ title: 'TRACKS', items: M.song.tracks.map((t, i) => ({ label: (i + 1) + ' ' + t.name, hint: D.MODE_NAME(t.mode), cmd: 'track.select', args: { t: i }, on: i === U.track, col: G.TRACK[i % 8] }))
    .concat(C.when('track.add', { mode: 0 }) ? [{ head: 'ADD A TRACK' }, { label: '+ POLY', cmd: 'track.add', args: { mode: 0 } }, { label: '+ MONO', cmd: 'track.add', args: { mode: 1 } }, { label: '+ DRUMS', cmd: 'track.add', args: { mode: 3 } }]
      .concat(V.addTrackItems().filter(it => it.cmd === 'track.addPreset').map(it => ({ label: '+ ' + it.args.name, hint: it.hint, cmd: it.cmd, args: it.args }))) : []) }),
  patterns: () => { const tr = V.tr(); return { title: tr.name + ': PATTERNS', items: tr.patterns.map((p, i) => ({ label: p.name + ' · ' + p.len + ' STEPS', cmd: 'pattern.queue', args: { t: U.track, value: i }, on: i === tr.cur, col: G.TRACK[U.track % 8] }))
    .concat(LO.newNotes(), [{ label: '+ NEW PATTERN', cmd: 'pattern.new' }, { label: 'DUPLICATE ' + V.pattern().name, cmd: 'pattern.dup' }, { label: 'INIT ' + V.pattern().name, cmd: 'pattern.clear' }, { label: 'DELETE ' + V.pattern().name, cmd: 'pattern.delete' }]) }; },
  // the track's inserts (MIX): a slot opens its sheet
  inserts: () => { const tr = V.tr(), l = V.inserts(tr); return { title: tr.name + ': INSERTS', items: l.map((x, i) => ({ label: (i + 1) + ' ' + x.type, hint: x.on === 0 ? 'BYPASSED' : '', cmd: 'lo.sheet', args: { kind: 'slot', slot: i } })) }; },
  // a slot: remove it, or move it or copy it (the next sheet says where)
  slot: s => { const tr = V.tr(), x = V.inserts(tr)[s.slot]; if (!x) return { title: tr.name + ': NO INSERT ' + (s.slot + 1), items: [] };
    const a = { t: U.track, slot: s.slot };
    return { title: tr.name + ' · ' + (s.slot + 1) + ' ' + x.type, items: [{ label: 'REMOVE', cmd: 'insert.remove', args: a }, { label: 'MOVE TO…', cmd: 'lo.sheet', args: { kind: 'slotTo', slot: s.slot, mode: 'move' } }, { label: 'COPY TO…', cmd: 'lo.sheet', args: { kind: 'slotTo', slot: s.slot, mode: 'copy' } }] }; },
  // where it goes: another slot of this strip (move), or the end of another strip's (a full one says so)
  slotTo: s => { const t = U.track, tr = V.tr(), x = V.inserts(tr)[s.slot], copy = s.mode === 'copy'; if (!x) return { title: tr.name + ': NO INSERT ' + (s.slot + 1), items: [] };
    const cmd = copy ? 'insert.copy' : 'insert.move', here = copy ? [] : V.inserts(tr).map((q, j) => j === s.slot ? null : { label: 'SLOT ' + (j + 1) + ' HERE', hint: q.type, cmd, args: { t, slot: s.slot, to: j } }).filter(Boolean);
    return { title: (copy ? 'COPY ' : 'MOVE ') + x.type + ' TO', items: here.concat(M.song.tracks.map((q, i) => (i === t && !copy) ? null : { label: (i + 1) + ' ' + q.name, hint: V.inserts(q).length >= 3 ? 'FULL' : V.inserts(q).length + '/3', col: G.TRACK[i % 8], cmd, args: { t, slot: s.slot, toT: i } }).filter(Boolean)) }; },
  // SMOOTH (PLAY): how long a move takes to arrive
  smooth: () => ({ title: 'SMOOTH: A MOVE ARRIVES', items: D.SMOOTH.map((n, v) => ({ label: n, hint: v === 0 ? 'AT ONCE' : '', cmd: 'perform.smooth', args: { v }, on: LO.smoothNow() === n })) }),
  presets: () => { const pk = V.presetPicker({}); return { title: pk.title, items: pk.items.map(it => ({ label: it.name, hint: it.cat, cmd: 'preset.load', args: { name: it.name } })) }; },
  grooves: () => { const pk = V.presetPicker({ for: 'grooves' }); return { title: 'GROOVES', items: pk.items.map(it => ({ label: it.name, hint: it.cat, cmd: 'preset.load', args: { for: 'grooves', name: it.name } })) }; },
  songs: () => {
    const F = U.files; if (!F.songs && !F.loading) { F.loading = true; window.S88L.api('listSongs').then(l => { F.songs = Array.isArray(l) ? l.map(x => ({ name: x.name, modified: x.modified, png: x.png })) : []; F.loading = false; }, () => { F.songs = []; F.loading = false; }); }
    return { title: 'OPEN A SONG', items: [{ label: 'THE DEMO: RIVER', cmd: 'song.demo' }, { label: 'INIT SONG', cmd: 'song.init' }]
      .concat((F.songs || []).map(s => ({ label: s.name, hint: 'SAVED', cmd: 'disk.open', args: { name: s.name, kind: 'saved' } })))
      .concat(window.S88L.loadSongIndex().map(t => ({ label: t.name, hint: 'DEMO', cmd: 'disk.open', args: { name: t.name, kind: 'demo', file: t.file } }))) };
  },
  // a choice (LO.pick): every option of a command's value
  pick: s => { const b = C.bind(s.cmd, s.args || {}), opts = LO.optsOf(s.cmd, s.args || {}), cur = LO.getOf(s.cmd, s.args || {});
    return { title: s.title || C.labelOf(s.cmd, s.args || {}), items: opts.map((op, i) => { const it = typeof op === 'string' ? { label: op } : op; return { label: it.label, hint: it.hint, icon: it.icon, col: it.col, leads: it.leads, on: cur === i, cmd: s.cmd, args: Object.assign({}, s.args, { value: i }), act: () => b.set(i) }; }) }; },
};
SHEETS.views = s => { const p = LO.page(s.page) || LO.page('notes'); return { title: p.name, items: LO.viewsOk(p).map(v => ({ label: v.name, cmd: 'lo.view', args: { page: p.key, v: v.key }, on: LO.viewOf(p.key) === v.key })) }; };
LO.sheetDef = s => { const def = SHEETS[s.kind] && SHEETS[s.kind](s); return def; };
// NEW NOTES (ARRANGE's cell menu, here in a track's PATTERNS): a new empty pattern for the scene you are on (its first
// section; else the section chosen), as long as it, played there; NOTES opens on it
LO.newNotes = () => {
  const s = M.song, sc = s.scenes[s.curScene], k0 = sc ? s.sections.findIndex(q => q.scene === sc.id) : -1, k = k0 >= 0 ? k0 : (U.arrange.at | 0), a = { k, t: U.track };
  return C.when('cell.newNotes', a) ? [{ label: '+ NEW NOTES · ' + ((E.sceneOf(s, k) || {}).name || 'HERE'), cmd: 'cell.newNotes', args: a }] : [];
};
function sheet() {
  const s = lo().sheet, def = LO.sheetDef(s); if (!def) { lo().sheet = null; return; }
  const y0 = TOP, h = H - TOP;
  G.fill(0, y0, W, h, 'g2');
  K.elide('lo.sh.title', 6, y0 + 15, W - 44, def.title, 'white', 'title'); // (it may hold a name: cut, not a lint)
  LO.btn('lo.sh.x', W - 32, y0 + 1, 30, 26, { cmd: 'lo.sheetClose', label: '' });
  LO.list('lo.sh', { x: 0, y: y0 + 29, w: W, h: h - 29 }, def.items, { state: s.sc = s.sc || { y: 0, v: 0 }, after: () => { lo().sheet = null; } });
  if (!def.items.length) K.label('lo.sh.none', 8, y0 + 44, W - 16, 'NOTHING HERE YET', 'g9', 'small');
}

// ======================================================================= what a thing does: a long press, or ? then a tap
// (in the words of a finger: a tap, a double tap). A value's card can also type it (the number pad), reset it, and
// modulate or automate it: what a right-click does on HI-RES.
const touchWords = s => String(s).replace(/[Dd]ouble-click/g, m => m[0] === 'D' ? 'Double-tap' : 'double-tap').replace(/[Rr]ight-click/g, m => m[0] === 'R' ? 'Press and hold' : 'press and hold').replace(/\b([Cc])lick(s?)\b/g, (m, c, p) => (c === 'C' ? 'Tap' : 'tap') + p);
LO.tipOf = h => touchWords((h && (h.tip || (h.cmd && C.tipOf(h.cmd)))) || '');
K.tapHook = (h, x, y, e) => {
  LO.pointer = (e && e.pointerType) || 'mouse';
  if (!U.lo.on) return false;
  const l = lo();
  if (l.tip && !(h && /^lo\.(tip|info)/.test(h.id))) l.tip = null; // any tap closes the card
  if (l.explain && h && h.id !== 'lo.info' && !/^lo\.tab\./.test(h.id) && !h.layer) { const t = LO.tipOf(h); if (t) l.tip = { text: t, id: h.id }; return true; }
  return false;
};
// the actions a long press offers on a value: TYPE, RESET; on a destination, MODULATE and AUTOMATE
const cardActs = h => {
  if (!h) return [];
  const out = [];
  if (h.set && h.min != null && h.max != null && h.get) out.push({ id: 'type', label: 'TYPE', cmd: 'dialog.answer', tip: 'Type a value with the number pad', act: () => LO.numpad(String(h.tip || 'A VALUE').split(/[.:]/)[0].slice(0, 30), h) });
  if (h.set && h.def != null) out.push({ id: 'reset', label: 'RESET', cmd: 'dialog.answer', tip: 'Back to where it starts', act: () => h.set(h.def) });
  else if (h.dbl) out.push({ id: 'reset', label: 'RESET', cmd: 'dialog.answer', tip: 'Back to where it starts', act: () => h.dbl() });
  (h.extra || []).forEach(x => { if (C.when(x.cmd, x.args || {})) out.push(x); });
  if (h.dest && C.get('mod.modulate')) { const a = { dst: h.dest.id, t: h.dest.t }; if (C.when('mod.modulate', a)) out.push({ id: 'mod', label: 'MODULATE', cmd: 'mod.modulate', args: a }); if (C.when('lane.automate', a)) out.push({ id: 'auto', label: 'AUTOMATE', cmd: 'lane.automate', args: a }); }
  return out;
};
function tipCard() {
  const l = lo(), fresh = K.now() - K.toast.t < 3000;
  // a hover still for a while with a mouse (never on a touch screen): the same card
  const hover = !l.tip && LO.pointer !== 'touch' && K.hover && !K.drag && K.mouse.inside && K.now() - K.mouse.still > 900 && !K.tipHide ? LO.tipOf(K.hover) : '';
  const text = l.tip ? l.tip.text : hover || (fresh ? K.toast.text : '');
  if (!text) return;
  const acts = l.tip && l.tip.h ? cardActs(l.tip.h) : [];
  const w = W - 12, lines = G.wrap(text, w - 16, 'small').slice(0, 5), th = Math.max(LO.MIN, lines.length * 10 + 10), h = th + (acts.length ? 30 : 0), x = 6, y = TABY - 4 - h, ty = y + (th - lines.length * 10) / 2 + 5;
  K.overlayBegin(1);
  G.fill(x + 3, y + 3, w, h, 'black'); G.fill(x, y, w, h, l.tip || hover ? 'tip' : 'paper'); G.frame(x, y, w, h, 'ink');
  // (a card floats over the page: it is meant to cover what is under it, until a tap closes it)
  if (l.tip) K.region(x, y, w, h, { id: 'lo.tip', cursor: 'finger', float: true, cmd: 'lo.tipClose', tip: 'Tap to close', click: () => C.exec('lo.tipClose') });
  lines.forEach((s, i) => K.elide('lo.tip.' + i, x + 7, ty + i * 10, w - 14, s, fresh && !l.tip && !hover ? 'recDk' : 'ink', 'small'));
  if (acts.length) { const cs = K.cols(x + 4, w - 8, acts.map(() => '1fr'), 2); acts.forEach((a, i) => LO.btn('lo.tip.' + a.id, cs[i][0], y + th, cs[i][1], 26, { cmd: a.cmd, args: a.args, label: a.label, icon: null, tip: a.tip, click: () => { l.tip = null; if (a.act) a.act(); else C.exec(a.cmd, a.args); } })); }
  K.overlayBegin(0);
}
// a press held still for half a second: the card says what it does (and the release does not click it)
function longPress() {
  const d = K.drag; if (!d || d.long || d.moved || K.now() - d.t0 < 550 || d.h.layer) return;
  const t = LO.tipOf(d.h); if (!t) return;
  d.long = true; lo().tip = { text: t, id: d.h.id, h: d.h };
}

// ======================================================================= the lints, LO-RES's: every target finger-sized, nothing off its page
LO.targetLint = (from = 0) => {
  for (let i = from; i < K.hits.length; ++i) {
    const h = K.hits[i]; if (h.small || !(h.down || h.click || h.move || h.dbl || h.wheel || h.hwheel)) continue;
    if (h.drawn && LO.half()) { // a half-height control: drawn small, its target as large as its row allows
      const s = Math.min(h.w, h.h), d = h.drawn;
      if (s < LO.MIN_HALF - 0.01) K.lint.set('target:' + h.id, { id: h.id, text: '(a half-height target ' + Math.round(h.w) + 'x' + Math.round(h.h) + ': smaller than ' + LO.MIN_HALF + ' px)', need: LO.MIN_HALF, have: Math.floor(s) });
      if (Math.min(d.w, d.h) < 13 - 0.01) K.lint.set('drawn:' + h.id, { id: h.id, text: '(drawn ' + Math.round(d.w) + 'x' + Math.round(d.h) + ': smaller than half a target, 13 px)', need: 13, have: Math.floor(Math.min(d.w, d.h)) });
      if (d.x < h.x - 0.5 || d.y < h.y - 0.5 || d.x + d.w > h.x + h.w + 0.5 || d.y + d.h > h.y + h.h + 0.5) K.lint.set('drawnout:' + h.id, { id: h.id, text: '(drawn outside its target)', need: 0, have: 0 });
      continue;
    }
    const s = Math.min(h.w, h.h); if (s < LO.MIN - 0.01) K.lint.set('target:' + h.id, { id: h.id, text: '(a target ' + Math.round(h.w) + 'x' + Math.round(h.h) + ': smaller than ' + LO.MIN + ' px)', need: LO.MIN, have: Math.floor(s) });
  }
};
// targets never overlap (a half-height button's target reaches into the gaps round what it draws: never into another
// one's). Two regions may overlap only when one holds the other whole (a button on a list that scrolls, a tile's …)
LO.hitOverlaps = () => {
  const top = Math.max(0, ...K.hits.map(h => h.layer || 0)), hs = K.hits.filter(h => (h.layer || 0) === top && !h.under && !h.float && h.w > 0 && h.h > 0 && (h.down || h.click || h.move || h.dbl));
  const E = 0.5, inside = (a, b) => b.x >= a.x - E && b.y >= a.y - E && b.x + b.w <= a.x + a.w + E && b.y + b.h <= a.y + a.h + E, out = [];
  for (let i = 0; i < hs.length; ++i) for (let j = i + 1; j < hs.length; ++j) { const a = hs[i], b = hs[j];
    if (b.x >= a.x + a.w - E || a.x >= b.x + b.w - E || b.y >= a.y + a.h - E || a.y >= b.y + b.h - E) continue;
    if (inside(a, b) || inside(b, a)) continue; out.push(a.id + ' × ' + b.id); }
  return out;
};
const boundsLint = (from, R) => {
  for (let i = from; i < K.hits.length; ++i) { const h = K.hits[i]; if (h.layer) continue; if (h.x < R.x - 0.5 || h.y < R.y - 0.5 || h.x + h.w > R.x + R.w + 0.5 || h.y + h.h > R.y + R.h + 0.5) K.lint.set('bounds:' + h.id, { id: h.id, text: '(outside the page: ' + Math.round(h.x) + ',' + Math.round(h.y) + ' ' + Math.round(h.w) + 'x' + Math.round(h.h) + ')', need: Math.round(h.x + h.w), have: R.x + R.w }); }
};

// ======================================================================= which mode a screen opens in (spec 13.7)
// ?lores=1 or ?lores=0 first; then, in a browser, the mode chosen last (localStorage); then a phone-sized touch screen
// (a coarse pointer, and a viewport smaller than HI-RES's 1024 x 640) opens in LO-RES. The plugin's window and the
// native app are never switched by themselves (their windows are sized for HI-RES; the app takes --lores)
LO.query = search => { const m = /[?&]lores=([01])(&|$)/.exec(search || ''); return m ? m[1] === '1' : null; };
LO.phone = (w, h, coarse) => !!coarse && (w < 1024 || h < 640);
LO.startMode = () => {
  const q = typeof location !== 'undefined' ? LO.query(location.search) : null; if (q != null) return q;
  if (!inBrowser()) return false;
  const st = store(); let v = null; try { v = st && st.getItem('s88.lores'); } catch (e) { /* none */ }
  if (v === '1' || v === '0') return v === '1';
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return LO.phone(typeof innerWidth === 'number' ? innerWidth : 1024, typeof innerHeight === 'number' ? innerHeight : 640, coarse);
};

// ======================================================================= the frame
let booted = false;
LO.frame = () => {
  if (!booted) { booted = true; if (LO.startMode()) U.lo.on = 1; if (typeof location !== 'undefined' && /[?&]half=1(&|$)/.test(location.search || '')) U.lo.half = 1; }
  const on = !!U.lo.on;
  G.setMode(on ? 'lores' : 'hires');
  if (!on) return false;
  layout();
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
      const page = l.tab === 'more' ? (LO.page(l.card) && l.card ? LO.page(l.card) : LO.page('more')) : LO.page(l.tab) || LO.pages[0];
      G.fill(R.x, R.y, R.w, R.h, 'face');
      G.clip(R.x, R.y, R.w, R.h);
      const h0 = K.hits.length;
      try { page.draw(R, page); } finally { G.unclip(); }
      boundsLint(h0, R);
      tabBar();
    }
  } catch (err) { G.text(8, 60, 'ERROR: ' + err.message, 'rec', 'small'); V.errors.push(String(err && err.stack || err)); if (typeof console !== 'undefined') console.error(err); }
  try { transport(); } catch (err) { V.errors.push(String(err && err.stack || err)); }
  longPress();
  tipCard();
  LO.drawMenu();
  if (K.dialog && (!K.dialog.input || !K.edit)) K.drawDialog();
  LO.drawKeyboard();
  LO.drawNumpad();
  LO.targetLint();
  if (LO.pointer === 'touch' && !K.drag) K.mouse.inside = false; // a finger lifted: nothing is under it, no pointer drawn
  K.hover = K.drag ? K.drag.h : K.mouse.inside ? K.find(K.mouse.x, K.mouse.y) : null;
  K.drawCursor();
  return true;
};
})();
