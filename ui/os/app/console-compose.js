// STELLATE 88 core: THE CONSOLE as a place to compose (docs/STELLATE88.md 54): a cursor in the pattern being worked
// on, moved a note, a beat, a bar or a phrase at a time (the rotor), everything it lands on heard and said; a selection
// heard; the notes written as a line (os/music/phrase.js: the pattern languages' way, intervals, or a tracker's rows),
// shown to edit and written back, one undo step a line; the moves a phrase takes (up, step, oct, inv, rev, harm); and
// after each, what to do next as numbered links (a number typed follows one). What the surfaces draw beside it (the
// little roll): A.consolePreview. The console itself: os/app/console.js.
(function () {
'use strict';
const C = window.S88C, Doc = window.S88Doc, M = window.S88;
const A = window.S88App;
const U = window.S88State.U;
const PH = window.S88Phrase;
const K = A.consoleParts; // (os/app/console.js: its words, its log, where it is)
const BAR = 16, UNITS = /** @type {Record<string, number>} */ ({ note: 0, step: 1, beat: 4, bar: 16, phrase: 64 });
const STYLE_KEY = 's88.console.style';
const store = (() => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; } })();
const cur = () => { const co = U.console; if (!co.cur) co.cur = { at: 0, unit: 'beat', sel: null, style: (store && store.getItem(STYLE_KEY)) || 'notes' }; return co.cur; };

// ============================================================ the pattern being worked on
const where = () => { const t = K.trackHere(), tr = M.song.tracks[t]; if (!tr || !tr.patterns) return null; const p = tr.cur || 0, pat = tr.patterns[p]; return pat ? { t, tr, p, pat, drum: tr.mode === 3 } : null; };
const keyOf = () => ({ key: M.song.key | 0, scale: (M.SCALES && M.SCALES[String(M.song.scale)]) || String(M.song.scale || 'MAJOR') });
const lenOf = (/** @type {any} */ w) => Math.max(1, w.pat.len | 0 || BAR);
/** the span the cursor's unit covers: a note (from its start to the next), or the unit it is in */
const unitSpan = (/** @type {any} */ w) => {
  const c = cur(), L = lenOf(w);
  if (c.unit === 'note') { const ss = [...new Set(w.pat.notes.map((/** @type {any} */ x) => Math.floor(x.s)))].sort((a, b) => a - b); const s = ss.filter(x => x <= c.at).pop(); const from = s != null ? s : 0, nx = ss.find(x => x > from); return [from, nx != null ? nx : Math.min(L, from + 4)]; }
  const u = UNITS[c.unit] || 4, from = Math.floor(c.at / u) * u; return [from, Math.min(L, from + u)];
};
/** what is worked on: the selection, else the cursor's unit */
const span = (/** @type {any} */ w) => cur().sel || unitSpan(w);
/** the notes starting in [a, b), their place in the pattern too @param {any} w @param {number[]} sp */
const notesIn = (w, sp) => w.pat.notes.map((/** @type {any} */ x, /** @type {number} */ i) => ({ x, i })).filter((/** @type {any} */ o) => o.x.s >= sp[0] && o.x.s < sp[1]);
/** a span in words: "BAR 2 BEAT 3", "BARS 1 TO 2" */
const spanName = (/** @type {number[]} */ sp) => {
  const [a, b] = sp, bar = (/** @type {number} */ s) => Math.floor(s / BAR) + 1, beat = (/** @type {number} */ s) => Math.floor((s % BAR) / 4) + 1;
  if (b - a >= BAR && a % BAR === 0 && b % BAR === 0) return b - a === BAR ? 'BAR ' + bar(a) : 'BARS ' + bar(a) + ' TO ' + bar(b - 1);
  return 'BAR ' + bar(a) + ' BEAT ' + beat(a) + (a % 4 ? ' +' + (a % 4) : '') + (b - a > 4 ? ' TO BAR ' + bar(b - 1) + ' BEAT ' + beat(b - 1) : '');
};
/** the span written in the console's style @param {any} w @param {number[]} sp */
const text = (w, sp) => {
  const ns = notesIn(w, sp).map((/** @type {any} */ o) => ({ s: o.x.s, n: o.x.n, l: o.x.l })), k = keyOf(), st = cur().style;
  if (w.drum) return ns.length ? ns.map((/** @type {any} */ x) => 'PAD ' + (x.n + 1) + '@' + (x.s - sp[0])).join(' ') : '~';
  if (st === 'tracker') return PH.writeTracker(ns, { key: k.key, from: sp[0], steps: sp[1] - sp[0] });
  return PH.write(ns, { key: k.key, from: sp[0], steps: sp[1] - sp[0], mode: st === 'intervals' ? 'interval' : undefined, scale: /** @type {any} */ (k.scale) });
};
/** hear a span on the track, from its start @param {any} w @param {number[]} sp @param {{ s: number, n: number, l: number }[]} [ns] */
const hear = (w, sp, ns) => { const notes = (ns || notesIn(w, sp).map((/** @type {any} */ o) => o.x)).map(x => Object.assign({}, x, { s: x.s - sp[0] })); if (notes.length && A.hearPattern) A.hearPattern(w.t, { len: Math.max(1, sp[1] - sp[0]), notes }); };
/** say a span and hear it @param {any} w @param {number[]} sp */
const tell = (w, sp) => { K.out(spanName(sp) + ': ' + text(w, sp)); hear(w, sp); };
/** what to do next, as numbered links: a number typed runs its line @param {[string, string][]} ls */
const links = ls => { U.console.links = ls.map(l => ({ label: l[0], line: l[1] })); K.out(ls.map((l, i) => '[' + (i + 1) + '] ' + l[0]).join('  ')); };
const NEXT = /** @type {[string, string][]} */ ([['HEAR', 'hear'], ['SHOW', 'show'], ['UNDO', 'undo'], ['NEXT', '>']]);

