// STELLATE 88 system software: LO-RES's widgets (spec 13.6, 13.7). The toolkit's own controls (ui/os/kit.js) at a
// finger's size, and what a phone needs that a mouse does not: a list that scrolls under a finger (with momentum, and
// whole rows when it settles), a page built from rows of controls bound to commands (LO.form), the number pad and the
// keyboard (a value or a name typed with taps, no hardware keyboard needed), the menu as a full-screen list. Every
// control names a command, as HI-RES's do. Loaded before lo-frame.js; defines V.lo's widgets.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, V = window.S88V, U = V.U, C = window.S88C;
const clamp = K.clamp;
const LO = V.lo = V.lo || {};
LO.EXCLUDE = LO.EXCLUDE || {}; LO.FEATURES = LO.FEATURES || {}; // (a page's file may add to them: lo-parity.js)
LO.MIN = 26; // the smallest target, logical px on its short side (a 44 pt finger at x5)
LO.ROW = 26; // a row of controls
LO.GAP = 2;

// ======================================================================= buttons, numbers, bars
// a button (K.button, its label in Silkscreen 8)
LO.btn = (id, x, y, w, h, o) => K.button(id, x, y, w, h, Object.assign({ font: 'small', iconSize: o.icon && /16$/.test(o.icon) ? 16 : 12 }, o));
// a heading in a page: the name large
LO.title = (x, y, w, s, c = 'ink') => K.elide('lo.h:' + s, x, y, w, s, c, 'title');
// a caption over a group of rows, ruled
LO.head = (id, x, y, w, s) => { K.elide(id, x + 2, y + 6, w - 4, s, 'g4', 'small'); const tw = Math.min(w - 4, Math.ceil(G.tw(s, 'small'))); G.fill(x + tw + 8, y + 6, Math.max(0, w - tw - 10), 1, 'faceLo'); };

// what a value control carries for the long press (TYPE, RESET) and the number pad: o is C.bind's
const valueHooks = o => ({ get: o.get, set: v => { v = clamp(Math.round(v / (o.step || 1)) * (o.step || 1), o.min, o.max); if (v !== o.get()) o.set(v); }, min: o.min, max: o.max, def: o.def, step: o.step || 1, fmt: o.fmt, dest: o.dest });

