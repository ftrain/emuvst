// S88Micro: the DSP-88's microcode in the core (docs/STELLATE88.md section 49): its instructions (held to the engine's
// table by tests/s88micro.cpp), the verifier and price (as the engine's mc::verify), and the compiler from a graph of
// nodes (DESIGN's patch) to a program. No drawing, no engine: a graph in, a program (data) out.
'use strict';
(function () {
  // name, the kinds of d, a, b ('-' none, B block, K scalar, W a scalar it writes, Q biquad, L line), cycles a sample,
  // scalar (once a chunk), takes an immediate. In the engine's order (src/stellate88/Micro.cpp OPS).
  const OPS = /*OPS*/[
    ["NOP", "-", "-", "-", 0, 1, 0],
    ["KSET", "W", "-", "-", 1, 1, 1], ["KMOV", "W", "K", "-", 1, 1, 0], ["KADD", "W", "K", "K", 1, 1, 0], ["KSUB", "W", "K", "K", 1, 1, 0],
    ["KMUL", "W", "K", "K", 1, 1, 0], ["KDIV", "W", "K", "K", 1, 1, 0], ["KMIN", "W", "K", "K", 1, 1, 0], ["KMAX", "W", "K", "K", 1, 1, 0],
    ["KADDI", "W", "K", "-", 1, 1, 1], ["KMULI", "W", "K", "-", 1, 1, 1], ["KPOW", "W", "K", "K", 1, 1, 0], ["KSIN", "W", "K", "-", 1, 1, 0],
    ["KFLOOR", "W", "K", "-", 1, 1, 0], ["KIFNEG", "W", "K", "-", 1, 1, 0], ["KLEN", "W", "L", "-", 1, 1, 0], ["KLAST", "W", "B", "-", 1, 1, 0],
    ["QLP", "Q", "K", "-", 1, 1, 1], ["QHP", "Q", "K", "-", 1, 1, 1], ["QAP", "Q", "K", "-", 1, 1, 1],
    ["BSET", "B", "-", "-", 2, 0, 1], ["BK", "B", "K", "-", 2, 0, 0], ["BMOV", "B", "B", "-", 2, 0, 0], ["BADD", "B", "B", "B", 2, 0, 0],
    ["BSUB", "B", "B", "B", 2, 0, 0], ["BMUL", "B", "B", "B", 2, 0, 0], ["BADDK", "B", "B", "K", 2, 0, 0], ["BMULK", "B", "B", "K", 2, 0, 0],
    ["BADDI", "B", "B", "-", 2, 0, 1], ["BMULI", "B", "B", "-", 2, 0, 1], ["BMIN", "B", "B", "B", 2, 0, 0], ["BMAX", "B", "B", "B", 2, 0, 0],
    ["BCLIP", "B", "B", "-", 2, 0, 1], ["BABS", "B", "B", "-", 2, 0, 0], ["BTANH", "B", "B", "-", 8, 0, 0], ["BSAT", "B", "B", "-", 6, 0, 0],
    ["BSIN", "B", "B", "-", 12, 0, 0], ["BPHASE", "B", "W", "K", 4, 0, 0], ["BGLIDE", "B", "W", "K", 4, 0, 1], ["BNOISE", "B", "W", "-", 4, 0, 0],
    ["BLAG", "B", "B", "W", 4, 0, 1], ["BQ", "B", "B", "Q", 10, 0, 1], ["DTAP", "B", "B", "L", 10, 0, 0], ["DWRITE", "L", "B", "-", 2, 0, 0],
    ["NATIVE", "B", "B", "K", 0, 0, 1]
  ]/*END*/;
  // the native blocks a program may call (NATIVE): the machine's own inserts, each at its price, in the engine's order
  // (Model.cpp INSERT_NAMES and INS_COST, held to them by tests/s88micro.cpp). A name may end in ":m", the slot's mode.
  const NATIVES = /** @type {[string, number][]} */ (/*NATIVE*/[
    ["TRANCE GATE", 20], ["CHOPPER", 40], ["FILTER", 24], ["DRIVE", 24], ["CRUSHER", 32], ["AUTOPAN", 40], ["COMPRESSOR", 44], ["TRANSIENT", 40],
    ["FUZZ", 104], ["DOUBLER", 72], ["NOISE GATE", 32], ["HARMONIZER", 100], ["VOCODER", 300], ["SPRING", 200], ["ROTARY", 100], ["WAH", 40],
    ["TREMOLO", 40], ["EXCITER", 40], ["FORMANT", 60], ["DE-ESSER", 40], ["RING MOD", 40], ["DIMENSION", 40], ["TAPE", 60], ["RESONATOR", 100],
    ["LO-FI", 60], ["VINYL", 60], ["HALL", 196], ["PLATE", 196], ["ROOM", 248], ["GATED", 208], ["SHIMMER", 348], ["REVERSE", 312], ["ECHO", 56],
    ["PING-PONG", 68], ["TAPE ECHO", 128], ["ENSEMBLE", 192], ["FLANGER", 36], ["PHASER", 164], ["PING-PONG II", 120], ["MAIL ECHO", 80],
    ["WIDER", 32], ["SPONSOR DUCK", 12], ["LAUGH TRACK", 160], ["VHS", 60], ["AUTO-TALENT", 100], ["SHOEBOX", 204]
  ]/*NEND*/);
  const NNAT = 4;
  /** a native block's price in cycles a sample, or -1 for a name that is none (as the engine's mc::nativeCost) */
  const nativeCost = name => { const m = /^(.*?)(?::([0-9]))?$/.exec(String(name)); const r = m && NATIVES.find(x => x[0] === m[1]); return r ? r[1] : -1; };
  const VERSION = 1, CHUNK = 64, NBUF = 16, NK = 64, KIN = 8, NBQ = 16, NLINE = 4, LINE_SECS = 6.4, MAXCODE = 256, SCALAR_PER_CYCLE = 8, CAPACITY = 1536;
  const IDX = Object.fromEntries(OPS.map((o, i) => [o[0], i]));
  const INPUTS = ['P1', 'P2', 'P3', 'P4', 'SR', 'BPM', '1/SR', 'POS'];

  /** a program checked and priced, as the engine checks it: { ok, cost, error } */
  function verify(p, capacity = CAPACITY) {
    const fail = e => ({ ok: false, cost: 0, error: e });
    if (!p || typeof p !== 'object') return fail('NOT A PROGRAM');
    const v = p.mc == null ? VERSION : p.mc;
    if (!(v >= 1 && v <= VERSION)) return fail('MICROCODE VERSION ' + v + ' NOT KNOWN');
    const code = p.code || [], lines = p.lines || [];
    if (code.length > MAXCODE) return fail('TOO LONG');
    if (lines.length > NLINE) return fail('TOO MANY LINES');
    let secs = 0;
    for (const s of lines) { if (!(Number.isFinite(s) && s > 0)) return fail("A LINE'S LENGTH"); secs += s; }
    if (secs > LINE_SECS) return fail('TOO MUCH LINE MEMORY');
    for (const x of p.init || []) if (!Number.isFinite(x)) return fail('AN INITIAL VALUE');
    const natives = p.natives || [];
    if (natives.length > NNAT) return fail('TOO MANY NATIVE BLOCKS');
    for (const nm of natives) if (nativeCost(nm) < 0) return fail('NO SUCH NATIVE BLOCK: ' + nm);
    let block = 0, scalar = 0;
    for (let i = 0; i < code.length; ++i) {
      const c = code[i], at = 'STEP ' + (i + 1) + ': ';
      const op = typeof c[0] === 'string' ? IDX[c[0]] : c[0];
      if (op == null || !OPS[op]) return fail('NO SUCH INSTRUCTION');
      const o = /** @type {[string, string, string, string, number, number, number]} */ (OPS[op]);
      for (let q = 0; q < 3; ++q) {
        const x = c[q + 1] || 0, k = o[q + 1];
        const ok = Number.isInteger(x) && x >= 0 && (k === '-' ? x === 0 : k === 'B' ? x < NBUF : k === 'K' ? x < NK : k === 'W' ? x >= KIN && x < NK : k === 'Q' ? x < NBQ : k === 'L' ? x < lines.length : false);
        if (!ok) return fail(at + 'AN OPERAND OUT OF RANGE');
      }
      const imm = c[4] == null ? 0 : c[4];
      if (!Number.isFinite(imm)) return fail(at + 'A CONSTANT');
      if (/^Q(LP|HP|AP)$/.test(o[0]) && !(imm >= 0.1 && imm <= 40)) return fail(at + 'A Q OUT OF RANGE');
      if (o[0] === 'BQ' && imm !== 0 && imm !== 1) return fail(at + 'A CHANNEL IS 0 OR 1');
      if ((c[5] || 0) > 1) return fail(at + 'A FLAG');
      if (o[0] === 'NATIVE') {
        if ((c[1] || 0) + 1 >= NBUF || (c[2] || 0) + 1 >= NBUF || (c[3] || 0) + 3 >= NK) return fail(at + 'AN OPERAND OUT OF RANGE');
        if (!(Number.isInteger(imm) && imm >= 0 && imm < natives.length)) return fail(at + 'NO SUCH NATIVE BLOCK');
        if (c[5]) return fail(at + 'A FLAG');
        block += nativeCost(natives[imm]);
        continue;
      }
      if (o[5]) scalar += o[4]; else block += o[4];
    }
    const cost = block + Math.ceil(scalar / SCALAR_PER_CYCLE);
    if (cost > capacity) return { ok: false, cost, error: 'OVER BUDGET: ' + cost + ' CYCLES' };
    return { ok: true, cost, error: '' };
  }

  /** a program as a listing, one instruction a line, in the 1988 manner */
  function listing(p) {
    const reg = (k, x) => k === 'B' ? 'B' + x : k === 'K' || k === 'W' ? (x < KIN ? INPUTS[x] : 'K' + x) : k === 'Q' ? 'Q' + x : k === 'L' ? 'L' + x : '';
    return (p.code || []).map((c, i) => {
      const o = OPS[typeof c[0] === 'string' ? IDX[c[0]] : c[0]] || OPS[0];
      const args = [1, 2, 3].map(q => reg(o[q], c[q] || 0)).filter(Boolean);
      if (o[0] === 'NATIVE') args.push(String((p.natives || [])[c[4] || 0] || 'N' + (c[4] || 0)));
      else if (o[6]) args.push(String(+(c[4] || 0).toPrecision(6)));
      return String(i + 1).padStart(3, '0') + '  ' + (o[0] + (c[5] ? '.F' : '')).padEnd(8) + args.join(', ');
    });
  }

  // ---------------------------------------------------------------- the nodes a graph is made of
  // ins and outs: [name, 'a' (audio: a block) or 'c' (control: a value a chunk)]; params: [name, default, min, max]
  // (an input not wired takes the param of its name). A control wired to an audio input is held across the block.
  const NODES = /** @type {Record<string, MicroNodeType>} */ ({
    IN: { group: 'IO', ins: [], outs: [['L', 'a'], ['R', 'a']], params: [], about: 'THE TRACK, LEFT AND RIGHT' },
    OUT: { group: 'IO', ins: [['L', 'a'], ['R', 'a']], outs: [], params: [], about: 'WHAT COMES OUT, LEFT AND RIGHT' },
    KNOB: { group: 'CONTROL', ins: [], outs: [['v', 'c']], params: [['knob', 0, 0, 3], ['lo', 0, -100000, 100000], ['hi', 1, -100000, 100000], ['curve', 0, 0, 1]], about: 'AN INSERT KNOB, FROM LO TO HI (CURVE 1 IS EXPONENTIAL)' },
    NUMBER: { group: 'CONTROL', ins: [], outs: [['v', 'c']], params: [['v', 1, -100000, 100000]], about: 'A NUMBER' },
    BEATS: { group: 'CONTROL', ins: [], outs: [['secs', 'c']], params: [['beats', 1, 0.0625, 16]], about: 'A LENGTH IN BEATS, IN SECONDS AT THE SONG\'S TEMPO' },
    'C+': { group: 'CONTROL', ins: [['a', 'c'], ['b', 'c']], outs: [['v', 'c']], params: [['a', 0, -100000, 100000], ['b', 0, -100000, 100000]], about: 'A + B' },
    'Cx': { group: 'CONTROL', ins: [['a', 'c'], ['b', 'c']], outs: [['v', 'c']], params: [['a', 1, -100000, 100000], ['b', 1, -100000, 100000]], about: 'A x B' },
    GAIN: { group: 'LEVEL', ins: [['in', 'a'], ['amt', 'c']], outs: [['out', 'a']], params: [['amt', 1, -16, 16]], about: 'THE SIGNAL TIMES AMT' },
    ADD: { group: 'LEVEL', ins: [['a', 'a'], ['b', 'a']], outs: [['out', 'a']], params: [], about: 'TWO SIGNALS ADDED' },
    MULT: { group: 'LEVEL', ins: [['a', 'a'], ['b', 'a']], outs: [['out', 'a']], params: [], about: 'TWO SIGNALS MULTIPLIED (A RING MODULATOR)' },
    MIX: { group: 'LEVEL', ins: [['a', 'a'], ['b', 'a'], ['x', 'c']], outs: [['out', 'a']], params: [['x', 0.5, 0, 1]], about: 'A TO B BY X' },
    LOWPASS: { group: 'FILTER', ins: [['in', 'a'], ['hz', 'c']], outs: [['out', 'a']], params: [['hz', 2000, 10, 20000], ['q', 0.707, 0.1, 40]], about: 'A LOW-PASS FILTER' },
    HIGHPASS: { group: 'FILTER', ins: [['in', 'a'], ['hz', 'c']], outs: [['out', 'a']], params: [['hz', 200, 10, 20000], ['q', 0.707, 0.1, 40]], about: 'A HIGH-PASS FILTER' },
    ALLPASS: { group: 'FILTER', ins: [['in', 'a'], ['hz', 'c']], outs: [['out', 'a']], params: [['hz', 1000, 10, 20000], ['q', 0.707, 0.1, 40]], about: 'AN ALL-PASS: THE PHASE TURNED, THE LEVEL KEPT' },
    DELAY: { group: 'TIME', ins: [['in', 'a'], ['secs', 'c']], outs: [['out', 'a']], params: [['secs', 0.25, 0.0015, 6.4], ['max', 1, 0.01, 6.4]], about: 'A DELAY LINE (MAX: ITS MEMORY). A LOOP MUST GO THROUGH ONE' },
    LFO: { group: 'SOURCE', ins: [['hz', 'c'], ['depth', 'c']], outs: [['out', 'a']], params: [['hz', 1, 0, 2000], ['depth', 1, -16, 16]], about: 'A SINE, -DEPTH TO DEPTH' },
    NOISE: { group: 'SOURCE', ins: [], outs: [['out', 'a']], params: [], about: 'WHITE NOISE' },
    DRIVE: { group: 'SHAPE', ins: [['in', 'a'], ['drive', 'c']], outs: [['out', 'a']], params: [['drive', 2, 0, 100]], about: 'DRIVEN INTO A SOFT CLIP (TANH)' },
    SATURATE: { group: 'SHAPE', ins: [['in', 'a']], outs: [['out', 'a']], params: [], about: 'THE ECHO\'S GENTLE CUBIC' },
    CLIP: { group: 'SHAPE', ins: [['in', 'a']], outs: [['out', 'a']], params: [['level', 1, 0, 16]], about: 'CLIPPED HARD AT LEVEL' },
    RECTIFY: { group: 'SHAPE', ins: [['in', 'a']], outs: [['out', 'a']], params: [], about: 'THE SIGNAL\'S SIZE (ABS)' },
    FOLLOW: { group: 'SHAPE', ins: [['in', 'a']], outs: [['out', 'a']], params: [['ms', 10, 0.1, 2000]], about: 'AN ENVELOPE: THE SIZE, SMOOTHED OVER MS' },
    CONTROL: { group: 'CONTROL', ins: [['in', 'a']], outs: [['v', 'c']], params: [], about: 'A SIGNAL READ AS A CONTROL (ITS LAST VALUE, EVERY 64 SAMPLES): AN ENVELOPE STEERING A FILTER' },
    SMOOTH: { group: 'SHAPE', ins: [['in', 'a']], outs: [['out', 'a']], params: [['ms', 10, 0.1, 2000]], about: 'A ONE-POLE LOW-PASS OVER MS' },
    // one of the machine's own inserts, run in its C++ (fx: which, NATIVES' place; mode: FILTER's; p1..p4 its settings as
    // its slot keeps them, 0..100 or a list's place), at its own price. Four at most in a design
    NATIVE: { group: 'MACHINE', ins: [['L', 'a'], ['R', 'a'], ['p1', 'c'], ['p2', 'c'], ['p3', 'c'], ['p4', 'c']], outs: [['L', 'a'], ['R', 'a']],
      params: [['fx', 0, 0, NATIVES.length - 1], ['mode', 0, 0, 9], ['p1', 50, 0, 100], ['p2', 50, 0, 100], ['p3', 50, 0, 100], ['p4', 50, 0, 100]],
      about: 'ONE OF THE MACHINE\'S OWN INSERTS, IN ITS C++: P1..P4 ITS FOUR SETTINGS' },
  });

    /**
   * A graph compiled: { ok, prog, error, cost }. graph: { name, knobs, nodes: [{ id, type, x, y, p }], wires: [{ from, out,
   * to, in }] } (out and in: a port's name or its place). The program: { mc, name, knobs, lines, init, code }.
   */
  function compile(graph, name) {
    const err = e => ({ ok: false, error: e, prog: null, cost: 0 });
    if (!graph || !Array.isArray(graph.nodes)) return err('NO GRAPH');
    const nodes = new Map();
    for (const n of graph.nodes) {
      if (!n || !NODES[n.type]) return err('A NODE OF NO KNOWN TYPE: ' + (n && n.type));
      if (nodes.has(n.id)) return err('TWO NODES CALLED ' + n.id);
      nodes.set(n.id, n);
    }
    const port = (list, x) => typeof x === 'number' ? (x >= 0 && x < list.length ? x : -1) : list.findIndex(p => p[0] === x);
    const feeds = new Map(); // "id:in" -> { node, out }
    for (const w of graph.wires || []) {
      const a = nodes.get(w.from), b = nodes.get(w.to);
      if (!a || !b) return err('A CABLE TO NOWHERE');
      const o = port(NODES[a.type].outs, w.out), i = port(NODES[b.type].ins, w.in);
      if (o < 0 || i < 0) return err('A CABLE TO A SOCKET THAT IS NOT THERE');
      if (NODES[a.type].outs[o][1] === 'a' && NODES[b.type].ins[i][1] === 'c') return err(b.type + "'S " + NODES[b.type].ins[i][0].toUpperCase() + ' TAKES A CONTROL, NOT A SIGNAL');
      const key = b.id + ':' + i;
      if (feeds.has(key)) return err('TWO CABLES INTO ' + b.type + "'S " + NODES[b.type].ins[i][0].toUpperCase());
      feeds.set(key, { node: a, out: o });
    }
    const outs = [...nodes.values()].filter(n => n.type === 'OUT');
    if (outs.length !== 1) return err(outs.length ? 'ONE OUT ONLY' : 'NO OUT');
    // what is heard: OUT and what feeds it, through delays too; the rest is left out of the program
    const live = new Set(), mark = n => { if (live.has(n.id)) return; live.add(n.id); NODES[n.type].ins.forEach((_, i) => { const f = feeds.get(n.id + ':' + i); if (f) mark(f.node); }); };
    mark(outs[0]);
    for (const [key] of [...feeds]) if (!live.has(key.slice(0, key.lastIndexOf(':')))) feeds.delete(key);
    for (const id of [...nodes.keys()]) if (!live.has(id)) nodes.delete(id);
    // the order: each node after what feeds it; a DELAY's output depends on nothing (it is read before it is written)
    const order = [], state = new Map();
    const visit = (n, path) => {
      const s = state.get(n.id);
      if (s === 2) return null;
      if (s === 1) return 'A LOOP WITHOUT A DELAY: ' + path.concat(n.type).join(' > ');
      state.set(n.id, 1);
      if (n.type !== 'DELAY') for (let i = 0; i < NODES[n.type].ins.length; ++i) {
        const f = feeds.get(n.id + ':' + i);
        if (f) { const e = visit(f.node, path.concat(n.type)); if (e) return e; }
      }
      state.set(n.id, 2);
      order.push(n);
      return null;
    };
    for (const n of nodes.values()) { const e = visit(n, []); if (e) return err(e); }
    // a DELAY's input after everything it reads (its write is last)
    for (const n of nodes.values()) if (n.type === 'DELAY') { const f = feeds.get(n.id + ':0'); if (f) { const e = visit(f.node, ['DELAY']); if (e) return err(e); } }

    // ---- the machine's resources
    const code = [], init = new Array(NK).fill(0), lines = [], natives = [];
    let nextK = KIN, nextQ = 0;
    const kNew = (v = 0) => { if (nextK >= NK) throw new Error('TOO MANY VALUES'); init[nextK] = v; return nextK++; };
    const emit = (op, d = 0, a = 0, b = 0, imm, f) => { const c = [op, d, a, b]; if (imm != null || f) c.push(imm || 0); if (f) c.push(1); code.push(c); };
    // block registers: B0, B1 the input until their last use; the rest taken and given back
    const bFree = []; for (let r = NBUF - 1; r >= 2; --r) bFree.push(r);
    const uses = new Map(); // a block register's readers left
    const bTake = () => { if (!bFree.length) throw new Error('TOO MANY SIGNALS AT ONCE'); return bFree.pop(); };
    // two registers side by side (a NATIVE block's pair): the lowest free
    const bPair = () => {
      for (let r = 2; r + 1 < NBUF; ++r) if (bFree.includes(r) && bFree.includes(r + 1)) { bFree.splice(bFree.indexOf(r), 1); bFree.splice(bFree.indexOf(r + 1), 1); return r; }
      throw new Error('TOO MANY SIGNALS AT ONCE');
    };
    const kConst = new Map();
    const constK = v => { if (!kConst.has(v)) { const k = kNew(); emit('KSET', k, 0, 0, v); kConst.set(v, k); } return kConst.get(v); };
    try {
      const val = new Map(); // "id:out" -> { a: B register } or { c: K register }
      // the readers of each output, so a block register is given back after its last
      const readers = new Map();
      for (const [key, f] of feeds) { const k = f.node.id + ':' + f.out; readers.set(k, (readers.get(k) || 0) + 1); }
      const release = (key, v) => {
        if (!v || v.a == null) return;
        const left = readers.get(key) - 1; readers.set(key, left);
        if (left === 0 && v.a >= 2) bFree.push(v.a);
      };
      let zero = -1;
      const P = (n, name) => { const d = NODES[n.type].params.find(p => p[0] === name); const v = n.p && n.p[name] != null ? +n.p[name] : d ? d[1] : 0; return d ? Math.min(d[3], Math.max(d[2], v)) : v; };
      // an input's value: what is wired to it, or its param as a constant; audio inputs may be held controls
      const input = (n, i, want) => {
        const [nm, kind] = NODES[n.type].ins[i];
        const f = feeds.get(n.id + ':' + i);
        if (!f) {
          if (kind === 'c') return { c: constK(P(n, nm)) };
          if (NODES[n.type].params.some(p => p[0] === nm)) { const b = bTake(); emit('BK', b, constK(P(n, nm))); return { a: b, temp: true }; }
          if (zero < 0) { zero = bTake(); emit('BSET', zero, 0, 0, 0); readers.set('zero', Infinity); }
          return { a: zero, shared: true };
        }
        const key = f.node.id + ':' + f.out, v = val.get(key);
        if (want === 'a' && v.c != null) { const b = bTake(); emit('BK', b, v.c); return { a: b, temp: true, key }; }
        return Object.assign({ key }, v);
      };
      const done = (...ins) => { for (const v of ins) { if (!v) continue; if (v.temp) bFree.push(v.a); else if (v.key) release(v.key, v); } };
      const delays = [];
      for (const n of order) {
        const T = n.type, out = (o, v) => val.set(n.id + ':' + o, v);
        if (T === 'IN') { out(0, { a: 0 }); out(1, { a: 1 }); continue; }
        if (T === 'OUT') continue;
        if (T === 'KNOB') {
          const k = kNew(), knob = Math.round(P(n, 'knob')), lo = P(n, 'lo'), hi = P(n, 'hi');
          if (P(n, 'curve') >= 0.5 && lo > 0 && hi > 0) { emit('KPOW', k, constK(hi / lo), knob); emit('KMULI', k, k, 0, lo); }
          else { emit('KMULI', k, knob, 0, hi - lo); emit('KADDI', k, k, 0, lo); }
          out(0, { c: k }); continue;
        }
        if (T === 'NUMBER') { out(0, { c: constK(P(n, 'v')) }); continue; }
        if (T === 'BEATS') { const k = kNew(); emit('KDIV', k, constK(60 * P(n, 'beats')), 5); out(0, { c: k }); continue; }
        if (T === 'C+' || T === 'Cx') {
          const a = input(n, 0, 'c'), b = input(n, 1, 'c'), k = kNew();
          emit(T === 'C+' ? 'KADD' : 'KMUL', k, a.c, b.c); out(0, { c: k }); continue;
        }
        if (T === 'CONTROL') { const x = input(n, 0, 'a'), k = kNew(); emit('KLAST', k, x.a); done(x); out(0, { c: k }); continue; }
        if (T === 'NOISE') { const s = kNew(0x9E3779B9 >>> 0 ^ (nextK * 7919)), b = bTake(); emit('BNOISE', b, s); out(0, { a: b }); continue; }
        if (T === 'LFO') {
          const hz = input(n, 0, 'c'), dep = input(n, 1, 'c'), inc = kNew(), ph = kNew(), b = bTake();
          emit('KMUL', inc, hz.c, 6); emit('BPHASE', b, ph, inc); emit('BSIN', b, b);
          if (!(feeds.get(n.id + ':1') == null && P(n, 'depth') === 1)) emit('BMULK', b, b, dep.c);
          out(0, { a: b }); continue;
        }
        if (T === 'DELAY') {
          const secs = P(n, 'max'), line = lines.length;
          if (line >= NLINE) throw new Error('FOUR DELAYS AT MOST');
          lines.push(secs);
          const t = input(n, 1, 'c'), s = kNew(), b = bTake(), d = bTake();
          emit('KMUL', s, t.c, 4); emit('BK', d, s); emit('DTAP', b, d, line); bFree.push(d);
          out(0, { a: b }); delays.push({ n, line });
          continue;
        }
        if (T === 'NATIVE') {
          if (natives.length >= NNAT) throw new Error('FOUR MACHINE BLOCKS AT MOST');
          const fx = NATIVES[Math.round(P(n, 'fx'))][0], mode = Math.round(P(n, 'mode'));
          natives.push(fx + (mode ? ':' + mode : ''));
          const l = input(n, 0, 'a'), r = input(n, 1, 'a'), ps = [2, 3, 4, 5].map(i => input(n, i, 'c'));
          const k0 = nextK; ps.forEach(q => { const k = kNew(); emit('KMOV', k, q.c); });
          let a = l.a, pair = -1;
          if (r.a !== l.a + 1) { pair = bPair(); emit('BMOV', pair, l.a); emit('BMOV', pair + 1, r.a); a = pair; }
          done(l, r);
          const d = bPair();
          emit('NATIVE', d, a, k0, natives.length - 1);
          if (pair >= 0) bFree.push(pair, pair + 1);
          out(0, { a: d }); out(1, { a: d + 1 }); continue;
        }
        // the rest take a signal in and give one out (into a register of its own; its inputs given back after)
        const x = input(n, 0, 'a'), b = bTake(), more = [];
        if (T === 'GAIN') { const g = input(n, 1, 'c'); emit('BMULK', b, x.a, g.c); }
        else if (T === 'ADD' || T === 'MULT') { const y = input(n, 1, 'a'); more.push(y); emit(T === 'ADD' ? 'BADD' : 'BMUL', b, x.a, y.a); }
        else if (T === 'MIX') { // a + (b - a) x
          const y = input(n, 1, 'a'), m = input(n, 2, 'c'); more.push(y);
          emit('BSUB', b, y.a, x.a); emit('BMULK', b, b, m.c); emit('BADD', b, x.a, b);
        } else if (T === 'LOWPASS' || T === 'HIGHPASS' || T === 'ALLPASS') {
          if (nextQ >= NBQ * 2) throw new Error('32 FILTERS AT MOST');
          const q = nextQ >> 1, ch = nextQ & 1; nextQ++;
          const hz = input(n, 1, 'c');
          emit(T === 'LOWPASS' ? 'QLP' : T === 'HIGHPASS' ? 'QHP' : 'QAP', q, hz.c, 0, P(n, 'q'));
          emit('BQ', b, x.a, q, ch);
        } else if (T === 'DRIVE') { const g = input(n, 1, 'c'); emit('BMULK', b, x.a, g.c); emit('BTANH', b, b); }
        else if (T === 'SATURATE') emit('BSAT', b, x.a);
        else if (T === 'CLIP') emit('BCLIP', b, x.a, 0, P(n, 'level'));
        else if (T === 'RECTIFY') emit('BABS', b, x.a);
        else if (T === 'FOLLOW' || T === 'SMOOTH') {
          const k = kNew(), coef = 1 - Math.exp(-1 / (P(n, 'ms') * 0.001 * 48000)); // (at 48 kHz)
          if (T === 'FOLLOW') { emit('BABS', b, x.a); emit('BLAG', b, b, k, coef); } else emit('BLAG', b, x.a, k, coef);
        }
        done(x, ...more);
        out(0, { a: b });
      }
      // the delays' writes, last: each takes what feeds it (silence if nothing)
      for (const { n, line } of delays) { const x = input(n, 0, 'a'); emit('DWRITE', line, x.a); done(x); }
      // the outputs to B0 and B1 (through a spare register where they would cross)
      const o = outs[0], l = input(o, 0, 'a'), r = input(o, 1, 'a');
      if (l.a === 1 && r.a === 0) { const t = bTake(); emit('BMOV', t, 1); emit('BMOV', 1, 0); emit('BMOV', 0, t); }
      else if (r.a === 0) { emit('BMOV', 1, 0); if (l.a !== 0) emit('BMOV', 0, l.a); }
      else { if (l.a !== 0) emit('BMOV', 0, l.a); if (r.a !== 1) emit('BMOV', 1, r.a); }
    } catch (e) { return err(e.message); }
    let used = init.length;
    while (used > KIN && init[used - 1] === 0) --used;
    const prog = { mc: VERSION, name: String(name || graph.name || 'USER').toUpperCase().slice(0, 24), knobs: (graph.knobs || ['P1', 'P2', 'P3', 'P4']).slice(0, 4),
      lines, init: init.slice(0, used), code };
    if (natives.length) prog.natives = natives;
    const v = verify(prog);
    if (!v.ok) return { ok: false, error: v.error, prog, cost: v.cost };
    return { ok: true, error: '', prog, cost: v.cost };
  }

  window.S88Micro = { VERSION, CHUNK, NBUF, NK, KIN, NBQ, NLINE, LINE_SECS, MAXCODE, CAPACITY, NNAT, OPS, NATIVES, INPUTS, NODES, nativeCost, verify, listing, compile };
})();