/** one undo step named by the line, whatever ran @param {string} label @param {() => void} f */
const step = (label, f) => { const h0 = Doc.history.length; Doc.seal(); Doc.begin(); try { f(); } finally { Doc.end(); Doc.collapse(h0, label.slice(0, 32)); } };
/** write notes into [a, b) in place of those there (a note there before, at its place and pitch and as long: kept as it
 * was, its level and the rest) @param {any} w @param {number[]} sp @param {{ s: number, n: number, l: number }[]} ns @param {string} label */
const put = (w, sp, ns, label) => {
  if (U.track !== w.t) C.exec('track.select', { t: w.t });
  const old = notesIn(w, sp), keep = new Set(), add = [];
  for (const x of ns) { const o = old.find((/** @type {any} */ q) => !keep.has(q.i) && Math.abs(q.x.s - x.s) < 0.01 && q.x.n === x.n && Math.max(1, Math.round(q.x.l)) === x.l); if (o) keep.add(o.i); else add.push(x); }
  const gone = old.filter((/** @type {any} */ o) => !keep.has(o.i)).map((/** @type {any} */ o) => o.i).sort((a, b) => b - a);
  step(label, () => { for (const i of gone) C.exec('note.remove', { i }); if (add.length) C.exec('note.add', { notes: add.map(x => ({ s: x.s, n: x.n, l: x.l, v: 100 })) }); });
};
const need = () => { const w = where(); if (!w) { K.err('NO PATTERN HERE: in track NAME FIRST'); return null; } return w; };

