// STELLATE 88 system software: SPL, the Stellate Programming Language, v1 (roadmap 5; docs/STELLATE88.md 53).
// A line language over the core's commands, not over the song's data: each statement a command by its id with its
// arguments, so every guard, refusal and tip holds, and a feature is scriptable the day its command exists. Around
// the commands: variables, arithmetic, bounded loops, IF, and reads of the song. Sandboxed (no JavaScript: commands
// and reads only); run off the audio thread (the microcode is the real-time layer). Versioned: SPL 1 is frozen at a
// release, as the microcode is; a script says which it is written in with its first line, `spl 1`, or is taken as 1.
//
//   # a comment                          (to the end of the line)
//   let n = 4                            a variable (a number, a string, true or false)
//   n = n + 1                            set again
//   song.bpm value=124                   a command: its id, then name=value arguments (an expression each)
//   repeat 4 as i ... end                a loop (i 0 to 3); `repeat n` without a name
//   if n > 2 ... else ... end            a choice
//   say "BARS " + n                      a line to the output
//   fail "WHY"                           stop here, with why
//
// Expressions: numbers, "strings", true, false, names; + - * / % (+ joins strings), == != < <= > >=, and or not,
// parentheses; min max floor round abs len; and reads of the song: song.bpm, song.tracks[2].name, len(song.tracks).
// A run stops at the first line that fails (a command refused says why, as the page would), after 10000 steps, or
// after 2000 commands. The host gives the commands (exec, has, check, whyNot) and the song; nothing else is reached.
// Defines window.S88Spl.
(function () {
  'use strict';
  const VERSION = 1, MAX_STEPS = 10000, MAX_CMDS = 2000, MAX_LOOP = 4096;
  const FUNCS = { min: Math.min, max: Math.max, floor: Math.floor, round: Math.round, abs: Math.abs };
  const KEYWORDS = new Set(['let', 'repeat', 'as', 'end', 'if', 'else', 'say', 'fail', 'and', 'or', 'not', 'true', 'false', 'spl', 'song']);
  const BAD_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

  // ---------------------------------------------------------------- the words of a line
  /** @param {string} s @param {number} line */
  function tokens(s, line) {
    const out = []; let i = 0;
    const err = (/** @type {string} */ m) => { throw spErr(line, m); };
    while (i < s.length) {
      const c = s[i];
      if (c === ' ' || c === '\t') { ++i; continue; }
      if (c === '#') break;
      if (c === '"') { let j = i + 1, v = ''; while (j < s.length && s[j] !== '"') { if (s[j] === '\\' && j + 1 < s.length) { v += s[j + 1]; j += 2; } else v += s[j++]; } if (j >= s.length) err('A STRING NOT CLOSED'); out.push({ t: 'str', v }); i = j + 1; continue; }
      const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
      if (num) { out.push({ t: 'num', v: +num[0] }); i += num[0].length; continue; }
      const id = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*/.exec(s.slice(i));
      if (id) { out.push({ t: 'id', v: id[0] }); i += id[0].length; continue; }
      const dot = /^\.([A-Za-z_][A-Za-z0-9_]*)/.exec(s.slice(i)); // (a part of a read after ']': song.tracks[0].name)
      if (dot) { out.push({ t: 'dot', v: dot[1] }); i += dot[0].length; continue; }
      const op = /^(==|!=|<=|>=|[-+*/%<>()=,\[\]])/.exec(s.slice(i));
      if (op) { out.push({ t: 'op', v: op[0] }); i += op[0].length; continue; }
      err('WHAT IS ' + c + '?');
    }
    return out;
  }
  /** @param {number} line @param {string} m */
  function spErr(line, m) { const e = /** @type {Error & {line: number}} */ (new Error(m)); e.line = line; return e; }

  // ---------------------------------------------------------------- expressions (a small Pratt parser)
  const PREC = { or: 1, and: 2, '==': 3, '!=': 3, '<': 4, '<=': 4, '>': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 };
  /** @param {any[]} tk @param {number} line */
  function expr(tk, line) {
    let p = 0;
    const peek = () => tk[p], next = () => tk[p++];
    const is = (/** @type {string} */ v) => peek() && (peek().t === 'op' || peek().t === 'id') && peek().v === v;
    const want = (/** @type {string} */ v) => { if (!is(v)) throw spErr(line, 'WANTED ' + v); ++p; };
    /** @returns {any} */
    function atom() {
      const t = next(); if (!t) throw spErr(line, 'AN EXPRESSION ENDS TOO SOON');
      if (t.t === 'num' || t.t === 'str') return { k: 'lit', v: t.v };
      if (t.t === 'op' && t.v === '(') { const e = bin(0); want(')'); return e; }
      if (t.t === 'op' && t.v === '-') return { k: 'neg', a: atom() };
      if (t.t === 'id' && t.v === 'not') return { k: 'not', a: bin(PREC.and) }; // (looser than a comparison: not a == b is not (a == b))
      if (t.t === 'id') {
        if (t.v === 'true' || t.v === 'false') return { k: 'lit', v: t.v === 'true' };
        if (is('(')) { // a function
          ++p; const args = []; if (!is(')')) { args.push(bin(0)); while (is(',')) { ++p; args.push(bin(0)); } } want(')');
          if (!(t.v in FUNCS) && t.v !== 'len') throw spErr(line, 'NO FUNCTION ' + t.v.toUpperCase());
          return { k: 'fn', f: t.v, args };
        }
        // a name, or a read of the song (song.a.b, then [i] and .c)
        const parts = t.v.split('.'); /** @type {any[]} */ const path = parts.slice(1);
        if (parts[0] === 'song') {
          for (;;) { if (is('[')) { ++p; path.push(bin(0)); want(']'); } else if (peek() && peek().t === 'dot') path.push(next().v); else break; }
          return { k: 'read', path };
        }
        if (parts.length > 1) throw spErr(line, 'NO NAME ' + t.v.toUpperCase() + ' (A READ BEGINS WITH SONG)');
        return { k: 'var', n: t.v };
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
  /** @param {string} src @returns {{ ok: boolean, prog?: any[], error?: string, line?: number, version: number }} */
  function parse(src) {
    const lines = String(src || '').split('\n'); let version = VERSION;
    /** @type {any[]} */ const root = [], stack = [{ body: root, kind: 'root', line: 0 }];
    try {
      for (let n = 0; n < lines.length; ++n) {
        const line = n + 1, tk = tokens(lines[n], line);
        if (!tk.length) continue;
        const top = stack[stack.length - 1], add = (/** @type {any} */ s) => { s.line = line; top.body.push(s); return s; };
        const w = tk[0];
        const rest = (/** @type {any[]} */ r) => { if (r.length) throw spErr(line, 'MORE THAN WANTED: ' + r.map(x => x.v).join(' ')); };
        if (w.t === 'id' && w.v === 'spl') { if (n > 0 && root.length) throw spErr(line, 'SPL GOES ON THE FIRST LINE'); version = tk[1] && tk[1].t === 'num' ? tk[1].v : -1; if (version !== VERSION) throw spErr(line, 'THIS MACHINE RUNS SPL ' + VERSION); continue; }
        if (w.t === 'id' && w.v === 'end') { if (stack.length === 1) throw spErr(line, 'END WITH NOTHING TO END'); rest(tk.slice(1)); stack.pop(); continue; }
        if (w.t === 'id' && w.v === 'else') { if (top.kind !== 'if' || top.inElse) throw spErr(line, 'ELSE WITHOUT IF'); rest(tk.slice(1)); top.inElse = true; top.body = top.node.no; continue; }
        if (w.t === 'id' && w.v === 'let') {
          if (!tk[1] || tk[1].t !== 'id' || KEYWORDS.has(tk[1].v) || tk[1].v.includes('.')) throw spErr(line, 'LET WANTS A NAME');
          if (!tk[2] || tk[2].v !== '=') throw spErr(line, 'LET WANTS =');
          const { e, rest: r } = expr(tk.slice(3), line); rest(r); add({ k: 'let', n: tk[1].v, e }); continue;
        }
        if (w.t === 'id' && w.v === 'repeat') {
          const { e, rest: r } = expr(tk.slice(1), line); let as = null;
          if (r.length) { if (r[0].v !== 'as' || !r[1] || r[1].t !== 'id' || KEYWORDS.has(r[1].v)) throw spErr(line, 'REPEAT N, OR REPEAT N AS A NAME'); as = r[1].v; rest(r.slice(2)); }
          const s = add({ k: 'repeat', e, as, body: [] }); stack.push({ body: s.body, kind: 'repeat', line }); continue;
        }
        if (w.t === 'id' && w.v === 'if') {
          const { e, rest: r } = expr(tk.slice(1), line); rest(r);
          const s = add({ k: 'if', e, yes: [], no: [] }); stack.push({ body: s.yes, kind: 'if', node: s, line }); continue;
        }
        if (w.t === 'id' && (w.v === 'say' || w.v === 'fail')) { const { e, rest: r } = expr(tk.slice(1), line); rest(r); add({ k: w.v, e }); continue; }
        if (w.t === 'id' && !KEYWORDS.has(w.v) && !w.v.includes('.') && tk[1] && tk[1].v === '=') { const { e, rest: r } = expr(tk.slice(2), line); rest(r); add({ k: 'set', n: w.v, e }); continue; }
        if (w.t === 'id' && w.v.includes('.')) {
          // a command: its id, then name=value pairs
          /** @type {Record<string, any>} */ const args = {}; let r = tk.slice(1);
          while (r.length) {
            if (r[0].t !== 'id' || !r[1] || r[1].v !== '=') throw spErr(line, 'A COMMAND\'S ARGUMENTS ARE NAME=VALUE');
            const name = r[0].v; if (BAD_KEYS.has(name)) throw spErr(line, 'NO ARGUMENT ' + name);
            const { e, rest: rr } = expr(r.slice(2), line); args[name] = e; r = rr;
          }
          add({ k: 'cmd', id: w.v, args }); continue;
        }
        throw spErr(line, 'WHAT IS ' + String(w.v).toUpperCase() + '?');
      }
      if (stack.length > 1) { const s = stack[stack.length - 1]; throw spErr(s.line, (s.kind === 'if' ? 'IF' : 'REPEAT') + ' WITHOUT END'); }
    } catch (e) { const x = /** @type {any} */ (e); return { ok: false, error: x.message, line: x.line || 0, version }; }
    return { ok: true, prog: root, version };
  }

  // ---------------------------------------------------------------- running
  /**
   * @param {string} src
   * @param {{ song: () => any, has: (id: string) => boolean, check: (id: string, args: any) => string[], exec: (id: string, args: any) => any, whyNot: (id: string, args: any) => string }} host
   * @returns {Promise<{ ok: boolean, error?: string, line?: number, out: string[], cmds: number, steps: number }>}
   */
  async function run(src, host) {
    const pr = parse(src), out = /** @type {string[]} */ ([]);
    if (!pr.ok) return { ok: false, error: pr.error, line: pr.line, out, cmds: 0, steps: 0 };
    /** @type {Map<string, any>} */ const vars = new Map();
    let steps = 0, cmds = 0;
    const step = (/** @type {number} */ line) => { if (++steps > MAX_STEPS) throw spErr(line, 'MORE THAN ' + MAX_STEPS + ' STEPS'); };
    /** @param {any} e @param {number} line @returns {any} */
    function ev(e, line) {
      switch (e.k) {
        case 'lit': return e.v;
        case 'var': if (!vars.has(e.n)) throw spErr(line, 'NO NAME ' + e.n.toUpperCase()); return vars.get(e.n);
        case 'neg': { const a = ev(e.a, line); if (typeof a !== 'number') throw spErr(line, 'MINUS WANTS A NUMBER'); return -a; }
        case 'not': return !truth(ev(e.a, line));
        case 'read': {
          let v = host.song();
          for (const seg of e.path) {
            const k = typeof seg === 'string' ? seg : ev(seg, line);
            if (typeof k === 'string' && BAD_KEYS.has(k)) throw spErr(line, 'NO SUCH PART: ' + k);
            if (v == null || typeof v !== 'object') return null;
            if (Array.isArray(v) && k === 'length') return v.length;
            v = Object.prototype.hasOwnProperty.call(v, k) ? v[k] : null;
          }
          return v != null && typeof v === 'object' ? (Array.isArray(v) ? v.slice() : Object.assign({}, v)) : v;
        }
        case 'fn': {
          const a = e.args.map((/** @type {any} */ x) => ev(x, line));
          if (e.f === 'len') { const x = a[0]; return Array.isArray(x) || typeof x === 'string' ? x.length : x && typeof x === 'object' ? Object.keys(x).length : 0; }
          if (!a.every((/** @type {any} */ x) => typeof x === 'number')) throw spErr(line, e.f.toUpperCase() + ' WANTS NUMBERS');
          return /** @type {any} */ (FUNCS)[e.f](...a);
        }
        case 'bin': {
          if (e.o === 'and') return truth(ev(e.a, line)) && truth(ev(e.b, line));
          if (e.o === 'or') return truth(ev(e.a, line)) || truth(ev(e.b, line));
          const a = ev(e.a, line), b = ev(e.b, line);
          if (e.o === '==') return a === b;
          if (e.o === '!=') return a !== b;
          if (e.o === '+' && (typeof a === 'string' || typeof b === 'string')) return String(a) + String(b);
          if (typeof a !== 'number' || typeof b !== 'number') throw spErr(line, e.o + ' WANTS NUMBERS');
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
    const truth = (/** @type {any} */ v) => !!v && v !== 0;
    /** @param {any[]} body */
    async function block(body) {
      for (const s of body) {
        step(s.line);
        switch (s.k) {
          case 'let': if (vars.has(s.n)) throw spErr(s.line, s.n.toUpperCase() + ' IS ALREADY A NAME: SET IT WITHOUT LET'); vars.set(s.n, ev(s.e, s.line)); break;
          case 'set': if (!vars.has(s.n)) throw spErr(s.line, 'NO NAME ' + s.n.toUpperCase() + ': LET MAKES ONE'); vars.set(s.n, ev(s.e, s.line)); break;
          case 'say': out.push(String(ev(s.e, s.line))); break;
          case 'fail': throw spErr(s.line, String(ev(s.e, s.line)));
          case 'if': await block(truth(ev(s.e, s.line)) ? s.yes : s.no); break;
          case 'repeat': {
            const n = ev(s.e, s.line);
            if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) throw spErr(s.line, 'REPEAT WANTS A NUMBER, 0 OR MORE');
            if (n > MAX_LOOP) throw spErr(s.line, 'REPEAT ' + MAX_LOOP + ' AT MOST');
            const had = s.as != null && vars.has(s.as), was = had ? vars.get(s.as) : undefined;
            for (let i = 0; i < Math.floor(n); ++i) { if (s.as != null) vars.set(s.as, i); await block(s.body); }
            if (s.as != null) { if (had) vars.set(s.as, was); else vars.delete(s.as); }
            break;
          }
          case 'cmd': {
            if (!host.has(s.id)) throw spErr(s.line, 'NO COMMAND ' + s.id);
            if (++cmds > MAX_CMDS) throw spErr(s.line, 'MORE THAN ' + MAX_CMDS + ' COMMANDS');
            /** @type {Record<string, any>} */ const a = {};
            for (const k of Object.keys(s.args)) a[k] = ev(s.args[k], s.line);
            const bad = host.check(s.id, a); if (bad.length) throw spErr(s.line, bad[0].toUpperCase());
            let r = host.exec(s.id, a);
            if (r && typeof r.then === 'function') r = await r;
            if (r === false) throw spErr(s.line, s.id + ' REFUSED' + ((w => w ? ': ' + w.toUpperCase() : '')(host.whyNot(s.id, a))));
            if (r === 'asked') throw spErr(s.line, s.id + ' ASKS FOR A VALUE: GIVE IT VALUE=');
            break;
          }
        }
      }
    }
    try { await block(pr.prog || []); }
    catch (e) { const x = /** @type {any} */ (e); return { ok: false, error: x.message, line: x.line || 0, out, cmds, steps }; }
    return { ok: true, out, cmds, steps };
  }

  window.S88Spl = { VERSION, MAX_STEPS, MAX_CMDS, MAX_LOOP, parse, run };
})();
