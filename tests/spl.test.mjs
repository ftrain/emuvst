// SPL, the Stellate Programming Language, v1 (docs/STELLATE88.md 53): the language alone (ui/os/core/spl.js), run with
// a host of its own (the app's, with the real commands, is tests/ui/design.js's). Statements, expressions, reads of
// the song, the bounds, the sandbox, and each mistake said at its line.
import { readFileSync } from 'node:fs';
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
  ['say (1 + ', 1, 'TOO SOON'], ['say song.__proto__', 1, 'NO SUCH PART'], ['say song.tracks[0].constructor', 1, 'NO SUCH PART'],
  ['repeat 99999\nend', 1, 'AT MOST'], ['say 1/0', 1, 'DIVIDED BY 0'], ['nope.cmd', 1, 'NO COMMAND'], ['else', 1, 'ELSE WITHOUT IF'],
  ['spl 2', 1, 'RUNS SPL 1'], ['\n\ntrack.refuse', 3, 'REFUSED: NOT NOW'], ['song.ask', 1, 'ASKS FOR A VALUE'], ['track.select t="x"', 1, 'NOT INT'],
  ['fail "STOP " + 3', 1, 'STOP 3'], ['say "open', 1, 'NOT CLOSED'], ['say 1 $ 2', 1, 'WHAT IS $'], ['song.bpm 4', 1, 'NAME=VALUE'],
  ['let i = 0\nrepeat 4096\n  repeat 4096\n    i = i + 1\n  end\nend', 4, 'STEPS'], ['repeat 2001\n  song.bpm value=1\nend', 2, 'COMMANDS'],
];
for (const [src, line, want] of fails) {
  const r = await run(src);
  check(!r.ok && r.line === line && r.error.includes(want), JSON.stringify(src).slice(0, 40) + ': line ' + line + ', ' + want + ' (' + r.line + ': ' + r.error + ')');
}
{ const c = song.tracks; await run('say song.tracks'); check(song.tracks === c && song.tracks.length === 2, 'a read is a copy: the song is never handed out'); }
check(P.VERSION === 1 && P.parse('spl 1\nsong.x a=1').ok, 'SPL 1');
process.exit(failures ? 1 : 0);