const W = K.WORDS;
Object.assign(W, {
  unit: (/** @type {string[]} */ ws) => { const u = (ws[0] || '').toLowerCase(); if (!(u in UNITS)) return K.out('THE CURSOR MOVES A ' + cur().unit.toUpperCase() + '. unit note, step, beat, bar OR phrase');
    cur().unit = u; K.out('A ' + u.toUpperCase() + ' AT A TIME'); },
  '>': (/** @type {string[]} */ ws) => move(+(ws[0] || 1)), '<': (/** @type {string[]} */ ws) => move(-(ws[0] || 1)),
  next: (/** @type {string[]} */ ws) => move(+(ws[0] || 1)), prev: (/** @type {string[]} */ ws) => move(-(ws[0] || 1)),
  at: (/** @type {string[]} */ ws) => { const w = need(); if (!w) return; const m = /^(bar|beat|step)?\s*(\d+)$/.exec(ws.join(' ').toLowerCase()); if (!m) return K.err('at bar 3, at beat 5, at step 12');
    const k = +m[2], s = m[1] === 'bar' ? (k - 1) * BAR : m[1] === 'beat' ? (k - 1) * 4 : k; cur().at = Math.max(0, Math.min(lenOf(w) - 1, s)); cur().sel = null; tell(w, unitSpan(w)); },
  sel: (/** @type {string[]} */ ws) => {
    const w = need(); if (!w) return; const c = cur(), a = ws.join(' ').toLowerCase(), L = lenOf(w);
    if (a === 'none') { c.sel = null; return K.out('NOTHING SELECTED'); }
    if (a === 'all') c.sel = [0, L];
    else if (a === '+' || a === '-') { const u = c.unit === 'note' ? 4 : UNITS[c.unit], s0 = c.sel || unitSpan(w); c.sel = a === '+' ? [s0[0], Math.min(L, s0[1] + u)] : [s0[0], Math.max(s0[0] + 1, s0[1] - u)]; }
    else { const m = /^(?:(bar|beat|step)s?\s+)?(\d+)(?:\s*(?:-|to)\s*(\d+))?$/.exec(a);
      if (!a) c.sel = unitSpan(w);
      else if (!m) return K.err('sel, sel bar 3, sel 2-4 (in ' + c.unit + 'S), sel all, sel +, sel none');
      else { const u = m[1] ? UNITS[m[1]] : c.unit === 'note' ? BAR : UNITS[c.unit], x = +m[2], y = m[3] ? +m[3] : x; const sa = m[1] === 'step' ? x : (Math.min(x, y) - 1) * u, sb = m[1] === 'step' ? y + 1 : Math.max(x, y) * u; c.sel = [Math.max(0, sa), Math.min(L, sb)]; c.at = c.sel[0]; } }
    tell(w, /** @type {number[]} */ (c.sel)); links([['HEAR', 'hear'], ['SHOW', 'show'], ['UP AN OCTAVE', 'oct 1'], ['A THIRD ABOVE', 'harm']]);
  },
  hear: (/** @type {string[]} */ ws) => { const w = need(); if (!w) return; const sp = ws[0] === 'all' ? [0, lenOf(w)] : span(w); hear(w, sp); K.out('HEARING ' + spanName(sp)); },
  show: () => { const w = need(); if (!w) return; const sp = span(w), t = text(w, sp); K.out(spanName(sp) + ' (' + cur().style.toUpperCase() + '): ' + t); if (!w.drum) U.console.prefill = '= ' + t; },
  rows: () => { const w = need(); if (!w) return; const sp = span(w), k = keyOf(); PH.rows(notesIn(w, sp).map((/** @type {any} */ o) => o.x), { key: k.key, from: sp[0], steps: sp[1] - sp[0] }).forEach((/** @type {string} */ r) => K.out(r)); },
  style: (/** @type {string[]} */ ws) => { const s = (ws[0] || '').toLowerCase().replace(/^interval$/, 'intervals').replace(/^note$/, 'notes');
    if (!/^(notes|intervals|tracker)$/.test(s)) return K.out('WRITTEN AS ' + cur().style.toUpperCase() + '. style notes, intervals OR tracker');
    cur().style = s; try { if (store) store.setItem(STYLE_KEY, s); } catch (e) { /* this run */ } K.out('WRITTEN AS ' + s.toUpperCase()); },
  '=': (/** @type {string[]} */ ws, /** @type {string} */ line) => write(line.replace(/^(=|write)\s*/, ''), line),
  write: (/** @type {string[]} */ ws, /** @type {string} */ line) => write(line.replace(/^(=|write)\s*/, ''), line),
  up: (/** @type {string[]} */ ws, /** @type {string} */ line) => moveBy(line, ns => PH.transpose(ns, +(ws[0] || 1))),
  down: (/** @type {string[]} */ ws, /** @type {string} */ line) => moveBy(line, ns => PH.transpose(ns, -(ws[0] || 1))),
  oct: (/** @type {string[]} */ ws, /** @type {string} */ line) => moveBy(line, ns => PH.transpose(ns, 12 * +(ws[0] || 1))),
  step: (/** @type {string[]} */ ws, /** @type {string} */ line) => { const k = keyOf(); moveBy(line, ns => PH.diatonic(ns, +(ws[0] || 1), k.key, /** @type {any} */ (k.scale))); },
  inv: (/** @type {string[]} */ ws, /** @type {string} */ line) => { const k = keyOf(); moveBy(line, ns => PH.invert(ns, k.key, /** @type {any} */ (k.scale))); },
  rev: (/** @type {string[]} */ ws, /** @type {string} */ line) => { const w = where(); const sp = w ? span(w) : [0, 0]; moveBy(line, ns => PH.retro(ns, sp[0], sp[1] - sp[0])); },
  harm: (/** @type {string[]} */ ws, /** @type {string} */ line) => { const k = keyOf(), by = ws[0] ? parseInt(ws[0], 10) - 1 : 2; moveBy(line, ns => PH.harmonize(ns, isNaN(by) ? 2 : by, k.key, /** @type {any} */ (k.scale))); },
  del: (/** @type {string[]} */ ws, /** @type {string} */ line) => { const w = need(); if (!w) return; const sp = span(w); put(w, sp, [], line); K.out(spanName(sp) + ': EMPTY'); links(NEXT); },
  copy: () => { const w = need(); if (!w) return; const sp = span(w); U.console.clip = { steps: sp[1] - sp[0], notes: notesIn(w, sp).map((/** @type {any} */ o) => ({ s: o.x.s - sp[0], n: o.x.n, l: o.x.l })) }; K.out('COPIED ' + spanName(sp)); },
  paste: (/** @type {string[]} */ ws, /** @type {string} */ line) => { const w = need(); if (!w) return; const cl = U.console.clip; if (!cl) return K.err('copy SOMETHING FIRST');
    const m = /bar\s+(\d+)/.exec(line), at = m ? (+m[1] - 1) * BAR : cur().at, sp = [at, Math.min(lenOf(w), at + cl.steps)];
    put(w, sp, cl.notes.map((/** @type {any} */ x) => ({ s: x.s + at, n: x.n, l: Math.max(1, Math.round(x.l)) })).filter((/** @type {any} */ x) => x.s < sp[1]), line); cur().sel = sp; tell(where(), sp); links(NEXT); },
});
/** a fugue from the figure (the selection, or the cursor's unit): a voice a melodic track, this one first, each
 * track's pattern as long as the fugue; `develop`: the mangles vary the passes after the first (os/music/phrase.js
 * fugue: what it writes) @param {string[]} ws @param {string} line */
