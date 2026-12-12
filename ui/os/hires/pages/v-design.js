// STELLATE 88 page: DESIGN (docs/STELLATE88.md section 49), the design tools. Down the left, the six tools and the
// song's designs (GENRE DESIGN: the genres, and its own page, v-design-genre.js); in the middle the patch, in the machine's manner: boxes for the nodes, cables between their
// sockets (a signal's amber, a control's blue), the track in at the left and out at the right; on the right, the node
// picked (what it is, its settings), the insert's four knobs as the design names them, its price in the DSP-88's
// cycles and the program it compiles to, listed. The logic and the commands: the core's, os/app/design.js.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, G = window.S88G, K = window.S88K, V = window.S88V, C = window.S88C, MC = window.S88Micro, A = window.S88App;
const U = V.U;
const clamp = Host.clamp;
const KIT = () => A.designKit(); // (the tool's node kinds: the DSP-88's, or the VSE-88's pixel ones, 43.20)
const pic = () => A.designTool() !== 'MUSIC EFFECT' && A.designTool() !== 'MANGLER' && A.designTool() !== 'VOICE';
const voc = () => A.designTool() === 'VOICE'; // (VOICE DESIGN: a wave, section 49)
const mang = () => A.designTool() === 'MANGLER'; // (MANGLER DESIGN: notes, section 49)
V.add({ key: 'design', name: 'DESIGN', icon: 'pencil', tip: 'Design your own effects: patches of nodes, run in the DSP-88\'s microcode', draw });

const LEFT = 196, RIGHT = 236, NW = 96, TH = 14, ROW = 12; // the columns; a node's width, its title, a socket's row
const AUDIO = 'amber', CTRL = 't4';
const pan = { prog: -1, x: 0, y: 0 }; // (the board's view: where it is panned to, for the design shown)
/** a node's box at the patch's origin: its height from its sockets
 * @param {MicroNode} n */
const nodeH = n => { const T = KIT().NODES[n.type]; return TH + 4 + Math.max(1, T.ins.length, T.outs.length) * ROW; };
/** @param {MicroNode} n @param {number} i @param {boolean} out @param {number} ox @param {number} oy */
const sock = (n, i, out, ox, oy) => ({ x: ox + (n.x || 0) + (out ? NW : 0), y: oy + (n.y || 0) + TH + 4 + i * ROW + ROW / 2 });

/** @param {Rect} r */
function draw(r) {
  const c = V.header(r, 'DESIGN', 'pencil');
  tools(c.x + 6, c.y, LEFT - 10, c.h - 6);
  const tool = A.DESIGN_TOOLS[U.design.tool] || A.DESIGN_TOOLS[2];
  const mx = c.x + LEFT, mw = c.w - LEFT - RIGHT - 6;
  if (!tool.ready) { soon(tool, mx, c.y, mw + RIGHT, c.h - 6); return; }
  if (U.design.tool === 0) { V.designGenre.draw(mx, c.y, mw + RIGHT, c.h - 6); return; } // GENRE DESIGN: v-design-genre.js
  if (U.design.tool === SCRIPT) { script(mx, c.y, mw, c.h - 6); scriptSide(mx + mw + 6, c.y, RIGHT - 6, c.h - 6); return; } // SCRIPT (53)
  const p = A.designProg(M.song);
  patch(p, mx, c.y, mw, c.h - 6);
  side(p, mx + mw + 6, c.y, RIGHT - 6, c.h - 6);
}

// ======================================================================= the tools and the designs
/** @param {number} x @param {number} y @param {number} w @param {number} h */
function tools(x, y, w, h) {
  const NTOOLS = A.DESIGN_TOOLS.length, r = K.panel(x, y, w, NTOOLS * 20 + 24, 'TOOLS', { icon: 'pencil' });
  A.DESIGN_TOOLS.forEach((t, i) => {
    const yy = r.y + i * 20, on = U.design.tool === i;
    K.button('dz.tool' + i, r.x, yy, r.w, 18, { cmd: 'design.tool', args: { value: i }, label: t.name.replace(/ DESIGN$/, ''), icon: t.icon, on, col: 'select', tip: C.tipOf('design.tool', { value: i }) + (t.ready ? '' : ' (to come)') });
    if (!t.ready) K.label('dz.soon' + i, r.x + r.w - 34, yy + 9, 30, 'SOON', on ? 'ink' : 'g6', 'small', 'right');
  });
  const tool = A.DESIGN_TOOLS[U.design.tool];
  if (!tool || !tool.ready) return;
  if (U.design.tool === 0) { V.designGenre.list(x, y + NTOOLS * 20 + 34, w, h - (NTOOLS * 20 + 34)); return; } // (its genres, where an effect's designs are)
  if (U.design.tool === SCRIPT) { scriptList(x, y + NTOOLS * 20 + 34, w, h - (NTOOLS * 20 + 34)); return; } // (the commands to insert)
  const y2 = y + NTOOLS * 20 + 34, here = A.designsHere(M.song), list = here.map(([, p]) => p), at = here.findIndex(([i]) => i === U.design.prog);
  const q = K.panel(x, y2, w, h - (y2 - y), 'DESIGNS', { icon: 'link' });
  if (pic() || voc()) K.button('dz.new', q.x, q.y, 70, 18, { cmd: 'design.new', args: {}, label: 'NEW', primary: true });
  else if (mang()) K.menuButton('dz.new', q.x, q.y, 70, 18, { cmd: 'design.newMenu', label: 'NEW', primary: true, menuW: 220, items: () => [{ cmd: 'design.new', args: { factory: 0 }, label: 'ONE THAT CHANGES NOTES' }, { cmd: 'design.new', args: { factory: 1 }, label: 'ONE THAT MAKES NOTES' }] });
  else K.menuButton('dz.new', q.x, q.y, 70, 18, { cmd: 'design.newMenu', label: 'NEW', primary: true, menuW: 220, items: () => [{ cmd: 'design.new', args: {}, label: 'EMPTY: IN TO OUT' }].concat(A.DESIGN_FACTORY.map((f, i) => ({ cmd: 'design.new', args: { factory: i }, label: f.name }))) });
  K.button('dz.ren', q.x + 74, q.y, 22, 18, { cmd: 'design.rename', label: '' });
  K.button('dz.del', q.x + 100, q.y, 22, 18, { cmd: 'design.remove', label: '' });
  K.button('dz.use', q.x + 126, q.y, q.w - 126, 18, { cmd: 'design.use', label: 'USE', icon: null });
  // the machine's own, opened as designs of yours: its effects (in microcode where ported, a native block where not
  // yet); its sources and the clip's effects (VIDEO EFFECT); the wipe ROM's families (WIPE)
  K.menuButton('dz.open', q.x, q.y + 22, q.w, 18, { cmd: 'design.openMenu', label: 'OPEN THE MACHINE\'S', icon: 'folder', menuW: 220,
    items: () => A.designOpenOpts().map((o, i) => ({ cmd: 'design.open', args: { value: i }, label: o.label, hint: o.hint, tip: o.tip })) });
  // THE STUDIOS (roadmap 1b), with the music effects: each card's tools (designs), its keyboards (the track's sound: the
  // recording chosen on SAMPLE from the keys) and its pieces (scripts, opened in SCRIPT)
  const st = U.design.tool === 2 ? 22 : 0;
  if (st) K.menuButton('dz.studio', q.x, q.y + 44, q.w, 18, { cmd: 'design.studioMenu', label: 'THE STUDIOS', icon: 'folder', menuW: 230,
    items: () => A.STUDIOS.flatMap((cd, card) => /** @type {any[]} */ ([{ sep: true, label: cd.name }]).concat(cd.tools.map((f, tool) => ({ cmd: 'design.studio', args: { card, tool }, label: f.name, hint: 'TOOL' })), cd.keys.map((f, k) => ({ cmd: 'studio.keys', args: { card, k }, label: f.name, hint: 'KEYS' })), cd.pieces.map((pc, k) => ({ cmd: 'design.studioPiece', args: { card, k }, label: pc.name, hint: 'SCRIPT' })))) });
  const ly = q.y + 44 + st, rows = Math.max(1, Math.floor((q.h - 48 - st) / 18));
  if (!list.length) { G.wrap(mang() ? 'NO MANGLES YET. NEW MAKES ONE THAT CHANGES NOTES, OR ONE THAT MAKES THEM. OPEN THE MACHINE\'S OPENS ONE OF ITS OWN MANGLES.' : pic() ? 'NO DESIGNS YET. NEW MAKES ONE TO START FROM. OPEN THE MACHINE\'S OPENS ONE OF ITS OWN.' : 'NO DESIGNS YET. NEW MAKES ONE: EMPTY, OR FROM ONE OF THE FACTORY\'S PATCHES. OPEN THE MACHINE\'S OPENS ONE OF ITS OWN EFFECTS.', q.w, 'small').forEach((s, i) => G.text(q.x, ly + 8 + i * 11, s, 'g5', 'small')); return; }
  const unit = pic() ? ' cycles a pixel' : mang() ? ' steps' : ' cycles a sample';
  K.list('dz.list', q.x, ly, q.w, rows * 18, { n: list.length, rowH: 18, sel: at, cmd: 'design.prog',
    tip: i => list[i].error ? 'It does not compile. Open it to read why' : 'Open ' + list[i].name + ', ' + (mang() ? (list[i].nm || []).length : list[i].cost || 0) + unit,
    click: i => C.exec('design.prog', { value: here[i][0] }),
    draw: (i, rx, ry, rw, rh, hv, sel) => { const pr = list[i]; G.text(rx + 4, ry + rh / 2, G.fit(pr.name, rw - 50, 'ui'), sel ? 'white' : 'ink', 'ui'); G.rtext(rx + rw - 4, ry + rh / 2, pr.error ? '!' : String(mang() ? (pr.nm || []).length : pr.cost || 0), pr.error ? 'rec' : sel ? 'white' : 'g5', 'small'); } });
}