// a number, its value large: a drag to the right raises it (left lowers it; up and down scroll the list it is in), a
// tap opens the number pad. o is C.bind's (and label)
LO.num = (id, x, y, w, h, o) => {
  const v = o.get(), act = K.isDrag(id) && K.drag.moved;
  K.sunken(x, y, w, h, act ? 'select' : 'paper');
  if (o.label) K.elide(id + '.l', x + 3, y + 6, w - 6, o.label, act ? 'white' : 'g5', 'small');
  const vs = o.fmt ? o.fmt(v) : String(v), big = h >= 34 && G.tw(vs, 'title') <= w - 6;
  K.elide(id + '.v', x + 3, y + (o.label ? h / 2 + 4 : h / 2), w - 6, vs, act ? 'white' : 'ink', big ? 'title' : 'small', 'center');
  const hk = valueHooks(o), step = hk.step, range = (o.max - o.min) || 1;
  return K.region(x, y, w, h, Object.assign(hk, { id, cursor: 'ew', kind: 'field', axis: 'x', cmd: o.cmd, tip: o.tip || 'A value',
    down: () => { K.drag.v0 = o.get(); },
    move: mx => { const d = K.drag; if (!d.lock) { if (Math.abs(mx - d.x0) < 5) return; d.lock = 1; } const per = Math.max(2, Math.min(12, 160 / (range / step))); hk.set(d.v0 + Math.round((mx - d.x0) / per) * step); },
    click: (mx, my, d) => { if (d && d.moved) return; LO.numpad(o.label || o.tip || 'A VALUE', hk); },
    wheel: dd => hk.set(o.get() + dd * step) }));
};
// a value as a bar the width of the row (PERFORM's cell, at a finger's size): drag along it or tap where it should be;
// up and down scroll the list it is in. o is C.bind's
LO.bar = (id, x, y, w, h, o, label, col) => {
  const v = o.get(), f = clamp((v - o.min) / ((o.max - o.min) || 1), 0, 1), on = K.isDrag(id);
  G.fill(x, y, w, h, 'well'); G.frame(x, y, w, h, on ? 'white' : 'wellLine2');
  if (o.min < 0) { const z = Math.round(x + 1 + (w - 2) * (-o.min / (o.max - o.min))), e = x + 1 + (w - 2) * f; G.fill(Math.min(z, e), y + 1, Math.max(1, Math.abs(e - z)), h - 2, col || 'select'); G.fill(z, y, 1, h, 'wellText'); }
  else G.fill(x + 1, y + 1, (w - 2) * f, h - 2, col || 'select');
  const vs = o.fmt ? o.fmt(v) : String(v), vw = Math.min(w / 2, Math.ceil(G.tw(vs, 'small')) + 4);
  const sd = G.dot(); K.elide(id + '.n', x + 3 + sd, y + h / 2 + sd, w - vw - 10, label || '', 'black', 'small'); // (its shadow a dot down and right) K.elide(id + '.nn', x + 3, y + h / 2, w - vw - 10, label || '', 'white', 'small');
  K.elide(id + '.vs', x + w - vw - 3 + sd, y + h / 2 + sd, vw, vs, 'black', 'small', 'right'); K.elide(id + '.v', x + w - vw - 3, y + h / 2, vw, vs, 'white', 'small', 'right');
  const hk = valueHooks(o), at = mx => o.min + (mx - x) / w * (o.max - o.min);
  return K.region(x, y, w, h, Object.assign(hk, { id, cursor: 'ew', kind: 'slider', axis: 'x', cmd: o.cmd, tip: o.tip || label || 'A value',
    move: mx => { const d = K.drag; if (!d.lock) { if (Math.abs(mx - d.x0) < 5) return; d.lock = 1; } hk.set(at(mx)); },
    click: (mx, my, d) => { if (d && d.moved) return; hk.set(at(mx)); },
    wheel: d => hk.set(o.get() + d * Math.max(hk.step, Math.round((o.max - o.min) / 100))) }));
};
// a choice: its name and what it is now; a tap lists the choices (a sheet). o: {cmd, args, label, opts (else the
// command's), fmt}
LO.pick = (id, x, y, w, h, o) => {
  const b = C.bind(o.cmd, o.args || {}), v = LO.getOf(o.cmd, o.args || {}), opts = o.opts || LO.optsOf(o.cmd, o.args || {}), cur = opts[v] != null ? (typeof opts[v] === 'string' ? opts[v] : opts[v].label) : String(v);
  const pr = K.isDrag(id) && !K.drag.moved, lw = o.label ? Math.min(Math.floor(w * 0.45), Math.ceil(G.tw(o.label, 'small')) + 8) : 0;
  K.bevel3(x, y, w, h, pr, 'g12');
  if (o.label) K.elide(id + '.l', x + 4, y + h / 2, lw - 6, o.label, 'g5', 'small');
  K.elide(id + '.v', x + lw + 2, y + h / 2, w - lw - 16, o.fmt ? o.fmt(v) : cur, 'ink', 'small');
  G.icon('caret', x + w - 13, y + (h - 12) / 2, 'g3');
  return K.region(x, y, w, h, { id, cursor: 'finger', cmd: o.cmd, cmds: [o.cmd, 'lo.sheet'], leads: o.leads || [].concat(...opts.map(op => (op && op.leads) || [])), tip: b.tip || 'Tap for the choices',
    click: (mx, my, d) => { if (d && d.moved) return; C.exec('lo.sheet', { kind: 'pick', cmd: o.cmd, args: o.args || {}, title: o.label || '' }); } });
};
// the choices of a command: its value's choices, or LO.opts[cmd](args) for one that takes a number from a list
LO.opts = {};
// what a command that takes a value from a list has now: its value's, or LO.gets[cmd](args) for one without a get
LO.gets = {};
LO.getOf = (cmd, args) => LO.gets[cmd] ? LO.gets[cmd](args || {}) : C.bind(cmd, args || {}).get();
LO.optsOf = (cmd, args) => { if (LO.opts[cmd]) return LO.opts[cmd](args || {}); const b = C.bind(cmd, args || {}); return b.opts || (b.max != null && b.max - b.min <= 64 ? Array.from({ length: b.max - b.min + 1 }, (_, i) => String(b.min + i)) : []); };

