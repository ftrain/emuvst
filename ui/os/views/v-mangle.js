// STELLATE 88 page: MANGLE. Each track's list of mangles (MIDI generators and rewriters), in
// signal order: add one from a menu filtered by the track's mode, reorder, bypass, edit, and BAKE
// the result into a pattern.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, V = window.S88V, U = V.U;
const clamp = K.clamp;
V.add({ key: 'mangle', name: 'MANGLE', icon: 'pMangle', tip: "The track's mangles: generators and rewriters of notes, in order; bake them into a pattern", draw });

function draw(r) {
  const tr = V.tr(), list = tr.mangles = tr.mangles || [];
  const c = V.header(r, 'MANGLE', 'pMangle', G.tc(U.track, 'd'));
  K.label('mg.trk', r.x + 150, r.y + 13, 260, tr.name + ' · ' + D.MODE_NAME(tr.mode) + ' · ' + list.length + ' MANGLE' + (list.length === 1 ? '' : 'S'), 'white', 'ui');
  K.menuButton('mg.preset', r.x + r.w - 266, r.y + 4, 90, 18, { icon: 'star', label: 'PRESET', menuW: 220, tip: 'Load a chain of mangles made for this kind of track', items: () => presetItems(tr) });
  K.button('mg.keep', r.x + r.w - 170, r.y + 4, 74, 18, { icon: 'save', label: 'KEEP', tip: 'Keep this chain as a user preset', click: () => K.prompt('KEEP MANGLES', 'A name for this chain:', tr.name + ' CHAIN', n => L.saveUser('mangles', n, { name: n, modes: [tr.mode === 2 ? 1 : tr.mode], mangles: V.clone(list) }).then(() => K.say('Kept ' + n))) });
  K.button('mg.init', r.x + r.w - 90, r.y + 4, 84, 18, { icon: 'init', label: 'INIT', tip: 'Init: remove every mangle from this track (undo brings them back)', click: () => { tr.mangles = []; U.mangle.sel = 0; } });
  U.mangle.sel = clamp(U.mangle.sel, 0, Math.max(0, list.length - 1));
  // ---- the list
  const lw = 330, lx = c.x + 6, ly = c.y, lh = c.h - 6;
  const lr = K.panel(lx, ly, lw, lh, 'THE CHAIN, IN ORDER', { col: 'g3', icon: 'pMangle' });
  K.menuButton('mg.add', lr.x, lr.y, lr.w, 24, { icon: 'plus', label: 'ADD A MANGLE', on: false, face: 'plus', tip: 'Add a generator or a rewriter; the menu shows the ones for a ' + D.MODE_NAME(tr.mode) + ' track', menuW: 300, items: () => addItems(tr) });
  const rowH = 40, top = lr.y + 32;
  G.well(lr.x, top, lr.w, lr.h - 36, 'g13');
  if (!list.length) K.label('mg.empty', lr.x + 10, top + 24, lr.w - 20, 'No mangles: the pattern plays as written', 'g5');
  // the flow arrow down the side
  if (list.length) { G.fill(lr.x + 10, top + 8, 2, list.length * rowH - 8, 'g8'); }
  list.forEach((m, i) => {
    const y = top + 4 + i * rowH, d = D.mangleDef(m.type) || { kind: 'rew', p: [], tip: m.type }, sel = U.mangle.sel === i, hv = K.isHover('mg.row' + i);
    if (y + rowH > lr.y + lr.h) return;
    G.bevel(lr.x + 20, y, lr.w - 24, rowH - 4, !sel, sel ? 'paper' : hv ? 'white' : 'g12', 'white', 'g6'); G.frame(lr.x + 19, y - 1, lr.w - 22, rowH - 2, sel ? 'select' : 'g6');
    G.disc(lr.x + 11, y + rowH / 2 - 2, 4, m.on ? (d.kind === 'gen' ? 'plus' : 'link') : 'g8');
    K.region(lr.x + 20, y, lr.w - 24, rowH - 4, { id: 'mg.row' + i, cursor: 'finger', tip: (d.tip || m.type) + '. Click to edit it', click: () => { U.mangle.sel = i; } });
    K.button('mg.on' + i, lr.x + 26, y + 8, 20, 20, { icon: 'power', on: !!m.on, col: 'play', ink: 'ink', tip: m.on ? 'On: click to bypass' : 'Bypassed: click to turn it on', click: () => { m.on = m.on ? 0 : 1; } });
    K.label('mg.t' + i, lr.x + 54, y + 11, lr.w - 160, m.type, m.on ? 'ink' : 'g6', 'ui');
    K.elide('mg.k' + i, lr.x + 54, y + 25, lr.w - 160, (d.kind === 'gen' ? 'GENERATOR' : 'REWRITER') + ' · ' + summary(m, d), 'g5', 'small');
    K.button('mg.up' + i, lr.x + lr.w - 98, y + 8, 22, 20, { icon: 'up', disabled: i === 0, tip: 'Earlier in the chain', click: () => { list.splice(i - 1, 0, list.splice(i, 1)[0]); U.mangle.sel = i - 1; } });
    K.button('mg.dn' + i, lr.x + lr.w - 74, y + 8, 22, 20, { icon: 'down', disabled: i === list.length - 1, tip: 'Later in the chain', click: () => { list.splice(i + 1, 0, list.splice(i, 1)[0]); U.mangle.sel = i + 1; } });
    K.button('mg.del' + i, lr.x + lr.w - 46, y + 8, 22, 20, { icon: 'trash', tip: 'Remove this mangle', click: () => { list.splice(i, 1); } });
  });
  // ---- the editor
  const ex = lx + lw + 12, ew = c.x + c.w - 6 - ex;
  const m = list[U.mangle.sel];
  if (!m) { const er = K.panel(ex, ly, ew, lh, 'EDIT', { col: 'g4' }); K.label('mg.none', er.x + 8, er.y + 20, er.w - 16, 'Add a mangle to edit it here.', 'g4'); bakePanel(tr, ex, ly + lh - 150, ew, 150); return; }
  const d = D.mangleDef(m.type) || { kind: 'rew', p: [], tip: m.type };
  const er = K.panel(ex, ly, ew, lh - 158, m.type + (d.kind === 'gen' ? ' · GENERATOR' : ' · REWRITER'), { col: d.kind === 'gen' ? 'plusDk' : 'select', icon: 'pMangle' });
  K.label('mg.tip', er.x + 2, er.y + 8, er.w - 4, d.tip || '', 'g3');
  K.button('mg.einit', er.x + er.w - 70, er.y, 70, 18, { icon: 'init', label: 'INIT', tip: 'Init this mangle\'s settings', click: () => { const fresh = D.newMangle(m.type, V.tr().mode === 3); m.p = fresh.p; } });
  const g = K.grid(er.x, er.y + 26, er.w, 22 * 4 + 18, 2, 4, 10);
  m.p = m.p || {};
  d.p.forEach(([k, label, kind, a, b, def], i) => {
    const cell = g(i % 2, Math.floor(i / 2)); if (!cell || i >= 8) return;
    if (m.p[k] === undefined) m.p[k] = def;
    const id = 'mg.p.' + k;
    if (kind === 'n') K.field(id, cell.x, cell.y, cell.w, 18, { label, lw: 104, get: () => m.p[k], set: v => { m.p[k] = v; }, min: a, max: b, def, tip: label + ' (' + a + ' to ' + b + ')' });
    else if (kind === 'o') { const opts = D.optsOf(a); K.pick(id, cell.x, cell.y, cell.w, 18, { label, lw: 104, opts, get: () => clamp(m.p[k] | 0, 0, opts.length - 1), set: v => { m.p[k] = v; }, def, tip: label }); }
    else K.textField(id, cell.x + 104, cell.y, cell.w - 104, 18, { get: () => m.p[k], set: v => { m.p[k] = v; }, upper: false, max: 48, tip: label + ': type it' }), K.label(id + '.l', cell.x, cell.y + 9, 100, label, 'ink');
  });
  // a picture of what the chain makes of this pattern
  const py = er.y + 26 + 22 * 4 + 28, ph = er.y + er.h - py;
  if (ph > 40) preview(tr, er.x, py, er.w, ph);
  bakePanel(tr, ex, ly + lh - 150, ew, 150);
}

