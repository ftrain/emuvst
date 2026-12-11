// S88Note: MANGLER DESIGN's note microcode in the core (docs/STELLATE88.md 49, MANGLER DESIGN): its instructions (src/stellate88/Model.h
// and Mangles.h, in the same order: tests/micro.test.mjs holds the two together), the verifier (as Mangles.cpp's
// noteVerify), an interpreter (a note as the engine runs it: DESIGN's preview and the tests), and the compiler from a
// graph of nodes (MANGLER DESIGN's patch) to a program. No notes played here: a graph in, a program (data) out.
'use strict';
(function () {
  // name, what imm is ('-' none, 'n' a number, 'in' an input, 's' a shift, 'r' a register)
  const OPS = /** @type {[string, string][]} */ ([
    ['CONST', 'n'], ['IN', 'in'], ['ADD', '-'], ['SUB', '-'], ['MUL', '-'], ['DIV', '-'], ['MOD', '-'], ['AND', '-'], ['OR', '-'], ['XOR', '-'],
    ['SHL', 's'], ['SHR', 's'], ['MIN', '-'], ['MAX', '-'], ['ABS', '-'], ['LT', '-'], ['EQ', '-'], ['SEL', 'r'], ['HASH', '-'], ['SNAP', '-'],
    ['DEG', '-'], ['TONE', '-']]);
  const IDX = Object.fromEntries(OPS.map((o, i) => [o[0], i]));
  const INS = ['NOTE', 'VEL', 'START', 'LEN', 'INDEX', 'COUNT', 'BAR', 'STEPS', 'ROOT', 'ACCENT', 'K1', 'K2', 'K3', 'K4'];
  const KINDS = ['REW', 'GEN'];
  const REGS = 16, MAX = 32;

  // ---- the engine's helpers, as Mangles.cpp's
  const pmod = (/** @type {number} */ a, /** @type {number} */ b) => { const r = a % b; return r < 0 ? r + b : r; };
  const floorDiv = (/** @type {number} */ a, /** @type {number} */ b) => a >= 0 ? Math.trunc(a / b) : -Math.trunc((-a + b - 1) / b);
  const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => v < lo ? lo : v > hi ? hi : v;
  /** Mangles.h's hash32 */
  const hash32 = (/** @type {number} */ a, b = 0, c = 0, d = 0) => {
    let h = (Math.imul(a, 0x9E3779B1) ^ Math.imul((b + 0x7F4A7C15) | 0, 0x85EBCA77)) >>> 0;
    h = (h ^ (h >>> 15)) >>> 0; h = Math.imul(h, 0xC2B2AE3D) >>> 0; h = (h ^ ((Math.imul(c, 0x27D4EB2F) + (h >>> 13)) >>> 0)) >>> 0;
    h = Math.imul(h, 0x165667B1) >>> 0; h = (h ^ ((Math.imul(d, 0x9E3779B1) + (h >>> 16)) >>> 0)) >>> 0; h = Math.imul(h, 0x85EBCA77) >>> 0; h = (h ^ (h >>> 13)) >>> 0;
    return h;
  };
  /** the scale: key 0..11, steps (semitones above the key) */
  const scaleOf = (/** @type {number} */ key, /** @type {number[]} */ sc) => {
    const L = sc.length;
    const inS = (/** @type {number} */ n) => sc.includes(pmod(n - key, 12));
    const degOf = (/** @type {number} */ n) => { const rel = n - key, oct = floorDiv(rel, 12), pc = rel - oct * 12; let k = 0; for (let i = 0; i < L; ++i) if (sc[i] <= pc) k = i; return [oct * L + k, pc - sc[k]]; };
    const note = (/** @type {number} */ g) => { const oct = floorDiv(g, L); return key + oct * 12 + sc[g - oct * L]; };
    return {
      snap: (/** @type {number} */ n) => { for (let d = 0; d < 12; ++d) { if (inS(n - d)) return n - d; if (inS(n + d)) return n + d; } return n; },
      shift: (/** @type {number} */ n, /** @type {number} */ d) => { const [g, rem] = degOf(n); return note(g + d) + rem; },
    };
  };

  /** a program checked, as Mangles.cpp's noteVerify: { ok, error } */
  function verify(/** @type {any} */ p) {
    const fail = (/** @type {string} */ e) => ({ ok: false, error: e });
    if (!p || !Array.isArray(p.nm)) return fail('NOT A MANGLE PROGRAM');
    if (!KINDS.includes(p.kind)) return fail('NO SUCH KIND');
    if (!p.nm.length) return fail('NO INSTRUCTIONS');
    if (p.nm.length > MAX) return fail('MORE THAN 32 INSTRUCTIONS');
    for (let i = 0; i < p.nm.length; ++i) {
      const [op, d, a, b, imm = 0] = p.nm[i], at = 'STEP ' + (i + 1) + ': ';
      if (!OPS[op]) return fail(at + 'NO SUCH INSTRUCTION');
      if (![d, a, b].every(r => Number.isInteger(r) && r >= 0 && r < REGS)) return fail(at + 'NO SUCH REGISTER');
      if (!Number.isInteger(imm) || imm !== (imm | 0)) return fail(at + 'A NUMBER OUT OF RANGE');
      const k = OPS[op][1];
      if (k === 'in' && (imm < 0 || imm >= INS.length)) return fail(at + 'NO SUCH INPUT');
      if (k === 's' && (imm < 0 || imm > 31)) return fail(at + 'A SHIFT OF 0 TO 31');
      if (k === 'r' && (imm < 0 || imm >= REGS)) return fail(at + 'NO SUCH REGISTER');
    }
    return { ok: true, error: '' };
  }

  /**
   * One run, as the engine's noteRun. inp: the inputs, INS's order; salt: the dice's; key, scale (semitones above the
   * key); chord { root, tones } (tones above the root, the first 0). Returns [note, velocity, shift, length].
   */
  function run(/** @type {any} */ p, /** @type {number[]} */ inp, /** @type {number} */ salt, /** @type {number} */ key, /** @type {number[]} */ scale, /** @type {{ root: number, tones: number[] }} */ chord) {
    const R = new Int32Array(REGS), gen = p.kind === 'GEN', sc = scaleOf(key, scale);
    if (gen) { R[0] = -1; R[1] = 100; R[2] = 0; R[3] = 12; } else { R[0] = inp[0]; R[1] = inp[1]; R[2] = 0; R[3] = inp[3]; }
    const tones = chord && chord.tones && chord.tones.length ? chord.tones : [0], root = chord ? chord.root | 0 : 0;
    for (const q of p.nm) {
      const a = R[q[2]], b = R[q[3]], imm = q[4] || 0;
      let v = 0;
      switch (OPS[q[0]][0]) {
        case 'CONST': v = imm; break;
        case 'IN': v = inp[imm] | 0; break;
        case 'ADD': v = (a + b) | 0; break;
        case 'SUB': v = (a - b) | 0; break;
        case 'MUL': v = Math.imul(a, b); break;
        case 'DIV': v = b === 0 ? 0 : b === -1 ? (-a) | 0 : Math.trunc(a / b) | 0; break;
        case 'MOD': if (b === 0 || b === -1) v = 0; else { v = a % b; if (v !== 0 && ((v < 0) !== (b < 0))) v += b; } break;
        case 'AND': v = a & b; break;
        case 'OR': v = a | b; break;
        case 'XOR': v = a ^ b; break;
        case 'SHL': v = a << imm; break;
        case 'SHR': v = a >> imm; break;
        case 'MIN': v = Math.min(a, b); break;
        case 'MAX': v = Math.max(a, b); break;
        case 'ABS': v = a < 0 ? (-a) | 0 : a; break;
        case 'LT': v = a < b ? 1 : 0; break;
        case 'EQ': v = a === b ? 1 : 0; break;
        case 'SEL': v = R[imm] ? a : b; break;
        case 'HASH': v = hash32(salt >>> 0, a >>> 0, b >>> 0) % 100; break;
        case 'SNAP': v = sc.snap(clamp(a, -128, 255)); break;
        case 'DEG': v = sc.shift(clamp(a, -128, 255), clamp(b, -64, 64)); break;
        case 'TONE': {
          const n = tones.length, k = clamp(b, -64, 64), o = floorDiv(k, n), i = k - o * n, a0 = clamp(a, -128, 255), pc = pmod(root + tones[i], 12);
          v = a0 + pmod(pc - a0, 12) + 12 * o; break;
        }
      }
      R[q[1]] = v;
    }
    return [R[0], R[1], R[2], R[3]];
  }

  /** the program, one line a step: what each register becomes */
  function listing(/** @type {any} */ p) {
    if (!p || !Array.isArray(p.nm)) return [];
    const r = (/** @type {number} */ i) => ['NOTE', 'VEL', 'SHIFT', 'LEN'][i] || 'R' + i;
    const SYM = /** @type {Record<string, string>} */ ({ ADD: '+', SUB: '-', MUL: 'x', DIV: '/', MOD: 'MOD', AND: 'AND', OR: 'OR', XOR: 'XOR', MIN: 'MIN', MAX: 'MAX', LT: '<', EQ: '=' });
    return p.nm.map((/** @type {number[]} */ q, /** @type {number} */ i) => {
      const [op, d, a, b, imm = 0] = q, nm = OPS[op] ? OPS[op][0] : '?';
      let e;
      if (nm === 'CONST') e = String(imm);
      else if (nm === 'IN') e = INS[imm] || '?';
      else if (SYM[nm]) e = r(a) + ' ' + SYM[nm] + ' ' + r(b);
      else if (nm === 'SHL' || nm === 'SHR') e = r(a) + (nm === 'SHL' ? ' << ' : ' >> ') + imm;
      else if (nm === 'SEL') e = r(imm) + ' ? ' + r(a) + ' : ' + r(b);
      else if (nm === 'ABS' || nm === 'SNAP') e = nm + ' ' + r(a);
      else if (nm === 'HASH') e = 'DICE ' + r(a) + ', ' + r(b);
      else e = nm + ' ' + r(a) + ', ' + r(b);
      return String(i + 1).padStart(2, ' ') + '  ' + r(d) + ' = ' + e;
    });
  }

  // ---- the nodes. Each has one output (v) but the two ends; an input not wired takes the param of its name, or 0.
  /** @type {(group: string, ins: string[], about: string, params?: [string, number, number, number][]) => MicroNodeType} */
  const N = (group, ins, about, params = []) => ({ group, ins: ins.map(i => /** @type {[string, 'a']} */ ([i, 'a'])), outs: group === 'IO' ? [] : [['v', 'a']], params, about });
  const BIG = 100000;
  const two = /** @type {[string, number, number, number][]} */ ([['a', 0, -BIG, BIG], ['b', 0, -BIG, BIG]]);
  const NODES = /** @type {Record<string, MicroNodeType>} */ ({
    OUT: N('IO', ['note', 'vel', 'shift', 'len'], 'THE NOTE IT BECOMES: ITS NOTE (OFF 0 TO 127: NONE), VELOCITY (0: NONE), A SHIFT AND A LENGTH IN TWELFTHS OF A STEP. NOT WIRED: AS IT CAME'),
    MAKE: N('IO', ['note', 'vel', 'shift', 'len'], 'A NOTE MADE ON THIS STEP: ITS NOTE (OFF 0 TO 127: NONE), VELOCITY, A SHIFT AND A LENGTH IN TWELFTHS OF A STEP'),
    NOTE: N('NOTE', [], 'THE NOTE GOING PAST (ON DRUMS, ITS PAD)'),
    VELOCITY: N('NOTE', [], 'ITS VELOCITY, 1 TO 127'),
    START: N('NOTE', [], 'WHERE IT STARTS IN THE BAR, IN TWELFTHS OF A STEP (A STEP IS 12)'),
    LENGTH: N('NOTE', [], 'HOW LONG IT IS, IN TWELFTHS OF A STEP'),
    INDEX: N('NOTE', [], 'WHICH NOTE OF THE BAR IT IS, 0 THE FIRST (MAKING NOTES: THE STEP)'),
    COUNT: N('NOTE', [], 'HOW MANY NOTES THE BAR HAS (MAKING NOTES: ITS STEPS)'),
    ACCENT: N('NOTE', [], '1 IF IT IS ACCENTED'),
    BAR: N('SONG', [], 'THE BAR, COUNTED FROM THE START'),
    STEPS: N('SONG', [], 'THE STEPS IN A BAR'),
    ROOT: N('SONG', [], 'THE ROOT OF THE CHORD THERE, 0 (C) TO 11'),
    SETTING: N('SONG', [], 'ONE OF THE MANGLE\'S FOUR SETTINGS, 0 TO 127', [['k', 0, 0, 3]]),
    NUMBER: N('SONG', [], 'A NUMBER', [['v', 1, -BIG, BIG]]),
    ADD: N('MATHS', ['a', 'b'], 'A + B', two), SUB: N('MATHS', ['a', 'b'], 'A - B', two), MULT: N('MATHS', ['a', 'b'], 'A x B', two),
    DIV: N('MATHS', ['a', 'b'], 'A / B, WHOLE (0 FOR B 0)', [['a', 0, -BIG, BIG], ['b', 1, -BIG, BIG]]),
    MOD: N('MATHS', ['a', 'b'], 'A MOD B: WHAT IS LEFT, ROUND AND ROUND', [['a', 0, -BIG, BIG], ['b', 12, -BIG, BIG]]),
    MIN: N('MATHS', ['a', 'b'], 'THE SMALLER', two), MAX: N('MATHS', ['a', 'b'], 'THE LARGER', two),
    ABS: N('MATHS', ['a'], 'THE SIZE, NEVER BELOW 0'),
    LESS: N('LOGIC', ['a', 'b'], '1 WHERE A IS BELOW B, ELSE 0', two),
    SAME: N('LOGIC', ['a', 'b'], '1 WHERE A IS B, ELSE 0', two),
    PICK: N('LOGIC', ['if', 'a', 'b'], 'A WHERE IF IS NOT 0, ELSE B', [['if', 0, -BIG, BIG], ['a', 0, -BIG, BIG], ['b', 0, -BIG, BIG]]),
    AND: N('LOGIC', ['a', 'b'], 'THE BITS IN BOTH', two), OR: N('LOGIC', ['a', 'b'], 'THE BITS IN EITHER', two), XOR: N('LOGIC', ['a', 'b'], 'THE BITS IN ONE', two),
    SHIFT: N('LOGIC', ['a'], 'A MOVED N BITS: LEFT FOR N ABOVE 0, RIGHT BELOW', [['n', 1, -31, 31]]),
    DICE: N('MUSIC', ['a', 'b'], 'A THROW OF THE DICE, 0 TO 99: THE SAME FOR THE SAME A AND B IN THE SAME BAR, SO A BAR PLAYS THE SAME EACH TIME', two),
    SNAP: N('MUSIC', ['a'], 'A NOTE MOVED INTO THE SONG\'S SCALE (THE NEAREST, DOWN FIRST)'),
    DEGREES: N('MUSIC', ['a', 'b'], 'A NOTE MOVED B STEPS OF THE SCALE: UP, OR DOWN BELOW 0', [['a', 60, -BIG, BIG], ['b', 2, -64, 64]]),
    TONE: N('MUSIC', ['a', 'b'], 'THE CHORD\'S TONE B (0 ITS ROOT, THEN UP IN ORDER) AT OR ABOVE NOTE A', [['a', 48, -BIG, BIG], ['b', 0, -64, 64]]),
  });
  const SOURCE_IN = /** @type {Record<string, number>} */ ({ NOTE: 0, VELOCITY: 1, START: 2, LENGTH: 3, INDEX: 4, COUNT: 5, BAR: 6, STEPS: 7, ROOT: 8, ACCENT: 9 });
  const BIN = /** @type {Record<string, string>} */ ({ ADD: 'ADD', SUB: 'SUB', MULT: 'MUL', DIV: 'DIV', MOD: 'MOD', MIN: 'MIN', MAX: 'MAX', LESS: 'LT', SAME: 'EQ', AND: 'AND', OR: 'OR', XOR: 'XOR', DICE: 'HASH', DEGREES: 'DEG', TONE: 'TONE' });
  const NOTE_ONLY = ['NOTE', 'VELOCITY', 'LENGTH', 'ACCENT'];

  /**
   * A graph compiled: { ok, prog, error }. Its end says what it is: OUT a rewriter (REW, once a note going past), MAKE a
   * generator (GEN, once a step). The program: { kind, nm, name }. R0..R3 are the note it makes (as it came, until set).
   */
  function compile(/** @type {MicroGraph} */ graph, /** @type {string} */ name) {
    const err = (/** @type {string} */ e) => ({ ok: false, error: e, prog: null });
    if (!graph || !Array.isArray(graph.nodes)) return err('NO GRAPH');
    const nodes = new Map();
    for (const n of graph.nodes) {
      if (!n || !NODES[n.type]) return err('A NODE OF NO KNOWN TYPE: ' + (n && n.type));
      if (nodes.has(n.id)) return err('TWO NODES CALLED ' + n.id);
      nodes.set(n.id, n);
    }
    const ends = graph.nodes.filter(n => n.type === 'OUT' || n.type === 'MAKE');
    if (ends.length !== 1) return err(ends.length ? 'ONE END AT MOST: OUT OR MAKE' : 'NO OUT');
    const end = ends[0], kind = end.type === 'MAKE' ? 'GEN' : 'REW';
    const feeds = new Map();
    for (const w of graph.wires || []) {
      const a = nodes.get(w.from), b = nodes.get(w.to);
      if (!a || !b) return err('A CABLE TO NOWHERE');
      const i = typeof w.in === 'number' ? w.in : NODES[b.type].ins.findIndex(q => q[0] === w.in);
      if (i < 0 || i >= NODES[b.type].ins.length || !NODES[a.type].outs.length) return err('A CABLE TO NO SOCKET');
      if (feeds.has(b.id + ':' + i)) return err('TWO CABLES INTO ' + b.type + "'S " + NODES[b.type].ins[i][0].toUpperCase());
      feeds.set(b.id + ':' + i, a);
    }
    /** @type {MicroNode[]} */ const order = [];
    const state = new Map();
    const visit = (/** @type {MicroNode} */ n) => {
      if (state.get(n.id) === 2) return;
      if (state.get(n.id) === 1) throw new Error('A LOOP: A NOTE CANNOT READ WHAT IT BECOMES');
      state.set(n.id, 1);
      NODES[n.type].ins.forEach((_, i) => { const f = feeds.get(n.id + ':' + i); if (f) visit(f); });
      state.set(n.id, 2); order.push(n);
    };
    try { visit(end); } catch (e) { return err(/** @type {Error} */ (e).message); }
    if (kind === 'GEN') { const bad = order.find(n => NOTE_ONLY.includes(n.type)); if (bad) return err('MAKING NOTES, THERE IS NO NOTE GOING PAST: NO ' + bad.type); }
    const P = (/** @type {MicroNode} */ n, /** @type {string} */ nm) => { const d = NODES[n.type].params.find(q => q[0] === nm); const v = n.p && n.p[nm] != null ? +n.p[nm] : d ? d[1] : 0; return Math.round(d ? clamp(v, d[2], d[3]) : v) | 0; };
    const uses = new Map();
    for (const n of order) NODES[n.type].ins.forEach((_, i) => { const f = feeds.get(n.id + ':' + i); if (f) uses.set(f.id, (uses.get(f.id) || 0) + 1); });
    /** @type {number[][]} */ const nm = [];
    const free = Array.from({ length: REGS - 4 }, (_, i) => REGS - 1 - i); // (R4..R15; R0..R3 the note, set at the end)
    const regOf = new Map();
    const take = () => { const r = free.pop(); if (r == null) throw new Error('TOO MANY VALUES AT ONCE: 12 AT MOST'); return r; };
    const emit = (/** @type {string} */ op, /** @type {number} */ d, a = 0, b = 0, imm = 0) => { if (nm.length >= MAX) throw new Error('MORE THAN 32 STEPS'); nm.push([IDX[op], d, a, b, imm | 0]); };
    try {
      for (const n of order) {
        const T = n.type, temps = /** @type {number[]} */ ([]);
        if (n === end) { NODES[T].ins.forEach((_, i) => { const f = feeds.get(n.id + ':' + i); if (f) emit('MAX', i, regOf.get(f.id), regOf.get(f.id)); }); break; }
        const input = (/** @type {number} */ i) => {
          const f = feeds.get(n.id + ':' + i);
          if (f) return regOf.get(f.id);
          const r = take(); temps.push(r); emit('CONST', r, 0, 0, P(n, NODES[T].ins[i][0])); return r;
        };
        const ins = NODES[T].ins.map((_, i) => input(i));
        const release = () => {
          temps.forEach(r => free.push(r));
          NODES[T].ins.forEach((_, i) => { const f = feeds.get(n.id + ':' + i); if (!f) return; const u = uses.get(f.id) - 1; uses.set(f.id, u); if (!u) free.push(regOf.get(f.id)); });
        };
        let d;
        if (SOURCE_IN[T] != null) { d = take(); emit('IN', d, 0, 0, SOURCE_IN[T]); }
        else if (T === 'SETTING') { d = take(); emit('IN', d, 0, 0, 10 + P(n, 'k')); }
        else if (T === 'NUMBER') { d = take(); emit('CONST', d, 0, 0, P(n, 'v')); }
        else {
          release(); d = take();
          if (BIN[T]) emit(BIN[T], d, ins[0], ins[1]);
          else if (T === 'ABS' || T === 'SNAP') emit(T, d, ins[0]);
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
    if (!nm.length) emit('MAX', 0, 0, 0); // (an OUT with nothing wired: the note as it came)
    const prog = { name: String(name || 'MANGLE').toUpperCase().slice(0, 24), kind, nm };
    const v = verify(prog);
    if (!v.ok) return { ok: false, error: v.error, prog };
    return { ok: true, error: '', prog };
  }

  // ---- the machine's own mangles, as patches: the ones a note in and a note out can say (EUCLID and ACID make notes
  // a step at a time; OCTAVE, VELOCITY, THIN, HUMANIZE and SCALE change each going past). Their settings are the
  // mangle's, on the four knobs; their dice are the microcode's, so they are the machine's in what they do, not
  // note for note. The mangles that make more than one note of one (CHORD, HARMONY, ROLL, ECHO, SPLIT), hold notes (ARP)
  // or read the whole bar (JOIN, STRUM, DEVELOP) are past what this microcode says.
  /** @type {(knobs: string[], defaults: number[], about: string, nodes: [string, string, number, number, Record<string, number>?][], wires: [string, string, string, string][]) => { graph: MicroGraph, about: string, defaults: number[] }} */
  const G = (knobs, defaults, about, nodes, wires) => ({ about, defaults, graph: /** @type {MicroGraph} */ ({ knobs, nodes: nodes.map(([id, type, x, y, p]) => ({ id, type, x, y, p: Object.assign({}, p || {}) })), wires: wires.map(([from, out, to, inp]) => ({ from, out, to, in: inp })) }) });
  const OWN = /** @type {Record<string, { graph: MicroGraph, about: string, defaults: number[] }>} */ ({
    // a hit where (step x hits) mod length is below hits: the hits spread as evenly as they go (3 in 8: the tresillo)
    EUCLID: G(['HITS', 'LENGTH', 'TURN', 'NOTE'], [3, 8, 0, 36], 'HITS SPREAD AS EVENLY AS THEY GO OVER A LENGTH OF STEPS, TURNED: THE RHYTHMS OF THE WORLD',
      [['i', 'INDEX', 30, 20], ['rot', 'SETTING', 30, 80, { k: 2 }], ['s', 'ADD', 150, 40], ['len', 'SETTING', 30, 150, { k: 1 }], ['m', 'MOD', 270, 70], ['hits', 'SETTING', 30, 220, { k: 0 }],
        ['mh', 'MULT', 390, 110], ['m2', 'MOD', 510, 110], ['hit', 'LESS', 630, 150], ['nt', 'SETTING', 510, 230, { k: 3 }], ['p', 'PICK', 750, 170, { b: -1 }], ['out', 'MAKE', 870, 170]],
      [['i', 'v', 's', 'a'], ['rot', 'v', 's', 'b'], ['s', 'v', 'm', 'a'], ['len', 'v', 'm', 'b'], ['m', 'v', 'mh', 'a'], ['hits', 'v', 'mh', 'b'], ['mh', 'v', 'm2', 'a'], ['len', 'v', 'm2', 'b'],
        ['m2', 'v', 'hit', 'a'], ['hits', 'v', 'hit', 'b'], ['hit', 'v', 'p', 'if'], ['nt', 'v', 'p', 'a'], ['p', 'v', 'out', 'note']]),
    // a line in the scale from the dice: a note where they fall under DENSITY, its pitch over RANGE above LOW, some accented
    ACID: G(['DENSITY', 'RANGE', 'LOW', 'ACCENT'], [60, 12, 36, 30], 'A LINE FROM THE DICE, IN THE SCALE: NOTES WHERE THEY FALL UNDER DENSITY, OVER RANGE ABOVE LOW, SOME ACCENTED',
      [['i', 'INDEX', 30, 20], ['d1', 'DICE', 150, 20, { b: 1 }], ['den', 'SETTING', 30, 90, { k: 0 }], ['on', 'LESS', 270, 40], ['d2', 'DICE', 150, 160, { b: 2 }], ['rng', 'SETTING', 30, 220, { k: 1 }],
        ['mr', 'MULT', 270, 180], ['dv', 'DIV', 390, 180, { b: 100 }], ['low', 'SETTING', 270, 260, { k: 2 }], ['n', 'ADD', 510, 200], ['sn', 'SNAP', 630, 200], ['p', 'PICK', 750, 120, { b: -1 }],
        ['d3', 'DICE', 150, 320, { b: 3 }], ['acc', 'SETTING', 30, 360, { k: 3 }], ['ac', 'LESS', 390, 330], ['v', 'PICK', 630, 330, { a: 127, b: 90 }], ['out', 'MAKE', 870, 200]],
      [['i', 'v', 'd1', 'a'], ['d1', 'v', 'on', 'a'], ['den', 'v', 'on', 'b'], ['i', 'v', 'd2', 'a'], ['d2', 'v', 'mr', 'a'], ['rng', 'v', 'mr', 'b'], ['mr', 'v', 'dv', 'a'], ['dv', 'v', 'n', 'a'], ['low', 'v', 'n', 'b'],
        ['n', 'v', 'sn', 'a'], ['on', 'v', 'p', 'if'], ['sn', 'v', 'p', 'a'], ['i', 'v', 'd3', 'a'], ['d3', 'v', 'ac', 'a'], ['acc', 'v', 'ac', 'b'], ['ac', 'v', 'v', 'if'], ['p', 'v', 'out', 'note'], ['v', 'v', 'out', 'vel']]),
    // up (or down) by OCTAVES x 12 where the dice fall under CHANCE
    OCTAVE: G(['CHANCE', 'OCTAVES', 'K3', 'K4'], [50, 1, 0, 0], 'SOME NOTES AN OCTAVE OR TWO AWAY: WHERE THE DICE FALL UNDER CHANCE',
      [['n', 'NOTE', 30, 20], ['i', 'INDEX', 30, 80], ['d', 'DICE', 150, 80], ['ch', 'SETTING', 30, 150, { k: 0 }], ['go', 'LESS', 270, 110], ['oc', 'SETTING', 30, 220, { k: 1 }], ['o12', 'MULT', 150, 220, { b: 12 }],
        ['up', 'ADD', 270, 30], ['p', 'PICK', 390, 70], ['out', 'OUT', 510, 70]],
      [['i', 'v', 'd', 'a'], ['d', 'v', 'go', 'a'], ['ch', 'v', 'go', 'b'], ['oc', 'v', 'o12', 'a'], ['n', 'v', 'up', 'a'], ['o12', 'v', 'up', 'b'], ['go', 'v', 'p', 'if'], ['up', 'v', 'p', 'a'], ['n', 'v', 'p', 'b'], ['p', 'v', 'out', 'note']]),
    // an accent every so many steps, the rest softer
    VELOCITY: G(['EVERY', 'ACCENT', 'THE REST', 'K4'], [4, 120, 80, 0], 'AN ACCENT EVERY SO MANY STEPS, THE REST SOFTER',
      [['s', 'START', 30, 20], ['ev', 'SETTING', 30, 80, { k: 0 }], ['e12', 'MULT', 150, 80, { b: 12 }], ['m', 'MOD', 270, 40], ['z', 'SAME', 390, 40, { b: 0 }], ['ac', 'SETTING', 270, 140, { k: 1 }],
        ['rest', 'SETTING', 270, 200, { k: 2 }], ['p', 'PICK', 510, 100], ['out', 'OUT', 630, 100]],
      [['ev', 'v', 'e12', 'a'], ['s', 'v', 'm', 'a'], ['e12', 'v', 'm', 'b'], ['m', 'v', 'z', 'a'], ['z', 'v', 'p', 'if'], ['ac', 'v', 'p', 'a'], ['rest', 'v', 'p', 'b'], ['p', 'v', 'out', 'vel']]),
    // notes dropped where the dice fall under CHANCE, but on the beat
    THIN: G(['CHANCE', 'K2', 'K3', 'K4'], [30, 0, 0, 0], 'NOTES DROPPED WHERE THE DICE FALL UNDER CHANCE: NEVER ONE ON THE BEAT',
      [['n', 'NOTE', 30, 20], ['i', 'INDEX', 30, 80], ['d', 'DICE', 150, 80], ['ch', 'SETTING', 30, 150, { k: 0 }], ['go', 'LESS', 270, 110], ['s', 'START', 30, 220], ['m', 'MOD', 150, 220, { b: 48 }],
        ['drop', 'MIN', 270, 200], ['p', 'PICK', 510, 80, { a: -1 }], ['out', 'OUT', 630, 80]],
      [['i', 'v', 'd', 'a'], ['d', 'v', 'go', 'a'], ['ch', 'v', 'go', 'b'], ['s', 'v', 'm', 'a'], ['m', 'v', 'drop', 'a'], ['go', 'v', 'drop', 'b'],
        ['drop', 'v', 'p', 'if'], ['n', 'v', 'p', 'b'], ['p', 'v', 'out', 'note']]),
    // each note a little early or late, a little louder or softer
    HUMANIZE: G(['TIME', 'VELOCITY', 'K3', 'K4'], [12, 20, 0, 0], 'EACH NOTE A LITTLE EARLY OR LATE, A LITTLE LOUDER OR SOFTER: TIME IN TWELFTHS OF A STEP, BOTH WAYS',
      [['i', 'INDEX', 30, 20], ['d1', 'DICE', 150, 20, { b: 1 }], ['c1', 'SUB', 270, 20, { b: 50 }], ['tm', 'SETTING', 150, 90, { k: 0 }], ['m1', 'MULT', 390, 40], ['s', 'DIV', 510, 40, { b: 100 }],
        ['d2', 'DICE', 150, 160, { b: 2 }], ['c2', 'SUB', 270, 160, { b: 50 }], ['vv', 'SETTING', 150, 230, { k: 1 }], ['m2', 'MULT', 390, 180], ['dv', 'DIV', 510, 180, { b: 100 }], ['v', 'VELOCITY', 510, 250],
        ['nv', 'ADD', 630, 200], ['nv1', 'MAX', 750, 200, { b: 1 }], ['out', 'OUT', 870, 110]],
      [['i', 'v', 'd1', 'a'], ['d1', 'v', 'c1', 'a'], ['c1', 'v', 'm1', 'a'], ['tm', 'v', 'm1', 'b'], ['m1', 'v', 's', 'a'], ['i', 'v', 'd2', 'a'], ['d2', 'v', 'c2', 'a'], ['c2', 'v', 'm2', 'a'], ['vv', 'v', 'm2', 'b'],
        ['m2', 'v', 'dv', 'a'], ['v', 'v', 'nv', 'a'], ['dv', 'v', 'nv', 'b'], ['nv', 'v', 'nv1', 'a'], ['s', 'v', 'out', 'shift'], ['nv1', 'v', 'out', 'vel']]),
    // every note into the song's scale
    SCALE: G(['K1', 'K2', 'K3', 'K4'], [0, 0, 0, 0], 'EVERY NOTE MOVED INTO THE SONG\'S SCALE, THE NEAREST',
      [['n', 'NOTE', 30, 20], ['sn', 'SNAP', 150, 20], ['out', 'OUT', 270, 20]], [['n', 'v', 'sn', 'a'], ['sn', 'v', 'out', 'note']]),
  });

  window.S88Note = { OPS, INS, KINDS, REGS, MAX, NODES, verify, run, listing, compile, hash32, OWN };
})();