// ======================================================================= SCRIPT (53): SPL's editor
const SCRIPT = 6;
/** the script, RUN, and the line that failed @param {number} x @param {number} y @param {number} w @param {number} h */
function script(x, y, w, h) {
  const r = K.panel(x, y, w, h, 'SCRIPT  ·  SPL ' + window.S88Spl.VERSION, { icon: 'shText' });
  K.button('sp.run', r.x, r.y, 70, 18, { cmd: 'spl.run', label: 'RUN', primary: true });
  K.button('sp.example', r.x + 74, r.y, 110, 18, { cmd: 'spl.example', label: 'AN EXAMPLE' });
  // OPEN: the machine's own scripts by kind (the songs, the studies, the racks ...), and the one open named beside it
  K.menuButton('sp.open', r.x + 188, r.y, 90, 18, { cmd: 'spl.openMenu', label: 'OPEN', icon: 'open', menuW: 220, items: () => window.S88App.splOpenItems() });
  if (U.spl.name) G.text(r.x + 284, r.y + 13, G.fit(U.spl.name.toUpperCase(), Math.max(0, r.w - 284), 'small'), 'g5', 'small');
  const ey = r.y + 24, eh = r.h - 24 - (U.spl.err ? 30 : 0) - 14;
  K.textArea('sp.src', r.x, ey, r.w, eh, { get: () => U.spl.src, set: (/** @type {string} */ v) => C.exec('spl.text', { value: v }), upper: false, max: 20000, font: 'ui', cmd: 'spl.text', tip: C.tipOf('spl.text', {}), allowEmpty: true,
    onKey: (/** @type {KeyboardEvent} */ e, /** @type {KitEdit} */ ed) => { if (e.key !== 'Tab' || e.shiftKey) return false; // Tab: the word before the caret completed
      const v = ed.value, ls = v.lastIndexOf('\n', ed.caret - 1) + 1, before = v.slice(ls, ed.caret), c = window.S88App.consoleComplete(before, true);
      if (c.text !== before) { ed.value = v.slice(0, ls) + c.text + v.slice(ed.caret); ed.caret = ed.anchor = ls + c.text.length; }
      if (c.list.length) Host.say(c.list.slice(0, 12).join('  ') + (c.list.length > 12 ? '  ...' : ''));
      return true; } });
  // as it is typed: where the script fails to parse, else the command on the caret's line (its arguments and tip)
  const ed = K.edit && K.edit.id === 'sp.src' ? K.edit : null, src = ed ? ed.value : U.spl.src, hy = ey + eh + 7;
  const pr = /** @type {any} */ (window.S88Spl.parse(src));
  if (!pr.ok) G.text(r.x, hy, G.fit('× LINE ' + pr.line + ': ' + pr.error, r.w, 'small'), 'rec', 'small');
  else if (ed) { const at = src.lastIndexOf('\n', ed.caret - 1) + 1, nl = src.indexOf('\n', ed.caret), h = window.S88App.consoleHint(src.slice(at, nl < 0 ? src.length : nl));
    if (h.sig) G.text(r.x, hy, G.fit(h.sig + (h.tip ? '   ' + h.tip : ''), r.w, 'small'), 'g5', 'small'); }
  if (U.spl.err) G.wrap('LINE ' + U.spl.line + ': ' + U.spl.err, r.w, 'small').slice(0, 2).forEach((s, i) => G.text(r.x, ey + eh + 14 + 8 + i * 11, s, 'rec', 'small'));
}
/** what the last run said @param {number} x @param {number} y @param {number} w @param {number} h */
function scriptSide(x, y, w, h) {
  const r = K.panel(x, y, w, h, 'OUTPUT', { icon: 'mMEMORY' });
  const lines = U.spl.out.length ? U.spl.out : [U.spl.err ? 'IT STOPPED: SEE THE LINE.' : 'RUN SHOWS WHAT SAY SAYS HERE.'];
  const rows = Math.floor((r.h - 16) / 11), shown = lines.slice(-rows);
  shown.forEach((s, i) => G.text(r.x, r.y + 6 + i * 11, G.fit(s, r.w, 'small'), U.spl.out.length ? 'ink' : 'g5', 'small'));
  if (U.spl.ran) G.text(r.x, r.y + r.h - 6, G.fit('RAN ' + U.spl.ran + ' COMMANDS', r.w, 'small'), 'g5', 'small');
}
/** the commands to insert, by name @param {number} x @param {number} y @param {number} w @param {number} h */
function scriptList(x, y, w, h) {
  const q = K.panel(x, y, w, h, 'COMMANDS', { icon: 'plus' }), ids = C.all().map(c => c.id).filter(id => C.when('spl.insert', { id })).sort();
  const rows = Math.max(1, Math.floor(q.h / 18));
  K.list('sp.cmds', q.x, q.y, q.w, rows * 18, { n: ids.length, rowH: 18, sel: -1, cmd: 'spl.insert',
    tip: i => 'Insert a line that runs ' + ids[i],
    click: i => C.exec('spl.insert', { id: ids[i] }),
    draw: (i, rx, ry, rw, rh, hv) => { G.text(rx + 4, ry + rh / 2, G.fit(ids[i], rw - 8, 'small'), hv ? 'white' : 'ink', 'small'); } });
}

/** a tool still to come: what it will make
 * @param {{ name: string, about: string }} t @param {number} x @param {number} y @param {number} w @param {number} h */
function soon(t, x, y, w, h) {
  const r = K.panel(x, y, w, 120, t.name, { icon: 'pencil' });
  G.wrap(t.about + '. IT RUNS IN THE SAME MICROCODE AS MUSIC EFFECT DESIGN, AND COMES NEXT.', r.w - 8, 'ui').forEach((s, i) => G.text(r.x + 4, r.y + 12 + i * 16, s, 'ink', 'ui'));
}