// ======================================================================= a list that scrolls under a finger
// The rows are drawn by draw(y0) from y0 (the top of the content); a drag up or down anywhere on it scrolls it, even
// one that starts on a button (the button lets go); a flick carries on and slows; it settles on a whole row (o.snap).
// o.state: where its scroll lives (else U.lo.scr[id]). Returns the state ({y, v, max}). When it does not all fit, the
// machine's scroll bar (K.scrollbar, a finger wide) runs down its right side: draw(y0, w) gets the width left for the
// rows (LO.innerW: the same before the draw)
LO.innerW = (r, contentH) => contentH > r.h ? r.w - K.SB() - LO.GAP : r.w;
LO.scroller = (id, r, contentH, draw, o = {}) => {
  const s = o.state || (U.lo.scr[id] = U.lo.scr[id] || { y: 0, v: 0, t: 0 }), max = Math.max(0, Math.ceil(contentH - r.h)), snap = o.snap || 0, now = K.now();
  if (!K.isDrag(id) && s.v) {
    const dt = Math.min(100, Math.max(0, now - (s.t || now)));
    s.y += s.v * dt; s.v *= Math.pow(0.86, dt / 16);
    if (Math.abs(s.v) < 0.03 || s.y <= 0 || s.y >= max) { s.v = 0; if (snap) s.y = Math.round(s.y / snap) * snap; }
  }
  s.t = now; s.y = clamp(s.y, 0, max); s.max = max;
  if (max <= 0) { s.y = 0; draw(r.y, r.w); return s; }
  const iw = LO.innerW(r, contentH);
  const host = K.region(r.x, r.y, iw, r.h, { id, cursor: 'ns', cmd: 'view.scroll', axis: 'y', tip: o.tip || 'Scroll',
    down: () => { s.v = 0; if (K.drag) K.drag.lt = K.now(); },
    move: (mx, my, dx, dy) => { const d = K.drag, t = K.now(), dt = Math.max(16, t - (d.lt || t)); s.y = clamp(s.y - dy, 0, max); s.v = 0.5 * s.v + 0.5 * (-dy / dt); d.lt = t; },
    up: () => { if (Math.abs(s.v) < 0.05) { s.v = 0; if (snap) s.y = clamp(Math.round(s.y / snap) * snap, 0, max); } },
    wheel: d => { s.v = 0; s.y = clamp(s.y - d * (snap || 20), 0, max); } });
  // a control half out of view: only its visible part takes a press (and it is not linted as small: it is cut)
  host.clipTo = h => { const x0 = Math.max(h.x, r.x), y0 = Math.max(h.y, r.y), x1 = Math.min(h.x + h.w, r.x + iw), y1 = Math.min(h.y + h.h, r.y + r.h); if (x0 !== h.x || y0 !== h.y || x1 !== h.x + h.w || y1 !== h.y + h.h) { h.small = true; if (x1 <= x0 || y1 <= y0) { h.x = r.x; h.y = r.y; h.w = 0; h.h = 0; } else { h.x = x0; h.y = y0; h.w = x1 - x0; h.h = y1 - y0; } } };
  G.clip(r.x, r.y, iw, r.h); const prev = K.scrollHost; K.scrollHost = host;
  try { draw(r.y - Math.round(s.y), iw); } finally { K.scrollHost = prev; G.unclip(); }
  // where it is: the machine's bar, a finger wide (a row an arrow, a screen the well)
  const row = snap || 20;
  K.scrollbar(id + '.sb', r.x + r.w - K.SB(), r.y, K.SB(), r.h, { pos: s.y, view: r.h, total: r.h + max, step: row, page: Math.max(row, r.h - row), notch: row, area: { x: r.x, y: r.y, w: iw, h: r.h },
    set: v => { s.v = 0; s.y = v; } });
  return s;
};
LO.scrollBy = (id, by) => { const s = U.lo.scr[id]; if (s) { s.v = 0; s.y = clamp(s.y + by, 0, s.max || 0); } };

