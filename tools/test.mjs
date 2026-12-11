#!/usr/bin/env node
// The tests, in three sizes (CLAUDE.md: when to run which). Run from the checkout:
//
//   node tools/test.mjs "/^spl:/"   the UI tests whose names match (a part, or /a regular expression/): while working
//   node tools/test.mjs             the fast suite: the UI tests on every core (no walks) and the unit tests, a few minutes
//   node tools/test.mjs gate        before stellate88 moves: the fast suite with the two walks, the type and copy checks,
//                                   ctest (less the CPU-time tests, which want a quiet machine: zsh tools/check.sh full)
//
// Prints what failed and the time taken; exits 1 on a failure.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, unlinkSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = process.argv[2] || '', GATE = arg === 'gate', t0 = Date.now();
const N = Math.max(2, Math.min(4, cpus().length));
// every tests/NAME.test.mjs but those ctest runs with the engine (so a new unit file needs no line here)
const UNIT = readdirSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'tests')).filter(f => /\.test\.mjs$/.test(f) && !/^(bridge|voice|vse88|wasm)\./.test(f)).sort().map(f => `tests/${f}`);
const TIMED = '^(s88sound|s88smarteq|s88smartmix|s88budget)$';

/** run a command, its output kept; resolves { name, code, out } */
const run = (name, cmd, args, env = {}) => new Promise(res => {
  const p = spawn(cmd, args, { cwd: ROOT, env: Object.assign({}, process.env, env) }); let out = '';
  p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  p.on('close', code => res({ name, code, out }));
});
/** what a UI run says went wrong: its FAIL lines and their detail, its count */
const uiSays = out => out.split('\n').filter(l => /^FAIL|^HARNESS|^     |passed$/.test(l) && !/^     walked/.test(l)).join('\n');

if (arg && !GATE) { // one pattern: the UI tests it names, here, as they run
  const p = spawn('node', ['tests/ui/run.js', arg], { cwd: ROOT, stdio: 'inherit' });
  p.on('close', code => process.exit(code || 0));
} else {
  // (the gate: each share says what it reached; the walks then run alone, counting what any test reached)
  const jobs = [], reached = Array.from({ length: N }, (_, k) => join(tmpdir(), `s88-reached-${process.pid}-${k}.json`));
  for (let k = 0; k < N; ++k) jobs.push(run(`UI ${k + 1}/${N}`, 'node', ['tests/ui/run.js'], Object.assign({ SHARD: `${k}/${N}` }, GATE ? { REACHED_OUT: reached[k] } : {})));
  for (const u of UNIT) if (existsSync(join(ROOT, u))) jobs.push(run(u, 'node', [u]));
  if (GATE) {
    for (const [name, file, ...a] of [['types', 'tools/tsc_ui.mjs'], ['copy', 'tools/check_copy.js'], ['packages', 'tools/os_packages.mjs', '--check'], ['cache tags', 'tools/cache_tags.mjs']])
      jobs.push(run(name, 'node', [file, ...a]));
  }
  const done = await Promise.all(jobs);
  if (GATE) { // (after the rest: the walks want every share's reach, ctest the cores)
    const late = [run('UI walks', 'node', ['tests/ui/run.js', '/^the command graph, walked|^the LO-RES walk, by touch/'], { WALK: '1', REACHED_IN: reached.filter(f => existsSync(f)).join(',') })];
    if (existsSync(join(ROOT, 'build', 'CTestTestfile.cmake'))) late.push(run('ctest', 'ctest', ['--test-dir', 'build', '-j', String(N - 1), '-E', TIMED, '--output-on-failure']));
    done.push(...await Promise.all(late)); reached.forEach(f => { try { unlinkSync(f); } catch (e) { /* (a share that never wrote) */ } });
  }
  let bad = 0;
  for (const r of done) {
    const ok = r.code === 0; if (!ok) bad++;
    const say = r.name.startsWith('UI') ? uiSays(r.out) : ok ? '' : r.out.split('\n').filter(l => /fail|error|\*\*\*|not ok|assert/i.test(l)).slice(0, 20).join('\n') || r.out.slice(-1500);
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${r.name}${say && (!ok || r.name.startsWith('UI')) ? '\n' + say.split('\n').map(l => '     ' + l.trim()).join('\n') : ''}`);
  }
  console.log(`\n${GATE ? 'gate' : 'fast'}: ${done.length - bad} of ${done.length} passed in ${Math.round((Date.now() - t0) / 1000)} s`);
  process.exit(bad ? 1 : 0);
}