function summary(m, d) {
  const p = m.p || {}, out = [];
  for (const [k, label, kind, a] of d.p.slice(0, 3)) { const v = p[k]; if (v == null) continue; out.push(kind === 'o' ? (D.optsOf(a)[v] || v) : kind === 't' ? String(v).slice(0, 14) : label.split(' ')[0] + ' ' + v); }
  return out.join(' · ') || '—';
}
function addItems(tr) {
  const defs = D.manglesFor(tr.mode), gens = defs.filter(d => d.kind === 'gen'), rews = defs.filter(d => d.kind !== 'gen');
  const mk = d => ({ label: d.type, icon: d.kind === 'gen' ? 'plus' : 'pMangle', tip: d.tip, act: () => { tr.mangles.push(D.newMangle(d.type, tr.mode === 3)); U.mangle.sel = tr.mangles.length - 1; K.say('Added ' + d.type); } });
  return [{ sep: true, label: 'GENERATORS' }].concat(gens.map(mk), [{ sep: true, label: 'REWRITERS' }], rews.map(mk));
}
function presetItems(tr) {
  const mode = tr.mode === 2 ? 1 : tr.mode;
  const all = (L.presets.mangles || []).concat((L.user.mangles || []).map(u => { try { return Object.assign({ user: true }, JSON.parse(u.json)); } catch (e) { return null; } }).filter(Boolean));
  const fit = all.filter(p => !p.modes || p.modes.map(x => typeof x === 'string' ? ({ POLY: 0, MONO: 1, DRUMS: 3 })[x] : x).includes(mode));
  const items = fit.map(p => ({ label: p.name, icon: 'pMangle', hint: p.user ? 'USER' : '', tip: 'Replace the chain with ' + p.name, act: () => { tr.mangles = V.clone(p.mangles || []); U.mangle.sel = 0; K.say('Loaded ' + p.name); } }));
  return items.length ? items : [{ label: 'NONE FOR ' + D.MODE_NAME(tr.mode), disabled: true }];
}
function preview(tr, x, y, w, h) {
  const p = V.pattern(), notes = L.localBake(M.song, U.track, tr.cur) || [];
  K.label('mg.pv', x, y + 6, w, 'WHAT THE CHAIN MAKES OF ' + p.name + ' (A SKETCH: THE ENGINE HAS THE LAST WORD)', 'g4', 'small');
  const gy = y + 14, gh = h - 16; G.well(x, gy, w, gh, 'well');
  const sw = w / p.len;
  for (let s = 0; s <= p.len; ++s) G.fill(x + s * sw, gy, 1, gh, s % 4 ? 'wellLine' : 'wellLine2');
  const drum = tr.mode === 3, lo = drum ? 0 : Math.min(48, ...notes.map(n => n.n)), hi = drum ? 7 : Math.max(lo + 12, ...notes.map(n => n.n)), col = G.TRACK[U.track % 8];
  for (const n of p.notes) { const ny = gy + gh - 4 - (n.n - lo) / (hi - lo || 1) * (gh - 8); G.fill(x + n.s * sw + 1, ny - 1, Math.max(2, n.l * sw - 2), 3, 'wellLine2'); }
  for (const n of notes) { const ny = gy + gh - 4 - (n.n - lo) / (hi - lo || 1) * (gh - 8); G.fill(x + n.s * sw + 1, ny - 2, Math.max(2, Math.min(n.l, p.len - n.s) * sw - 2), 4, n.a ? 'accent' : col); if (n.g) G.fill(x + n.s * sw - 2, ny - 1, 3, 2, 'glide'); }
  const ps = V.playStep(U.track); if (ps != null) G.fill(x + ps * sw, gy, 2, gh, 'play');
  K.region(x, gy, w, gh, { id: 'mg.preview', tip: 'Grey: the pattern as written. Colour: after the mangles (a sketch of what the engine plays)' });
}
function bakePanel(tr, x, y, w, h) {
  const r = K.panel(x, y, w, h, 'BAKE', { col: 'amberDk', icon: 'bake' });
  U.mangle.into = U.mangle.into || 0;
  K.label('mg.bk', r.x, r.y + 8, r.w, 'Write what the mangles play into a pattern, as notes you can edit.', 'ink');
  const bc = K.cols(r.x, r.w, ['2fr', '1fr'], 8);
  K.seg('mg.into', bc[0][0], r.y + 22, bc[0][1], 20, { opts: [{ label: 'INTO ' + V.pattern().name, tip: 'Replace the notes of the pattern playing' }, { label: 'INTO A NEW PATTERN', tip: 'Make a new pattern for the result' }], get: () => U.mangle.into, set: v => { U.mangle.into = v; } });
  K.toggle('mg.bypass', bc[1][0], r.y + 22, bc[1][1], 20, { icon: 'power', label: 'BYPASS AFTER', get: () => U.mangle.bypass == null ? 1 : U.mangle.bypass, set: v => { U.mangle.bypass = v; }, tip: 'Turn the mangles off after baking, so the notes are not mangled twice' });
  K.button('mg.bake', r.x, r.y + r.h - 40, r.w, 38, { icon: 'bake', label: 'BAKE', iconSize: 24, on: true, col: 'amber', ink: 'ink', font: 'title', disabled: !(tr.mangles || []).some(m => m.on), tip: 'Bake: the mangles\' notes into a pattern', click: () => V.bake(U.track) });
}
V.bake = async t => {
  const s = M.song, tr = s.tracks[t], pi = tr.cur;
  let notes = await L.api('bake', t, pi);
  if (typeof notes === 'string') try { notes = JSON.parse(notes); } catch (e) { notes = null; }
  if (!Array.isArray(notes) || notes === true) notes = L.localBake(s, t, pi);
  if (!Array.isArray(notes)) return K.say("Couldn't bake");
  const norm = notes.map(n => Object.assign({ s: 0, n: 60, l: 1, v: 100, p: 100, c: 0, r: 1, o: 0 }, n));
  if (U.mangle.into === 1) { const q = V.INIT.pattern(tr.patterns[pi].name.slice(0, 6) + '*', tr.patterns[pi].len); q.notes = norm; tr.patterns.push(q); tr.cur = tr.patterns.length - 1; }
  else tr.patterns[pi].notes = norm;
  if (U.mangle.bypass == null || U.mangle.bypass) tr.mangles.forEach(m => { m.on = 0; });
  V.edited(); K.say('Baked ' + norm.length + ' notes into ' + tr.patterns[tr.cur].name);
  return norm;
};
})();