// ======================================================================= a page of rows (LO.form)
// rows: each one of
//   {head: 'TEXT'}                       a caption
//   {text: 'line', col}                  a line of words
//   {bar: cmd, args, label, col}         a value as a bar
//   {num: cmd, args, label} / {pick: cmd, args, label, opts} / {btn: {cmd, args, label, icon, ...}} / {field: cmd, args}
//   {row: [cell, ...]}                   cells side by side (each one of the above; w: px or '2fr')
//   {h, draw(x, y, w, h)}                anything else, drawn
// They are laid out down the page, 2 px apart, and scroll when they do not fit. The ids are id + '.' + row + '.' + cell.
const rowH = rw => rw.head ? 14 : rw.text != null ? 12 : rw.h || LO.ROW;
function cell(id, c, x, y, w, h) {
  if (c.bar) return LO.bar(id, x, y, w, h, Object.assign(C.bind(c.bar, c.args || {}), c.o || {}), c.label != null ? c.label : C.labelOf(c.bar, c.args || {}), c.col);
  if (c.num) return LO.num(id, x, y, w, h, Object.assign(C.bind(c.num, c.args || {}), { label: c.label != null ? c.label : C.labelOf(c.num, c.args || {}) }, c.o || {}));
  if (c.pick) return LO.pick(id, x, y, w, h, { cmd: c.pick, args: c.args, label: c.label != null ? c.label : C.labelOf(c.pick, c.args || {}), opts: c.opts, fmt: c.fmt });
  if (c.field) return K.textField(id, x, y, w, h, Object.assign(C.bind(c.field, c.args || {}), { max: c.max || 20, font: 'small', elide: true, upper: c.upper }));
  if (c.btn) { const b = Object.assign({ icon: null }, c.btn); if (typeof b.label === 'string' && b.label) b.label = G.fit(b.label, w - (b.icon ? 26 : 8), b.font || 'small'); return LO.btn(id, x, y, w, h, b); } // (a label may hold a name: cut to fit)
  if (c.draw) return c.draw(x, y, w, h);
  if (c.label) return K.elide(id, x + 2, y + h / 2, w - 4, c.label, c.col || 'ink', 'small');
}
LO.formH = rows => rows.filter(Boolean).reduce((a, rw) => a + rowH(rw) + LO.GAP, 0);
// A wide screen (LO.W 360 and up, a form LO.PAIR_W wide) puts two single values side by side (a bar, a number, a
// choice): more of a page at once. o.pair: false keeps one a row. Each keeps its id (id + '.' + its row).
LO.PAIR_W = 340;
const one = rw => !rw.head && rw.text == null && !rw.row && !rw.h && !rw.wide && !!(rw.bar || rw.num || rw.pick || rw.draw); // (a drawn cell of a row's height: a bar; o.wide keeps one whole)
LO.form = (id, r, rows, o = {}) => {
  rows = rows.filter(Boolean);
  const pair = o.pair !== false && r.w >= LO.PAIR_W, lines = [];
  rows.forEach((rw, i) => { const last = lines[lines.length - 1]; if (pair && one(rw) && last && last.length === 1 && one(last[0][1])) last.push([i, rw]); else lines.push([[i, rw]]); });
  const lineH = ln => rowH(ln[0][1]), total = lines.reduce((a, ln) => a + lineH(ln) + LO.GAP, 0);
  return LO.scroller(id, r, total, y0 => {
    let y = y0;
    const x = r.x, w = LO.innerW(r, total);
    lines.forEach(ln => {
      const h = lineH(ln);
      if (y + h >= r.y - 40 && y <= r.y + r.h + 40) { // (only what can be seen)
        if (ln.length > 1) { const cs = K.cols(x, w, ln.map(() => '1fr'), LO.GAP); ln.forEach(([i, rw], j) => cell(id + '.' + i, rw, cs[j][0], y, cs[j][1], h)); }
        else { const [i, rw] = ln[0], rid = id + '.' + i;
          if (rw.head) LO.head(rid, x, y, w, rw.head);
          else if (rw.text != null) K.elide(rid, x + 3, y + 6, w - 6, rw.text, rw.col || 'ink', 'small');
          else if (rw.row) { const cs = K.cols(x, w, rw.row.map(c => c.w || '1fr'), LO.GAP); rw.row.forEach((c, j) => c && cell(rid + '.' + j, c, cs[j][0], y, cs[j][1], h)); }
          else cell(rid, rw, x, y, w, h); }
      }
      y += h + LO.GAP;
    });
  }, Object.assign({ snap: LO.ROW + LO.GAP }, o));
};