function fugueWord(ws, line) {
  const w = need(); if (!w) return; if (w.drum) return K.err('A DRUM TRACK: A FUGUE WANTS A MELODIC ONE');
  const sp = span(w), fig = notesIn(w, sp).map((/** @type {any} */ o) => ({ s: o.x.s, n: o.x.n, l: Math.max(1, Math.round(o.x.l)) }));
  if (!fig.length) return K.err(spanName(sp) + ' HAS NO NOTES: SELECT THE FIGURE (sel bar 1)');
  const want = Math.max(2, Math.min(4, parseInt(ws.find(x => /^\d$/.test(x)) || '3', 10))), dev = ws.includes('develop');
  const ts = [w.t].concat(M.song.tracks.map((x, i) => i).filter(i => i !== w.t && M.song.tracks[i].mode !== 3 && M.song.tracks[i].mode !== 4 && (M.song.tracks[i].patterns || []).length)).slice(0, want);
  if (ts.length < 2) return K.err('A FUGUE WANTS TWO MELODIC TRACKS');
  const k = keyOf(), r = PH.fugue(fig, { voices: ts.length, key: k.key, scale: /** @type {any} */ (k.scale) }), bars = Math.ceil(r.len / BAR);
  step(line, () => ts.forEach((t, v) => {
    C.exec('track.select', { t }); C.exec('pattern.len', { value: r.len });
    const tr = M.song.tracks[t], pat = tr.patterns[tr.cur || 0];
    for (let i = pat.notes.length - 1; i >= 0; --i) C.exec('note.remove', { i });
    C.exec('note.add', { notes: r.voices[v].map(x => ({ s: x.s, n: x.n, l: x.l, v: 100 - 6 * v })) });
    if (!dev) return;
    const add = (/** @type {string} */ type, /** @type {Record<string, number>} */ p) => { if (!C.exec('mangle.add', { type })) return; const q = M.song.tracks[t].patterns[tr.cur || 0], i = (q.mangles || []).length - 1; for (const key of Object.keys(p)) C.exec('mangle.param', { i, k: key, value: p[key] }); };
    add('HUMANIZE', { time: 6, vel: 8 });
    if (v < 2 && 2 * bars <= 16) add('DEVELOP', { word: M.DEVELOP_WORDS.indexOf(v ? 'BACKWARDS' : 'FLIPPED'), every: 2 * bars, on: bars + ts.length + 1 });
  }));
  if (U.track !== w.t) C.exec('track.select', { t: w.t });
  K.out('A FUGUE IN ' + ts.length + ' VOICES, ' + bars + ' BARS, FROM ' + spanName(sp) + ': ' + ts.map((t, v) => 'VOICE ' + (v + 1) + ' ' + M.song.tracks[t].name).join(', '));
  for (const l of r.plan) K.out(l);
  if (dev) K.out('THE MANGLES: HUMANIZE ON EACH; ON THE SECOND PASS THE EPISODE ' + (2 * bars <= 16 ? 'FLIPPED IN VOICE 1, BACKWARDS IN VOICE 2' : 'AS IT WAS (TOO LONG TO VARY)'));
  cur().sel = null; links([['PLAY IT', 'play'], ['UNDO', 'undo'], ['SHOW VOICE 1', 'sel all'], ['LOOP', 'loop']]);
}
W.fugue = fugueWord;
/** the cursor moved by its unit, k times; what it lands on said and heard @param {number} k */
function move(k) {
  const w = need(); if (!w) return; const c = cur(), L = lenOf(w);
  if (!isFinite(k)) return K.err('> 2: TWO ' + c.unit.toUpperCase() + 'S ON');
  if (c.unit === 'note') { const ss = [...new Set(w.pat.notes.map((/** @type {any} */ x) => Math.floor(x.s)))].sort((a, b) => a - b); if (!ss.length) return K.out('NO NOTES');
    let i = ss.filter(x => x <= c.at).length - 1; i = Math.max(0, Math.min(ss.length - 1, i + k)); c.at = ss[i]; }
  else { const u = UNITS[c.unit]; c.at = Math.max(0, Math.min(L - 1, Math.floor(c.at / u) * u + k * u)); }
  c.sel = null; tell(w, unitSpan(w));
}
/** a line of notes written into the span (the selection, or from the cursor as long as the line) @param {string} src @param {string} line */
function write(src, line) {
  const w = need(); if (!w) return; if (w.drum) return K.err('A DRUM TRACK: ITS HITS ON NOTES OR LO-RES FOR NOW');
  const c = cur(), k = keyOf(), sel = c.sel, L = lenOf(w);
  const want = sel ? Math.max(1, Math.ceil((sel[1] - sel[0]) / BAR)) : undefined;
  const r = c.style === 'tracker' ? PH.readTracker(src) : PH.read(src, { key: k.key, scale: /** @type {any} */ (k.scale), mode: c.style === 'intervals' ? 'interval' : undefined, bars: want });
  if (!r.ok) return K.err((r.bar && r.bar > 1 ? 'BAR ' + r.bar + ', ' : '') + 'WORD ' + (r.at || '?') + ': ' + r.error);
  const from = sel ? sel[0] : c.at, to = sel ? sel[1] : Math.min(L, from + r.steps), sp = [from, to];
  const ns = r.notes.map(x => ({ s: x.s + from, n: x.n, l: x.l })).filter(x => x.s < to).map(x => Object.assign(x, { l: Math.min(x.l, to - x.s) }));
  put(w, sp, ns, line); for (const x of r.warn) K.out(x); c.sel = sp;
  K.out(spanName(sp) + ': ' + text(/** @type {any} */ (where()), sp)); hear(/** @type {any} */ (where()), sp); links(NEXT);
}
/** the span's notes moved, written back in place @param {string} line @param {(ns: { s: number, n: number, l: number }[]) => { s: number, n: number, l: number }[]} f */
function moveBy(line, f) {
  const w = need(); if (!w) return; if (w.drum) return K.err('A DRUM TRACK: ITS PADS DO NOT MOVE BY NOTES');
  const sp = span(w), ns = notesIn(w, sp).map((/** @type {any} */ o) => ({ s: o.x.s, n: o.x.n, l: Math.max(1, Math.round(o.x.l)) }));
  if (!ns.length) return K.err(spanName(sp) + ' HAS NO NOTES');
  const out = f(ns).filter(x => x.n >= 0 && x.n <= 127 && x.s >= sp[0] && x.s < sp[1]);
  put(w, sp, out, line); cur().sel = sp; K.out(spanName(sp) + ': ' + text(/** @type {any} */ (where()), sp)); hear(/** @type {any} */ (where()), sp); links(NEXT);
}