// your blocks first in ADD A NODE (a sound design's), then SAVE AS A BLOCK (roadmap 4)
/** @returns {MenuItem[]} */
function blockItems() {
  if (KIT() !== window.S88Micro) return [];
  const bs = A.designBlocks(), at = () => ({ x: pan.x + 120 + Math.floor(Math.random() * 12) * 8, y: pan.y + 40 + Math.floor(Math.random() * 16) * 8 });
  return /** @type {MenuItem[]} */ (bs.map(b => ({ cmd: 'design.block.add', args: Object.assign({ name: b.name }, at()), label: b.name, hint: 'YOURS' })))
    .concat([{ cmd: 'design.block.save' }, { sep: true }]);
}
// ======================================================================= the patch
/** @param {MicroProg | null} p @param {number} x @param {number} y @param {number} w @param {number} h */
function patch(p, x, y, w, h) {
  const r = K.panel(x, y, w, h, p ? p.name + (p.error ? '  ·  DOES NOT COMPILE' : '  ·  ' + (p.cost || 0) + ' CYCLES') : 'NO DESIGN', { icon: 'link', col: p && p.error ? 'rec' : 'g3' });
  const g = p && p.graph;
  if (!g) { G.wrap(p && p.ported ? 'THE MACHINE\'S OWN ' + p.ported + ', WRITTEN BY HAND IN ITS MICROCODE AND HELD BIT FOR BIT TO ITS C++. IT HAS NO PATCH TO EDIT: ITS PROGRAM IS BELOW. USE PUTS IT ON THE TRACK.'
    : 'NEW, ON THE LEFT, MAKES A DESIGN: THE TRACK IN AND OUT, THEN NODES BETWEEN.', r.w - 20, 'ui').forEach((s, i, l) => { G.text(r.x + 10, r.y + 20 + i * 16, s, 'g5', 'ui'); if (p && p.ported && i === l.length - 1) listing(r, r.y + 36 + l.length * 16); }); return; }
  // the add-a-node menu, by group
  const types = A.designNodeTypes();
  K.menuButton('dz.add', r.x, r.y, 110, 18, { cmd: 'design.addMenu', label: 'ADD A NODE', icon: 'plus', menuW: 200, items: () => blockItems().concat(types.map(t => ({ cmd: 'design.add', args: { type: t, x: pan.x + 120 + Math.floor(Math.random() * 12) * 8, y: pan.y + 40 + Math.floor(Math.random() * 16) * 8 }, label: t, hint: KIT().NODES[t].group, tip: KIT().NODES[t].about }))) });
  K.button('dz.rm', r.x + 114, r.y, 22, 18, { cmd: 'design.removeNode', args: { id: U.design.sel }, label: '' });
  // the same patch two ways (roadmap 6, THE RACKS): the board, every node and cable; the rack, its modules' faceplates
  const sound = KIT() === MC, asRack = sound && U.design.view === 1, vw = sound ? 196 : 0;
  if (sound) {
    K.button('dz.view0', r.x + r.w - 192, r.y, 50, 18, { cmd: 'design.view', args: { value: 0 }, label: 'BOARD', icon: null, on: !asRack, col: 'select' });
    K.button('dz.view1', r.x + r.w - 140, r.y, 44, 18, { cmd: 'design.view', args: { value: 1 }, label: 'RACK', icon: null, on: asRack, col: 'select' });
    K.button('dz.script', r.x + r.w - 90, r.y, 90, 18, { cmd: 'design.script', label: 'AS A SCRIPT', icon: null });
  }
  if (U.design.wire) K.label('dz.wiring', r.x + 142, r.y + 9, r.w - 146 - vw, G.fit(asRack ? 'NOW AN INPUT JACK' : 'NOW AN INPUT: CLICK ONE (OR THE PATCH TO LET GO)', r.w - 146 - vw, 'small'), 'amber', 'small');
  if (asRack) { rack(g, r.x, r.y + 22, r.w, r.h - 22); return; }
  // the board, and when the patch is bigger than it, a bar under it and beside it to pan
  const ext = g.nodes.reduce((e, n) => [Math.max(e[0], (n.x || 0) + NW + 16), Math.max(e[1], (n.y || 0) + nodeH(n) + 16)], [0, 0]);
  const SB = K.SB(), wantX = ext[0] > r.w, wantY = ext[1] > r.h - 22 - (wantX ? SB : 0);
  const px = r.x, py = r.y + 22, pw = r.w - (wantY ? SB : 0), ph = r.h - 22 - (wantX ? SB : 0);
  if (pan.prog !== U.design.prog) Object.assign(pan, { prog: U.design.prog, x: 0, y: 0 });
  pan.x = clamp(pan.x, 0, Math.max(0, ext[0] - pw)); pan.y = clamp(pan.y, 0, Math.max(0, ext[1] - ph));
  if (wantX) K.scrollbar('dz.sbx', px, py + ph, pw, SB, { axis: 'x', pos: pan.x, view: pw, total: ext[0], notch: 16, set: v => { pan.x = v; }, area: { x: px, y: py, w: pw, h: ph }, tip: 'Pan the patch' });
  if (wantY) K.scrollbar('dz.sby', px + pw, py, SB, ph, { axis: 'y', pos: pan.y, view: ph, total: ext[1], notch: 16, set: v => { pan.y = v; }, area: { x: px, y: py, w: pw, h: ph }, tip: 'Pan the patch' });
  G.fill(px, py, pw, ph, 'g2');
  for (let gx = px + 8; gx < px + pw; gx += 16) for (let gy = py + 8; gy < py + ph; gy += 16) G.fill(gx, gy, 1, 1, 'g4'); // (the board's holes)
  K.region(px, py, pw, ph, { id: 'dz.board', under: true, cmd: 'design.select', tip: 'The patch: drag a node by its title, click an output then an input for a cable', click: () => { U.design.wire = null; C.exec('design.select', { id: '' }); } });
  G.clip(px, py, pw, ph);
  const ox = px + 4 - pan.x, oy = py + 4 - pan.y, byId = new Map(g.nodes.map(n => [n.id, n]));
  // the cables, under the boxes
  for (const wr of g.wires) {
    const a = byId.get(wr.from), b = byId.get(wr.to); if (!a || !b) continue;
    const oi = typeof wr.out === 'number' ? wr.out : KIT().NODES[a.type].outs.findIndex(q => q[0] === wr.out), ii = typeof wr.in === 'number' ? wr.in : KIT().NODES[b.type].ins.findIndex(q => q[0] === wr.in);
    if (oi < 0 || ii < 0) continue;
    const s = sock(a, oi, true, ox, oy), e = sock(b, ii, false, ox, oy), kind = KIT().NODES[a.type].outs[oi][1];
    cable(s.x, s.y, e.x, e.y, kind === 'a' ? AUDIO : CTRL);
  }
  // the boxes
  for (const n of g.nodes) node(n, ox, oy, px, py, pw, ph);
  G.unclip();
}
// ======================================================================= the rack (roadmap 6): the patch as modules
// The graph read as A.rackOf reads it: a faceplate a module, its name, its knobs (a node's settings, as the module names
// them) and its jacks (inputs plain, outputs on a dark plate), the cables between modules drooping in front, each its
// own colour. A view only: a knob turned is design.param, a cable plugged design.wire, pulled design.unwire.
const RK = { cell: 44, top: 14, knob: 30, jack: 24, pad: 4, gap: 6 }, RH = RK.top + 2 * RK.knob + 2 * RK.jack + 2 * RK.pad + 2;
const rpan = { prog: -1, y: 0 };
/** a knob's place along its turn, 0 to 1 (a wide range by ratio) @param {{ value: number, min: number, max: number }} k */
const turnOf = k => { const log = k.min > 0 && k.max / k.min >= 100, v = clamp(k.value, k.min, k.max); return log ? Math.log(v / k.min) / Math.log(k.max / k.min) : k.max > k.min ? (v - k.min) / (k.max - k.min) : 0; };
/** @param {{ min: number, max: number }} k @param {number} t */
const turnTo = (k, t) => { const log = k.min > 0 && k.max / k.min >= 100; t = clamp(t, 0, 1); return log ? k.min * Math.pow(k.max / k.min, t) : k.min + (k.max - k.min) * t; };
const showNum = (/** @type {number} */ v) => Math.abs(v) >= 1000 ? (v / 1000).toFixed(1) + 'K' : String(+(+v).toPrecision(3));
/** @param {MicroGraph} g @param {number} x @param {number} y @param {number} w @param {number} h */
function rack(g, x, y, w, h) {
  const R = A.rackOf(g), SB = K.SB();
  // the modules along the rails, a row after a row
  // (each in the first row with room for it, so a narrow module fills the end of a row a wide one left)
  /** @type {{ m: RackModuleT, x: number, y: number, w: number, cols: number }[]} */ const at = [];
  const lay = (/** @type {number} */ pw) => { at.length = 0; /** @type {number[]} */ const rows = []; for (const m of R.modules) {
    const cols = Math.max(1, Math.ceil(m.knobs.length / 2), Math.ceil(m.jacks.length / 2)), mw = cols * RK.cell + 2 * RK.pad;
    let k = rows.findIndex(used => used + mw <= pw); if (k < 0) { k = rows.length; rows.push(0); }
    at.push({ m, x: rows[k], y: k * (RH + RK.gap), w: mw, cols }); rows[k] += mw + RK.gap; } return rows.length * (RH + RK.gap) - RK.gap; };
  let total = lay(w - 8); const wantY = total > h - 8; if (wantY) total = lay(w - 8 - SB);
  const pw = w - (wantY ? SB : 0);
  if (rpan.prog !== U.design.prog) Object.assign(rpan, { prog: U.design.prog, y: 0 });
  rpan.y = clamp(rpan.y, 0, Math.max(0, total + 8 - h));
  if (wantY) K.scrollbar('rk.sby', x + pw, y, SB, h, { axis: 'y', pos: rpan.y, view: h, total: total + 8, notch: 16, set: v => { rpan.y = v; }, area: { x, y, w: pw, h }, tip: 'Scroll the rack' });
  G.fill(x, y, pw, h, 'black');
  K.region(x, y, pw, h, { id: 'rk.rack', under: true, cmd: 'design.select', tip: 'The rack: click an output jack, then an input, for a cable. Drag a knob to turn', click: () => { U.design.wire = null; C.exec('design.select', { id: '' }); } });
  G.clip(x, y, pw, h);
  const ox = x + 4, oy = y + 4 - rpan.y, shown = (/** @type {number} */ rx, /** @type {number} */ ry, /** @type {number} */ rw, /** @type {number} */ rh) => ry >= y && ry + rh <= y + h && rx >= x && rx + rw <= x + pw;
  /** @type {Map<string, { x: number, y: number }>} */ const hole = new Map();
  const colOf = new Map(R.cables.flatMap((c, i) => [[c.from.node + '>' + c.from.port, G.tc(i % 8)], [c.to.node + '<' + c.to.port, G.tc(i % 8)]]));
  for (const { m, x: mx0, y: my0, w: mw, cols } of at) {
    const mx = ox + mx0, my = oy + my0, sel = m.nodes.includes(U.design.sel);
    if (my > y + h || my + RH < y) { for (const j of m.jacks) hole.set(j.node + (j.dir === 'out' ? '>' : '<') + j.port, { x: mx + mw / 2, y: my < y ? y - 20 : y + h + 20 }); continue; }
    // the rails, the plate, its screws, its name
    G.fill(mx - 3, my + 4, mw + 6, 3, 'g4'); G.fill(mx - 3, my + RH - 7, mw + 6, 3, 'g4');
    G.bevel(mx, my, mw, RH, true, 'face'); G.frame(mx - 1, my - 1, mw + 2, RH + 2, sel ? 'amber' : 'ink');
    G.fill(mx, my, mw, RK.top, sel ? 'amber' : 'g5'); G.ctext(mx, my + RK.top / 2, mw, G.fit(m.name, mw - 4, 'small'), sel ? 'black' : 'white', 'small');
    for (const [sx, sy] of [[mx + 2, my + RH - 5], [mx + mw - 5, my + RH - 5]]) { G.fill(sx, sy, 3, 3, 'g3'); G.fill(sx + 1, sy + 1, 1, 1, 'g13'); }
    if (shown(mx, my, mw, RK.top)) K.region(mx, my, mw, RK.top, { id: 'rk.m.' + m.name, cursor: 'hand', cmd: 'design.select', tip: 'The ' + m.name + ' module: ' + m.nodes.length + (m.nodes.length > 1 ? ' nodes' : ' node') + ' on the board. Click for its first node\'s settings', click: () => C.exec('design.select', { id: m.nodes[0] }) });
    // its knobs: a setting each, turned by a drag up or down, or the wheel
    m.knobs.slice(0, cols * 2).forEach((k, i) => {
      const kx = mx + RK.pad + (i % cols) * RK.cell, ky = my + RK.top + 2 + Math.floor(i / cols) * RK.knob, ccx = kx + RK.cell / 2, ccy = ky + 10, t = turnOf(k), a = (-135 + 270 * t) * Math.PI / 180;
      G.disc(ccx, ccy, 9, 'black'); G.disc(ccx, ccy, 8, 'g4'); G.disc(ccx, ccy, 5, 'g6'); G.line(ccx + Math.sin(a) * 2, ccy - Math.cos(a) * 2, ccx + Math.sin(a) * 8, ccy - Math.cos(a) * 8, 'white', 2);
      G.ctext(kx, ky + 24, RK.cell, G.fit(k.name, RK.cell - 2, 'small'), 'ink', 'small');
      const set = (/** @type {number} */ v) => { C.exec('design.param', { id: k.node, name: k.param, value: clamp(v, k.min, k.max) }); };
      if (shown(kx + 4, ky, RK.cell - 8, 20)) K.region(kx + 4, ky, RK.cell - 8, 20, { id: 'rk.k.' + k.node + '.' + k.param, kind: 'slider', cursor: 'ns', cmd: 'design.param', args: { id: k.node, name: k.param },
        tip: k.name + ' of ' + m.name + ': ' + showNum(k.value) + ' (' + showNum(k.min) + ' to ' + showNum(k.max) + '). Drag up or down',
        get: () => k.value, set, min: k.min, max: k.max, def: k.def, fmt: showNum,
        down: () => { if (K.drag) /** @type {any} */ (K.drag).turn0 = t; }, move: (qx, qy) => { const d = /** @type {any} */ (K.drag); if (d && d.moved && d.turn0 != null) set(turnTo(k, d.turn0 + (d.y0 - qy) / 120)); },
        dbl: () => set(k.def), wheel: d => set(turnTo(k, t + d / 50)) });
    });
    // its jacks: inputs first, then outputs on their dark plate
    const js = m.jacks.filter(j => j.dir === 'in').concat(m.jacks.filter(j => j.dir === 'out')).slice(0, cols * 2);
    js.forEach((j, i) => {
      const jx = mx + RK.pad + (i % cols) * RK.cell, jy = my + RK.top + 2 * RK.knob + 4 + Math.floor(i / cols) * RK.jack, hx = jx + RK.cell / 2, hy = jy + 15, out = j.dir === 'out';
      const key = j.node + (out ? '>' : '<') + j.port, col = colOf.get(key), lit = out && !!U.design.wire && U.design.wire.from === j.node && U.design.wire.out === j.port;
      if (out) G.fill(jx + 1, jy, RK.cell - 2, RK.jack - 1, 'g3');
      G.ctext(jx, jy + 5, RK.cell, G.fit(j.name, RK.cell - 4, 'small'), out ? 'white' : 'ink', 'small');
      G.disc(hx, hy, 6, lit ? 'white' : 'g13'); G.disc(hx, hy, 4.5, 'g5'); G.disc(hx, hy, 3.5, 'black'); if (col) G.disc(hx, hy, 2.5, col);
      hole.set(key, { x: hx, y: hy });
      if (!shown(jx + 2, jy, RK.cell - 4, RK.jack - 1)) return;
      if (out) K.region(jx + 2, jy, RK.cell - 4, RK.jack - 1, { id: 'rk.o.' + j.node + '.' + j.port, cursor: 'finger', cmd: 'design.wire', tip: m.name + ' ' + j.name + ', an output: click it, then an input jack, to plug a cable',
        click: () => { U.design.wire = lit ? null : { from: j.node, out: j.port }; } });
      else K.region(jx + 2, jy, RK.cell - 4, RK.jack - 1, { id: 'rk.i.' + j.node + '.' + j.port, cursor: 'finger', cmds: ['design.wire', 'design.unwire'],
        tip: m.name + ' ' + j.name + ', an input' + (U.design.wire ? ': click to plug the cable in' : col ? ': click to pull its cable' : ''),
        click: () => { const wr = U.design.wire; if (wr) C.exec('design.wire', { from: wr.from, out: wr.out, to: j.node, in: j.port }); else if (col) C.exec('design.unwire', { to: j.node, in: j.port }); } });
    });
  }
  // the cables, in front: each droops by its length, in its own colour, a plug at each end
  R.cables.forEach((c, i) => {
    const a = hole.get(c.from.node + '>' + c.from.port), b = hole.get(c.to.node + '<' + c.to.port); if (!a || !b) return;
    const d = Math.hypot(b.x - a.x, b.y - a.y), sag = Math.min(64, 10 + d * 0.12), pts = [];
    for (let q = 0; q <= 20; ++q) { const t = q / 20, u = 1 - t; pts.push([u * a.x + t * b.x, u * u * u * a.y + 3 * u * u * t * (a.y + sag) + 3 * u * t * t * (b.y + sag) + t * t * t * b.y]); }
    G.poly(pts, 'black', 4); G.poly(pts, G.tc(i % 8), 2);
  });
  G.unclip();
}
/** a hand-written program's whole listing, in columns across the board
 * @param {{ x: number, y: number, w: number, h: number }} r @param {number} y0 */