// ======================================================================= the number pad
// a value typed with taps: the digits, minus, a point, DEL, RESET (its default), CANCEL, OK. h: valueHooks
LO.numpad = (title, h) => { U.lo.numpad = { title: String(title).toUpperCase(), s: '', h }; };
const PAD = [['7', '8', '9', 'DEL'], ['4', '5', '6', '-'], ['1', '2', '3', '.'], ['RESET', '0', 'CANCEL', 'OK']];
LO.drawNumpad = () => {
  const P = U.lo.numpad; if (!P) return;
  K.overlayBegin(2);
  const W = G.W, H = G.H, h = P.h, now = h.get(), shown = P.s !== '' ? P.s : (h.fmt ? h.fmt(now) : String(now));
  G.fill(0, 0, W, H, 'g2');
  K.region(0, 0, W, H, { id: 'lo.np.bg', keepEdit: true, cmd: 'dialog.answer', tip: 'Numbers' });
  K.elide('lo.np.t', 6, 9, W - 12, P.title, 'white', 'small');
  const lim = 'FROM ' + (h.fmt ? h.fmt(h.min) : h.min) + ' TO ' + (h.fmt ? h.fmt(h.max) : h.max);
  K.elide('lo.np.r', 6, 20, W - 12, lim, 'g9', 'small');
  K.sunken(6, 28, W - 12, 30, 'lcd'); K.elide('lo.np.v', 12, 43, W - 24, shown, P.s !== '' ? 'lcdText' : 'lcdDim', 'title', 'right');
  const cs = K.cols(6, W - 12, ['1fr', '1fr', '1fr', '1fr'], 2);
  PAD.forEach((row, j) => row.forEach((k, i) => {
    const y = 62 + j * 34, act = () => {
      if (k === 'DEL') P.s = P.s.slice(0, -1);
      else if (k === 'CANCEL') U.lo.numpad = null;
      else if (k === 'RESET') { if (h.def != null) h.set(h.def); U.lo.numpad = null; }
      else if (k === 'OK') { const v = parseFloat(P.s); if (P.s !== '' && isFinite(v)) h.set(v); U.lo.numpad = null; K.onEdit(); }
      else if (k === '-') P.s = P.s.startsWith('-') ? P.s.slice(1) : '-' + P.s;
      else if (P.s.length < 8 && !(k === '.' && P.s.includes('.'))) P.s += k;
    };
    LO.btn('lo.np.' + k, cs[i][0], y, cs[i][1], 32, { label: k, font: /^\d$/.test(k) ? 'title' : 'small', keepEdit: true, cmd: 'dialog.answer', face: k === 'OK' ? 'select' : null, inkOff: k === 'OK' ? 'white' : 'ink', disabled: k === 'RESET' && h.def == null,
      tip: { DEL: 'Delete', CANCEL: 'Cancel', RESET: 'Reset', OK: 'Use this value', '-': 'Minus', '.': 'Decimal point' }[k] || 'The digit ' + k, click: act });
  }));
  K.overlayBegin(0);
};

