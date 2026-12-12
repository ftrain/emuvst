// SPL, the Stellate Programming Language, v1 (docs/STELLATE88.md 53): the language alone (ui/os/core/spl.js), run with
// a host of its own (the app's, with the real commands, is tests/ui/design.js's). Statements, expressions, reads of
// the song, the bounds, the sandbox, and each mistake said at its line.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ctx = vm.createContext({ window: {}, console });
vm.runInContext(readFileSync(join(root, 'ui/os/core/spl.js'), 'utf8'), ctx);
const P = ctx.window.S88Spl;
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) ++failures; };

const song = { bpm: 120, tracks: [{ name: 'A' }, { name: 'B' }] }, log = [];
const host = { song: () => song, has: id => /^(song|track)\./.test(id), check: (id, a) => (id === 'track.select' && typeof a.t !== 'number' ? ['track.select: t is "x", not int'] : []),
  exec: (id, a) => { log.push(id); if (id === 'song.bpm') song.bpm = a.value; return id === 'track.refuse' ? false : id === 'song.ask' ? 'asked' : true; }, whyNot: () => 'NOT NOW' };
const run = src => P.run(src, host);

{
  const r = await run('spl 1\n# a comment\nlet n = 2\nrepeat 3 as i\n  n = n + i * 2\n  if i == 1\n    say "ONE " + song.tracks[i].name\n  else\n    say "I " + i\n  end\nend\nsong.bpm value=n * 10 + len(song.tracks)\nsay song.bpm');
  check(r.ok && song.bpm === 82 && JSON.stringify(r.out) === '["I 0","ONE B","I 2","82"]' && r.cmds === 1, 'LET, REPEAT AS, IF ELSE, SAY, a read of the song, a command: ' + JSON.stringify(r));
}
{
  const r = await run('say 7 % 3 + 2 * (1 + 1) - -1\nsay min(4, 2) + max(1, 9) + floor(2.7) + round(2.5) + abs(-3)\nsay not 1 == 2 and 3 >= 3 or false\nsay "A" + 1');
  check(r.ok && JSON.stringify(r.out) === '["6","19","true","A1"]', 'arithmetic, the functions, logic, joining: ' + JSON.stringify(r.out));
}
const fails = [
  ['repeat 3', 1, 'WITHOUT END'], ['let 3 = 4', 1, 'LET WANTS A NAME'], ['x = 1', 1, 'NO NAME X'], ['let a = 1\nlet a = 2', 2, 'ALREADY'],
  ['say (1 + ', 1, 'NOT CLOSED'], ['say 1 + ', 1, 'TOO SOON'], ['say song.__proto__', 1, 'NO SUCH PART'], ['say song.tracks[0].constructor', 1, 'NO SUCH PART'],
  ['repeat 9999999\nend', 1, 'AT MOST'], ['say 1/0', 1, 'DIVIDED BY 0'], ['nope.cmd', 1, 'NO COMMAND'], ['else', 1, 'ELSE WITHOUT IF'],
  ['spl 3', 1, 'RUNS SPL 1 AND 2'], ['\n\ntrack.refuse', 3, 'REFUSED: NOT NOW'], ['song.ask', 1, 'ASKS FOR A VALUE'], ['track.select t="x"', 1, 'NOT INT'],
  ['fail "STOP " + 3', 1, 'STOP 3'], ['say "open', 1, 'NOT CLOSED'], ['say 1 $ 2', 1, 'WHAT IS $'], ['song.bpm 4', 1, 'NAME=VALUE'],
  ['let i = 0\nrepeat 1000000\n  repeat 1000000\n    i = i + 1\n  end\nend', 4, 'STEPS'],
  // a reserved word as a name says so (break, continue: SPL's words; list, type: its functions)
  ['let break = 1', 1, 'BREAK IS A RESERVED WORD'], ['break = 1', 1, 'BREAK IS A RESERVED WORD'], ['say 1 + break', 1, 'BREAK IS A RESERVED WORD'],
  ['def f(list)\nend', 1, 'LIST IS RESERVED'], ['def type(a)\nend', 1, 'TYPE IS RESERVED'], ['for type in [1]\nend', 1, 'TYPE IS RESERVED'],
  ['for x in [1] as list\nend', 1, 'LIST IS RESERVED'], ['repeat 2 as continue\nend', 1, 'CONTINUE IS A RESERVED WORD'], ['repeat 4096 as i\n  song.bpm value=1\n  song.bpm value=2\nend', 2, 'COMMANDS'],
];
for (const [src, line, want] of fails) {
  const r = await run(src);
  check(!r.ok && r.line === line && r.error.includes(want), JSON.stringify(src).slice(0, 40) + ': line ' + line + ', ' + want + ' (' + r.line + ': ' + r.error + ')');
}
{ const c = song.tracks; await run('say song.tracks'); check(song.tracks === c && song.tracks.length === 2, 'a read is a copy: the song is never handed out'); }
check(P.VERSION === 2 && P.parse('spl 1\nsong.x a=1').ok && P.parse('spl 2\nsong.x a=1').ok, 'SPL 1 and 2');

