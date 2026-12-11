// STELLATE 88 core: DESIGN (docs/STELLATE88.md section 49), the design tools, and every command that edits them: no
// drawing. A design is a patch of nodes (S88Micro.NODES) compiled to a program in the DSP-88's microcode (S88Micro);
// the song keeps both in song.micro (the program as the engine reads it, its graph, its price, what is wrong). MUSIC
// EFFECT DESIGN's programs play on a track as a USER insert. GENRE DESIGN, which makes no microcode, is design-genre.js.
// HI-RES draws it in hires/pages/v-design.js; any other surface works the same commands by name.
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, A = window.S88App, U = window.S88State.U, C = window.S88C, O = window.S88Ops, MC = window.S88Micro;
const clamp = Host.clamp;
const rnd = (/** @type {() => number} */ r, /** @type {number} */ n) => Math.floor(r() * n);

// the tools (the roadmap's six), and what each will make; MUSIC EFFECT and GENRE (design-genre.js) are made so far
const TOOLS = [
  { name: 'GENRE DESIGN', icon: 'pBand', ready: true, about: 'A GENRE OF YOUR OWN FOR COMPOSE: DRUMS, THEMES, CHANGES, TEMPO, SOUNDS' },
  { name: 'VIDEO EFFECT DESIGN', icon: 'pMix', ready: false, about: 'A VSE-88 EFFECT OF YOUR OWN, FROM PIXEL PRIMITIVES' },
  { name: 'MUSIC EFFECT DESIGN', icon: 'link', ready: true, about: 'AN INSERT OF YOUR OWN: FILTERS, DELAYS AND SHAPERS, PATCHED' },
  { name: 'MANGLER DESIGN', icon: 'pMangle', ready: false, about: 'A MANGLE OF YOUR OWN FOR A PATTERN' },
  { name: 'WIPE DESIGN', icon: 'pMix', ready: false, about: 'A WIPE OF YOUR OWN FOR THE VSE-88' },
  { name: 'VOICE DESIGN', icon: 'pSound', ready: false, about: 'A VOICE OF YOUR OWN: AN OSCILLATOR IN MICROCODE' },
];
A.DESIGN_TOOLS = TOOLS;

// ---- the song's designs
/** @type {(s: Song) => MicroProg[]} */
const progs = s => /** @type {MicroProg[]} */ (/** @type {any} */ (s).micro || []);
/** @type {(s: Song) => MicroProg | null} */
A.designProg = s => progs(s)[U.design.prog] || null;
/** @type {(s: Song, i: number) => MicroGraph | null} */
const graphOf = (s, i) => { const p = progs(s)[i]; return p && p.graph ? p.graph : null; };
const IO = () => ({ nodes: [{ id: 'in', type: 'IN', x: 30, y: 150 }, { id: 'out', type: 'OUT', x: 560, y: 150 }],
  wires: [{ from: 'in', out: 'L', to: 'out', in: 'L' }, { from: 'in', out: 'R', to: 'out', in: 'R' }] });
// a design compiled: the program the engine reads, with its graph, price and error kept beside it
/** @type {(g: MicroGraph, name: string, about?: string) => MicroProg} */
A.designEntry = (g, name, about) => {
  const r = MC.compile(g, name), knobs = (g.knobs || ['P1', 'P2', 'P3', 'P4']).slice(0, 4);
  const base = r.prog || { mc: MC.VERSION, name, lines: [], init: [], code: [] };
  /** @type {MicroProg} */
  const e = Object.assign({}, base, { name: String(name).toUpperCase().slice(0, 24), knobs, tool: 'MUSIC EFFECT', graph: g, cost: r.cost });
  if (about) e.about = about;
  if (g.defaults) e.defaults = g.defaults.slice(0, 4); // (where a USER insert playing it sets its knobs: the machine's effect's own settings)
  if (!r.ok) { e.error = r.error; e.code = []; e.lines = []; e.init = []; e.cost = 0; } // (refused: the insert passes the track dry, and says why)
  return e;
};
// a graph edited: fn changes a copy; the design written back, compiled again
/** @type {(c: CommandCtx, fn: (g: MicroGraph) => void) => Op[]} */
const editGraph = (c, fn) => {
  const i = U.design.prog, p = progs(c.s)[i], g = /** @type {MicroGraph} */ (JSON.parse(JSON.stringify(graphOf(c.s, i) || IO())));
  fn(g);
  return [O.set(['micro', i], A.designEntry(g, p ? p.name : 'EFFECT', p && p.about))];
};
const nodeOf = (/** @type {MicroGraph | null} */ g, /** @type {string} */ id) => g ? g.nodes.find(n => n.id === id) || null : null;
const newId = (/** @type {MicroGraph} */ g, /** @type {string} */ type) => { const base = type.toLowerCase().replace(/[^a-z]/g, '') || 'n'; let k = 1; while (g.nodes.some(n => n.id === base + k)) ++k; return base + k; };