// ======================================================================= the keyboard (a name typed with taps)
// While a field is being typed in (a rename, the song's name, a search, the words), LO-RES shows its own keyboard over
// the whole screen: the field large (the toolkit's own box, K.textBox: a tap, or a long press, puts the caret at the
// letter under the finger, a drag selects, a double tap takes the word), four rows of keys, the editing row (the caret
// left and right, SELECT ALL, CUT, COPY, PASTE: the system's clipboard), then SPACE, DEL, CANCEL and OK. A hardware
// keyboard types into it too. It is the toolkit's field (K.edit): each key is the key event it stands for (K.key), so a
// rename is the same code either way.
const KEYS = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL\'', 'ZXCVBNM-.,'];
LO.drawKeyboard = () => {
  const ed = K.edit; if (!ed) return;
  K.overlayBegin(2);
  const W = G.W, H = G.H, d = K.dialog, lower = ed.o && ed.o.upper === false && !U.lo.shift, P = 27, KH = 26, Y0 = 36; // (rows 27 apart: a finger's 26, and a line between)
  G.fill(0, 0, W, H, 'g2');
  K.region(0, 0, W, H, { id: 'lo.kb.bg', keepEdit: true, cmd: 'text.type', tip: 'Letters' });
  const title = d ? d.title : (ed.o && ed.o.title) || 'TYPE';
  K.elide('lo.kb.t', 6, 4, W - 12, title, 'white', 'small');
  K.textBox('lo.kb.field', 4, 8, W - 8, KH, Object.assign({}, ed.o, { font: 'title', editOf: ed.id, placeholder: null, elide: false, tip: 'Tap to put the caret there' }), !!ed.multi);
  const type = key => K.key({ key, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, preventDefault() {} });
  const cs = K.cols(2, W - 4, Array(10).fill('1fr'), 2);
  KEYS.forEach((row, j) => [...row].forEach((ch, i) => {
    const c = lower ? ch.toLowerCase() : ch;
    LO.btn('lo.kb.' + j + '.' + i, cs[i][0], Y0 + j * P, cs[i][1], KH, { label: c, keepEdit: true, cmd: 'text.type', tip: 'Type ' + c, click: () => type(c) });
  }));
  // the editing row
  const ey = Y0 + 4 * P, es = K.cols(2, W - 4, [30, 30, '2fr', '1fr', '1fr', '1fr'], 2), has = ed.anchor !== ed.caret;
  const edit = (k, i, o) => LO.btn('lo.kb.' + k, es[i][0], ey, es[i][1], KH, Object.assign({ keepEdit: true, cmd: 'text.type' }, o));
  edit('left', 0, { icon: 'left', tip: 'The caret left', click: () => K.editCmd('left') });
  edit('right', 1, { icon: 'right', tip: 'The caret right', click: () => K.editCmd('right') });
  edit('all', 2, { label: 'SELECT ALL', tip: 'Select all the text', click: () => K.editCmd('selectAll') });
  edit('cut', 3, { label: 'CUT', tip: 'Cut the selection to the clipboard', disabled: !has, click: () => K.editCmd('cut') });
  edit('copy', 4, { label: 'COPY', tip: 'Copy the selection to the clipboard', disabled: !has, click: () => K.editCmd('copy') });
  edit('paste', 5, { label: 'PASTE', tip: 'Paste from the clipboard', click: () => K.editCmd('paste') });
  const y = ey + P, bs = K.cols(2, W - 4, ed.o && ed.o.upper === false ? [40, '3fr', 40, '2fr', '2fr'] : ['3fr', 40, '2fr', '2fr'], 2);
  let i = 0;
  if (ed.o && ed.o.upper === false) { const b = bs[i++]; LO.btn('lo.kb.shift', b[0], y, b[1], KH, { label: lower ? 'ABC' : 'abc', keepEdit: true, cmd: 'text.type', on: !lower, tip: lower ? 'Capitals' : 'Small letters', click: () => { U.lo.shift = U.lo.shift ? 0 : 1; } }); }
  { const b = bs[i++]; LO.btn('lo.kb.space', b[0], y, b[1], KH, { label: 'SPACE', keepEdit: true, cmd: 'text.type', tip: 'Space', click: () => type(' ') }); }
  { const b = bs[i++]; LO.btn('lo.kb.del', b[0], y, b[1], KH, { label: 'DEL', keepEdit: true, cmd: 'text.type', tip: 'Delete', click: () => type('Backspace') }); }
  { const b = bs[i++]; LO.btn('lo.kb.cancel', b[0], y, b[1], KH, { label: 'CANCEL', keepEdit: true, cmd: 'text.type', tip: 'Cancel', click: () => { type('Escape'); if (K.dialog) K.dialog = null; } }); }
  { const b = bs[i++]; LO.btn('lo.kb.ok', b[0], y, b[1], KH, { label: 'OK', keepEdit: true, cmd: 'text.type', face: 'select', inkOff: 'white', tip: 'Done', click: () => { K.key({ key: 'Enter', metaKey: !!ed.multi, ctrlKey: false, altKey: false, shiftKey: false, preventDefault() {} }); K.dialog = null; } }); }
  K.overlayBegin(0);
};