// ============================================================ the little roll's view
/** what the surfaces draw beside the console: the notes around the cursor (two bars, or the selection's), the cursor,
 * the selection, and the line being typed read as notes over them (ghosts) @param {string} [typing] */
A.consolePreview = typing => {
  const w = where(); if (!w) return null;
  const c = cur(), L = lenOf(w), sp = span(w), from = Math.max(0, Math.min(Math.floor(sp[0] / BAR) * BAR, L - 1)), to = Math.min(L, Math.max(from + 2 * BAR, Math.ceil(sp[1] / BAR) * BAR));
  const notes = notesIn(w, [from, to]).map((/** @type {any} */ o) => ({ s: o.x.s, n: o.x.n, l: o.x.l }));
  /** @type {{ s: number, n: number, l: number }[]} */ let ghost = []; let error = '';
  const m = /^\s*(=|write)\s+(.*)$/.exec(typing || '');
  if (m && !w.drum) { const k = keyOf(), sel = c.sel;
    const r = c.style === 'tracker' ? PH.readTracker(m[2]) : PH.read(m[2], { key: k.key, scale: /** @type {any} */ (k.scale), mode: c.style === 'intervals' ? 'interval' : undefined, bars: sel ? Math.ceil((sel[1] - sel[0]) / BAR) : undefined });
    if (r.ok) { const at = sel ? sel[0] : c.at; ghost = r.notes.map(x => ({ s: x.s + at, n: x.n, l: x.l })).filter(x => x.s < to); } else error = r.error || ''; }
  return { from, to, notes, ghost, error, cursor: c.at, sel: c.sel, span: sp, drum: w.drum, unit: c.unit };
};
})();
