// STELLATE 88 system software: SPL, the Stellate Programming Language (roadmap 5; docs/STELLATE88.md 53 and 54).
// A line language over the core's commands, not over the song's data: each statement a command by its id with its
// arguments, so every guard, refusal and tip holds, and a feature is scriptable the day its command exists. Around
// the commands, a small language for the machine's algorithms (54): variables, lists and maps, functions, loops,
// libraries, a random source that is the same each run, and reads of the song. Sandboxed (no JavaScript: commands,
// reads and the language only); run off the audio thread (the microcode is the real-time layer). Versioned: a script
// says what it is written in with its first line, `spl 1` or `spl 2`, or is taken as the newest. SPL 1 stays as it was
// frozen (2 is a superset: a script written in 1 runs the same in 2); `spl 1` refuses what 2 added.
//
//   # a comment                          (to the end of the line)
//   let n = 4                            a variable: a number, a string, true, false, none, a list or a map
//   n = n + 1                            set again; xs[2] = 5, m.name = "A", m["two words"] = 1 (2)
//   song.bpm value=124                   a command: its id, then name=value arguments (an expression each)
//   repeat 4 as i ... end                a loop (i 0 to 3); `repeat n` without a name
//   for x in xs as i ... end             each item of a list (a string's letters, a map's names) (2)
//   while n < 10 ... end                 a loop while it holds; break and continue in any loop (2)
//   if n > 2 ... else ... end            a choice
//   def f(a, b) ... return a + b end     a function (2); called as f(1, 2), alone on a line or in an expression
//   use "euclid"                         a library's functions (2), from the host (ui/spl/euclid.spl)
//   say "BARS " + n                      a line to the output
//   fail "WHY"                           stop here, with why
//   let m = {a: 1,                       a bracket left open goes on to the next lines, until it closes (2)
//            b: [2, 3]}
//
// Expressions: numbers, "strings", true, false, none, names; [lists], {maps: 1, "of names": 2}; x[i], x.name;
// + - * / % (+ joins strings and lists), == != < <= > >=, and or not, parentheses; the functions of FUNCS and the
// script's own; reads of the song (song.bpm, song.tracks[2].name: a copy, never the song itself) and of where the
// machine is (here.track, here.page: what is chosen, from the host). A run stops at
// the first line that fails (a command refused says why, as the page would), or past its bounds (steps, commands, a
// list's length, how deep the calls go). The host gives the commands (exec, has, check, whyNot), the song and the
// libraries (lib); nothing else is reached. Defines window.S88Spl.
(function () {
  'use strict';
  const VERSION = 2, MAX_STEPS = 200000, MAX_CMDS = 5000, MAX_LOOP = 4096, MAX_LEN = 65536, MAX_DEPTH = 64, MAX_LIBS = 32;
  const BAD_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
  const KW1 = ['let', 'repeat', 'as', 'end', 'if', 'else', 'say', 'fail', 'and', 'or', 'not', 'true', 'false', 'spl', 'song'];
  const KW2 = ['for', 'in', 'while', 'break', 'continue', 'def', 'return', 'use', 'none', 'here'];
  const KEYWORDS = new Set(KW1.concat(KW2));
  // a word SPL keeps for itself, said as such where a name was wanted (break, list, type: not a name of the script's)
  /** @param {any} t @returns {string} */
  const reserved = t => !t || t.t !== 'id' ? '' : KEYWORDS.has(t.v) ? t.v.toUpperCase() + ' IS A RESERVED WORD: PICK ANOTHER NAME'
    : FUNCS.has(t.v) ? t.v.toUpperCase() + ' IS RESERVED (ONE OF SPL\'S OWN FUNCTIONS): PICK ANOTHER NAME' : '';
  // blocks written in a notation of their own (a MANGLE's formulas, os/core/spl-mangle.js): WORD NAME ... END, the lines
  // between kept as written and read by the block's reader into calls of a library's functions: { lib, calls: [[f, ...values]] }
  /** @type {Record<string, { read: (head: any[], lines: { line: number, text: string }[], line: number) => { lib: string, calls: any[][] } }>} */
  const BLOCKS = Object.create(null);

  // ---------------------------------------------------------------- the words of a line
  /** @param {string} s @param {number} line */
  function tokens(s, line) {
    const out = []; let i = 0;
    const err = (/** @type {string} */ m) => { throw spErr(line, m); };
    while (i < s.length) {
      const c = s[i];
      if (c === ' ' || c === '\t' || c === '\r') { ++i; continue; }
      if (c === '#') break;
      if (c === '"') {
        let j = i + 1, v = '';
        while (j < s.length && s[j] !== '"') { if (s[j] === '\\' && j + 1 < s.length) { const e = s[j + 1]; v += e === 'n' ? '\n' : e === 't' ? '\t' : e; j += 2; } else v += s[j++]; }
        if (j >= s.length) err('A STRING NOT CLOSED'); out.push({ t: 'str', v }); i = j + 1; continue;
      }
      const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
      if (num) { out.push({ t: 'num', v: +num[0] }); i += num[0].length; continue; }
      const id = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*/.exec(s.slice(i));
      if (id) { out.push({ t: 'id', v: id[0] }); i += id[0].length; continue; }
      const dot = /^\.([A-Za-z_][A-Za-z0-9_]*)/.exec(s.slice(i)); // (a part after ']' or ')': song.tracks[0].name)
      if (dot) { out.push({ t: 'dot', v: dot[1] }); i += dot[0].length; continue; }
      const op = /^(==|!=|<=|>=|[-+*/%<>()=,\[\]{}:])/.exec(s.slice(i));
      if (op) { out.push({ t: 'op', v: op[0] }); i += op[0].length; continue; }
      err('WHAT IS ' + c + '?');
    }
    return out;
  }
  /** how many brackets the words leave open @param {any[]} tk */
  const brackets = tk => tk.reduce((n, t) => n + (t.t !== 'op' ? 0 : '([{'.includes(t.v) ? 1 : ')]}'.includes(t.v) ? -1 : 0), 0);
  /** @param {number} line @param {string} m */
  function spErr(line, m) { const e = /** @type {Error & {line: number}} */ (new Error(m)); e.line = line; return e; }

  // ---------------------------------------------------------------- the functions every script has
  // a random source the same on every run (mulberry32), seeded by seed(n); a run starts at seed 88
  const RNG = { s: 88 };
  const rand = () => { let t = (RNG.s = (RNG.s + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const isNum = (/** @type {any} */ x) => typeof x === 'number', isList = Array.isArray, isMap = (/** @type {any} */ x) => x != null && typeof x === 'object' && !Array.isArray(x);
  const NUMS = /** @type {Record<string, (...a: number[]) => number>} */ ({ min: Math.min, max: Math.max, floor: Math.floor, round: Math.round, abs: Math.abs, ceil: Math.ceil,
    sqrt: Math.sqrt, sin: Math.sin, cos: Math.cos, tan: Math.tan, atan2: Math.atan2, exp: Math.exp, log: Math.log, pow: Math.pow, sign: Math.sign,
    clamp: (x, lo, hi) => Math.max(lo, Math.min(hi, x)), log2: Math.log2 });
  const V1_FUNCS = new Set(['min', 'max', 'floor', 'round', 'abs', 'len']);
  /** @type {Record<string, (line: number, ...a: any[]) => any>} */
  const MORE = {
    len: (l, x) => isList(x) || typeof x === 'string' ? x.length : isMap(x) ? Object.keys(x).length : 0,
    str: (l, x) => show(x), num: (l, x) => { const n = Number(x); if (!Number.isFinite(n)) throw spErr(l, 'NOT A NUMBER: ' + show(x)); return n; },
    upper: (l, s) => String(s).toUpperCase(), lower: (l, s) => String(s).toLowerCase(), trim: (l, s) => String(s).trim(),
    type: (l, x) => x == null ? 'none' : isList(x) ? 'list' : isMap(x) ? 'map' : typeof x === 'boolean' ? 'bool' : typeof x === 'number' ? 'number' : 'string',
    slice: (l, x, a, b) => { if (!isList(x) && typeof x !== 'string') throw spErr(l, 'SLICE WANTS A LIST OR A STRING'); return x.slice(a == null ? 0 : a, b == null ? undefined : b); },
    join: (l, x, sep) => { if (!isList(x)) throw spErr(l, 'JOIN WANTS A LIST'); return x.map(show).join(sep == null ? '' : String(sep)); },
    split: (l, s, sep) => cap(l, String(s).split(sep == null ? '' : String(sep))),
    keys: (l, m) => { if (!isMap(m)) throw spErr(l, 'KEYS WANTS A MAP'); return Object.keys(m); },
    has: (l, m, k) => isMap(m) ? Object.prototype.hasOwnProperty.call(m, String(k)) : isList(m) ? m.includes(k) : String(m).includes(String(k)),
    index: (l, x, v) => isList(x) ? x.indexOf(v) : String(x).indexOf(String(v)),
    push: (l, x, v) => { if (!isList(x)) throw spErr(l, 'PUSH WANTS A LIST'); if (x.length >= MAX_LEN) throw spErr(l, 'A LIST OF ' + MAX_LEN + ' AT MOST'); x.push(v); return x; },
    pop: (l, x) => { if (!isList(x)) throw spErr(l, 'POP WANTS A LIST'); return x.length ? x.pop() : null; },
    range: (l, a, b, st) => { if (b == null) { b = a; a = 0; } st = st == null ? 1 : st; if (!isNum(a) || !isNum(b) || !isNum(st) || st === 0) throw spErr(l, 'RANGE WANTS NUMBERS'); const o = []; for (let i = a; st > 0 ? i < b : i > b; i += st) { if (o.length >= MAX_LEN) throw spErr(l, 'A LIST OF ' + MAX_LEN + ' AT MOST'); o.push(i); } return o; },
    list: (l, n, v) => { if (!isNum(n) || n < 0 || n > MAX_LEN) throw spErr(l, 'A LIST OF 0 TO ' + MAX_LEN); return Array.from({ length: Math.floor(n) }, () => copy(v)); },
    sort: (l, x) => { if (!isList(x)) throw spErr(l, 'SORT WANTS A LIST'); return x.slice().sort((a, b) => isNum(a) && isNum(b) ? a - b : show(a) < show(b) ? -1 : show(a) > show(b) ? 1 : 0); },
    reverse: (l, x) => isList(x) ? x.slice().reverse() : String(x).split('').reverse().join(''),
    sum: (l, x) => { if (!isList(x) || !x.every(isNum)) throw spErr(l, 'SUM WANTS A LIST OF NUMBERS'); return x.reduce((a, b) => a + b, 0); },
    seed: (l, n) => { if (!isNum(n)) throw spErr(l, 'SEED WANTS A NUMBER'); RNG.s = n | 0; return null; },
    rand: () => rand(),
    randint: (l, a, b) => { if (!isNum(a) || !isNum(b)) throw spErr(l, 'RANDINT WANTS NUMBERS'); return a + Math.floor(rand() * (b - a + 1)); },
    pick: (l, x) => { if (!isList(x) || !x.length) throw spErr(l, 'PICK WANTS A LIST WITH SOMETHING IN IT'); return x[Math.floor(rand() * x.length)]; },
    copy: (l, x) => copy(x),
    fill: (l, d, g) => fill(l, d, g),
  };
  const FUNCS = new Set(Object.keys(NUMS).concat(Object.keys(MORE)));
  /** @param {number} l @param {any[]} x */
  const cap = (l, x) => { if (x.length > MAX_LEN) throw spErr(l, 'A LIST OF ' + MAX_LEN + ' AT MOST'); return x; };
  /** a value as words: what SAY prints @param {any} x @returns {string} */
  function show(x) {
    if (x == null) return 'none';
    if (isList(x)) return '[' + x.map(v => typeof v === 'string' ? JSON.stringify(v) : show(v)).join(', ') + ']';
    if (isMap(x)) return '{' + Object.keys(x).map(k => k + ': ' + (typeof x[k] === 'string' ? JSON.stringify(x[k]) : show(x[k]))).join(', ') + '}';
    return String(x);
  }
  /** a default filled in by what is given (a preset written as what differs from its kind's: ui/spl/presets.spl): maps
   * field by field, the default's fields first in its order, then the fields it lacks in the order given; lists place
   * by place, a place not given the default's; anything else what is given @param {number} l @param {any} d @param {any} g @returns {any} */
  function fill(l, d, g, n = 0) {
    if (n > 32) throw spErr(l, 'FILL GOES 32 DEEP AT MOST');
    if (isMap(d) && isMap(g)) {
      /** @type {Record<string, any>} */ const o = {};
      for (const k of Object.keys(d)) if (!BAD_KEYS.has(k)) o[k] = Object.prototype.hasOwnProperty.call(g, k) ? fill(l, d[k], g[k], n + 1) : copy(d[k]);
      for (const k of Object.keys(g)) if (!BAD_KEYS.has(k) && !Object.prototype.hasOwnProperty.call(d, k)) o[k] = copy(g[k]);
      return o;
    }
    if (isList(d) && isList(g)) return cap(l, g.map((v, i) => i < d.length ? fill(l, d[i], v, n + 1) : copy(v)).concat(d.slice(g.length).map(v => copy(v))));
    return copy(g);
  }
  /** a value copied all the way down (a read of the song; a list or map handed on by copy()) @param {any} x @returns {any} */
  function copy(x, d = 0) {
    if (x == null || typeof x !== 'object') return x === undefined ? null : x;
    if (d > 32) return null;
    if (isList(x)) return x.map(v => copy(v, d + 1));
    /** @type {Record<string, any>} */ const o = {}; for (const k of Object.keys(x)) if (!BAD_KEYS.has(k)) o[k] = copy(x[k], d + 1); return o;
  }

  // ---------------------------------------------------------------- expressions (a small Pratt parser)
  const PREC = { or: 1, and: 2, '==': 3, '!=': 3, '<': 4, '<=': 4, '>': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 };
  /** @param {any[]} tk @param {number} line @param {number} ver */
  function expr(tk, line, ver) {
    let p = 0;
    const peek = () => tk[p], next = () => tk[p++];
    const is = (/** @type {string} */ v) => peek() && (peek().t === 'op' || peek().t === 'id') && peek().v === v;
    const want = (/** @type {string} */ v) => { if (!is(v)) throw spErr(line, 'WANTED ' + v); ++p; };
    const two = (/** @type {string} */ what) => { if (ver < 2) throw spErr(line, what + ' IS SPL 2'); };
    /** the parts after a name or a value: [i] and .name @param {any} base @returns {any} */
    function postfix(base) {
      /** @type {any[]} */ const path = [];
      for (;;) { if (is('[')) { ++p; path.push(bin(0)); want(']'); } else if (peek() && peek().t === 'dot') path.push(next().v); else break; }
      if (!path.length) return base;
      if (base.k === 'read') { base.path = base.path.concat(path); return base; }
      two('A PART OF A VALUE'); return { k: 'get', a: base, path };
    }
    /** @returns {any} */
    function atom() {
      const t = next(); if (!t) throw spErr(line, 'AN EXPRESSION ENDS TOO SOON');
      if (t.t === 'num' || t.t === 'str') return { k: 'lit', v: t.v };
      if (t.t === 'op' && t.v === '(') { const e = bin(0); want(')'); return postfix(e); }
      if (t.t === 'op' && t.v === '-') return { k: 'neg', a: atom() };
      if (t.t === 'op' && t.v === '[') { two('A LIST'); const items = []; if (!is(']')) { items.push(bin(0)); while (is(',')) { ++p; if (is(']')) break; items.push(bin(0)); } } want(']'); return postfix({ k: 'list', items }); }
      if (t.t === 'op' && t.v === '{') {
        two('A MAP'); /** @type {[string, any][]} */ const kv = [];
        while (!is('}')) {
          const k = next(); if (!k || (k.t !== 'id' && k.t !== 'str') || (k.t === 'id' && k.v.includes('.'))) throw spErr(line, 'A MAP\'S NAMES ARE WORDS OR "STRINGS"');
          if (BAD_KEYS.has(k.v)) throw spErr(line, 'NO NAME ' + k.v); want(':'); kv.push([k.v, bin(0)]); if (!is('}')) want(',');
        }
        ++p; return postfix({ k: 'map', kv });
      }
      if (t.t === 'id' && t.v === 'not') return { k: 'not', a: bin(PREC.and) }; // (looser than a comparison: not a == b is not (a == b))
      if (t.t === 'id') {
        if (t.v === 'true' || t.v === 'false') return { k: 'lit', v: t.v === 'true' };
        if (t.v === 'none') { two('NONE'); return { k: 'lit', v: null }; }
        if (is('(')) { // a function: one of FUNCS, or the script's own
          ++p; const args = []; if (!is(')')) { args.push(bin(0)); while (is(',')) { ++p; args.push(bin(0)); } } want(')');
          if (t.v.includes('.') || KEYWORDS.has(t.v)) throw spErr(line, 'NO FUNCTION ' + t.v.toUpperCase());
          if (FUNCS.has(t.v) && (ver >= 2 || V1_FUNCS.has(t.v))) return postfix({ k: 'fn', f: t.v, args });
          if (ver < 2) throw spErr(line, 'NO FUNCTION ' + t.v.toUpperCase());
          return postfix({ k: 'call', f: t.v, args });
        }
        // a name, or a read of the song (song.a.b, then [i] and .c)
        const parts = t.v.split('.');
        if (parts[0] === 'song') return postfix({ k: 'read', path: parts.slice(1) });
        if (parts[0] === 'here') { two('HERE'); return postfix({ k: 'read', path: parts.slice(1), here: true }); }
        if (KEYWORDS.has(parts[0])) throw spErr(line, parts[0].toUpperCase() + ' IS A RESERVED WORD, NOT A NAME');
        if (parts.length > 1) { if (ver < 2) throw spErr(line, 'NO NAME ' + t.v.toUpperCase() + ' (A READ BEGINS WITH SONG)'); return postfix({ k: 'get', a: { k: 'var', n: parts[0] }, path: parts.slice(1) }); }
        return postfix({ k: 'var', n: t.v });
      }
      throw spErr(line, 'WHAT IS ' + String(t.v) + '?');
    }
    /** @param {number} min @returns {any} */
    function bin(min) {
      let a = atom();
      for (;;) {
        const t = peek(); if (!t || (t.t !== 'op' && t.t !== 'id')) break;
        const pr = /** @type {Record<string, number>} */ (PREC)[t.v]; if (pr == null || pr <= min) break;
        ++p; a = { k: 'bin', o: t.v, a, b: bin(pr) };
      }
      return a;
    }
    const e = bin(0);
    return { e, rest: tk.slice(p) };
  }

  // ---------------------------------------------------------------- statements
  /** @param {string} src @returns {{ ok: boolean, prog?: any[], defs?: Record<string, any>, uses?: string[], error?: string, line?: number, version: number }} */
  function parse(src) {
    const lines = String(src || '').split('\n'); let version = VERSION;
    /** @type {any[]} */ const root = [];
    /** @type {any[]} */ const stack = [{ body: root, kind: 'root', line: 0 }];
    /** @type {Record<string, any>} */ const defs = Object.create(null);
    /** @type {string[]} */ const uses = [];
    /** @type {any} */ let raw = null; // (inside a block of another notation: its lines as written, to its END)
    try {
      for (let n = 0; n < lines.length; ++n) {
        if (raw) {
          if (!/^\s*end\s*(#.*)?$/.test(lines[n])) { raw.lines.push({ line: n + 1, text: lines[n] }); continue; }
          const r = raw; raw = null; let made;
          try { made = BLOCKS[r.word].read(r.head, r.lines, r.line); } catch (e) { const x = /** @type {any} */ (e); if (!x.line) x.line = r.line; throw x; }
          if (!uses.includes(made.lib)) uses.push(made.lib);
          for (const [f, ...args] of made.calls) r.body.push({ k: 'expr', line: r.line, e: { k: 'call', f, args: args.map(v => ({ k: 'fn', f: 'copy', args: [{ k: 'lit', v }] })) } });
          continue;
        }
        const line = n + 1; let tk = tokens(lines[n], line);
        // (SPL 2: a line with a bracket still open goes on to the lines below it, until it closes: a map over many lines)
        if (version >= 2) for (let open = brackets(tk); open > 0;) {
          if (++n >= lines.length) throw spErr(line, 'A BRACKET NOT CLOSED');
          const more = tokens(lines[n], n + 1); tk = tk.concat(more); open += brackets(more);
        }
        if (!tk.length) continue;
        const top = stack[stack.length - 1], add = (/** @type {any} */ s) => { s.line = line; top.body.push(s); return s; };
        const w = tk[0], kw = (/** @type {string} */ v) => w.t === 'id' && w.v === v;
        const two = (/** @type {string} */ what) => { if (version < 2) throw spErr(line, what + ' IS SPL 2'); };
        const rest = (/** @type {any[]} */ r) => { if (r.length) throw spErr(line, 'MORE THAN WANTED: ' + r.map(x => x.v).join(' ')); };
        const ex = (/** @type {any[]} */ t) => expr(t, line, version);
        const name = (/** @type {any} */ t, /** @type {string} */ why) => { if (reserved(t)) throw spErr(line, reserved(t)); if (!t || t.t !== 'id' || t.v.includes('.')) throw spErr(line, why); return t.v; };
        const inLoop = () => stack.some(s => s.kind === 'loop'), inDef = () => stack.some(s => s.kind === 'def');
        if (kw('spl')) { if (n > 0 && root.length) throw spErr(line, 'SPL GOES ON THE FIRST LINE'); version = tk[1] && tk[1].t === 'num' ? tk[1].v : -1; if (version !== 1 && version !== 2) throw spErr(line, 'THIS MACHINE RUNS SPL 1 AND 2'); continue; }
        if (w.t === 'id' && BLOCKS[w.v] && tk[1] && (tk[1].t === 'id' || tk[1].t === 'str')) { two('A ' + w.v.toUpperCase() + ' BLOCK'); raw = { word: w.v, head: tk.slice(1), lines: [], line, body: top.body }; continue; }
        if (kw('end')) { if (stack.length === 1) throw spErr(line, 'END WITH NOTHING TO END'); rest(tk.slice(1)); stack.pop(); continue; }
        if (kw('else')) { if (top.kind !== 'if' || top.inElse) throw spErr(line, 'ELSE WITHOUT IF'); rest(tk.slice(1)); top.inElse = true; top.body = top.node.no; continue; }
        // a reserved word set as if it were a name: break = 1
        if (w.t === 'id' && KEYWORDS.has(w.v) && tk[1] && tk[1].t === 'op' && tk[1].v === '=') throw spErr(line, reserved(w));
        if (kw('let')) {
          if (tk[1] && tk[1].t === 'id' && KEYWORDS.has(tk[1].v)) throw spErr(line, reserved(tk[1]));
          if (!tk[1] || tk[1].t !== 'id' || KEYWORDS.has(tk[1].v) || tk[1].v.includes('.')) throw spErr(line, 'LET WANTS A NAME');
          if (!tk[2] || tk[2].v !== '=') throw spErr(line, 'LET WANTS =');
          const { e, rest: r } = ex(tk.slice(3)); rest(r); add({ k: 'let', n: tk[1].v, e }); continue;
        }
        if (kw('repeat')) {
          const { e, rest: r } = ex(tk.slice(1)); let as = null;
          if (r.length) { if (r[0].v === 'as' && r[1] && r[1].t === 'id' && KEYWORDS.has(r[1].v)) throw spErr(line, reserved(r[1])); if (r[0].v !== 'as' || !r[1] || r[1].t !== 'id' || KEYWORDS.has(r[1].v)) throw spErr(line, 'REPEAT N, OR REPEAT N AS A NAME'); as = r[1].v; rest(r.slice(2)); }
          const s = add({ k: 'repeat', e, as, body: [] }); stack.push({ body: s.body, kind: 'loop', what: 'REPEAT', line }); continue;
        }
        if (kw('for')) {
          two('FOR'); const v = name(tk[1], 'FOR WANTS A NAME: FOR X IN XS'); if (!tk[2] || tk[2].v !== 'in') throw spErr(line, 'FOR X IN XS');
          const { e, rest: r } = ex(tk.slice(3)); let as = null;
          if (r.length) { if (r[0].v !== 'as') throw spErr(line, 'FOR X IN XS, OR FOR X IN XS AS I'); as = name(r[1], 'AS WANTS A NAME'); rest(r.slice(2)); }
          const s = add({ k: 'for', v, e, as, body: [] }); stack.push({ body: s.body, kind: 'loop', what: 'FOR', line }); continue;
        }
        if (kw('while')) { two('WHILE'); const { e, rest: r } = ex(tk.slice(1)); rest(r); const s = add({ k: 'while', e, body: [] }); stack.push({ body: s.body, kind: 'loop', what: 'WHILE', line }); continue; }
        if (kw('break') || kw('continue')) { two(w.v.toUpperCase()); rest(tk.slice(1)); if (!inLoop()) throw spErr(line, w.v.toUpperCase() + ' OUTSIDE A LOOP'); add({ k: w.v }); continue; }
        if (kw('if')) {
          const { e, rest: r } = ex(tk.slice(1)); rest(r);
          const s = add({ k: 'if', e, yes: [], no: [] }); stack.push({ body: s.yes, kind: 'if', node: s, what: 'IF', line }); continue;
        }
        if (kw('def')) {
          two('DEF'); if (stack.length > 1) throw spErr(line, 'A FUNCTION IS MADE AT THE TOP, NOT INSIDE ANOTHER BLOCK');
          const f = name(tk[1], 'DEF WANTS A NAME'); if (defs[f]) throw spErr(line, f.toUpperCase() + ' IS MADE TWICE');
          if (!tk[2] || tk[2].v !== '(') throw spErr(line, 'DEF F(A, B)');
          /** @type {string[]} */ const ps = []; let i = 3;
          while (tk[i] && tk[i].v !== ')') { const pn = name(tk[i], 'A FUNCTION\'S INPUTS ARE NAMES'); if (ps.includes(pn)) throw spErr(line, pn.toUpperCase() + ' TWICE'); ps.push(pn); ++i; if (tk[i] && tk[i].v === ',') ++i; else if (!tk[i] || tk[i].v !== ')') throw spErr(line, 'DEF F(A, B)'); }
          if (!tk[i]) throw spErr(line, 'DEF F(A, B)'); rest(tk.slice(i + 1));
          const d = { k: 'def', f, ps, body: [], line }; defs[f] = d; stack.push({ body: d.body, kind: 'def', what: 'DEF', line }); continue;
        }
        if (kw('return')) { two('RETURN'); if (!inDef()) throw spErr(line, 'RETURN OUTSIDE A FUNCTION'); if (tk.length === 1) { add({ k: 'return', e: null }); continue; } const { e, rest: r } = ex(tk.slice(1)); rest(r); add({ k: 'return', e }); continue; }
        if (kw('use')) { two('USE'); if (stack.length > 1) throw spErr(line, 'USE GOES AT THE TOP'); if (!tk[1] || tk[1].t !== 'str' || !/^[a-z0-9-]{1,32}$/.test(tk[1].v)) throw spErr(line, 'USE "A-LIBRARY"'); rest(tk.slice(2)); if (!uses.includes(tk[1].v)) uses.push(tk[1].v); continue; }
        if (kw('say') || kw('fail')) { const { e, rest: r } = ex(tk.slice(1)); rest(r); add({ k: w.v, e }); continue; }
        // a function called on a line of its own: f(1, 2)
        if (w.t === 'id' && !w.v.includes('.') && !KEYWORDS.has(w.v) && tk[1] && tk[1].v === '(') { two('A CALL'); const { e, rest: r } = ex(tk); rest(r); add({ k: 'expr', e }); continue; }
        if (w.t === 'id' && (w.v.split('.')[0] === 'song' || w.v.split('.')[0] === 'here') && tk[1] && (tk[1].v === '=' || tk[1].v === '[' || tk[1].t === 'dot') && tk.some(t => t.t === 'op' && t.v === '=')) throw spErr(line, 'THE SONG CHANGES BY ITS COMMANDS, NOT BY =');
        // an assignment: x = 1; x[i] = 1; x.a.b = 1; x[i].a = 1 (a name, then its parts, then =)
        if (w.t === 'id' && !KEYWORDS.has(w.v.split('.')[0])) {
          const eq = tk.findIndex(t => t.t === 'op' && t.v === '=');
          const parts = w.v.split('.');
          if (eq === 1 && parts.length === 1) { const { e, rest: r } = ex(tk.slice(2)); rest(r); add({ k: 'set', n: w.v, e }); continue; }
          if (eq > 0 && (parts.length > 1 ? tk[1].v === '=' || tk[1].v === '[' || tk[1].t === 'dot' : tk[1].v === '[' || tk[1].t === 'dot')) {
            if (parts[0] === 'song') throw spErr(line, 'THE SONG CHANGES BY ITS COMMANDS, NOT BY =');
            two('SETTING A PART');
            const lhs = ex(tk.slice(0, eq)); rest(lhs.rest);
            if (lhs.e.k !== 'get') throw spErr(line, 'WHAT IS SET?');
            const { e, rest: r } = ex(tk.slice(eq + 1)); rest(r); add({ k: 'put', a: lhs.e.a, path: lhs.e.path, e }); continue;
          }
        }
        if (w.t === 'id' && w.v.includes('.')) {
          // a command: its id, then name=value pairs
          /** @type {Record<string, any>} */ const args = {}; let r = tk.slice(1);
          while (r.length) {
            if (r[0].t !== 'id' || !r[1] || r[1].v !== '=') throw spErr(line, 'A COMMAND\'S ARGUMENTS ARE NAME=VALUE');
            const nm = r[0].v; if (BAD_KEYS.has(nm)) throw spErr(line, 'NO ARGUMENT ' + nm);
            const { e, rest: rr } = ex(r.slice(2)); args[nm] = e; r = rr;
          }
          add({ k: 'cmd', id: w.v, args }); continue;
        }
        throw spErr(line, 'WHAT IS ' + String(w.v).toUpperCase() + '?');
      }
      if (raw) throw spErr(raw.line, raw.word.toUpperCase() + ' WITHOUT END');
      if (stack.length > 1) { const s = stack[stack.length - 1]; throw spErr(s.line, s.what + ' WITHOUT END'); }
    } catch (e) { const x = /** @type {any} */ (e); return { ok: false, error: x.message, line: x.line || 0, version }; }
    return { ok: true, prog: root, defs, uses, version };
  }

  // ---------------------------------------------------------------- running
  const BREAK = { s: 'break' }, CONTINUE = { s: 'continue' };
  /**
   * @param {string} src
   * @param {SplHost} host
   * @returns {Promise<SplResult>}
   */
  // sess (THE CONSOLE, spec 54): what lives from one line to the next, its names, functions, libraries and random
  // source; at the top a LET may name a name again
  /** @param {string} src @param {SplHost} host @param {SplSession} [sess] */
  async function run(src, host, sess) {
    const pr = parse(src), out = /** @type {string[]} */ ([]);
    if (!pr.ok) return { ok: false, error: pr.error, line: pr.line, out, cmds: 0, steps: 0 };
    /** @type {Record<string, any>} */ const defs = sess ? sess.defs : Object.create(null);
    // the libraries: each one's functions, and the ones it uses (a name the script makes again is the script's)
    /** @type {Set<string>} */ const loaded = sess ? sess.loaded : new Set();
    /** @param {string} lib @param {number} line */
    const load = async (lib, line) => {
      if (loaded.has(lib)) return; if (loaded.size >= MAX_LIBS) throw spErr(line, MAX_LIBS + ' LIBRARIES AT MOST'); loaded.add(lib);
      let text = host.lib ? host.lib(lib) : null; if (text && typeof text === 'object' && typeof text.then === 'function') text = await text; if (typeof text !== 'string') throw spErr(line, 'NO LIBRARY ' + lib.toUpperCase());
      const lp = parse(text); if (!lp.ok) throw spErr(line, 'LIBRARY ' + lib.toUpperCase() + ', LINE ' + lp.line + ': ' + lp.error);
      if ((lp.prog || []).length) throw spErr(line, 'LIBRARY ' + lib.toUpperCase() + ' DOES MORE THAN DEF AND USE');
      for (const u of lp.uses || []) await load(u, line);
      for (const f of Object.keys(lp.defs || {})) defs[f] = Object.assign({}, lp.defs[f], { lib });
    };
    try { for (const u of pr.uses || []) await load(u, 0); }
    catch (e) { const x = /** @type {any} */ (e); return { ok: false, error: x.message, line: x.line || 1, out, cmds: 0, steps: 0 }; }
    Object.assign(defs, pr.defs);
    RNG.s = sess ? sess.rng : 88;
    const top = sess ? sess.vars : new Map();
    let steps = 0, cmds = 0, depth = 0;
    const step = (/** @type {number} */ line) => { if (++steps > MAX_STEPS) throw spErr(line, 'MORE THAN ' + MAX_STEPS + ' STEPS'); };
    const truth = (/** @type {any} */ v) => !!v && v !== 0;
    /** a part of a list, a map or a string @param {any} v @param {any} k @param {number} line */
    const part = (v, k, line) => {
      if (typeof k === 'string' && BAD_KEYS.has(k)) throw spErr(line, 'NO SUCH PART: ' + k);
      if (v == null || typeof v !== 'object') { if (typeof v === 'string' && isNum(k)) return k >= 0 && k < v.length ? v[k] : null; return null; }
      if (isList(v) && k === 'length') return v.length;
      if (isList(v) && isNum(k) && k < 0) k = v.length + k;
      return Object.prototype.hasOwnProperty.call(v, k) ? v[k] : null;
    };
    /** @param {Map<string, any>} vars @param {any} e @param {number} line @returns {Promise<any>} */
    async function ev(vars, e, line) {
      switch (e.k) {
        case 'lit': return e.v;
        case 'var': if (!vars.has(e.n)) throw spErr(line, 'NO NAME ' + e.n.toUpperCase()); return vars.get(e.n);
        case 'neg': { const a = await ev(vars, e.a, line); if (!isNum(a)) throw spErr(line, 'MINUS WANTS A NUMBER'); return -a; }
        case 'not': return !truth(await ev(vars, e.a, line));
        case 'list': { const o = []; for (const x of e.items) o.push(await ev(vars, x, line)); return cap(line, o); }
        case 'map': { /** @type {Record<string, any>} */ const o = {}; for (const [k, x] of e.kv) o[k] = await ev(vars, x, line); return o; }
        case 'read': {
          let v = e.here ? (host.here ? host.here() : {}) : host.song();
          for (const seg of e.path) { v = part(v, typeof seg === 'string' ? seg : await ev(vars, seg, line), line); if (v == null) return null; }
          return copy(v);
        }
        case 'get': {
          let v = await ev(vars, e.a, line);
          for (const seg of e.path) { v = part(v, typeof seg === 'string' ? seg : await ev(vars, seg, line), line); if (v == null) return null; }
          return v;
        }
        case 'fn': {
          const a = []; for (const x of e.args) a.push(await ev(vars, x, line));
          if (e.f in NUMS) { if (!a.every(isNum)) throw spErr(line, e.f.toUpperCase() + ' WANTS NUMBERS'); return NUMS[e.f](...a); }
          return MORE[e.f](line, ...a);
        }
        case 'call': {
          const d = defs[e.f]; if (!d) throw spErr(line, 'NO FUNCTION ' + e.f.toUpperCase());
          if (e.args.length !== d.ps.length) throw spErr(line, e.f.toUpperCase() + ' TAKES ' + d.ps.length);
          const a = []; for (const x of e.args) a.push(await ev(vars, x, line));
          if (++depth > MAX_DEPTH) throw spErr(line, 'CALLS ' + MAX_DEPTH + ' DEEP AT MOST');
          try {
            const local = new Map(); d.ps.forEach((/** @type {string} */ p, /** @type {number} */ i) => local.set(p, a[i]));
            const r = await block(local, d.body);
            return r && r.ret ? r.v : null;
          } catch (x) { const er = /** @type {any} */ (x); if (d.lib && !er.lib) { er.message = er.message + ' (IN ' + d.lib.toUpperCase() + ', LINE ' + er.line + ')'; er.lib = 1; er.line = line; } throw er; }
          finally { --depth; }
        }
        case 'bin': {
          if (e.o === 'and') return truth(await ev(vars, e.a, line)) && truth(await ev(vars, e.b, line));
          if (e.o === 'or') return truth(await ev(vars, e.a, line)) || truth(await ev(vars, e.b, line));
          const a = await ev(vars, e.a, line), b = await ev(vars, e.b, line);
          if (e.o === '==') return a === b || (a == null && b == null);
          if (e.o === '!=') return !(a === b || (a == null && b == null));
          if (e.o === '+' && isList(a) && isList(b)) return cap(line, a.concat(b));
          if (e.o === '+' && (typeof a === 'string' || typeof b === 'string')) { const s = show(a) + show(b); if (s.length > MAX_LEN) throw spErr(line, 'A STRING OF ' + MAX_LEN + ' AT MOST'); return s; }
          if ((e.o === '<' || e.o === '>' || e.o === '<=' || e.o === '>=') && typeof a === 'string' && typeof b === 'string') return e.o === '<' ? a < b : e.o === '>' ? a > b : e.o === '<=' ? a <= b : a >= b;
          if (!isNum(a) || !isNum(b)) throw spErr(line, e.o + ' WANTS NUMBERS');
          switch (e.o) {
            case '+': return a + b; case '-': return a - b; case '*': return a * b;
            case '/': if (b === 0) throw spErr(line, 'DIVIDED BY 0'); return a / b;
            case '%': if (b === 0) throw spErr(line, 'DIVIDED BY 0'); return ((a % b) + b) % b;
            case '<': return a < b; case '<=': return a <= b; case '>': return a > b; case '>=': return a >= b;
          }
        }
      }
      throw spErr(line, 'WHAT IS THIS?');
    }
    /** a loop's body once: what it says to do next (break, continue, a return) @param {Map<string, any>} vars @param {any[]} body */
    // (each time round is a scope of its own: a LET inside is made anew each time, and gone after the loop)
    const once = async (vars, body) => { const before = new Set(vars.keys()); try { return await block(vars, body); } finally { for (const k of [...vars.keys()]) if (!before.has(k)) vars.delete(k); } };
    /** @param {Map<string, any>} vars @param {any[]} body @returns {Promise<any>} */
    async function block(vars, body) {
      for (const s of body) {
        step(s.line);
        switch (s.k) {
          case 'let': if (vars.has(s.n) && !(sess && vars === top)) throw spErr(s.line, s.n.toUpperCase() + ' IS ALREADY A NAME: SET IT WITHOUT LET'); vars.set(s.n, await ev(vars, s.e, s.line)); break;
          case 'set': if (!vars.has(s.n)) throw spErr(s.line, 'NO NAME ' + s.n.toUpperCase() + ': LET MAKES ONE'); vars.set(s.n, await ev(vars, s.e, s.line)); break;
          case 'put': {
            let v = await ev(vars, s.a, s.line);
            const keys = []; for (const seg of s.path) keys.push(typeof seg === 'string' ? seg : await ev(vars, seg, s.line));
            for (let i = 0; i < keys.length - 1; ++i) { v = part(v, keys[i], s.line); if (v == null) throw spErr(s.line, 'NOTHING AT ' + show(keys[i]).toUpperCase()); }
            let k = keys[keys.length - 1];
            if (typeof k === 'string' && BAD_KEYS.has(k)) throw spErr(s.line, 'NO SUCH PART: ' + k);
            if (isList(v)) { if (!isNum(k) || k !== Math.floor(k)) throw spErr(s.line, 'A LIST\'S PLACES ARE WHOLE NUMBERS'); if (k < 0) k = v.length + k; if (k < 0 || k >= v.length) throw spErr(s.line, 'NO PLACE ' + k + ' IN A LIST OF ' + v.length); }
            else if (!isMap(v)) throw spErr(s.line, 'ONLY A LIST OR A MAP HAS PARTS TO SET');
            else k = String(k);
            v[k] = await ev(vars, s.e, s.line); break;
          }
          case 'say': out.push(show(await ev(vars, s.e, s.line))); if (out.length > 2000) out.splice(0, out.length - 2000); break;
          case 'fail': throw spErr(s.line, show(await ev(vars, s.e, s.line)));
          case 'expr': await ev(vars, s.e, s.line); break;
          case 'break': return BREAK;
          case 'continue': return CONTINUE;
          case 'return': return { ret: true, v: s.e ? await ev(vars, s.e, s.line) : null };
          case 'if': { const r = await block(vars, truth(await ev(vars, s.e, s.line)) ? s.yes : s.no); if (r) return r; break; }
          case 'repeat': case 'for': case 'while': {
            const name = s.k === 'repeat' ? s.as : s.v, idx = s.k === 'for' ? s.as : null;
            const saved = [name, idx].filter(x => x != null).map(x => [x, vars.has(x), vars.get(x)]);
            let items = null, n = 0;
            if (s.k === 'repeat') {
              n = await ev(vars, s.e, s.line);
              if (!isNum(n) || !Number.isFinite(n) || n < 0) throw spErr(s.line, 'REPEAT WANTS A NUMBER, 0 OR MORE');
              if (n > MAX_LOOP) throw spErr(s.line, 'REPEAT ' + MAX_LOOP + ' AT MOST');
              n = Math.floor(n);
            } else if (s.k === 'for') {
              const xs = await ev(vars, s.e, s.line);
              items = isList(xs) ? xs.slice() : typeof xs === 'string' ? xs.split('') : isMap(xs) ? Object.keys(xs) : null;
              if (!items) throw spErr(s.line, 'FOR WANTS A LIST, A STRING OR A MAP'); n = items.length;
            }
            let res = null;
            for (let i = 0; s.k === 'while' ? truth(await ev(vars, s.e, s.line)) : i < n; ++i) {
              if (s.k === 'while') step(s.line);
              if (name != null) vars.set(name, items ? items[i] : i);
              if (idx != null) vars.set(idx, i);
              const r = await once(vars, s.body);
              if (r === BREAK) break;
              if (r && r.ret) { res = r; break; }
            }
            for (const [x, had, was] of saved) { if (had) vars.set(x, was); else vars.delete(x); }
            if (res) return res;
            break;
          }
          case 'cmd': {
            if (!host.has(s.id)) throw spErr(s.line, 'NO COMMAND ' + s.id);
            if (++cmds > MAX_CMDS) throw spErr(s.line, 'MORE THAN ' + MAX_CMDS + ' COMMANDS');
            /** @type {Record<string, any>} */ const a = {};
            for (const k of Object.keys(s.args)) a[k] = await ev(vars, s.args[k], s.line);
            const bad = host.check(s.id, a); if (bad.length) throw spErr(s.line, bad[0].toUpperCase());
            let r = host.exec(s.id, a);
            if (r && typeof r.then === 'function') r = await r;
            if (r === false) throw spErr(s.line, s.id + ' REFUSED' + ((w => w ? ': ' + w.toUpperCase() : '')(host.whyNot(s.id, a))));
            if (r === 'asked') throw spErr(s.line, s.id + ' ASKS FOR A VALUE: GIVE IT VALUE=');
            break;
          }
        }
      }
      return null;
    }
    try { await block(top, pr.prog || []); }
    catch (e) { const x = /** @type {any} */ (e); if (sess) sess.rng = RNG.s; return { ok: false, error: x.message, line: x.line || 0, out, cmds, steps }; }
    if (sess) sess.rng = RNG.s;
    return { ok: true, out, cmds, steps };
  }

  /** a console's session: run(line) keeps what each line made @param {SplHost} host */
  const session = host => { /** @type {SplSession} */ const sess = { vars: new Map(), defs: Object.create(null), loaded: new Set(), rng: 88 };
    return { run: (/** @type {string} */ src) => run(src, host, sess), names: () => [...sess.vars.keys()], funcs: () => Object.keys(sess.defs) }; };

  // ---------------------------------------------------------------- the editor's colours
  // A kind for each character of a script, for the editor to colour (never an error: a broken line is coloured as far
  // as it reads): 0 the rest, 1 a keyword, 2 a number, 3 a string, 4 a comment, 5 a command (a dotted name), 6 a
  // function of SPL's own, 7 a block's word (mangle). Inside a block of another notation the words are coloured alike.
  const PAINT = { kw: 1, num: 2, str: 3, rem: 4, cmd: 5, fn: 6, block: 7 };
  /** @param {string} src @returns {Uint8Array} */
  function paint(src) {
    const k = new Uint8Array(src.length); let i = 0, start = true;
    while (i < src.length) {
      const c = src[i];
      if (c === '\n') { start = true; ++i; continue; }
      if (c === ' ' || c === '\t' || c === '\r') { ++i; continue; }
      if (c === '#') { while (i < src.length && src[i] !== '\n') k[i++] = PAINT.rem; continue; }
      if (c === '"') { const a = i++; while (i < src.length && src[i] !== '"' && src[i] !== '\n') i += src[i] === '\\' ? 2 : 1; if (src[i] === '"') ++i; k.fill(PAINT.str, a, Math.min(i, src.length)); start = false; continue; }
      const rest = src.slice(i, i + 64);
      const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(rest);
      if (num) { k.fill(PAINT.num, i, i + num[0].length); i += num[0].length; start = false; continue; }
      const id = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*/.exec(rest);
      if (id) { const w = id[0], n = w.length;
        const kind = KEYWORDS.has(w) ? PAINT.kw : start && BLOCKS[w] ? PAINT.block : start && w.includes('.') ? PAINT.cmd : FUNCS.has(w) && src[i + n] === '(' ? PAINT.fn : 0;
        if (kind) k.fill(kind, i, i + n); i += n; start = false; continue; }
      ++i; start = false;
    }
    return k;
  }

  window.S88Spl = { VERSION, MAX_STEPS, MAX_CMDS, MAX_LOOP, MAX_LEN, MAX_DEPTH, FUNCS: [...FUNCS].sort(), KEYWORDS: [...KEYWORDS], parse, run, show, session, paint, block: (/** @type {string} */ word, /** @type {any} */ reader) => { BLOCKS[word] = reader; } };
})();