function listing(r, y0) {
  const body = A.designListing(M.song), CW = 200, rows = Math.max(1, Math.floor((r.y + r.h - y0 - 4) / 10)), cols = Math.max(1, Math.floor((r.w - 20) / CW));
  body.slice(0, rows * cols).forEach((s, i) => G.text(r.x + 10 + Math.floor(i / rows) * CW, y0 + (i % rows) * 10, G.fit(s, CW - 8, 'small'), 'ink', 'small'));
  if (body.length > rows * cols) G.text(r.x + 10, r.y + r.h - 8, '… ' + (body.length - rows * cols) + ' MORE', 'g5', 'small');
}
/** a cable that sags a little between two sockets
 * @param {number} x0 @param {number} y0 @param {number} x1 @param {number} y1 @param {Colour} c */
function cable(x0, y0, x1, y1, c) {
  const sag = 12 + Math.abs(x1 - x0) * 0.08, hx = Math.min(30, Math.max(4, (x1 - x0) / 2)), pts = []; // (handles no longer than half the way: a short cable does not loop)
  for (let i = 0; i <= 16; ++i) { const t = i / 16, u = 1 - t; pts.push([u * u * u * x0 + 3 * u * u * t * (x0 + hx) + 3 * u * t * t * (x1 - hx) + t * t * t * x1, u * u * u * y0 + 3 * u * u * t * (y0 + sag) + 3 * u * t * t * (y1 + sag) + t * t * t * y1]); }
  G.poly(pts, 'black', 3); G.poly(pts, c, 1);
}
/** @param {MicroNode} n @param {number} ox @param {number} oy @param {number} px @param {number} py @param {number} pw @param {number} ph */
function node(n, ox, oy, px, py, pw, ph) {
  const T = KIT().NODES[n.type], x = ox + (n.x || 0), y = oy + (n.y || 0), h = nodeH(n), on = U.design.sel === n.id;
  if (x > px + pw || y > py + ph || x + NW < px || y + h < py) return;
  /** a control only where the board shows it whole @param {number} rx @param {number} ry @param {number} rw @param {number} rh */
  const shown = (rx, ry, rw, rh) => rx >= px && ry >= py && rx + rw <= px + pw && ry + rh <= py + ph;
  const io = n.type === 'IN' || n.type === 'OUT';
  G.fill(x + 2, y + 2, NW, h, 'black');
  G.bevel(x, y, NW, h, true, on ? 'g13' : 'face'); G.frame(x - 1, y - 1, NW + 2, h + 2, on ? 'amber' : 'ink');
  G.fill(x, y, NW, TH, io ? 'g3' : T.group === 'CONTROL' ? CTRL : 'g5');
  G.text(x + 4, y + TH / 2, G.fit(title(n), NW - 8, 'small'), 'white', 'small');
  // its title: select, and drag to move
  if (shown(x, y, NW, TH)) K.region(x, y, NW, TH, { id: 'dz.n.' + n.id, float: true, cursor: 'hand', cursorDrag: 'grabbing', cmd: 'design.move', tip: 'Click to choose this ' + n.type + ', drag to move it',
    down: (mx, my) => { C.exec('design.select', { id: n.id }); if (K.drag) /** @type {any} */ (K.drag).at = [mx - x, my - y]; },
    up: (mx, my, d) => { if (!d || !d.moved) return; const at = /** @type {any} */ (d).at || [0, 0]; C.exec('design.move', { id: n.id, x: clamp(Math.round((mx - at[0] - ox) / 8) * 8, 0, 1600), y: clamp(Math.round((my - at[1] - oy) / 8) * 8, 0, 1200) }); } });
  // the sockets: inputs down the left, outputs down the right
  T.ins.forEach((q, i) => {
    const s = sock(n, i, false, ox, oy), wired = /** @type {MicroGraph} */ ((A.designProg(M.song) || {}).graph).wires.some(w => w.to === n.id && (w.in === i || w.in === q[0]));
    G.fill(s.x - 3, s.y - 3, 6, 6, 'black'); G.fill(s.x - 2, s.y - 2, 4, 4, q[1] === 'a' ? AUDIO : CTRL);
    G.text(s.x + 6, s.y, q[0].toUpperCase(), 'ink', 'small');
    if (shown(s.x - 4, s.y - 5, 30, 10)) K.region(s.x - 4, s.y - 5, 30, 10, { id: 'dz.i.' + n.id + '.' + i, float: true, cursor: 'finger', cmds: ['design.wire', 'design.unwire'], tip: q[0].toUpperCase() + ' (' + (q[1] === 'a' ? 'a signal' : 'a control') + ')' + (wired ? ': click to pull its cable' : U.design.wire ? ': click to plug the cable in' : ''),
      click: () => { const w = U.design.wire; if (w) C.exec('design.wire', { from: w.from, out: w.out, to: n.id, in: i }); else if (wired) C.exec('design.unwire', { to: n.id, in: i }); } });
  });
  T.outs.forEach((q, i) => {
    const s = sock(n, i, true, ox, oy), lit = U.design.wire && U.design.wire.from === n.id && U.design.wire.out === i;
    G.fill(s.x - 3, s.y - 3, 6, 6, lit ? 'white' : 'black'); G.fill(s.x - 2, s.y - 2, 4, 4, q[1] === 'a' ? AUDIO : CTRL);
    G.rtext(s.x - 6, s.y, q[0].toUpperCase(), 'ink', 'small');
    if (shown(s.x - 26, s.y - 5, 30, 10)) K.region(s.x - 26, s.y - 5, 30, 10, { id: 'dz.o.' + n.id + '.' + i, float: true, cursor: 'finger', cmd: 'design.wire', tip: 'Click ' + q[0].toUpperCase() + ', then an input, to plug a cable', click: () => { U.design.wire = lit ? null : { from: n.id, out: i }; } });
  });
}