// ---- SPL 2 (docs/STELLATE88.md 54): lists, maps, functions, FOR, WHILE, BREAK, CONTINUE, setting parts, libraries
const libs = { euclid: 'def hits(steps, n, rot)\n  let out = []\n  for i in range(steps)\n    push(out, floor(((i + rot) % steps) * n / steps) != floor((((i + rot) % steps) - 1) * n / steps))\n  end\n  return out\nend',
  twice: 'use "euclid"\ndef twice(x)\n  return x * 2\nend', bad: 'say 1', loop: 'use "loop"\ndef f()\n  return 1\nend' };
const host2 = Object.assign({}, host, { lib: n => libs[n] ?? null });
const run2 = src => P.run(src, host2);
{
  const r = await run2(`spl 2
use "twice"
def fib(n)
  if n < 2
    return n
  end
  return fib(n - 1) + fib(n - 2)
end
let xs = [3, 1, 2]
xs[0] = 9
push(xs, 4)
let m = {name: "A", "two words": 2}
m.name = m.name + "B"
m["three"] = len(xs)
say xs
say m
say fib(15)
let total = 0
for x in xs as i
  if x == 1
    continue
  end
  total = total + x * i
end
say total
let n = 0
while true
  n = n + 1
  if n >= 5
    break
  end
end
say n
say join(hits(8, 3, 0), ",")
say twice(21)
say sort([3, 1, 2]) + reverse([1, 2])
say slice("STELLATE", 0, 4) + " " + upper("eighty") + " " + str(none)
say song.tracks[1].name + " " + type(song.tracks) + " " + type(m)
seed(5)
let a = rand()
seed(5)
say a == rand() and a >= 0 and a < 1
say range(2, 10, 3)
say has(m, "name") and not has(m, "x") and has([1, 2], 2)`);
  const want = ['[9, 1, 2, 4]', '{name: "AB", two words: 2, three: 4}', '610', '' + (9 * 0 + 2 * 2 + 4 * 3), '5', 'true,false,false,true,false,false,true,false', '42', '[1, 2, 3, 2, 1]', 'STEL EIGHTY none', 'B list map', 'true', '[2, 5, 8]', 'true'];
  check(r.ok && JSON.stringify(r.out) === JSON.stringify(want), 'SPL 2: lists, maps, recursion, FOR AS, CONTINUE, WHILE, BREAK, a library using another, the functions: ' + JSON.stringify(r.ok ? r.out : r));
}
{
  const r = await run2('let t = song.tracks[0]\nt.name = "CHANGED"\nsay song.tracks[0].name');
  check(r.ok && r.out[0] === 'A' && song.tracks[0].name === 'A', 'a read is a copy all the way down: setting a part of it leaves the song as it was');
}
const fails2 = [
  ['spl 1\nlet x = [1]', 2, 'A LIST IS SPL 2'], ['spl 1\nfor x in 1\nend', 2, 'FOR IS SPL 2'], ['def f(a)\n  return a\nend\nsay f()', 4, 'F TAKES 1'],
  ['def f(n)\n  return f(n + 1)\nend\nsay f(0)', 2, 'DEEP AT MOST'], ['say g(1)', 1, 'NO FUNCTION G'], ['break', 1, 'OUTSIDE A LOOP'], ['return 1', 1, 'OUTSIDE A FUNCTION'],
  ['use "nope"', 1, 'NO LIBRARY NOPE'], ['use "bad"', 1, 'DOES MORE THAN DEF'], ['song.bpm = 3', 1, 'BY ITS COMMANDS'], ['let x = [1]\nx[3] = 1', 2, 'NO PLACE 3'],
  ['let m = {}\nm.__proto__ = 1', 2, 'NO SUCH PART'], ['let x = {__proto__: 1}', 1, 'NO NAME'], ['while true\nend', 1, 'STEPS'], ['say list(70000, 0)', 1, 'A LIST OF 0 TO'],
  ['for x in 5\nend', 1, 'FOR WANTS A LIST'], ['if true\n  def f()\n  end\nend', 2, 'AT THE TOP'], ['let x = 1\nx.a = 2', 2, 'ONLY A LIST OR A MAP'],
];
for (const [src, line, want] of fails2) {
  const r = await run2(src);
  check(!r.ok && r.line === line && r.error.includes(want), JSON.stringify(src).slice(0, 44) + ': line ' + line + ', ' + want + ' (' + r.line + ': ' + r.error + ')');
}
{ const r = await run2('use "loop"\nsay f()'); check(r.ok && r.out[0] === '1', 'a library that uses itself is loaded once'); }
// ---- the machine's libraries (ui/spl/*.spl): each one functions only, read without a fault; EUCLID's rhythms as the
// demo song's generator (tools/make_songs.js bj) makes them
{
  const dir = join(root, 'ui/spl'), files = readdirSync(dir).filter(f => f.endsWith('.spl'));
  const hostL = Object.assign({}, host, { lib: n => { try { return readFileSync(join(dir, n + '.spl'), 'utf8'); } catch (e) { return null; } } });
  for (const f of files) { const r = await P.run('use "' + f.replace(/\.spl$/, '') + '"', hostL); check(r.ok, 'the library ' + f + ' loads (' + (r.error || 'functions only') + ')'); }
  const bj = (steps, hits, rot) => { const out = []; for (let i = 0; i < steps; ++i) out.push(Math.floor((i * hits) / steps) !== Math.floor(((i - 1) * hits) / steps) ? 1 : 0); return out.map((_, i) => out[(i + rot + steps) % steps]); };
  const cases = [[8, 3, 0], [16, 5, 0], [12, 7, 2], [16, 9, 1], [7, 3, 0], [9, 4, 1], [8, 5, 3], [16, 16, 0], [5, 0, 0]];
  const r = await P.run('use "euclid"\n' + cases.map(([a, b, c]) => 'say picture(' + a + ', ' + b + ', ' + c + ')').join('\n'), hostL);
  check(r.ok && cases.every(([a, b, c], i) => r.out[i] === bj(a, b, c).map(x => x ? 'X' : '.').join('')), 'EUCLID in SPL: the demo song\'s rhythms, step for step: ' + JSON.stringify(r.out));
}
// ---- THE CONSOLE's session (spec 54): a line at a time, each keeping what the ones before it made
{
  const S = P.session(host), outs = [];
  for (const line of ['let x = 2', 'def twice(n)\n  return n * 2\nend', 'say twice(x)', 'let x = 5', 'say twice(x)', 'say rand() == rand()'])
    { const r = await S.run(line); outs.push(r.ok ? r.out.join('|') : 'ERR ' + r.error); }
  check(JSON.stringify(outs) === JSON.stringify(['', '', '4', '', '10', 'false']), 'a session keeps names and functions from line to line, and a LET may name a name again: ' + JSON.stringify(outs));
  check(S.names().includes('x') && S.funcs().includes('twice'), 'a session says its names and functions (for completion)');
  const a = await S.run('say rand()'), b = await S.run('say rand()');
  check(a.out[0] !== b.out[0], 'its random source goes on from line to line, not seeded again each time');
  const bad = await S.run('say nope'), after = await S.run('say x');
  check(!bad.ok && after.ok && after.out[0] === '5', 'a line that fails leaves the session as it was');
  const plain = await P.run('let y = 1\nlet y = 2', host);
  check(!plain.ok && plain.error.includes('ALREADY'), 'outside a session a LET names a name once');
}
// ---- compiled (docs/STELLATE88.md 53.1): a def that waits on a command, called from a loop and an expression; the
// bounds a host gives; recursion as deep as the bound; the IR's types and its numeric subset
{
  const later = Object.assign({}, host, { has: () => true, exec: id => id === 'x.later' ? Promise.resolve(true) : true });
  const r = await P.run('def g(n)\n  x.later\n  return n * 5\nend\nlet s = 0\nrepeat 3 as i\n  s = s + g(i)\nend\nlet xs = [0, 0]\nxs[g(0)] = g(1) + 1\nsay s\nsay xs', later);
  check(r.ok && r.out.join('|') === '15|[6, 0]' && r.cmds === 5, 'a def that waits on its command, called in a loop and in a part set: ' + JSON.stringify(r));
  const b = await P.run('let i = 0\nwhile true\n  i = i + 1\nend', Object.assign({}, host, { steps: 1000 }));
  check(!b.ok && b.line === 2 && b.error === 'MORE THAN 1000 STEPS', 'a host\'s own bound stops a loop at its line: ' + b.line + ': ' + b.error);
  const d = await P.run('def f(n)\n  if n == 0\n    return 0\n  end\n  return 1 + f(n - 1)\nend\nsay f(' + (P.MAX_DEPTH - 1) + ')', host);
  check(d.ok && d.out[0] === String(P.MAX_DEPTH - 1), 'calls ' + P.MAX_DEPTH + ' deep: ' + JSON.stringify(d));
  // (the written JavaScript's own names never meet SPL's helpers: a loop's count by min() inside a second loop)
  const tdz = await P.run('def f(a)\n  let s = 0\n  repeat 1\n    repeat min(a, 3)\n      s = s + 1\n    end\n  end\n  return s\nend\nsay f(2)\nrepeat 1\n  repeat max(1, 2)\n  end\nend', host);
  check(tdz.ok && tdz.out[0] === '2', 'a loop counted by a function of numbers, inside another loop: ' + JSON.stringify(tdz));
  const boom = await P.run('def f()\n  say 1\n  x.boom\nend\nsay 0\nf()', Object.assign({}, host, { has: () => true, exec: () => { throw new Error('BOOM'); } }));
  check(!boom.ok && boom.line === 3 && boom.error === 'BOOM', 'an error that is not SPL\'s says the line the run was at: ' + JSON.stringify(boom));
  const ir = P.ir('let a = sin(x * 2) + 1 < k\nlet b = len(xs) + 1\nlet c = "A" + 1');
  check(ir.ok && ir.prog.map(s => s.e.ty).join() === 'bool,num,str' && ir.prog.map(s => P.numeric(s.e)).join() === 'true,false,false', 'the IR: what each expression is, and the numeric subset');
}
// ---- a bracket left open goes on to the next lines; fill (a default filled in by what is given: the presets, spec 54)
{
  const r = await run('let m = {a: 1,\n  b: [2,   # a comment inside\n    3],\n}\nsay m.b[1] + m.a\nsay fill({x: 1, y: {p: 2, q: 3}, z: [{k: 1}, {k: 2}]}, {w: 9, y: {q: 4}, z: [{}, {k: 5}, {k: 6}]})');
  check(r.ok && r.out[0] === '4' && r.out[1] === '{x: 1, y: {p: 2, q: 4}, z: [{k: 1}, {k: 5}, {k: 6}], w: 9}', 'a map over several lines; fill: field by field, the default\'s order, a list place by place: ' + JSON.stringify(r));
  const pad = await run('say fill({l: [1, 2, 3]}, {l: [7]})\nsay fill([1], "s")');
  check(pad.ok && pad.out[0] === '{l: [7, 2, 3]}' && pad.out[1] === 's', 'a list given short keeps the default\'s places after it; anything else is what is given: ' + JSON.stringify(pad));
  const open = await run('say 1\nlet m = {a: 1,\nsay 2');
  check(!open.ok && open.line === 2 && /NOT CLOSED/.test(open.error), 'a bracket never closed fails at the line it opened: ' + JSON.stringify(open));
  const v1 = await run('spl 1\nlet n = (1 +\n2)');
  check(!v1.ok, 'SPL 1 reads a line at a time');
  const r2 = await run('let a = [1, 2]\nlet b = fill(a, [])\nb[0] = 9\nsay a[0]');
  check(r2.ok && r2.out[0] === '1', 'fill copies: the default is left as it was');
}
process.exit(failures ? 1 : 0);
