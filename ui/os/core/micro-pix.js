// S88Pix: the VSE-88's pixel microcode in the core (docs/STELLATE88.md 43.20): its instructions (src/vse88/Pix.h, in
// the same order: tests/vse88.test.mjs holds the two together), the verifier and price (as Pix.cpp's), an interpreter
// (every pixel as the chip gets it: DESIGN's preview and the tests), and the compiler from a graph of nodes (VIDEO
// EFFECT DESIGN's and WIPE DESIGN's patch) to a program. No drawing, no chip: a graph in, a program (data) out.
'use strict';
(function () {
  // name, what imm is ('-' none, 'n' a number, 'in' an input, 's' a shift, 'r' a register, 'w' a ROM wipe)
  const OPS = /** @type {[string, string][]} */ ([
    ['CONST', 'n'], ['IN', 'in'], ['ADD', '-'], ['SUB', '-'], ['MUL', '-'], ['MULS', '-'], ['DIV', '-'], ['MOD', '-'], ['AND', '-'], ['OR', '-'],
    ['XOR', '-'], ['SHL', 's'], ['SHR', 's'], ['SHRU', 's'], ['MIN', '-'], ['MAX', '-'], ['ABS', '-'], ['SIN', '-'], ['DIST', '-'], ['ANGLE', '-'],
    ['HASH', '-'], ['LT', '-'], ['SEL', 'r'], ['READ', '-'], ['WIPE', 'w']]);
  const IDX = Object.fromEntries(OPS.map((o, i) => [o[0], i]));
  const INS = ['X', 'Y', 'T', 'NOTE', 'SPEED', 'W', 'H', 'SEED', 'K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8'];
  const KINDS = ['GEN', 'FX', 'WIPE'];
  const REGS = 16, MAX = 64;
  // the palettes a USER source may name (Vse88.cpp namedPalette; 0 the seed's own)
  const PALETTES = ['ITS SEED\'S', 'FIRE', 'ICE', 'ACID', 'MONO', 'SUNSET', 'RAINBOW', 'MIAMI', 'EARTH'];

  // ---- the arithmetic, as Pix.cpp's (32-bit, wrapping; a division by zero 0; MOD floored)
  const sin8 = (/** @type {number} */ ph) => { const p = ph & 255, h = p & 127; let v = (h * (128 - h)) >> 5; if (v > 127) v = 127; return p < 128 ? v : -v; };
  const isqrt = (/** @type {number} */ v) => { let r = 0; for (let b = 1 << 28; b; b >>= 2) { if (v >= r + b) { v -= r + b; r = (r >> 1) + b; } else r >>= 1; } return r; };
  const angle = (/** @type {number} */ dx, /** @type {number} */ dy) => {
    if (dx === 0 && dy === 0) return 0;
    const ax = Math.abs(dx), ay = Math.abs(dy), oct = ax >= ay ? Math.trunc(32 * ay / ax) : 64 - Math.trunc(32 * ax / ay);
    return (dx >= 0 ? (dy < 0 ? 64 - oct : 64 + oct) : (dy >= 0 ? 192 - oct : 192 + oct)) & 255;
  };
  const hash = (/** @type {number} */ x, /** @type {number} */ y) => {
    let h = (Math.imul(x, 0x9E3779B1) ^ Math.imul((y + 0x7F4A7C15) | 0, 0x85EBCA77)) >>> 0;
    h = (h ^ (h >>> 15)) >>> 0; h = Math.imul(h, 0x2C1B3C6D) >>> 0; h = (h ^ (h >>> 12)) >>> 0;
    return h >>> 24;
  };
  const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => v < lo ? lo : v > hi ? hi : v;

  /** a program checked, as Pix.cpp's pixVerify: { ok, cost, error } */
  function verify(/** @type {any} */ p, /** @type {number} */ wipes = 1e9) {
    const fail = (/** @type {string} */ e) => ({ ok: false, cost: 0, error: e });
    if (!p || !Array.isArray(p.px)) return fail('NOT A PICTURE PROGRAM');
    const kind = KINDS.indexOf(p.kind), code = p.px;
    if (kind < 0) return fail('NO SUCH KIND');
    if (!code.length) return fail('NO INSTRUCTIONS');
    if (code.length > MAX) return fail('MORE THAN 64 INSTRUCTIONS');
    if (!(Number.isInteger(p.pal || 0) && (p.pal || 0) >= 0 && (p.pal || 0) <= 8)) return fail('NO SUCH PALETTE');
    for (let i = 0; i < code.length; ++i) {
      const [op, d, a, b, imm = 0] = code[i], at = 'STEP ' + (i + 1) + ': ';
      if (!OPS[op]) return fail(at + 'NO SUCH INSTRUCTION');
      if (![d, a, b].every(r => Number.isInteger(r) && r >= 0 && r < REGS)) return fail(at + 'NO SUCH REGISTER');
      if (!Number.isInteger(imm) || imm !== (imm | 0)) return fail(at + 'A NUMBER OUT OF RANGE');
      const k = OPS[op][1];
      if (k === 'in') {
        if (imm < 0 || imm >= INS.length) return fail(at + 'NO SUCH INPUT');
        if (kind === 2 && !['X', 'Y', 'W', 'H'].includes(INS[imm])) return fail(at + 'A WIPE READS THE PIXEL AND THE PICTURE\'S SIZE ALONE');
      }
      if (k === 's' && (imm < 0 || imm > 31)) return fail(at + 'A SHIFT OF 0 TO 31');
      if (k === 'r' && (imm < 0 || imm >= REGS)) return fail(at + 'NO SUCH REGISTER');
      if (OPS[op][0] === 'READ' && kind !== 1) return fail(at + 'ONLY AN EFFECT READS THE PICTURE');
      if (k === 'w' && (imm < 0 || imm >= wipes)) return fail(at + 'NO SUCH WIPE');
    }
    return { ok: true, cost: cost(p), error: '' };
  }
  /** cycles a pixel: four instructions a cycle, rounded up */
  const cost = (/** @type {any} */ p) => Math.max(1, Math.ceil(((p && p.px) || []).length / 4));
  /** the chip's integers: [kind, pal, n, n x (op, d, a, b, imm)] (S88Vse.prog) */
  const encode = (/** @type {any} */ p) => [KINDS.indexOf(p.kind), p.pal || 0, p.px.length].concat(...p.px.map((/** @type {number[]} */ q) => [q[0], q[1], q[2], q[3], q[4] || 0]));

  /**
   * One pixel, as the chip's pixRun. ctx: { t, note, speed, seed, k (8 settings), w, h, src(x, y) (READ: the picture's
   * index there, in range), wipe(id, x, y) (WIPE: the ROM's ramp) }
   */
  function run(/** @type {any} */ p, /** @type {any} */ c, /** @type {number} */ x, /** @type {number} */ y) {
    const R = new Int32Array(REGS), W = c.w || 320, H = c.h || 200;
    for (const q of p.px) {
      const op = q[0], a = R[q[2]], b = R[q[3]], imm = q[4] || 0;
      let v = 0;
      switch (OPS[op][0]) {
        case 'CONST': v = imm; break;
        case 'IN': v = [x, y, c.t | 0, c.note == null ? -1 : c.note, c.speed == null ? 64 : c.speed, W, H, (c.seed == null ? 1 : c.seed) & 0x7FFFFFFF][imm]; if (imm >= 8) v = c.k ? c.k[imm - 8] | 0 : 0; break;
        case 'ADD': v = (a + b) | 0; break;
        case 'SUB': v = (a - b) | 0; break;
        case 'MUL': v = Math.imul(a, b); break;
        case 'MULS': v = Number((BigInt(a) * BigInt(b)) >> 8n) | 0; break;
        case 'DIV': v = b === 0 ? 0 : b === -1 ? (-a) | 0 : Math.trunc(a / b) | 0; break;
        case 'MOD': if (b === 0 || b === -1) v = 0; else { v = a % b; if (v !== 0 && ((v < 0) !== (b < 0))) v += b; } break;
        case 'AND': v = a & b; break;
        case 'OR': v = a | b; break;
        case 'XOR': v = a ^ b; break;
        case 'SHL': v = a << imm; break;
        case 'SHR': v = a >> imm; break;
        case 'SHRU': v = (a >>> imm) | 0; break;
        case 'MIN': v = Math.min(a, b); break;
        case 'MAX': v = Math.max(a, b); break;
        case 'ABS': v = a < 0 ? (-a) | 0 : a; break;
        case 'SIN': v = sin8(a & 255); break;
        case 'DIST': { const dx = clamp(a, -23170, 23170), dy = clamp(b, -23170, 23170); v = isqrt(dx * dx + dy * dy); break; }
        case 'ANGLE': v = angle(clamp(a, -65535, 65535), clamp(b, -65535, 65535)); break;
        case 'HASH': v = hash(a, b); break;
        case 'LT': v = a < b ? 1 : 0; break;
        case 'SEL': v = R[imm] ? a : b; break;
        case 'READ': v = c.src && a >= 0 && a < W && b >= 0 && b < H ? c.src(a, b) : 0; break;
        case 'WIPE': v = c.wipe ? c.wipe(imm, x, y) | 0 : 0; break;
      }
      R[q[1]] = v;
    }
    return R[0];
  }

  /** the program, one line a step: what each register becomes */
  function listing(/** @type {any} */ p) {
    if (!p || !Array.isArray(p.px)) return [];
    const r = (/** @type {number} */ i) => 'R' + i;
    const SYM = /** @type {Record<string, string>} */ ({ ADD: '+', SUB: '-', MUL: 'x', DIV: '/', MOD: 'MOD', AND: 'AND', OR: 'OR', XOR: 'XOR', MIN: 'MIN', MAX: 'MAX', LT: '<' });
    return p.px.map((/** @type {number[]} */ q, /** @type {number} */ i) => {
      const [op, d, a, b, imm = 0] = q, nm = OPS[op] ? OPS[op][0] : '?';
      let e;
      if (nm === 'CONST') e = String(imm);
      else if (nm === 'IN') e = INS[imm] || '?';
      else if (SYM[nm]) e = r(a) + ' ' + SYM[nm] + ' ' + r(b);
      else if (nm === 'MULS') e = r(a) + ' x ' + r(b) + ' / 256';
      else if (nm === 'SHL' || nm === 'SHR' || nm === 'SHRU') e = r(a) + (nm === 'SHL' ? ' << ' : nm === 'SHR' ? ' >> ' : ' >>> ') + imm;
      else if (nm === 'SEL') e = 'R' + imm + ' ? ' + r(a) + ' : ' + r(b);
      else if (nm === 'ABS' || nm === 'SIN') e = nm + ' ' + r(a);
      else if (nm === 'WIPE') e = 'WIPE ' + imm;
      else e = nm + ' ' + r(a) + ', ' + r(b);
      return String(i + 1).padStart(2, ' ') + '  ' + r(d) + ' = ' + e;
    });
  }

  // ---- the nodes. Each has one output (v) but OUT; an input not wired takes the param of its name, or 0.
  /** @type {(group: string, ins: string[], about: string, params?: [string, number, number, number][]) => MicroNodeType} */
  const N = (group, ins, about, params = []) => ({ group, ins: ins.map(i => /** @type {[string, 'a']} */ ([i, 'a'])), outs: group === 'IO' ? [] : [['v', 'a']], params, about });
  const BIG = 1000000;
  const two = /** @type {[string, number, number, number][]} */ ([['a', 0, -BIG, BIG], ['b', 0, -BIG, BIG]]);
  const NODES = /** @type {Record<string, MicroNodeType>} */ ({
    OUT: N('IO', ['v'], 'WHAT THE PIXEL BECOMES: A COLOUR (0 TO 255, ROUND THE PALETTE) OR, FOR A WIPE, WHEN IT IS REACHED'),
    X: N('PIXEL', [], 'THE PIXEL\'S COLUMN, 0 AT THE LEFT'),
    Y: N('PIXEL', [], 'THE PIXEL\'S ROW, 0 AT THE TOP'),
    WIDTH: N('PIXEL', [], 'THE PICTURE\'S WIDTH (320, OR 384 WIDE)'),
    HEIGHT: N('PIXEL', [], 'THE PICTURE\'S HEIGHT (200, OR 216 WIDE)'),
    TIME: N('CHANNEL', [], 'THE FRAME PERIODS SINCE THE START (30 A SECOND)'),
    NOTE: N('CHANNEL', [], 'THE CHANNEL\'S LAST NOTE (-1 BEFORE ONE)'),
    SPEED: N('CHANNEL', [], 'THE CHANNEL\'S SPEED (64 IS 1X)'),
    SEED: N('CHANNEL', [], 'THE CHANNEL\'S SEED'),
    SETTING: N('CHANNEL', [], 'ONE OF THE CHANNEL\'S EIGHT SETTINGS ON ITS SOURCE PAGE, 0 TO 255', [['k', 0, 0, 7]]),
    NUMBER: N('PIXEL', [], 'A NUMBER', [['v', 1, -BIG, BIG]]),
    ADD: N('MATHS', ['a', 'b'], 'A + B', two), SUB: N('MATHS', ['a', 'b'], 'A - B', two), MULT: N('MATHS', ['a', 'b'], 'A x B', two),
    SCALE: N('MATHS', ['a', 'b'], 'A x B / 256: A SCALED BY B (256 IS 1)', [['a', 0, -BIG, BIG], ['b', 256, -BIG, BIG]]),
    DIV: N('MATHS', ['a', 'b'], 'A / B, WHOLE (0 FOR B 0)', [['a', 0, -BIG, BIG], ['b', 1, -BIG, BIG]]),
    MOD: N('MATHS', ['a', 'b'], 'A MOD B: WHAT IS LEFT, ROUND AND ROUND', [['a', 0, -BIG, BIG], ['b', 256, -BIG, BIG]]),
    MIN: N('MATHS', ['a', 'b'], 'THE SMALLER', two), MAX: N('MATHS', ['a', 'b'], 'THE LARGER', two),
    ABS: N('MATHS', ['a'], 'THE SIZE, NEVER BELOW 0'),
    LESS: N('LOGIC', ['a', 'b'], '1 WHERE A IS BELOW B, ELSE 0', two),
    PICK: N('LOGIC', ['if', 'a', 'b'], 'A WHERE IF IS NOT 0, ELSE B', [['if', 0, -BIG, BIG], ['a', 0, -BIG, BIG], ['b', 0, -BIG, BIG]]),
    AND: N('LOGIC', ['a', 'b'], 'THE BITS IN BOTH', two), OR: N('LOGIC', ['a', 'b'], 'THE BITS IN EITHER', two), XOR: N('LOGIC', ['a', 'b'], 'THE BITS IN ONE: THE MUNCHING SQUARES', two),
    SHIFT: N('LOGIC', ['a'], 'A MOVED N BITS: LEFT FOR N ABOVE 0, RIGHT BELOW', [['n', 1, -31, 31]]),
    SIN: N('SHAPE', ['phase'], 'A SINE, -127 TO 127: 256 A TURN'),
    DIST: N('SHAPE', ['dx', 'dy'], 'HOW FAR: THE SQUARE ROOT OF DX SQUARED AND DY SQUARED'),
    ANGLE: N('SHAPE', ['dx', 'dy'], 'WHICH WAY: 0 TO 255 ROUND, CLOCKWISE FROM UP'),
    HASH: N('SHAPE', ['a', 'b'], 'A RANDOM 0 TO 255, THE SAME FOR THE SAME A AND B: NOISE'),
    READ: N('PICTURE', ['x', 'y'], 'THE CHANNEL\'S PICTURE AT X, Y (0 OFF THE EDGE): A DESIGN THAT READS IT IS AN EFFECT'),
    WIPE: N('PICTURE', [], 'ONE OF THE WIPE ROM\'S PATTERNS: WHEN THE WIPE REACHES THIS PIXEL', [['wipe', 0, 0, 9999]]),
  });
  const SOURCE_IN = /** @type {Record<string, number>} */ ({ X: 0, Y: 1, TIME: 2, NOTE: 3, SPEED: 4, WIDTH: 5, HEIGHT: 6, SEED: 7 });
  const BIN = /** @type {Record<string, string>} */ ({ ADD: 'ADD', SUB: 'SUB', MULT: 'MUL', SCALE: 'MULS', DIV: 'DIV', MOD: 'MOD', MIN: 'MIN', MAX: 'MAX', LESS: 'LT', AND: 'AND', OR: 'OR', XOR: 'XOR', DIST: 'DIST', ANGLE: 'ANGLE', HASH: 'HASH', READ: 'READ' });

  /**
   * A graph compiled: { ok, prog, error, cost }. kind: 'WIPE' for WIPE DESIGN; otherwise an effect (FX) if it READs the
   * picture, else a source (GEN). The program: { pix: 1, kind, pal, px, name }.
   */
  function compile(/** @type {MicroGraph} */ graph, /** @type {string} */ name, /** @type {string=} */ want) {
    const err = (/** @type {string} */ e) => ({ ok: false, error: e, prog: null, cost: 0 });
    if (!graph || !Array.isArray(graph.nodes)) return err('NO GRAPH');
    const nodes = new Map();
    for (const n of graph.nodes) {
      if (!n || !NODES[n.type]) return err('A NODE OF NO KNOWN TYPE: ' + (n && n.type));
      if (nodes.has(n.id)) return err('TWO NODES CALLED ' + n.id);
      nodes.set(n.id, n);
    }
    const outs = graph.nodes.filter(n => n.type === 'OUT');
    if (outs.length !== 1) return err(outs.length ? 'ONE OUT AT MOST' : 'NO OUT');
    const feeds = new Map(); // 'id:i' -> the node feeding that input
    for (const w of graph.wires || []) {
      const a = nodes.get(w.from), b = nodes.get(w.to);
      if (!a || !b) return err('A CABLE TO NOWHERE');
      const i = typeof w.in === 'number' ? w.in : NODES[b.type].ins.findIndex(q => q[0] === w.in);
      if (i < 0 || i >= NODES[b.type].ins.length || !NODES[a.type].outs.length) return err('A CABLE TO NO SOCKET');
      if (feeds.has(b.id + ':' + i)) return err('TWO CABLES INTO ' + b.type + "'S " + NODES[b.type].ins[i][0].toUpperCase());
      feeds.set(b.id + ':' + i, a);
    }
    // the order: what OUT needs, each before what reads it; a loop is refused (a pixel has no past)
    /** @type {MicroNode[]} */ const order = [];
    const state = new Map();
    const visit = (/** @type {MicroNode} */ n) => {
      if (state.get(n.id) === 2) return;
      if (state.get(n.id) === 1) throw new Error('A LOOP: A PIXEL CANNOT READ WHAT IT BECOMES');
      state.set(n.id, 1);
      NODES[n.type].ins.forEach((_, i) => { const f = feeds.get(n.id + ':' + i); if (f) visit(f); });
      state.set(n.id, 2); order.push(n);
    };
    try { visit(outs[0]); } catch (e) { return err(/** @type {Error} */ (e).message); }
    const reads = order.some(n => n.type === 'READ');
    const kind = want === 'WIPE' ? 'WIPE' : reads ? 'FX' : 'GEN';
    if (kind === 'WIPE') {
      const bad = order.find(n => ['TIME', 'NOTE', 'SPEED', 'SEED', 'SETTING', 'READ'].includes(n.type));
      if (bad) return err('A WIPE IS DRAWN ONCE: IT READS NO ' + bad.type);
    }
    // registers: one a node's value, given back once the last node to read it has; R0 the last
    const P = (/** @type {MicroNode} */ n, /** @type {string} */ nm) => { const d = NODES[n.type].params.find(q => q[0] === nm); const v = n.p && n.p[nm] != null ? +n.p[nm] : d ? d[1] : 0; return Math.round(d ? clamp(v, d[2], d[3]) : v); };
    const uses = new Map();
    for (const n of order) NODES[n.type].ins.forEach((_, i) => { const f = feeds.get(n.id + ':' + i); if (f) uses.set(f.id, (uses.get(f.id) || 0) + 1); });
    /** @type {number[][]} */ const px = [];
    const free = Array.from({ length: REGS - 1 }, (_, i) => REGS - 1 - i); // (R1..R15; R0 for the end)
    const regOf = new Map();
    const take = () => { const r = free.pop(); if (r == null) throw new Error('TOO MANY VALUES AT ONCE: 15 AT MOST'); return r; };
    const emit = (/** @type {string} */ op, /** @type {number} */ d, a = 0, b = 0, imm = 0) => { if (px.length >= MAX) throw new Error('MORE THAN 64 STEPS'); px.push([IDX[op], d, a, b, imm | 0]); };
    try {
      for (const n of order) {
        const T = n.type, temps = /** @type {number[]} */ ([]);
        // an input: the register of what feeds it, or its param as a number now
        const input = (/** @type {number} */ i) => {
          const f = feeds.get(n.id + ':' + i);
          if (f) return regOf.get(f.id);
          const r = take(); temps.push(r); emit('CONST', r, 0, 0, P(n, NODES[T].ins[i][0])); return r;
        };
        const ins = NODES[T].ins.map((_, i) => input(i));
        // what this node read is given back when nothing else will read it
        const release = () => {
          temps.forEach(r => free.push(r));
          NODES[T].ins.forEach((_, i) => { const f = feeds.get(n.id + ':' + i); if (!f) return; const u = uses.get(f.id) - 1; uses.set(f.id, u); if (!u) free.push(regOf.get(f.id)); });
        };
        if (T === 'OUT') { emit('MAX', 0, ins[0], ins[0]); release(); break; }
        let d;
        if (SOURCE_IN[T] != null) { d = take(); emit('IN', d, 0, 0, SOURCE_IN[T]); }
        else if (T === 'SETTING') { d = take(); emit('IN', d, 0, 0, 8 + P(n, 'k')); }
        else if (T === 'NUMBER') { d = take(); emit('CONST', d, 0, 0, P(n, 'v')); }
        else if (T === 'WIPE') { d = take(); emit('WIPE', d, 0, 0, P(n, 'wipe')); }
        else {
          release(); d = take(); // (an input's register may be the answer's: each step reads before it writes)
          if (BIN[T]) emit(BIN[T], d, ins[0], ins[1]);
          else if (T === 'ABS' || T === 'SIN') emit(T, d, ins[0]);
          else if (T === 'PICK') emit('SEL', d, ins[1], ins[2], ins[0]);
          else if (T === 'SHIFT') { const k = P(n, 'n'); emit(k >= 0 ? 'SHL' : 'SHR', d, ins[0], 0, Math.abs(k)); }
          regOf.set(n.id, d);
          if (!uses.get(n.id)) free.push(d);
          continue;
        }
        release(); regOf.set(n.id, d);
        if (!uses.get(n.id)) free.push(d);
      }
    } catch (e) { return err(/** @type {Error} */ (e).message); }
    const prog = { pix: 1, name: String(name || 'PICTURE').toUpperCase().slice(0, 24), kind, pal: clamp(Math.round(+(graph.pal || 0)), 0, 8), px };
    const v = verify(prog);
    if (!v.ok) return { ok: false, error: v.error, prog, cost: 0 };
    return { ok: true, error: '', prog, cost: v.cost };
  }

  // ---- the machine's own, as patches: the clip's MIRROR, FLIP and KALEIDOSCOPE and the CYCLE source's rings, each
  // held pixel for pixel to the chip's C++ by tests/vse88.test.mjs
  /** @type {(knobs: string[], about: string, nodes: [string, string, number, number, Record<string, number>?][], wires: [string, string, string, string][], pal?: number) => { graph: MicroGraph, about: string }} */
  const G = (knobs, about, nodes, wires, pal) => ({ about, graph: /** @type {MicroGraph} */ ({ knobs, pal: pal || 0, nodes: nodes.map(([id, type, x, y, p]) => ({ id, type, x, y, p: Object.assign({}, p || {}) })), wires: wires.map(([from, out, to, inp]) => ({ from, out, to, in: inp })) }) });
  const half = (/** @type {string} */ axis, /** @type {number} */ y0) => /** @type {[string, string, number, number, Record<string, number>?][]} */ ([
    [axis, axis === 'x' ? 'X' : 'Y', 30, y0], [axis + 'w', axis === 'x' ? 'WIDTH' : 'HEIGHT', 30, y0 + 50], [axis + 'h', 'SHIFT', 150, y0 + 50, { n: -1 }],
    [axis + 'lt', 'LESS', 270, y0], [axis + 'r', 'SUB', 150, y0 + 110], [axis + 'r1', 'SUB', 270, y0 + 110, { b: 1 }], [axis + 'p', 'PICK', 390, y0 + 40]]);
  const halfW = (/** @type {string} */ a) => /** @type {[string, string, string, string][]} */ ([
    [a + 'w', 'v', a + 'h', 'a'], [a, 'v', a + 'lt', 'a'], [a + 'h', 'v', a + 'lt', 'b'], [a + 'w', 'v', a + 'r', 'a'], [a, 'v', a + 'r', 'b'],
    [a + 'r', 'v', a + 'r1', 'a'], [a + 'lt', 'v', a + 'p', 'if'], [a, 'v', a + 'p', 'a'], [a + 'r1', 'v', a + 'p', 'b']]);
  const FX_OWN = /** @type {Record<string, { graph: MicroGraph, about: string }>} */ ({
    MIRROR: G(['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8'], 'THE CLIP\'S MIRROR: THE LEFT HALF, AND IT TURNED OVER ON THE RIGHT',
      half('x', 20).concat([['y', 'Y', 390, 160], ['rd', 'READ', 510, 80], ['out', 'OUT', 630, 80]]), halfW('x').concat([['xp', 'v', 'rd', 'x'], ['y', 'v', 'rd', 'y'], ['rd', 'v', 'out', 'v']])),
    FLIP: G(['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8'], 'THE CLIP\'S MIRROR DOWN: THE TOP HALF, AND IT TURNED OVER BELOW',
      half('y', 20).concat([['x', 'X', 390, 160], ['rd', 'READ', 510, 80], ['out', 'OUT', 630, 80]]), halfW('y').concat([['x', 'v', 'rd', 'x'], ['yp', 'v', 'rd', 'y'], ['rd', 'v', 'out', 'v']])),
    KALEIDOSCOPE: G(['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8'], 'THE CLIP\'S MIRROR BOTH WAYS: THE TOP LEFT QUARTER, FOUR TIMES',
      half('x', 20).concat(half('y', 200), [['rd', 'READ', 510, 160], ['out', 'OUT', 630, 160]]), halfW('x').concat(halfW('y'), [['xp', 'v', 'rd', 'x'], ['yp', 'v', 'rd', 'y'], ['rd', 'v', 'out', 'v']])),
  });
  const GEN_OWN = /** @type {Record<string, { graph: MicroGraph, about: string }>} */ ({
    // CYCLE with RINGS set (its first setting) and its shape, drift and bands its own: the distance from the middle
    // times the rings, turned by the time at the channel's speed (the palette's turn, as CYCLE turns it)
    CYCLE: G(['RINGS', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8'], 'THE CYCLE SOURCE\'S RINGS: THE DISTANCE FROM THE MIDDLE, TURNING',
      [['x', 'X', 30, 20], ['w', 'WIDTH', 30, 70], ['wh', 'SHIFT', 150, 70, { n: -1 }], ['dx', 'SUB', 270, 20], ['y', 'Y', 30, 130], ['h', 'HEIGHT', 30, 180], ['hh', 'SHIFT', 150, 180, { n: -1 }],
        ['dy', 'SUB', 270, 130], ['d', 'DIST', 390, 70], ['rings', 'SETTING', 390, 180, { k: 0 }], ['r', 'MULT', 510, 110], ['t', 'TIME', 30, 250], ['sp', 'SPEED', 150, 250],
        ['tt', 'MULT', 270, 250], ['tq', 'DIV', 390, 250, { b: 16 }], ['sum', 'ADD', 630, 180], ['out', 'OUT', 750, 180]],
      [['x', 'v', 'dx', 'a'], ['w', 'v', 'wh', 'a'], ['wh', 'v', 'dx', 'b'], ['y', 'v', 'dy', 'a'], ['h', 'v', 'hh', 'a'], ['hh', 'v', 'dy', 'b'], ['dx', 'v', 'd', 'dx'], ['dy', 'v', 'd', 'dy'],
        ['d', 'v', 'r', 'a'], ['rings', 'v', 'r', 'b'], ['t', 'v', 'tt', 'a'], ['sp', 'v', 'tt', 'b'], ['tt', 'v', 'tq', 'a'], ['r', 'v', 'sum', 'a'], ['tq', 'v', 'sum', 'b'], ['sum', 'v', 'out', 'v']]),
    'MUNCHING SQUARES': G(['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8'], 'X XOR Y, CLIMBING WITH TIME: THE OLDEST PICTURE A COMPUTER MADE BY ITSELF',
      [['x', 'X', 30, 20], ['y', 'Y', 30, 80], ['xo', 'XOR', 150, 50], ['t', 'TIME', 30, 150], ['ad', 'ADD', 270, 90], ['out', 'OUT', 390, 90]],
      [['x', 'v', 'xo', 'a'], ['y', 'v', 'xo', 'b'], ['xo', 'v', 'ad', 'a'], ['t', 'v', 'ad', 'b'], ['ad', 'v', 'out', 'v']], 6),
  });

  window.S88Pix = { OPS, INS, KINDS, REGS, MAX, PALETTES, NODES, verify, cost, encode, run, listing, compile, FX_OWN, GEN_OWN };
})();
