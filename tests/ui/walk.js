// The command graph, walked: a model-based fuzz of the screen against the real bridge and the fake plugin backend
// (after Tiny Little Office's walks and Stellate's panel fuzzer). The model: from a state (the page, the transport's
// state) a person can run the commands in force there (the page's and the everywhere ones whose `when` holds), with
// arguments the command's own gen() draws. The walk prefers a command never reached, then an edge (state, command)
// never taken, else any. After every step it checks the invariants:
//   nothing threw; the kernel refused no op; the song passes the schema; nothing changed the song in place (outside
//   ops); the engine was sent the song and could read it; undo then redo is the identity; the layout lint holds (no
//   text overflows, every clickable thing names a command, every control has a tooltip); the state store keeps its
//   shape.
// A failure is shrunk (chunks of the steps taken away while it still fails) to a replay: a list of commands with their
// arguments. Every registered command must be reached (tests/ui/commands-covered.json); the graph of states and the
// commands that move between them is tests/ui/commands.dot. A fixed seed by default; FUZZ=2000 for a long walk,
// SEED=n for another.
'use strict';
const fs = require('fs'), path = require('path');
module.exports = (H, assert) => {
  const { M, K, V, U } = H;
  const O = window.S88Ops, S = window.S88Schema, Doc = window.S88Doc, C = window.S88C, St = window.S88State, X = window.S88Transport;
  const T = {};
  const STEPS = +(process.env.FUZZ || 1400), SEED = +(process.env.SEED || 1988), STEPS_LO = +(process.env.FUZZ_LO || 600);
  const prng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  // two walks: HI-RES (the pages) and LO-RES (spec 13.6: its own commands, scope 'lores', and the everywhere ones; the
  // HI-RES pages' are not in force there). The mode stays put in a walk (view.lores is the LO-RES walk's to cover)
  let LORES = false;
  const isLo = c => c.scope === 'lores' || !!c.lores;
  const node = () => (LORES ? 'LO ' + U.lo.tab + (U.lo.sheet ? ' sheet' : '') : U.page) + ' / ' + V.chart().state;
  // (in LO-RES, the commands of the HI-RES page a LO-RES page stands for are in force too: PLAY and SCENES are
  // ARRANGE's, NOTES and MIX theirs; their buttons run them)
  const loHi = () => { const t = V.lo.TABS.find(x => x.key === U.lo.tab); return t && t.hi && !U.lo.sheet ? t.hi : null; };
  const inForce = c => LORES ? (c.scope === 'lores' || c.scope === loHi() || ((c.scope === 'global' || c.scope === 'ui') && !c.lores)) : !isLo(c) && (c.scope === 'global' || c.scope === 'ui' || c.scope === U.page);
  const settle = async () => { for (let k = 0; k < 4; ++k) await H.tick(1); H.frames(1); };
  // (on the virtual clock: a promise that waits on the screen's timers gets them; the wall clock only guards a hang)
  const withTimeout = async (p, ms) => { let done = false, v; p.then(x => { done = true; v = x; }); return (await H.until(() => done, ms)) ? v : 'timeout'; };

  // the invariants after a step: a list of what broke
  async function check(step) {
    const bad = [];
    if (H.errors.length) bad.push('an error: ' + H.errors.slice(0, 2).join(' | '));
    if (V.errors.length) bad.push('a page threw: ' + V.errors.slice(0, 1).join(' | ').slice(0, 300));
    if (Doc.errors.length) bad.push('the kernel refused an op: ' + Doc.errors.slice(0, 2).join(' | '));
    const v = S.validate(M.song); if (v.length) bad.push('the song is not valid: ' + v.slice(0, 4).join('; '));
    if (!Doc.shadowEquals()) bad.push('the song changed in place, outside ops: ' + O.diff(Doc._shadow ? Doc._shadow() : {}, M.song).slice(0, 3).map(O.describe).join('; '));
    if (M.flush) M.flush(); await H.tick(1);
    const sent = H.calls.filter(c => c[0] === 'setSong').pop();
    if (sent) { try { const s = JSON.parse(sent[1]); if (!s.tracks || s.tracks.length !== M.song.tracks.length) bad.push('the engine has another song'); } catch (e) { bad.push('the engine could not read the song: ' + e.message); } }
    if (Doc.canUndo()) { const j = JSON.stringify(M.song); V.undo(); V.redo(); if (JSON.stringify(M.song) !== j) bad.push('undo then redo is not the identity (' + step + ')'); }
    H.frames(1);
    if (K.lint.size) bad.push('text overflows: ' + [...K.lint.values()].slice(0, 3).map(l => l.id + ' "' + l.text + '"').join(', '));
    if (K.cmdless.size) bad.push('clickable without a command: ' + [...K.cmdless].slice(0, 4).join(', '));
    if (K.tipless.size) bad.push('without a tooltip: ' + [...K.tipless].slice(0, 4).join(', '));
    if (K.rowLint.size) { bad.push('a list row crosses its well: ' + [...K.rowLint.values()].slice(0, 2).map(l => l.id + ' ' + JSON.stringify(l.rect) + ' in ' + JSON.stringify(l.well)).join(', ')); K.rowLint.clear(); }
    K.bounds.clear(); if (K.boundsCheck().size) bad.push('off the screen or past its panel: ' + [...K.bounds].slice(0, 3).join(', ') + ' (on ' + U.page + ')');
    K.overlaps.clear(); if (K.overlapCheck().size) bad.push('controls overlap: ' + [...K.overlaps].slice(0, 4).join(', ') + ' (on ' + U.page + ')');
    const st = St.check(); if (st.length) bad.push('the state store drifted: ' + st.slice(0, 3).join(', '));
    return bad;
  }
  // back to the start: the song, the store, the transport
  let start = null;
  async function reset() {
    K.menu = null; K.dialog = null; K.edit = null; K.drag = null;
    if (V.playing()) { M.stop(); await H.tick(2); }
    St.reset(); U.transport = X.initial(); Doc.load(O.clone(start)); Doc.errors.length = 0; V.errors.length = 0; H.errors.length = 0; K.lint.clear(); K.cmdless.clear(); K.tipless.clear();
    V.go('notes'); U.lo.on = LORES ? 1 : 0; await settle();
  }
  // the commands that may start the transport: a person pressing PLAY, LOOP SCENE, the space bar or RECORD (and RESAMPLE,
  // which plays the song to record it). Nothing else (a rename, a scene launched while stopped, a page, a preset, a
  // build) may: Paul's "out of nowhere the river song just starts playing"
  const STARTS = new Set(['transport.toggle', 'transport.play', 'transport.loop', 'transport.rec', 'sample.resample']);
  async function run(step) {
    const c = C.get(step.id); if (!c || !inForce(c) || !C.when(step.id, step.args)) return 'skip';
    const stopped = V.chart().state === 'STOPPED' && !V.playing(), n0 = H.calls.length;
    const r0 = await run1(step);
    if (r0 !== 'ok' || !stopped || STARTS.has(step.id)) return r0;
    const sent = H.calls.slice(n0).map(x => x[0]);
    if (sent.includes('play') || V.playing() || V.chart().state !== 'STOPPED') return 'the transport left STOPPED without a PLAY, LOOP, TOGGLE or REC: ' + step.id + ' (' + V.chart().state + ', sent ' + sent.filter(x => /play|scene|locate|resample/i.test(x)).join(' ') + ')';
    return r0;
  }
  async function run1(step) {
    let r; try { r = C.exec(step.id, O.clone(step.args), { confirmed: true }); } catch (e) { return 'threw: ' + (e && e.stack || e); }
    if (r && typeof r.then === 'function') { const x = await withTimeout(r.then(() => 'ok', e => 'rejected: ' + (e && e.stack || e)), 3000); if (x !== 'ok') return x; }
    K.menu = null; K.dialog = null; K.edit = null;
    await settle();
    return 'ok';
  }
  // replays a list of steps from the start; the first failure, or null
  async function replay(steps) {
    await reset();
    for (let i = 0; i < steps.length; ++i) { const r = await run(steps[i]); if (r !== 'ok' && r !== 'skip') return { at: i, why: [r] }; if (r === 'ok') { const bad = await check(i); if (bad.length) return { at: i, why: bad }; } }
    return null;
  }
  // shrink: take chunks away while it still fails (delta debugging), then single steps
  async function shrink(steps) {
    let cur = steps.slice(), n = 2;
    while (cur.length >= 2) {
      const size = Math.ceil(cur.length / n); let reduced = false;
      for (let i = 0; i < cur.length; i += size) { const cand = cur.slice(0, i).concat(cur.slice(i + size)); const f = await replay(cand); if (f) { cur = cand.slice(0, f.at + 1); n = Math.max(n - 1, 2); reduced = true; break; } }
      if (!reduced) { if (size === 1) break; n = Math.min(cur.length, n * 2); }
    }
    return cur;
  }

  // the walk, in a mode: the commands of that mode reached, written to tests/ui/<file>.json and .dot
  async function walk(lores, steps, file) {
    LORES = lores;
    start = start || O.clone(M.song);
    C.reached.clear(); const r = prng(SEED), taken = [], edges = new Map(), seenEdge = new Set();
    await reset();
    let failure = null;
    for (let i = 0; i < steps && !failure; ++i) {
      const ctx = C.ctx(), from = node();
      const cands = [];
      for (const c of C.all()) { if (!inForce(c) || !c.gen) continue; let a; try { a = c.gen(ctx, r); } catch (e) { a = null; } if (a == null || !C.when(c.id, a, ctx)) continue; cands.push([c.id, a]); }
      if (!cands.length) continue;
      const fresh = cands.filter(([id]) => !C.reached.has(id)), unseen = cands.filter(([id]) => !seenEdge.has(from + '|' + id));
      // a command never reached that says what it needs first (TABLE, a TABLE operator, a cube): that step
      // (always, so a command with a way in is reached on every walk, not on some; a step on another page: that page first)
      if (!fresh.length) { const nd = C.all().filter(c => !C.reached.has(c.id) && inForce(c) && c.needs).map(c => { try { return c.needs(ctx); } catch (e) { return null; } }).map(x => x && C.get(x[0]) && !inForce(C.get(x[0])) && C.get('go.' + C.get(x[0]).scope) ? ['go.' + C.get(x[0]).scope, {}] : x).filter(x => x && C.get(x[0]) && inForce(C.get(x[0])) && C.when(x[0], x[1], ctx)); if (nd.length) fresh.push(nd[Math.floor(r() * nd.length)]); }
      // a command never reached that cannot run yet: one of its family that can (lane.add before lane.dst ...)
      if (!fresh.length && r() < 0.5) { const want = new Set(C.all().filter(c => !C.reached.has(c.id) && inForce(c)).map(c => c.id.split('.')[0])); const kin = cands.filter(([id]) => want.has(id.split('.')[0]) || (want.has('roll') && id === 'roll.zoom')); if (kin.length) fresh.push(kin[Math.floor(r() * kin.length)]); }
      // nothing new here: go to a page that still has commands never reached (a person looking around)
      if (!fresh.length && r() < 0.5 && !LORES) { const pages = new Set(C.all().filter(c => !C.reached.has(c.id) && c.scope !== 'global' && c.scope !== 'ui' && !isLo(c)).map(c => c.scope)); const go = [...pages].filter(p => p !== U.page && C.get('go.' + p)).map(p => ['go.' + p, {}]); if (go.length) fresh.push(go[Math.floor(r() * go.length)]); }
      const pool = fresh.length && r() < 0.85 ? fresh : unseen.length && r() < 0.6 ? unseen : cands;
      const [id, args] = pool[Math.floor(r() * pool.length)];
      const step = { id, args: Object.assign({}, args, { open: undefined }) };
      taken.push(step);
      const res = await run(step);
      if (res === 'skip') continue;
      seenEdge.add(from + '|' + id);
      const to = node(), e = from + '\u0000' + to; if (!edges.has(e)) edges.set(e, new Set()); edges.get(e).add(id);
      const bad = res === 'ok' ? await check(i) : [res];
      if (bad.length) failure = { at: i, why: bad };
    }
    // the coverage and the graph: HI-RES every command but LO-RES's; LO-RES its own (and the everywhere ones it reached)
    const mine = C.all().filter(c => lores ? c.scope === 'lores' : !isLo(c));
    const never = mine.filter(c => !C.reached.has(c.id)).map(c => c.id).sort();
    const covered = { seed: SEED, steps, commands: mine.length, reached: mine.length - never.length, never, counts: Object.fromEntries([...C.reached.entries()].sort()) };
    fs.writeFileSync(path.join(__dirname, file + '.json'), JSON.stringify(covered, null, 1) + '\n');
    const nodes = new Set(); for (const e of edges.keys()) e.split('\u0000').forEach(n => nodes.add(n));
    const q = s => '"' + s.replace(/"/g, '\\"') + '"';
    const dot = ['digraph commands {', '  rankdir=LR; node [shape=box, fontname="Helvetica"]; edge [fontsize=9, fontname="Helvetica"];']
      .concat([...nodes].sort().map(n => '  ' + q(n) + ';'))
      .concat([...edges.entries()].map(([e, ids]) => { const [a, b] = e.split('\u0000'); const list = [...ids].sort(); return '  ' + q(a) + ' -> ' + q(b) + ' [label=' + q(a === b ? list.length + ' commands' : list.join('\\n')) + (a === b ? ', tooltip=' + q(list.join(' ')) : '') + '];'; }))
      .concat(['}']);
    fs.writeFileSync(path.join(__dirname, file.replace('commands-covered', 'commands') + '.dot'), dot.join('\n') + '\n');
    if (K.legacyLint.size) console.log('     on the pages being redrawn (SOUND, TABLE, BAND), text that overflows: ' + [...K.legacyLint.values()].slice(0, 6).map(l => l.page + ' ' + l.id + ' "' + l.text + '"').join(', '));
    console.log(`     walked ${taken.length} steps (seed ${SEED}${lores ? ', LO-RES' : ''}): ${covered.reached} of ${covered.commands} ${lores ? 'LO-RES ' : ''}commands reached, ${nodes.size} states, ${edges.size} edges`);
    if (failure) {
      const steps = taken.slice(0, failure.at + 1), small = await shrink(steps), again = await replay(small);
      await reset();
      assert.fail('step ' + failure.at + ': ' + failure.why.join('\n') + '\nshrunk from ' + steps.length + ' to ' + small.length + ' steps; the replay:\n' + small.map(s => '  ' + s.id + ' ' + JSON.stringify(s.args)).join('\n') + (again ? '\nwhich fails with: ' + again.why.join(' | ') : '\n(the replay alone passes: the failure needs the steps before)'));
    }
    await reset();
    assert.deepStrictEqual(never, [], 'every registered command is reached');
  }
  const back = async f => { try { await f(); } finally { LORES = false; U.lo.on = 0; H.frames(1); } };
  T['the command graph, walked: every command reached, the invariants after every step'] = () => back(() => walk(false, STEPS, 'commands-covered'));
  // LO-RES (13.6): the same invariants, and LO-RES's own lints (a target at least 26 px on its short side, nothing off
  // its page) in K.lint, after every step; view.lores, which leaves the mode, is reached by the tests (tests/ui/lores.js)
  T['the command graph, walked in LO-RES: its commands reached, the invariants (and the finger-sized lint) after every step'] = () => back(() => walk(true, STEPS_LO, 'commands-covered-lores'));
  return T;
};