// ---- the factory's designs: each a patch, to start from
/** @type {{ name: string, about: string, knobs: string[], nodes: [string, string, number, number, Record<string, number>?][], wires: [string, string | number, string, string | number][] }[]} */
const FACTORY = [
  { name: 'TAPE DELAY', about: 'AN ECHO THROUGH A DARKENING LOOP', knobs: ['TIME', 'FEEDBACK', 'TONE', 'DRIVE'],
    nodes: [['in', 'IN', 30, 150], ['out', 'OUT', 600, 150], ['time', 'KNOB', 30, 40, { knob: 0, lo: 0.05, hi: 1.2, curve: 1 }], ['fb', 'KNOB', 150, 40, { knob: 1, lo: 0, hi: 0.9 }],
      ['tone', 'KNOB', 270, 40, { knob: 2, lo: 800, hi: 12000, curve: 1 }], ['drv', 'KNOB', 390, 40, { knob: 3, lo: 1, hi: 4 }],
      ['dl', 'DELAY', 150, 260, { secs: 0.3, max: 1.3 }], ['dr', 'DELAY', 150, 360, { secs: 0.3, max: 1.3 }], ['lp', 'LOWPASS', 270, 260], ['rp', 'LOWPASS', 270, 360],
      ['sl', 'DRIVE', 390, 260], ['sr', 'DRIVE', 390, 360], ['gl', 'GAIN', 510, 260], ['gr', 'GAIN', 510, 360], ['al', 'ADD', 150, 170], ['ar', 'ADD', 270, 170]],
    wires: [['in', 'L', 'al', 'a'], ['in', 'R', 'ar', 'a'], ['gl', 0, 'al', 'b'], ['gr', 0, 'ar', 'b'], ['al', 0, 'dl', 'in'], ['ar', 0, 'dr', 'in'], ['time', 0, 'dl', 'secs'], ['time', 0, 'dr', 'secs'],
      ['dl', 0, 'lp', 'in'], ['dr', 0, 'rp', 'in'], ['tone', 0, 'lp', 'hz'], ['tone', 0, 'rp', 'hz'], ['lp', 0, 'sl', 'in'], ['rp', 0, 'sr', 'in'], ['drv', 0, 'sl', 'drive'], ['drv', 0, 'sr', 'drive'],
      ['sl', 0, 'gl', 'in'], ['sr', 0, 'gr', 'in'], ['fb', 0, 'gl', 'amt'], ['fb', 0, 'gr', 'amt'], ['sl', 0, 'out', 'L'], ['sr', 0, 'out', 'R']] },
  { name: 'AUTO-WAH', about: 'A LOW-PASS OPENED BY HOW LOUD THE TRACK IS', knobs: ['FROM', 'RANGE', 'SPEED', 'PEAK'],
    nodes: [['in', 'IN', 30, 150], ['out', 'OUT', 600, 150], ['env', 'FOLLOW', 130, 40, { ms: 30 }], ['ctl', 'CONTROL', 240, 40], ['from', 'KNOB', 30, 300, { knob: 0, lo: 200, hi: 2000, curve: 1 }],
      ['rng', 'KNOB', 130, 300, { knob: 1, lo: 0, hi: 12000 }], ['amt', 'Cx', 340, 60], ['hz', 'C+', 340, 160], ['l', 'LOWPASS', 470, 120, { q: 4 }], ['r', 'LOWPASS', 470, 220, { q: 4 }]],
    wires: [['in', 'L', 'env', 'in'], ['env', 0, 'ctl', 'in'], ['ctl', 0, 'amt', 'a'], ['rng', 0, 'amt', 'b'], ['amt', 0, 'hz', 'a'], ['from', 0, 'hz', 'b'],
      ['in', 'L', 'l', 'in'], ['in', 'R', 'r', 'in'], ['hz', 0, 'l', 'hz'], ['hz', 0, 'r', 'hz'], ['l', 0, 'out', 'L'], ['r', 0, 'out', 'R']] },
  { name: 'TREMOLO', about: 'THE LEVEL SWUNG BY A SINE', knobs: ['RATE', 'DEPTH', 'P3', 'P4'],
    nodes: [['in', 'IN', 30, 150], ['out', 'OUT', 600, 150], ['rate', 'KNOB', 30, 40, { knob: 0, lo: 0.5, hi: 12, curve: 1 }], ['dep', 'KNOB', 150, 40, { knob: 1, lo: 0, hi: 0.5 }],
      ['lfo', 'LFO', 270, 40], ['one', 'NUMBER', 270, 300, { v: 1 }], ['sum', 'ADD', 390, 60], ['ml', 'MULT', 480, 130], ['mr', 'MULT', 480, 210]],
    wires: [['rate', 0, 'lfo', 'hz'], ['dep', 0, 'lfo', 'depth'], ['lfo', 0, 'sum', 'a'], ['one', 0, 'sum', 'b'], ['in', 'L', 'ml', 'a'], ['sum', 0, 'ml', 'b'], ['in', 'R', 'mr', 'a'], ['sum', 0, 'mr', 'b'], ['ml', 0, 'out', 'L'], ['mr', 0, 'out', 'R']] },
  { name: 'RING MOD', about: 'THE TRACK TIMES A SINE, FOR BELLS AND ROBOTS', knobs: ['PITCH', 'DEPTH', 'P3', 'P4'],
    nodes: [['in', 'IN', 30, 150], ['out', 'OUT', 600, 150], ['hz', 'KNOB', 30, 40, { knob: 0, lo: 30, hi: 2000, curve: 1 }], ['lfo', 'LFO', 150, 40], ['ml', 'MULT', 300, 130], ['mr', 'MULT', 300, 210],
      ['dep', 'KNOB', 300, 300, { knob: 1, lo: 0, hi: 1 }], ['xl', 'MIX', 450, 130], ['xr', 'MIX', 450, 210]],
    wires: [['hz', 0, 'lfo', 'hz'], ['in', 'L', 'ml', 'a'], ['lfo', 0, 'ml', 'b'], ['in', 'R', 'mr', 'a'], ['lfo', 0, 'mr', 'b'], ['in', 'L', 'xl', 'a'], ['ml', 0, 'xl', 'b'], ['in', 'R', 'xr', 'a'], ['mr', 0, 'xr', 'b'],
      ['dep', 0, 'xl', 'x'], ['dep', 0, 'xr', 'x'], ['xl', 0, 'out', 'L'], ['xr', 0, 'out', 'R']] },
  { name: 'DIRT BOX', about: 'DRIVEN, THEN TAMED', knobs: ['DRIVE', 'TONE', 'LEVEL', 'P4'],
    nodes: [['in', 'IN', 30, 150], ['out', 'OUT', 600, 150], ['drv', 'KNOB', 30, 40, { knob: 0, lo: 1, hi: 30, curve: 1 }], ['tone', 'KNOB', 150, 40, { knob: 1, lo: 600, hi: 9000, curve: 1 }],
      ['lvl', 'KNOB', 270, 40, { knob: 2, lo: 0.1, hi: 1 }], ['dl', 'DRIVE', 150, 130], ['dr', 'DRIVE', 150, 210], ['fl', 'LOWPASS', 300, 130], ['fr', 'LOWPASS', 300, 210], ['gl', 'GAIN', 450, 130], ['gr', 'GAIN', 450, 210]],
    wires: [['in', 'L', 'dl', 'in'], ['in', 'R', 'dr', 'in'], ['drv', 0, 'dl', 'drive'], ['drv', 0, 'dr', 'drive'], ['dl', 0, 'fl', 'in'], ['dr', 0, 'fr', 'in'], ['tone', 0, 'fl', 'hz'], ['tone', 0, 'fr', 'hz'],
      ['fl', 0, 'gl', 'in'], ['fr', 0, 'gr', 'in'], ['lvl', 0, 'gl', 'amt'], ['lvl', 0, 'gr', 'amt'], ['gl', 0, 'out', 'L'], ['gr', 0, 'out', 'R']] },
];
A.DESIGN_FACTORY = FACTORY;
/** @type {(f: typeof FACTORY[number]) => MicroGraph} */
const factoryGraph = f => ({ knobs: f.knobs.slice(), nodes: f.nodes.map(([id, type, x, y, p]) => ({ id, type, x, y, p: Object.assign({}, p || {}) })), wires: f.wires.map(([from, out, to, inp]) => ({ from, out, to, in: inp })) });