/** a node's title: a native block's insert, a ROM wipe's name, a setting's or a knob's number
 * @param {MicroNode} n */
function title(n) {
  const p = n.p || {};
  if (n.type === 'NATIVE') return nativeName(n);
  if (n.type === 'BLOCK') return n.block && n.block.name ? n.block.name : 'BLOCK';
  if (n.type === 'EXPR') return String(/** @type {any} */ (n).f || 'EXPR').toUpperCase();
  if (n.type === 'WIPE') return 'WIPE ' + A.designWipeName(Math.round(+(p.wipe || 0)));
  if (n.type === 'SETTING') { const d = A.designProg(M.song), k = Math.round(+(p.k || 0)); return (d && d.knobs && d.knobs[k]) || 'SETTING ' + (k + 1); }
  return n.type + (n.type === 'KNOB' ? ' ' + ((p.knob || 0) + 1) : '');
}
/** a native block's insert, by name ("FILTER HIGH" with its mode) @param {MicroNode} n */
function nativeName(n) {
  const p = n.p || {}, nm = (MC.NATIVES[Math.round(+(p.fx || 0))] || ['NATIVE'])[0], m = Math.round(+(p.mode || 0)), t = M.INSERT_TYPES.find(x => x.name === nm);
  return nm + (m && t && t.modes && t.modes[m] ? ' ' + t.modes[m] : '');
}