// ======================================================================= a menu (HI-RES's pop-ups) as a full-screen list
// The same items (a command each, or a choice), rows a finger can hit, two columns, scrolled by a drag; the title row
// closes it. A separator with words is a caption across both columns.
LO.drawMenu = () => {
  const m = K.menu; if (!m) return;
  K.overlayBegin(1);
  const W = G.W, H = G.H, top = 29;
  G.fill(0, 0, W, H, 'g2');
  K.region(0, 0, W, H, { id: 'menu.bg' });
  const title = (m.title || (C.get(m.cmd) ? C.labelOf(m.cmd, {}) : '') || 'CHOOSE');
  K.elide('lo.mn.t', 6, 15, W - 44, title, 'white', 'title');
  LO.btn('lo.mn.x', W - 32, 1, 30, 26, { label: '', icon: 'del', cmd: 'menu.choose', tip: 'Close the list', click: () => { K.menu = null; } });
  const items = m.opts.map((op, i) => Object.assign({ i }, typeof op === 'string' ? { label: op } : op));
  LO.list('lo.mn', { x: 0, y: top, w: W, h: H - top }, items.map(it => it.sep ? (it.label ? { head: it.label } : null) : { label: it.label || '', hint: it.hint, icon: it.icon, on: it.i === m.cur, disabled: it.disabled, cmd: it.cmd || m.cmd || 'menu.choose',
    act: () => { const mm = K.menu; K.menu = null; if (!it.disabled) mm.set(it.i); K.onEdit(); } }).filter(Boolean), { state: m.sc = m.sc || { y: 0, v: 0 } });
  K.overlayBegin(0);
};