// ---- the machine's own effects, to open: each ported to the microcode (S88Micro.PORTED, held bit for bit to its C++)
// opens as its program; the rest open as a native block (NATIVE: the insert itself, in its C++) with its four settings
// on the insert's four knobs, each knob over the setting's range and set where the insert starts
/** @type {{ name: string, about: string, ported: boolean }[]} */
const MACHINE = MC.NATIVES.map(([name]) => {
  const t = M.INSERT_TYPES.find(x => x.name === name), ported = !!(MC.PORTED && MC.PORTED[name]);
  const what = t && t.help ? t.help : 'THE MACHINE\'S ' + name;
  return { name, ported, about: ported ? what + '. IN MICROCODE, BIT FOR BIT ITS C++' : what + '. THE MACHINE\'S OWN, IN ITS C++: A NATIVE BLOCK UNTIL IT IS PORTED' };
});
A.DESIGN_MACHINE = MACHINE;
/** @type {(i: number) => MicroProg} */
const machineEntry = i => {
  const m = MACHINE[i];
  if (m.ported) { // (hand-written: its program as it is, no patch)
    const p = /** @type {MicroProg} */ (JSON.parse(JSON.stringify(MC.PORTED[m.name])));
    return Object.assign(p, { tool: 'MUSIC EFFECT', about: m.about, cost: MC.verify(p).cost, ported: m.name });
  }
  const t = M.INSERT_TYPES.find(x => x.name === m.name) || { params: [] }, ps = /** @type {any[]} */ (t.params || []).slice(0, 4);
  const lbl = (/** @type {any} */ q, /** @type {number} */ k) => q ? String(q.label).slice(0, 10) : 'P' + (k + 1);
  /** @type {MicroGraph} */
  const g = { knobs: [0, 1, 2, 3].map(k => lbl(ps[k], k)), defaults: [0, 1, 2, 3].map(k => { const q = ps[k]; return q ? Math.round(((q.def != null ? q.def : q.min) - q.min) / Math.max(1e-9, q.max - q.min) * 100) : 50; }),
    nodes: [{ id: 'in', type: 'IN', x: 30, y: 240 }, { id: 'out', type: 'OUT', x: 310, y: 150 }, { id: 'fx', type: 'NATIVE', x: 170, y: 110, p: { fx: i } }], wires: [] };
  ps.forEach((q, k) => { g.nodes.push({ id: 'k' + (k + 1), type: 'KNOB', x: 30, y: 16 + k * 52, p: { knob: k, lo: q.min, hi: q.max } }); g.wires.push({ from: 'k' + (k + 1), out: 'v', to: 'fx', in: 'p' + (k + 1) }); });
  g.wires.push({ from: 'in', out: 'L', to: 'fx', in: 'L' }, { from: 'in', out: 'R', to: 'fx', in: 'R' }, { from: 'fx', out: 'L', to: 'out', in: 'L' }, { from: 'fx', out: 'R', to: 'out', in: 'R' });
  return A.designEntry(g, m.name, m.about);
};