// ======================================================================= the node, the knobs, the price, the listing
/** @param {MicroProg | null} p @param {number} x @param {number} y @param {number} w @param {number} h */
function side(p, x, y, w, h) {
  const g = p && p.graph, n = g ? g.nodes.find(q => q.id === U.design.sel) : null;
  const TOPH = n && n.type === 'BLOCK' ? 172 : n && KIT().NODES[n.type].params.length > 5 ? 160 : 150; // (a native block's six settings; a block's DELETE)
  const top = K.panel(x, y, w, TOPH, n ? n.type : 'THE NODE', { icon: 'hand' });
  if (!n) G.wrap('CLICK A NODE\'S TITLE: ITS SETTINGS SHOW HERE.', top.w, 'small').forEach((s, i) => G.text(top.x, top.y + 8 + i * 11, s, 'g5', 'small'));
  else {
    const T = KIT().NODES[n.type], lines = G.wrap(voc() && n.type === 'IN' ? 'THE CYCLE\'S PHASE, 0 TO 1 ACROSS ITS 256 POINTS, ON L AND R' : voc() && n.type === 'OUT' ? 'L IS THE WAVE (R IS NOT HEARD)' : n.type === 'NATIVE' ? 'THE MACHINE\'S ' + nativeName(n) + ', IN ITS C++: P1..P4 ITS SETTINGS' : T.about, top.w, 'small').slice(0, T.params.length > 5 ? 1 : 3);
    lines.forEach((s, i) => G.text(top.x, top.y + 6 + i * 10, s, 'g5', 'small'));
    T.params.slice(0, 6).forEach((q, i) => {
      const yy = top.y + 10 + lines.length * 10 + i * 19, log = q[2] > 0 && q[3] / q[2] >= 100, fx = n.type === 'NATIVE' && q[0] === 'fx';
      // (a native block's effect shows its name: room for the longest, SPONSOR DUCK)
      const vw = fx ? Math.ceil(Math.max(...MC.NATIVES.map((/** @type {[string, number]} */ e) => G.tw(e[0], 'ui')))) + 2 : 52;
      K.slider('dz.q' + i, top.x, yy, top.w, 16, C.bind('design.param', { id: n.id, name: q[0] }, { label: q[0].toUpperCase(), lw: 54, vw, min: q[2], max: q[3], def: q[1],
        step: Number.isInteger(q[1]) && q[3] - q[2] <= 16 || (n.type === 'NATIVE' && q[0] === 'fx') ? 1 : undefined,
        fmt: (/** @type {number} */ v) => n.type === 'NATIVE' && q[0] === 'fx' ? (MC.NATIVES[Math.round(v)] || ['?'])[0] : Math.abs(v) >= 1000 ? (v / 1000).toFixed(1) + 'K' : String(+(+v).toPrecision(3)), curve: log ? 'log' : undefined }));
    });
    // a formula: its text, and WRITE THE FORMULA (roadmap 5)
    if (n.type === 'EXPR') {
      const fy = top.y + 10 + lines.length * 10, f = String(/** @type {any} */ (n).f || '');
      G.wrap(f.toUpperCase(), top.w, 'small').slice(0, 3).forEach((s, i) => G.text(top.x, fy + i * 10, s, 'ink', 'small'));
      K.button('dz.formula', top.x, fy + 34, 160, 16, { cmd: 'design.formula', args: { id: n.id }, label: 'WRITE THE FORMULA', icon: 'shText' });
    }
    // a block of yours: delete it from your blocks (this design keeps its copy)
    if (n.type === 'BLOCK' && n.block && A.designBlocks().some(b => b.name === n.block.name))
      K.button('dz.blockDel', top.x, top.y + 10 + lines.length * 10 + 4 * 19, 140, 16, { cmd: 'design.block.remove', args: { name: n.block.name }, label: 'DELETE THE BLOCK', icon: 'trash' });
  }
  // the four knobs, as the USER insert shows them; a picture design's eight settings, as VID's source page; a wipe's picture
  const ky = y + TOPH + 10;
  if (pic()) { side2(p, x, ky, w, y + h - ky); return; }
  if (mang()) { side3(p, x, ky, w, y + h - ky); return; }
  if (voc()) { side4(p, x, ky, w, y + h - ky); return; }
  const kp = K.panel(x, ky, w, 2 * 20 + 24, 'THE INSERT\'S KNOBS', { icon: 'pMix' });
  const knobs = (p && p.knobs) || ['P1', 'P2', 'P3', 'P4'];
  for (let k = 0; k < 4; ++k) K.button('dz.k' + k, kp.x + (k % 2) * (kp.w / 2), kp.y + Math.floor(k / 2) * 20, kp.w / 2 - 2, 18, { cmd: 'design.knob', args: { k }, label: (k + 1) + ' ' + (knobs[k] || 'P' + (k + 1)), icon: null });
  // the price and the program
  const ly = ky + 74, lp = K.panel(x, ly, w, h - (ly - y), 'MICROCODE', { icon: 'mMEMORY' });
  if (!p) return;
  const cost = p.cost || 0, load = M.dspLoad ? M.dspLoad(M.song).load : 0;
  K.label('dz.cost', lp.x, lp.y + 6, lp.w, p.error ? 'DOES NOT COMPILE' : cost + ' CYCLES A SAMPLE  ·  ' + (p.code || []).length + ' STEPS', p.error ? 'rec' : 'ink', 'small');
  K.meter(lp.x, lp.y + 14, lp.w, 4, Math.min(1, cost / MC.CAPACITY), { bg: 'g8', pad: 0 });
  K.label('dz.load', lp.x, lp.y + 26, lp.w, 'THE SONG\'S DSP-88: ' + Math.round(100 * load / (M.DSP_CAPACITY || 1536)) + '%', 'g5', 'small');
  const body = p.error ? G.wrap(p.error, lp.w, 'small') : A.designListing(M.song);
  const room = Math.max(0, Math.floor((lp.h - 40) / 10));
  body.slice(0, room).forEach((s, i) => G.text(lp.x, lp.y + 40 + i * 10, G.fit(s, lp.w, 'small'), p.error ? 'rec' : 'ink', 'small'));
  if (body.length > room) G.text(lp.x, lp.y + 40 + room * 10, '… ' + (body.length - room) + ' MORE', 'g5', 'small');
}

// ======================================================================= a picture design (43.20): its look, its settings, its price
const PV = { w: 80, h: 50 };
/** @type {{ key: string, cv: { canvas: HTMLCanvasElement, put: (b: Uint8Array) => void } | null, at: number }} */
const pv = { key: '', cv: null, at: -1 };
// a colour round a wheel for an index (the preview's: VID draws it in the palette the design names)
const hue = (/** @type {number} */ i) => { const h = (i & 255) / 256 * 6, f = h - Math.floor(h), q = 1 - f, k = Math.floor(h) % 6;
  return /** @type {[number, number, number]} */ ([[1, f, 0], [q, 1, 0], [0, 1, f], [0, q, 1], [f, 0, 1], [1, 0, q]][k].map(v => Math.round(40 + v * 215))); };
/** what it draws, at a quarter of the chip's size (each preview pixel the chip's at four times its place), by the core's
 * interpreter: a source in a wheel of colours, an effect over a test card, a wipe as its ramp in greys
 * @param {MicroProg} p @param {number} x @param {number} y @param {number} w @param {number} h */