// ======================================================================= a list of big rows in two columns (sheets, menus)
// items: [{label, hint, icon, col, on, disabled, cmd, args, act, dbl}] or {head} (a caption across). A tap runs act, or
// the command; o.after(): what follows a choice (a sheet closes). dbl: a double tap (two taps on the row, the first a
// tap and not a flick: two quick flicks to scroll are not a double tap)
let lastTap = { id: '', t: 0 };
LO.list = (id, r, items, o = {}) => {
  const per = o.per || (r.w >= 396 ? 3 : 2), RH = 26; // (two columns; three on a wide screen)
  // the layout: heads take a line of their own (laid out twice: the second time in the width the bar leaves)
  let at = [], total = 0;
  const lay = rw => { const cw = Math.floor((rw - 4 - 6) / per); at = []; let col = 0, y = 0;
    items.forEach(it => { if (it.head) { if (col) { y += RH + 2; col = 0; } at.push({ x: 0, y, w: rw - 8, h: 14, it }); y += 16; return; } at.push({ x: col * (cw + 2), y, w: cw, h: RH, it }); col++; if (col === per) { col = 0; y += RH + 2; } });
    total = y + (col ? RH + 2 : 0) + 2; };
  lay(r.w); lay(LO.innerW(r, total));
  return LO.scroller(id, { x: r.x, y: r.y, w: r.w, h: r.h }, total, y0 => {
    at.forEach((a, k) => {
      const x = r.x + 2 + a.x, yy = y0 + 2 + a.y, it = a.it, rid = id + '.' + k;
      if (yy + a.h < r.y - 2 || yy > r.y + r.h + 2) return;
      if (it.head) { LO.head(rid, x, yy, a.w, it.head); return; }
      const ok = !it.disabled && (!it.cmd || it.act || C.when(it.cmd, it.args || {})), pr = K.isDrag(rid) && !K.drag.moved, on = !!it.on;
      K.bevel3(x, yy, a.w - 1, RH, pr, on ? 'select' : pr ? 'g11' : 'g12');
      let tx = x + 5;
      if (it.col) { G.fill(x + 3, yy + 3, 4, RH - 6, it.col); tx += 6; }
      if (it.icon && G.hasIcon(it.icon)) { G.icon(it.icon, tx, yy + 7, !ok ? 'g7' : on ? 'white' : 'ink', null, 12); tx += 15; }
      const hw = it.hint ? Math.min(64, Math.ceil(G.tw(it.hint, 'small')) + 4) : 0;
      K.elide(rid + '.l', tx, yy + RH / 2, a.w - (tx - x) - hw - 6, it.label, !ok ? 'g7' : on ? 'white' : 'ink', 'small');
      if (hw) K.elide(rid + '.h', x + a.w - hw - 4, yy + RH / 2, hw, it.hint, on ? 'white' : 'g6', 'small', 'right');
      K.region(x, yy, a.w - 1, RH, { id: rid, cursor: 'finger', cmd: it.cmd || 'list.choose', cmds: it.cmds, args: it.args, leads: it.leads, tip: it.tip || (it.cmd ? C.tipOf(it.cmd, it.args || {}) : it.label),
        click: (mx, my, d) => { if (d && d.moved) return; lastTap = { id: rid, t: K.now() }; if (!ok) { K.say((it.cmd && C.whyNot(it.cmd, it.args || {})) || 'Not here'); return; } if (o.after) o.after(it); if (it.act) it.act(); else C.exec(it.cmd, it.args || {}); },
        dbl: it.dbl ? () => { if (lastTap.id !== rid || K.now() - lastTap.t > 450) return; lastTap = { id: '', t: 0 }; it.dbl(); } : null });
    });
  }, { snap: RH + 2, state: o.state });
};

// ======================================================================= a picture from HI-RES, as a picture
// A HI-RES drawing (an envelope, the cube, the star map) drawn at LO-RES's size with its own small targets taken away:
// LO-RES puts its own finger-sized ones on it
LO.look = f => { const h0 = K.hits.length, p0 = K.panels.length; try { f(); } finally { K.hits.length = h0; K.panels.length = p0; } };
})();