const okProg = (/** @type {CommandCtx} */ c) => !!progs(c.s)[U.design.prog];
// a design with a patch to edit (a ported program is hand-written microcode: its listing, no patch)
const okPatch = (/** @type {CommandCtx} */ c) => !!graphOf(c.s, U.design.prog);
const NO_PATCH = 'Hand-written microcode: its listing, no patch to edit';
const okNode = (/** @type {CommandCtx} */ c, /** @type {CommandArgs} */ a) => !!nodeOf(graphOf(c.s, U.design.prog), String(a.id));
const someNode = (/** @type {CommandCtx} */ c, /** @type {() => number} */ r, /** @type {(n: MicroNode) => boolean} */ f = () => true) => { const g = graphOf(c.s, U.design.prog); const ns = g ? g.nodes.filter(f) : []; return ns.length ? ns[rnd(r, ns.length)] : null; };
const nodeTypes = Object.keys(MC.NODES).filter(t => t !== 'IN' && t !== 'OUT');
A.DESIGN_NODE_TYPES = nodeTypes;

C.defs('design', [
  { id: 'design.tool', args: { value: 'int' }, label: 'DESIGN TOOL', noIcon: 'a choice', tip: (c, a) => a.value != null && TOOLS[a.value] ? D_(TOOLS[a.value]) : 'Which design tool',
    get: () => U.design.tool, opts: () => TOOLS.map(t => ({ label: t.name, tip: D_(t) })), gen: (c, r) => ({ value: rnd(r, TOOLS.length) }), run: (c, a) => { U.design.tool = clamp(a.value | 0, 0, TOOLS.length - 1); } },
  { id: 'design.prog', args: { value: 'int' }, label: 'THE DESIGN', noIcon: 'a choice', when: c => progs(c.s).length > 0, whyNot: () => 'No designs yet: NEW makes one', tip: 'The design you are working on',
    get: () => U.design.prog, opts: c => progs(c.s).map(p => ({ label: p.name, tip: p.about || (p.error ? 'It does not compile: ' + p.error : 'Costs ' + (p.cost || 0) + ' cycles a sample') })),
    gen: (c, r) => progs(c.s).length ? { value: rnd(r, progs(c.s).length) } : null, run: (c, a) => { U.design.prog = clamp(a.value | 0, 0, progs(c.s).length - 1); U.design.sel = ''; U.design.wire = null; } },
  { id: 'design.new', args: { factory: 'int?' }, label: 'NEW DESIGN', icon: 'plus', when: c => progs(c.s).length < 64, whyNot: () => '64 designs at most', tip: (c, a) => a.factory != null && FACTORY[a.factory] ? 'Start from ' + FACTORY[a.factory].name + ': ' + D_(FACTORY[a.factory]) : 'A new music effect: the track in, the track out',
    gen: (c, r) => r() < 0.5 ? {} : { factory: rnd(r, FACTORY.length) },
    run: (c, a) => {
      const f = a.factory != null ? FACTORY[clamp(a.factory | 0, 0, FACTORY.length - 1)] : null, list = progs(c.s);
      const used = new Set(list.map(p => p.name)); let name = f ? f.name : 'EFFECT 1', k = 1; while (used.has(name)) name = (f ? f.name + ' ' : 'EFFECT ') + (++k);
      const e = A.designEntry(f ? factoryGraph(f) : Object.assign(IO(), { knobs: ['P1', 'P2', 'P3', 'P4'] }), name, f ? f.about : undefined);
      U.design.tool = 2; U.design.prog = list.length; U.design.sel = ''; U.design.wire = null;
      return [O.set(['micro'], list.concat([e]))];
    } },
  // (the two menus on the page: a press opens the list, a pick runs design.new or design.open)
  { id: 'design.newMenu', args: { open: 'fn?' }, label: 'NEW', icon: 'plus', when: c => progs(c.s).length < 64, whyNot: () => '64 designs at most', tip: 'A new music effect: empty, or from one of the factory\'s patches', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'design.openMenu', args: { open: 'fn?' }, label: 'OPEN THE MACHINE\'S', icon: 'folder', when: c => progs(c.s).length < 64, whyNot: () => '64 designs at most', tip: 'One of the machine\'s own effects, opened as a design of yours', gen: () => ({}), run: (c, a) => { if (a.open) a.open(); } },
  { id: 'design.open', args: { value: 'int' }, label: 'OPEN THE MACHINE\'S', noIcon: 'a choice', when: c => progs(c.s).length < 64, whyNot: () => '64 designs at most',
    tip: (c, a) => a.value != null && MACHINE[a.value] ? 'Open the machine\'s own ' + MACHINE[a.value].name + ' as a design of yours: ' + D_(MACHINE[a.value]) : 'One of the machine\'s own effects, opened as a design of yours',
    opts: () => MACHINE.map(m => ({ label: m.name, tip: D_(m) })), gen: (c, r) => ({ value: rnd(r, MACHINE.length) }),
    run: (c, a) => {
      const i = clamp(a.value | 0, 0, MACHINE.length - 1), list = progs(c.s), e = machineEntry(i);
      const used = new Set(list.map(p => p.name)); let name = MACHINE[i].name, k = 1; while (used.has(name)) name = (MACHINE[i].name + ' ' + (++k)).slice(0, 24);
      e.name = name;
      U.design.tool = 2; U.design.prog = list.length; U.design.sel = ''; U.design.wire = null;
      return [O.set(['micro'], list.concat([e]))];
    } },
  { id: 'design.rename', args: {}, label: 'RENAME THE DESIGN', icon: 'rename', when: okProg, tip: 'Rename the design', prompt: { title: 'RENAME DESIGN', text: "The design's name:", value: c => (A.designProg(c.s) || { name: '' }).name, max: 24 },
    gen: () => ({ value: 'FX ' + Math.floor(Math.random() * 100) }), run: (c, a) => [O.set(['micro', U.design.prog, 'name'], String(a.value).toUpperCase().slice(0, 24))] },
  { id: 'design.remove', args: {}, label: 'DELETE THE DESIGN', icon: 'trash', when: okProg, tip: 'Delete the design (a USER insert playing it passes the track dry)', gen: () => ({}),
    run: c => {
      const i = U.design.prog, list = progs(c.s).filter((_, k) => k !== i);
      /** @type {Op[]} */
      const ops = [O.set(['micro'], list)];
      // every USER insert renumbered: the one it played gone (-1), the later ones one down
      const fix = (/** @type {Insert} */ x) => x && x.type === 'USER' && x.prog != null && x.prog >= i ? Object.assign({}, x, { prog: x.prog === i ? -1 : x.prog - 1 }) : x;
      c.s.tracks.forEach((t, k) => { const l = A.inserts(t); if (l.some(x => x !== fix(x))) ops.push(...A.insertOps(k, ll => ll.map(fix))); });
      U.design.prog = Math.max(0, i - 1); U.design.sel = '';
      return ops;
    } },
  { id: 'design.add', args: { type: 'str', x: 'int?', y: 'int?' }, label: 'ADD A NODE', icon: 'plus', when: (c, a) => okPatch(c) && !!MC.NODES[a.type] && a.type !== 'IN' && a.type !== 'OUT', whyNot: c => okProg(c) ? NO_PATCH : 'No design yet: NEW makes one', tip: (c, a) => MC.NODES[a.type] ? 'Add ' + (/^[AEIOU]/.test(a.type) ? 'an ' : 'a ') + a.type + ': ' + MC.NODES[a.type].about.toLowerCase().split(/: | \(|\. /)[0] : 'Add a node', // (its about to the first aside: one plain phrase)
    gen: (c, r) => ({ type: nodeTypes[rnd(r, nodeTypes.length)], x: 20 + rnd(r, 500), y: 20 + rnd(r, 300) }),
    run: (c, a) => editGraph(c, g => { const id = newId(g, a.type); g.nodes.push({ id, type: a.type, x: a.x != null ? a.x : 200 + (g.nodes.length % 5) * 20, y: a.y != null ? a.y : 60 + (g.nodes.length % 7) * 30, p: {} }); U.design.sel = id; }) },
  { id: 'design.select', args: { id: 'str' }, label: 'A NODE', icon: 'hand', when: (c, a) => !a.id || okNode(c, a), tip: 'Select the node: its settings show', gen: (c, r) => { const n = someNode(c, r); return n ? { id: n.id } : null; },
    run: (c, a) => { U.design.sel = String(a.id || ''); } },
  { id: 'design.move', args: { id: 'str', x: 'int', y: 'int' }, label: 'MOVE THE NODE', icon: 'hand', when: okNode, tip: 'Move the node', gen: (c, r) => { const n = someNode(c, r); return n ? { id: n.id, x: rnd(r, 560), y: rnd(r, 360) } : null; },
    run: (c, a) => editGraph(c, g => { const n = nodeOf(g, a.id); if (n) { n.x = clamp(a.x | 0, 0, 2000); n.y = clamp(a.y | 0, 0, 2000); } }) },
  { id: 'design.removeNode', args: { id: 'str' }, label: 'REMOVE THE NODE', icon: 'trash', when: (c, a) => okNode(c, a) && !/^(IN|OUT)$/.test((nodeOf(graphOf(c.s, U.design.prog), a.id) || { type: '' }).type), whyNot: () => 'IN and OUT stay', tip: 'Remove the node and its cables',
    gen: (c, r) => { const n = someNode(c, r, m => m.type !== 'IN' && m.type !== 'OUT'); return n ? { id: n.id } : null; },
    run: (c, a) => editGraph(c, g => { g.nodes = g.nodes.filter(n => n.id !== a.id); g.wires = g.wires.filter(w => w.from !== a.id && w.to !== a.id); if (U.design.sel === a.id) U.design.sel = ''; }) },
  { id: 'design.param', args: { id: 'str', name: 'str', value: 'num' }, label: 'A NODE\'S SETTING', noIcon: 'a number', when: (c, a) => okNode(c, a) && !!(MC.NODES[(nodeOf(graphOf(c.s, U.design.prog), a.id) || { type: '' }).type] || { params: [] }).params.find(q => q[0] === a.name),
    tip: (c, a) => 'The ' + a.name + ' of ' + a.id,
    get: (c, a) => { const n = nodeOf(graphOf(c.s, U.design.prog), a.id), q = n && MC.NODES[n.type].params.find(x => x[0] === a.name); return n && n.p && n.p[a.name] != null ? n.p[a.name] : q ? q[1] : 0; },
    gen: (c, r) => { const n = someNode(c, r, m => MC.NODES[m.type].params.length > 0); if (!n) return null; const qs = MC.NODES[n.type].params, q = qs[rnd(r, qs.length)]; return { id: n.id, name: q[0], value: q[2] + r() * (q[3] - q[2]) }; },
    run: (c, a) => editGraph(c, g => { const n = nodeOf(g, a.id), q = n && MC.NODES[n.type].params.find(x => x[0] === a.name); if (n && q) n.p = Object.assign({}, n.p, { [a.name]: clamp(+a.value, q[2], q[3]) }); }) },
  { id: 'design.wire', args: { from: 'str', out: 'int', to: 'str', in: 'int' }, label: 'A CABLE', icon: 'link', tip: 'Plug a cable from an output into an input (one in each input)',
    when: (c, a) => { const g = graphOf(c.s, U.design.prog), f = nodeOf(g, a.from), t = nodeOf(g, a.to); return !!f && !!t && a.from !== a.to && a.out >= 0 && a.out < MC.NODES[f.type].outs.length && a.in >= 0 && a.in < MC.NODES[t.type].ins.length; },
    gen: (c, r) => { const f = someNode(c, r, n => MC.NODES[n.type].outs.length > 0), t = someNode(c, r, n => MC.NODES[n.type].ins.length > 0); return f && t && f !== t ? { from: f.id, out: rnd(r, MC.NODES[f.type].outs.length), to: t.id, in: rnd(r, MC.NODES[t.type].ins.length) } : null; },
    run: (c, a) => editGraph(c, g => { const t = /** @type {MicroNode} */ (nodeOf(g, a.to)), inName = MC.NODES[t.type].ins[a.in][0], f = /** @type {MicroNode} */ (nodeOf(g, a.from)), outName = MC.NODES[f.type].outs[a.out][0];
      g.wires = g.wires.filter(w => !(w.to === a.to && (w.in === a.in || w.in === inName))); g.wires.push({ from: a.from, out: outName, to: a.to, in: inName }); U.design.wire = null; }) },
  { id: 'design.unwire', args: { to: 'str', in: 'int' }, label: 'PULL THE CABLE', icon: 'del', when: (c, a) => { const g = graphOf(c.s, U.design.prog), t = nodeOf(g, a.to); return !!t && !!g && g.wires.some(w => w.to === a.to && (w.in === a.in || w.in === (MC.NODES[t.type].ins[a.in] || [])[0])); },
    tip: 'Pull the cable out of this input', gen: (c, r) => { const g = graphOf(c.s, U.design.prog); if (!g || !g.wires.length) return null; const w = g.wires[rnd(r, g.wires.length)], t = nodeOf(g, w.to); return t ? { to: w.to, in: typeof w.in === 'number' ? w.in : MC.NODES[t.type].ins.findIndex(q => q[0] === w.in) } : null; },
    run: (c, a) => editGraph(c, g => { const t = nodeOf(g, a.to), nm = t ? (MC.NODES[t.type].ins[a.in] || [])[0] : ''; g.wires = g.wires.filter(w => !(w.to === a.to && (w.in === a.in || w.in === nm))); }) },
  { id: 'design.knob', args: { k: 'int' }, label: 'NAME A KNOB', icon: 'rename', when: (c, a) => okPatch(c) && a.k >= 0 && a.k < 4, whyNot: c => okProg(c) ? NO_PATCH : 'No design yet: NEW makes one', tip: (c, a) => 'Name knob ' + (a.k + 1) + ': what the USER insert calls it',
    prompt: { title: 'NAME THE KNOB', text: "The knob's name:", value: (c, a) => ((A.designProg(c.s) || {}).knobs || [])[a.k] || 'P' + (a.k + 1), max: 10 },
    gen: (c, r) => ({ k: rnd(r, 4), value: 'K' + rnd(r, 100) }),
    run: (c, a) => editGraph(c, g => { const k = (g.knobs || ['P1', 'P2', 'P3', 'P4']).slice(0, 4); while (k.length < 4) k.push('P' + (k.length + 1)); k[a.k] = String(a.value).toUpperCase().slice(0, 10) || 'P' + (a.k + 1); g.knobs = k; }) },
  { id: 'design.use', args: {}, label: 'PUT IT ON THE TRACK', icon: 'link', when: c => okProg(c) && !!c.tr && A.inserts(c.tr).length < 3, whyNot: c => !okProg(c) ? 'No design to put on' : 'The track has three inserts',
    tip: c => 'Play ' + ((A.designProg(c.s) || { name: 'it' }).name) + ' on ' + (c.tr ? c.tr.name : 'the track') + ' as a USER insert', gen: () => ({}),
    run: c => { const t = U.track, d = (A.designProg(c.s) || {}).defaults, x = Object.assign(M.insert({ type: 'USER' }), { on: 1, prog: U.design.prog }, d && d.length === 4 ? { p: d.slice() } : {});
      Host.say((A.designProg(c.s) || { name: '' }).name + ' on ' + c.tr.name + ', insert ' + (A.inserts(c.tr).length + 1)); U.mix.slot = A.inserts(c.tr).length; return A.insertOps(t, l => l.concat([x])); } },
  { id: 'design.edit', args: { value: 'int' }, label: 'DESIGN IT', icon: 'pencil', when: (c, a) => !!progs(c.s)[a.value], whyNot: () => 'No design chosen', tip: 'Open the design on DESIGN', gen: (c, r) => progs(c.s).length ? { value: rnd(r, progs(c.s).length) } : null,
    run: (c, a) => { U.design.tool = 2; U.design.prog = a.value | 0; U.design.sel = ''; Host.go('design'); } },
]);
function D_(/** @type {{ about: string }} */ t) { const s = t.about.toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); }

// the program's listing for the page (S88Micro.listing), and what each node of the graph is
A.designListing = s => { const p = A.designProg(s); return p ? MC.listing(p) : []; };
})();