function preview(p, x, y, w, h) {
  const PX = window.S88Pix;
  if (!pv.cv) pv.cv = G.rgbaCanvas(PV.w, PV.h);
  if (!pv.cv || !p.px || !p.px.length || p.error) { G.fill(x, y, w, h, 'black'); return; }
  const moves = p.px.some(q => PX.OPS[q[0]][0] === 'IN' && [2, 3].includes(q[4] || 0)), t = moves ? Math.floor(Date.now() / 100) : 0;
  const key = JSON.stringify(p.px) + p.kind + t;
  if (key !== pv.key) {
    pv.key = key;
    const b = new Uint8Array(PV.w * PV.h * 4), card = (/** @type {number} */ sx, /** @type {number} */ sy) => ((sx >> 5) + (sy >> 5)) & 1 ? (sx * 255 / 320) | 0 : 128 + ((sy * 127 / 200) | 0);
    const ctx = { t: t * 3, k: [0, 0, 0, 0, 0, 0, 0, 0], w: 320, h: 200, src: card, wipe: (/** @type {number} */ id, /** @type {number} */ sx, /** @type {number} */ sy) => ramp(id, sx, sy) };
    for (let j = 0; j < PV.h; ++j) for (let i = 0; i < PV.w; ++i) {
      const v = PX.run(p, ctx, i * 4, j * 4), o = (j * PV.w + i) * 4;
      if (p.kind === 'WIPE') { const g = Math.max(0, Math.min(255, v)); b[o] = b[o + 1] = b[o + 2] = g; } else { const c = hue(v); b[o] = c[0]; b[o + 1] = c[1]; b[o + 2] = c[2]; }
      b[o + 3] = 255;
    }
    pv.cv.put(b);
  }
  G.image(pv.cv.canvas, x, y, w, h);
}
// a ROM wipe's ramp for the preview: the chip's icon of it (64 x 40), read at the pixel
/** @type {Map<number, Uint8Array | null>} */ const ramps = new Map();
function ramp(/** @type {number} */ id, /** @type {number} */ sx, /** @type {number} */ sy) {
  if (!ramps.has(id)) { const X = window.S88Vse; ramps.set(id, X && X.ready() ? X.wipeIcon(id, 80, 50) : null); }
  const r = ramps.get(id); return r ? r[Math.min(49, (sy / 4) | 0) * 80 + Math.min(79, (sx / 4) | 0)] : 0;
}
/** @param {MicroProg | null} p @param {number} x @param {number} y @param {number} w @param {number} h */
function side2(p, x, y, w, h) {
  const wipe = A.designTool() === 'WIPE', ph = Math.round((w - 8) * 5 / 8) + 30;
  const pp = K.panel(x, y, w, ph, wipe ? 'THE WIPE' : p && p.kind === 'FX' ? 'AN EFFECT, OVER A TEST CARD' : 'A SOURCE', { icon: 'pMix' });
  if (p) preview(p, pp.x, pp.y, pp.w, pp.h - 4); else G.fill(pp.x, pp.y, pp.w, pp.h - 4, 'black');
  let yy = y + ph + 10;
  if (!wipe) { // the eight settings a channel playing it reads, named as VID's source page names them
    const kp = K.panel(x, yy, w, 4 * 20 + 24, 'ITS SETTINGS ON VID', { icon: 'pMix' });
    const knobs = (p && p.knobs) || [];
    for (let k = 0; k < 8; ++k) K.button('dz.k' + k, kp.x + (k % 2) * (kp.w / 2), kp.y + Math.floor(k / 2) * 20, kp.w / 2 - 2, 18, { cmd: 'design.knob', args: { k }, label: (k + 1) + ' ' + (knobs[k] || 'K' + (k + 1)), icon: null });
    yy += 4 * 20 + 34;
  }
  const lp = K.panel(x, yy, w, y + h - yy, 'MICROCODE', { icon: 'mMEMORY' });
  if (!p) return;
  const cost = p.cost || 0;
  K.label('dz.cost', lp.x, lp.y + 6, lp.w, p.error ? 'DOES NOT COMPILE' : cost + ' CYCLES A PIXEL  ·  ' + (p.px || []).length + ' STEPS', p.error ? 'rec' : 'ink', 'small');
  K.meter(lp.x, lp.y + 14, lp.w, 4, Math.min(1, cost / 8), { bg: 'g8', pad: 0 });
  K.label('dz.load', lp.x, lp.y + 26, lp.w, wipe ? 'DRAWN ONCE, THEN A CYCLE A PIXEL' : 'THE VSE-88 HAS 8 CYCLES A PIXEL A FRAME', 'g5', 'small');
  const body = p.error ? G.wrap(p.error, lp.w, 'small') : A.designListing(M.song);
  const room = Math.max(0, Math.floor((lp.h - 40) / 10));
  body.slice(0, room).forEach((s, i) => G.text(lp.x, lp.y + 40 + i * 10, G.fit(s, lp.w, 'small'), p.error ? 'rec' : 'ink', 'small'));
  if (body.length > room) G.text(lp.x, lp.y + 40 + room * 10, '… ' + (body.length - room) + ' MORE', 'g5', 'small');
}

// ======================================================================= a mangle (section 49, MANGLER DESIGN): a bar through it
/** the bar it is shown on: the first sixteen steps of the pattern in front (a changer), or none (a maker); the song's key
 * and scale, the key's own chord (major or minor as the scale's third). In grey what goes in, in amber what comes out.
 * @param {MicroProg} p @param {number} x @param {number} y @param {number} w @param {number} h */
