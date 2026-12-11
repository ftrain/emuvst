// The phrase line (docs/STELLATE88.md 54): read into notes, written back, and the moves on a phrase.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const ctx = vm.createContext({ window: {} });
vm.runInContext(readFileSync(new URL('../ui/os/music/phrase.js', import.meta.url), 'utf8'), ctx);
const P = ctx.window.S88Phrase;
let failures = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) ++failures; };
const J = x => JSON.stringify(x), sn = r => r.notes.map(x => [x.s, x.n, x.l]);
let r = P.read('c d e g');
check(r.ok && J(sn(r)) === J([[0, 60, 4], [4, 62, 4], [8, 64, 4], [12, 67, 4]]), 'a bar shared by four: a beat each: ' + J(sn(r)));
r = P.read('c5 [d e] ~ eb3');
check(r.ok && J(sn(r)) === J([[0, 72, 4], [4, 74, 2], [6, 76, 2], [12, 51, 4]]), '[ ] shares a place, ~ a rest, an octave given and carried, eb: ' + J(sn(r)));
r = P.read('[c,e,g]@3 b3');
check(r.ok && J(sn(r)) === J([[0, 60, 12], [0, 64, 12], [0, 67, 12], [12, 59, 4]]), 'a chord, @ its places: ' + J(sn(r)));
r = P.read('c _ _ d');
check(r.ok && J(sn(r)) === J([[0, 60, 12], [12, 62, 4]]), '_ holds a note on');
r = P.read('c*4 e!2 bb');
check(r.ok && J(sn(r).map(x => x.slice(0, 2))) === J([[0, 60], [1, 60], [2, 60], [3, 60], [4, 64], [8, 64], [12, 70]]), '*4 in its place, !2 as two places, bb: ' + J(sn(r)));
r = P.read('c(3,8)');
check(r.ok && J(r.notes.map(x => x.s)) === '[0,6,12]', '(3,8): three spread over eight: ' + J(r.notes.map(x => x.s)));
r = P.read('c <e g>', { bars: 3 });
check(r.ok && J(r.notes.map(x => x.n)) === '[60,64,60,67,60,64]' && r.steps === 48, '< >: one a bar in turn, over three bars: ' + J(r.notes.map(x => x.n)));
r = P.read('0 2 4 -1', { key: 9, scale: 'MINOR' });
check(r.ok && J(r.notes.map(x => x.n)) === '[69,72,76,67]', 'numbers: steps of A minor from A4: ' + J(r.notes.map(x => x.n)));
r = P.read('c d e | f g');
check(r.ok && r.steps === 32 && r.notes[3].s === 16 && r.notes[3].l === 8, '| a bar each: ' + J(sn(r)));
r = P.read('c d e');
check(r.ok && r.warn.length === 1, 'three in a bar: rounded to the step, and said');
r = P.read('c x');
check(!r.ok && /NOT A NOTE: x/.test(r.error) && r.bar === 1 && r.at === 2, 'a word it cannot read, and where: ' + J(r));
r = P.read('[c e');
check(!r.ok && /\[ WITH NO \]/.test(r.error), 'an unclosed [');
for (const src of ['c d e g', 'c5 [d e] ~ eb3', '[c,e,g]@3 b3', 'c ~ ~ d | e@2 [f g] a', 'c(3,8)', 'c d e f g a b c5']) {
  const a = P.read(src), w = P.write(a.notes, { steps: a.steps }), b = P.read(w);
  check(b.ok && J(sn(b)) === J(sn(a)), 'written and read back the same: ' + src + ' -> ' + w);
}
check(P.write([{ s: 4, n: 60, l: 4 }], { steps: 16 }) === '~ c ~@2', 'rests before and after: ' + P.write([{ s: 4, n: 60, l: 4 }], { steps: 16 }));
check(P.write([{ s: 0, n: 70, l: 16 }], { key: 5 }) === 'bb', 'a flat key writes flats');
check(P.write([{ s: 0, n: 60, l: 16 }, { s: 16, n: 62, l: 16 }]) === 'c | d', 'a bar each');
const cde = P.read('c d e ~').notes;
check(J(P.diatonic(cde, 1, 0).map(x => x.n)) === '[62,64,65]', 'up a step of C major');
check(J(P.diatonic(cde, 2, 9, 'MINOR').map(x => x.n)) === '[64,65,67]', 'up a third of A minor');
check(J(P.invert(P.read('c e g ~').notes, 0).map(x => x.n)) === '[60,57,53]', 'upside down about the first note, in the key');
check(J(P.retro(P.read('c d e ~').notes, 0, 16).map(x => [x.s, x.n])) === '[[12,60],[8,62],[4,64]]', 'backwards');
check(J(P.harmonize(cde, 2, 0).slice(3).map(x => x.n)) === '[64,65,67]', 'a third above, in the key');
check(P.name(61, 0) === 'c#4' && P.name(61, 5) === 'db4', 'names by the key');
{ // a fugue from a figure
  const subj = P.read('c4 [d e] f [e d]').notes, f = P.fugue(subj, { voices: 3, key: 0, scale: 'MAJOR' });
  check(f.voices.length === 3 && f.len % 16 === 0 && f.len <= 256, 'three voices, whole bars: ' + f.len);
  const shape = (ns, from) => ns.filter(x => x.s >= from && x.s < from + 16).map(x => [x.s - from, x.n]);
  check(J(shape(f.voices[0], 0)) === J(subj.map(x => [x.s, x.n])), 'the first voice opens with the subject');
  check(J(shape(f.voices[1], 16).map(x => x[0])) === J(subj.map(x => x.s)) && shape(f.voices[1], 16)[0][1] === 67, 'the second answers a bar later, a fifth up: ' + J(shape(f.voices[1], 16)));
  check(!f.voices[1].some(x => x.s < 16) && !f.voices[2].some(x => x.s < 32), 'each voice silent until it enters');
  const last = f.voices.map(v => v[v.length - 1]);
  check(last.every(x => x.s === f.len - 16) && last.every(x => [0, 4, 7].includes(x.n % 12)), 'it closes together on the tonic chord: ' + J(last.map(x => x.n)));
  check(f.voices.every(v => v.every((x, i) => i === 0 || v[i - 1].s + v[i - 1].l <= x.s)), 'a voice is one line: no note over the next');
  check(f.plan.length === 4, 'what it did, in words: ' + f.plan.join(' / '));
}
if (failures) { console.log(failures + ' FAILED'); process.exit(1); }
{ // a fugue as far as a stage: the whole fugue's own notes, so each stage is heard as it arrives
  const subj = P.read('c4 [d e] f [e d]').notes, o = { voices: 3, key: 0, scale: 'MAJOR' }, full = P.fugue(subj, o);
  const st = [1, 2, 3, 4, 5, 6].map(k => P.fugue(subj, Object.assign({ upto: k }, o))), count = f => f.voices.reduce((n, v) => n + v.length, 0);
  check(P.FUGUE_STAGES.length === 6 && st[0].stage === 1 && st[0].len === 16 && J(st[0].voices.map(v => v.length)) === J([subj.length, 0, 0]), 'stage 1: the subject alone, a bar: ' + J(st[0].voices.map(v => v.length)));
  check(st[1].len === 32 && st[1].voices[1].length === subj.length && st[1].voices[1].every(x => x.s >= 16) && st[1].voices[1][0].n === 67 && !st[1].voices[2].length, 'stage 2: the answer a fifth up, a bar later, alone');
  check(st[2].len === 48 && st[2].voices[0].some(x => x.s >= 16) && st[2].voices[2].length > 0, 'stage 3: the countersubject under the answer, the third entry');
  check(st.every((f, i) => !i || (f.len >= st[i - 1].len && count(f) > count(st[i - 1]))), 'each stage adds to the one before: ' + J(st.map(count)));
  check(J(st[5]) === J(full) && full.stage === 6, 'stage 6 is the whole fugue');
  const has = (f, g) => g.voices.every((v, i) => v.every(x => f.voices[i].some(y => y.s === x.s && y.n === x.n)));
  check(st.every(f => has(full, f)), 'a stage\'s notes are the whole fugue\'s own (pitch and place)');
}
// intervals
{ let r = P.read('c4 +2 +2 -4', { mode: 'interval' });
  check(r.ok && J(r.notes.map(x => x.n)) === '[60,62,64,60]', 'intervals: semitones from the note before: ' + J(r));
  r = P.read('c4 ^2 ^2 v1 | = ^1', { mode: 'interval', key: 0 });
  check(r.ok && J(r.notes.map(x => x.n)) === '[60,64,67,65,65,67]', 'intervals: scale steps, = again, carried over a bar: ' + J(r.notes.map(x => x.n)));
  r = P.read('c4 [=,+4,+7] +5', { mode: 'interval' });
  check(r.ok && J(r.notes.map(x => x.n)) === '[60,60,64,67,65]', 'a chord from the note before, the next from its first: ' + J(r.notes.map(x => x.n)));
  r = P.read('c4 x', { mode: 'interval' }); check(!r.ok && /INTERVAL WANTED/.test(r.error), 'intervals: a word it cannot read');
  for (const [src, o] of [['c4 +2 +2 -4', {}], ['c4 ^2 ^2 v1 | = ^1', { scale: 'MAJOR' }], ['c4 [=,+4,+7]@2 +5 ~', {}], ['e4 +1 [d e] ~', {}]]) {
    const a = P.read(src, Object.assign({ mode: 'interval' }, o)), w = P.write(a.notes, Object.assign({ mode: 'interval', steps: a.steps }, o)), b = P.read(w, Object.assign({ mode: 'interval' }, o));
    check(b.ok && J(sn(b)) === J(sn(a)), 'intervals written and read back the same: ' + src + ' -> ' + w);
  }
}
// the tracker
{ let r = P.readTracker('C-4 ... ... ... E-4 === ... ... G-4,B-4 ... ... ... ... ... ... ...');
  check(r.ok && J(sn(r)) === J([[0, 60, 4], [4, 64, 1], [8, 67, 8], [8, 71, 8]]) && r.steps === 16, 'the tracker: a step a word, held to the next, an off: ' + J(sn(r)));
  r = P.readTracker('C-4 ... | D-4'); check(r.ok && r.warn.length === 1, 'a bar that is not 16 steps, said');
  r = P.readTracker('C-4 H-4'); check(!r.ok && r.at === 2, 'a row it cannot read');
  const a = P.read('c d [e,g] ~ | a@3 b'), w = P.writeTracker(a.notes, { steps: 32 }), b = P.readTracker(w);
  check(b.ok && J(sn(b)) === J(sn(a)), 'the tracker written and read back the same: ' + w);
  check(J(P.rows(P.read('c ~ ~ ~').notes, { steps: 5 })) === J(['00 C-4', '01 ...', '02 ...', '03 ...', '04 ===']), 'rows to read one at a time: ' + J(P.rows(P.read('c ~ ~ ~').notes, { steps: 5 })));
}
if (failures) { console.log(failures + ' FAILED'); process.exit(1); }