function bar(p, x, y, w, h) {
  G.fill(x, y, w, h, 'black');
  const NT = window.S88Note, s = M.song, tr = s.tracks[U.track] || s.tracks[0], pat = tr && tr.patterns ? tr.patterns[0] : null;
  const sc = (M.SCALES && M.SCALES[s.scale]) || [0, 2, 4, 5, 7, 9, 11], key = (s.key | 0) % 12, chord = { root: key, tones: sc.includes(3) ? [0, 3, 7] : [0, 4, 7] };
  const k = [0, 1, 2, 3].map(j => (p.defaults || [64, 64, 64, 64])[j] | 0), gen = p.kind === 'GEN';
  const ins = gen || !pat ? [] : pat.notes.filter(n => n.s < 16).slice().sort((a, b) => a.s - b.s || a.n - b.n);
  /** @type {{ s: number, n: number, l: number, v: number }[]} */ const outs = [];
  if (!p.error && p.nm && p.nm.length) {
    if (gen) for (let st = 0; st < 16; ++st) { const o = NT.run(p, [-1, 0, st * 12, 12, st, 16, 0, 16, key, 0].concat(k), NT.hash32(st, 0x47454E), key, sc, chord); if (o[0] >= 0 && o[0] <= 127 && o[1] >= 1) outs.push({ s: st + o[2] / 12, n: o[0], l: Math.max(1, o[3]) / 12, v: Math.min(127, o[1]) }); }
    else ins.forEach((n, i) => { const o = NT.run(p, [n.n, n.v || 100, Math.round(n.s * 12), Math.round((n.l || 1) * 12), i, ins.length, 0, 16, key, n.a ? 1 : 0].concat(k), NT.hash32(Math.round(n.s * 12) * 131 + n.n, i), key, sc, chord);
      if (o[0] >= 0 && o[0] <= 127 && o[1] >= 1) outs.push({ s: Math.max(0, n.s + o[2] / 12), n: o[0], l: Math.max(1, o[3]) / 12, v: Math.min(127, o[1]) }); });
  }
  const all = ins.concat(outs); if (!all.length) { G.text(x + 6, y + h / 2, gen ? 'NO NOTES MADE' : 'NO NOTES IN THE PATTERN\'S FIRST BAR', 'g5', 'small'); return; }
  let lo = Math.min(...all.map(n => n.n)), hi = Math.max(...all.map(n => n.n)); if (hi - lo < 12) { lo -= 6; hi = lo + 12; }
  const sx = w / 16, ry = (h - 4) / (hi - lo + 1);
  for (let b = 0; b <= 16; b += 4) G.fill(x + b * sx, y, 1, h, 'g3');
  const put = (/** @type {{ s: number, n: number, l?: number }} */ n, /** @type {string} */ col) => G.fill(x + n.s * sx, y + 2 + (hi - n.n) * ry, Math.max(2, (n.l || 1) * sx - 1), Math.max(2, ry - 1), col);
  ins.forEach(n => put(n, 'g5')); outs.forEach(n => put(n, 'amber'));
}
// a mangle's block of formulas, its lines wrapped to the panel (kept until the patch changes)
/** @type {WeakMap<object, { w: number, name: string, lines: string[] }>} */
const written = new WeakMap();
/** @param {MicroProg} p @param {number} w */
function asWritten(p, w) {
  const g = /** @type {MicroGraph} */ (p.graph), had = written.get(g); if (had && had.w === w && had.name === p.name) return had.lines;
  const lines = window.S88Mangle.text(g, p.name, '', p.defaults).flatMap(l => G.wrap(l.trim(), w - 16, 'small').map((t, i) => (l.startsWith(' ') ? (i ? '    ' : '  ') : '') + t));
  written.set(g, { w, name: p.name, lines }); return lines;
}
/** @param {MicroProg | null} p @param {number} x @param {number} y @param {number} w @param {number} h */
function side3(p, x, y, w, h) {
  const ph = 110, pp = K.panel(x, y, w, ph, p && p.kind === 'GEN' ? 'A BAR IT MAKES' : 'A BAR THROUGH IT', { icon: 'pMangle' });
  if (p) bar(p, pp.x, pp.y, pp.w, pp.h - 4); else G.fill(pp.x, pp.y, pp.w, pp.h - 4, 'black');
  let yy = y + ph + 10;
  const kp = K.panel(x, yy, w, 2 * 20 + 24, 'ITS SETTINGS ON THE PATTERN', { icon: 'pMangle' });
  const knobs = (p && p.knobs) || ['K1', 'K2', 'K3', 'K4'];
  for (let k = 0; k < 4; ++k) K.button('dz.k' + k, kp.x + (k % 2) * (kp.w / 2), kp.y + Math.floor(k / 2) * 20, kp.w / 2 - 2, 18, { cmd: 'design.knob', args: { k }, label: (k + 1) + ' ' + (knobs[k] || 'K' + (k + 1)), icon: null });
  yy += 2 * 20 + 34;
  // the patch as it is written in SPL (spec 55: a `mangle` block of formulas, S88Mangle.text), to read beside the board
  const script = p && p.graph ? asWritten(p, w - 16) : [];
  if (script.length) {
    const sh = Math.min(Math.floor((y + h - yy) / 2), 22 + script.length * 10), sp = K.panel(x, yy, w, sh, 'AS WRITTEN IN SPL', { icon: 'shText' }), room = Math.max(0, Math.floor((sp.h - 6) / 10)), cut = script.length > room;
    script.slice(0, cut ? room - 1 : room).forEach((t, i) => G.text(sp.x, sp.y + 6 + i * 10, G.fit(t, sp.w, 'small'), 'ink', 'small'));
    if (cut) G.text(sp.x, sp.y + 6 + (room - 1) * 10, '… ' + (script.length - room + 1) + ' MORE', 'g5', 'small');
    yy += sh + 10;
  }
  const lp = K.panel(x, yy, w, y + h - yy, 'MICROCODE', { icon: 'mMEMORY' });
  if (!p) return;
  const n = (p.nm || []).length;
  K.label('dz.cost', lp.x, lp.y + 6, lp.w, p.error ? 'DOES NOT COMPILE' : n + ' STEPS OF 32  ·  ' + (p.kind === 'GEN' ? 'ONCE A STEP' : 'ONCE A NOTE'), p.error ? 'rec' : 'ink', 'small');
  K.meter(lp.x, lp.y + 14, lp.w, 4, Math.min(1, n / 32), { bg: 'g8', pad: 0 });
  K.label('dz.load', lp.x, lp.y + 26, lp.w, p.kind === 'GEN' ? 'A NOTE MADE A STEP, OR NONE' : 'A NOTE IN, A NOTE OUT, OR NONE', 'g5', 'small');
  const body = p.error ? G.wrap(p.error, lp.w, 'small') : A.designListing(M.song);
  const room = Math.max(0, Math.floor((lp.h - 40) / 10));
  body.slice(0, room).forEach((s, i) => G.text(lp.x, lp.y + 40 + i * 10, G.fit(s, lp.w, 'small'), p.error ? 'rec' : 'ink', 'small'));
  if (body.length > room) G.text(lp.x, lp.y + 40 + room * 10, '… ' + (body.length - room) + ' MORE', 'g5', 'small');
}
// ======================================================================= a voice (section 49, VOICE DESIGN): its wave
const wv = { key: '', fr: /** @type {Float32Array[]} */ ([]) }; // (the frames, printed again when the design changes)
/** its frames as they print, drawn over each other (the first in grey, those between darker, the last in amber)
 * @param {MicroProg} p @param {number} x @param {number} y @param {number} w @param {number} h */
function wave(p, x, y, w, h) {
  G.fill(x, y, w, h, 'black');
  const key = JSON.stringify(p.wave || null) + JSON.stringify(p.defaults || []) + (p.error || '');
  if (key !== wv.key) { wv.key = key; wv.fr = A.designVoiceFrames(p); }
  const fr = wv.fr, mid = y + h / 2, amp = h / 2 - 3;
  G.fill(x, mid, w, 1, 'g3');
  if (!fr.length) { G.text(x + 6, mid - 8, p.error ? 'DOES NOT COMPILE' : 'NO WAVE', 'g5', 'small'); return; }
  fr.forEach((f, k) => {
    const col = fr.length === 1 || k === fr.length - 1 ? 'amber' : k === 0 ? 'g6' : 'g4';
    if (fr.length > 1 && k > 0 && k < fr.length - 1 && k % 3) return; // (every third between: enough to see it move)
    for (let i = 0; i < w - 1; ++i) {
      const a = f[Math.floor(i / w * 256)], b = f[Math.floor((i + 1) / w * 256)], ya = mid - a * amp, yb = mid - b * amp;
      G.fill(x + i, Math.min(ya, yb), 1, Math.max(1, Math.abs(yb - ya)), col);
    }
  });
}
/** @param {MicroProg | null} p @param {number} x @param {number} y @param {number} w @param {number} h */
function side4(p, x, y, w, h) {
  const ph = 100, pp = K.panel(x, y, w, ph, p && p.graph && MC.readsShape(p.graph) ? 'ITS WAVE, ALONG SHAPE' : 'ITS WAVE', { icon: 'pSound' });
  if (p) wave(p, pp.x, pp.y, pp.w, pp.h - 4); else G.fill(pp.x, pp.y, pp.w, pp.h - 4, 'black');
  let yy = y + ph + 10;
  const kp = K.panel(x, yy, w, 5 * 20 + 24, 'ITS KNOBS, AS IT PRINTS', { icon: 'pSound' });
  const knobs = (p && p.knobs) || ['SHAPE', 'K2', 'K3', 'K4'];
  for (let k = 0; k < 4; ++k) K.button('dz.k' + k, kp.x + (k % 2) * (kp.w / 2), kp.y + Math.floor(k / 2) * 20, kp.w / 2 - 2, 18, { cmd: 'design.knob', args: { k }, label: (k + 1) + ' ' + (knobs[k] || 'K' + (k + 1)), icon: null });
  for (let k = 1; k < 4; ++k) K.slider('dz.s' + k, kp.x, kp.y + 40 + (k - 1) * 20, kp.w, 16, C.bind('design.setting', { k }, { label: knobs[k] || 'K' + (k + 1), lw: 54, vw: 30, min: 0, max: 100, step: 1 }));
  yy += 5 * 20 + 34;
  const lp = K.panel(x, yy, w, y + h - yy, 'MICROCODE', { icon: 'mMEMORY' });
  if (!p) return;
  const n = p.wave ? p.wave.code.length : 0;
  K.label('dz.cost', lp.x, lp.y + 6, lp.w, p.error ? 'DOES NOT COMPILE' : n + ' STEPS  ·  ' + (p.graph && MC.readsShape(p.graph) ? '16 FRAMES' : 'ONE FRAME'), p.error ? 'rec' : 'ink', 'small');
  K.label('dz.load', lp.x, lp.y + 20, lp.w, 'RUN AS IT PRINTS: THE DSP-88 IS NOT TAXED', 'g5', 'small');
  const body = p.error ? G.wrap(p.error, lp.w, 'small') : A.designListing(M.song);
  const room = Math.max(0, Math.floor((lp.h - 34) / 10));
  body.slice(0, room).forEach((s, i) => G.text(lp.x, lp.y + 34 + i * 10, G.fit(s, lp.w, 'small'), p.error ? 'rec' : 'ink', 'small'));
  if (body.length > room) G.text(lp.x, lp.y + 34 + room * 10, '… ' + (body.length - room) + ' MORE', 'g5', 'small');
}
})();
