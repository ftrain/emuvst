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
  const STEPS = +(process.env.FUZZ || 1400), SEED = +(process.env.SEED || 1988), STEPS_LO = +(process.env.FUZZ_LO || 4000), SWEEP = +(process.env.SWEEP_LO || 12000);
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
  // ======================================================================= LO-RES, by touch (spec 13.7)
  // The LO-RES walk is a finger on the glass: each step taps, drags or holds a control on the screen (touch events, not
  // commands), and what it ran is what is reached. It prefers a control that runs a command never reached, then one
  // that leads to one (a sheet, a view, a page whose commands have not run), then it goes where an unreached command
  // lives (LO.routes: the tab, the card, the view; a kind of track when the view wants one), else anything on the
  // screen. Every command LO-RES says it reaches (LO.add's covers, less LO.EXCLUDE) must be reached; the invariants are
  // the HI-RES walk's, after every gesture.
  const LO = V.lo, touch = { pointerType: 'touch', pointerId: 2, isPrimary: true };
  const acts = h => !!(h.down || h.click || h.move || h.dbl);
  const cmdsOf = h => h.cmds || (h.cmd ? [h.cmd] : []);
  const argsMatch = (h, a) => { const ha = h.args || {}; return Object.keys(a).every(k => ha[k] === a[k]); };
  // the commands a control leads to: its own; a sheet's rows; a view's, a card's or a tab's commands
  function leads(h, routes) {
    const out = new Set(cmdsOf(h).concat(h.leads || [], ...cmdsOf(h).map(c => MODES[c] || []))), a = h.args || {};
    const page = (pk, vk) => { for (const [id, rs] of routes) if (rs.some(r => r.page === pk && (vk == null || r.view == null || r.view === vk))) out.add(id); };
    try {
      const sheet = (sa, deep) => { const d = LO.sheetDef(Object.assign({}, sa)); (d && d.items || []).forEach(it => { if (!it.cmd) return; out.add(it.cmd); if (deep && it.cmd === 'lo.sheet' && it.args) sheet(it.args, false); }); };
      if (cmdsOf(h).includes('lo.sheet') && a.kind) { sheet(a, true); if (a.kind === 'views') page(a.page); }
      if (h.cmd === 'lo.view') page(a.page, a.v);
      if (h.cmd === 'lo.card' && a.card) page(a.card);
      if (h.cmd === 'lo.tab') { if (a.tab === 'more') LO.cards().forEach(p => page(p.key)); else page(a.tab); }
    } catch (e) { /* a sheet that cannot be built here */ }
    return out;
  }
  // modes: a command that turns on a tool or chooses things, and what a finger can then do (a gesture on the notes ...)
  const MODES = { 'edit.undo': ['edit.redo'], 'op.kind': ['op.sample', 'op.morph', 'op.toTable', 'op.table'], 'band.view': ['band.pan', 'band.zoom', 'band.pathStar'], 'band.tool': ['band.pathStar', 'band.buildPath', 'band.pan'], 'drum.hit': ['drum.accentStep', 'drum.accent', 'drum.velocity'], 'morph.on': ['morph.from', 'morph.point', 'morph.aimPoint', 'morph.time', 'morph.leg'], 'morph.aimPoint': ['morph.point', 'morph.time', 'morph.leg', 'morph.sync', 'morph.delLeg'], 'table.use': ['morph.aimPoint', 'morph.from', 'morph.on', 'morph.point'], 'table.new': ['table.moveFrame', 'table.addFrame'], 'table.copy': ['table.moveFrame'], 'table.addFrame': ['table.moveFrame'], 'table.frame': ['table.moveFrame'], 'presets.pick': ['preset.delete'], 'presets.kind': ['preset.delete'], 'sound.keep': ['preset.delete'], 'table.newCube': ['morph.point', 'morph.aimPoint', 'morph.from'], 'table.aim': ['morph.aimPoint', 'table.aimAt'], 'roll.sub': ['sub.add', 'sub.pick'], 'roll.select': ['sel.toggle', 'sel.set', 'sel.move'], 'sub.addVar': ['sub.delVar', 'sub.moveVar'], 'sub.dupVar': ['sub.delVar', 'sub.moveVar'],
    'lane.tool': ['lane.line', 'lane.set'], 'sel.all': ['sel.delete', 'sel.copy', 'sel.cut', 'sel.dup', 'sel.flip', 'sel.reverse', 'sel.quantize', 'sel.split', 'sel.join', 'sel.velocity', 'sel.field', 'sel.nudge', 'sel.length', 'sel.move', 'sel.none'],
    'sub.add': ['sub.pick', 'sub.show', 'sub.addVar', 'sub.dupVar', 'sub.delVar', 'sub.moveVar', 'sub.rep', 'sub.dissolve'], 'lane.add': ['lane.dst', 'lane.on', 'lane.play', 'lane.remove'], 'mangle.add': ['mangle.select', 'mangle.bypass', 'mangle.left', 'mangle.right', 'mangle.remove', 'mangle.param'] };
  // a point on the control that is the control (not one drawn over it)
  function spot(h, r) { for (let k = 0; k < 12; ++k) { const x = h.x + 1 + r() * Math.max(0, h.w - 2), y = h.y + 1 + r() * Math.max(0, h.h - 2); if (K.find(x, y) === h) return [x, y]; } return null; }
  // a finger: a tap, a drag along the control (or any way, for a handle or a grid), or a long press
  function gesture(h, r) {
    const p = spot(h, r); if (!p) return false;
    const [x, y] = p, drag = (h.move || (h.up && h.down)) && (h.axis || h.kind === 'slider' || h.kind === 'perf' || h.kind === 'field' || r() < 0.5);
    if (r() < 0.04 && h.set && !h.layer) { H.frames(1); H.down(x, y, touch); H.wait(700); H.frames(1); H.up(x, y, touch); H.frames(1); return 'hold'; }
    if (drag) {
      const horiz = h.axis === 'x' || (!h.axis && r() < 0.5), x1 = horiz ? h.x + 1 + r() * Math.max(0, h.w - 2) : x + (r() - 0.5) * 20, y1 = horiz ? y + (r() - 0.5) * 4 : h.h < 40 ? Math.max(30, Math.min(170, y + (r() - 0.5) * 120)) : h.y + 1 + r() * Math.max(0, h.h - 2);
      H.drag(x, y, x1, y1, 5, touch); return 'drag';
    }
    H.frames(1); H.down(x, y, touch); H.up(x, y, touch); H.frames(1); return 'tap';
  }
  async function touchWalk(steps, file) {
    LORES = true; start = start || O.clone(M.song);
    C.reached.clear(); const r = prng(SEED), seen = new Set(), tried = new Map(), counts = new Map(), pressed = new Map(); let failure = null, n = 0, target = null, stuck = 0, goalT = null, queue = [], total = 0;
    await reset();
    const routes = LO.routes(), want = new Set([...routes.keys()].filter(id => !LO.excluded(id)));
    const unreached = () => [...want].filter(id => !C.reached.has(id));
    const log = [];
    let sweep = false, sweepI = 0;
    for (let i = 0; i < steps + SWEEP && !failure && unreached().length; ++i) {
      if (i === steps) { sweep = true; tried.clear(); target = null; } // (then a sweep: each command left, its page's controls one by one)
      H.frames(1);
      if (!U.lo.on) { C.exec('view.lores', { on: 1 }); H.frames(2); }
      const top = Math.max(0, ...K.hits.map(h => h.layer || 0)), hs = K.hits.filter(h => (h.layer || 0) === top && acts(h) && h.w >= 1 && h.h >= 1);
      if (!hs.length) continue;
      // the sweep: one command at a time, in order, and only it (what leads to it, what it needs) counts as new
      // (a command a page says is reached by a path of others, LO.add's paths: those first, in order, each until it runs)
      if (sweep && (!goalT || C.reached.has(goalT) || total > 220 || !queue.length)) { const u = unreached().sort(), lo = Math.min(...u.map(id => tried.get(id) || 0)); goalT = u.find(id => (tried.get(id) || 0) === lo && lo < 3) || null; total = 0; stuck = 0; if (goalT) { tried.set(goalT, (tried.get(goalT) || 0) + 1); queue = (LO.pathOf(goalT) || []).map(x => x.slice()).concat([[goalT, {}]]); } else queue = []; } // (each command left once, then again: the least tried first)
      if (sweep && queue.length && (stuck > 80 && queue.length > 1)) { queue.shift(); stuck = 0; }
      if (sweep) { target = queue.length ? queue[0][0] : null; total++; }
      const qa = sweep && queue.length ? queue[0][1] : {};
      const un = sweep && target ? new Set([target]) : new Set(unreached()), ctx0 = C.ctx(), needed = new Set([...un].map(id => { const c = C.get(id); try { const n = c.needs && c.needs(ctx0); return n && n[0]; } catch (e) { return null; } }).filter(Boolean));
      const fresh = hs.filter(h => cmdsOf(h).some(c => un.has(c)) && (!sweep || argsMatch(h, qa))), near = hs.filter(h => [...leads(h, routes)].some(c => un.has(c) || needed.has(c)));
      let pick = null;
      // typing, a value, a question: finish it (OK) as often as not
      if (top >= 2 && r() < 0.45) pick = hs.find(h => /^lo\.kb\.ok$|^lo\.np\.OK$|^dlg\.b1$/.test(h.id)) || null;
      if (pick) { /* the answer */ } else {
      const key = h => h.id + (h.args ? JSON.stringify(h.args) : ''), ok = h => (pressed.get(key(h)) || 0) < (h.w * h.h > 3000 ? 40 : 4);
      const freshOk = fresh.filter(ok), nearOk = near.filter(ok);
      if (freshOk.length && (sweep || r() < 0.9)) pick = freshOk[Math.floor(r() * freshOk.length)];
      else {
        // a command never reached: go where it lives (its tab, card, view, a kind of track), then look around there
        if (!sweep && (!target || C.reached.has(target) || stuck > 60)) { const u = [...un].filter(id => (tried.get(id) || 0) < 3); target = u.length ? u[Math.floor(r() * u.length)] : null; stuck = 0; if (target) tried.set(target, (tried.get(target) || 0) + 1); }
        if (target) {
          stuck++;
          const need = (() => { try { const c = C.get(target), n = c.needs && c.needs(C.ctx()); if (!n) return null; if (/^go\./.test(n[0])) return { page: LO.pageFor(n[0].slice(3)) }; return routes.has(n[0]) && C.when(n[0], n[1]) ? { id: n[0] } : null; } catch (e) { return null; } })(); // (what it needs first, where that lives)
          const rs = need && need.page ? [{ page: need.page, view: null }] : routes.get(need ? need.id : target), isHere = q => { const pq = q.page && LO.page(q.page); if (!pq) return false; const on = pq.tab === 'more' ? U.lo.tab === 'more' && U.lo.card === q.page : U.lo.tab === q.page; return on && (!q.view || LO.viewOf(q.page) === q.view); }, here = rs.find(isHere), rt = here && stuck % 40 < 30 ? here : rs[stuck % rs.length], p = LO.page(rt.page), v = rt.view && p && p.views ? p.views.find(q => q.key === rt.view) : null;
          const steps2 = rt.page ? LO.navTo(rt.page, rt.view) : [];
          const at = (id, a) => id === 'lo.tab' ? U.lo.tab === a.tab : id === 'lo.card' ? U.lo.tab === 'more' && U.lo.card === a.card : id === 'lo.view' ? LO.viewOf(a.page) === a.v : false;
          const next = steps2.find(([id, a]) => !at(id, a));
          const find = (id, a) => hs.find(h => h.cmd === id && argsMatch(h, a));
          const kindOk = h => { const t = M.song.tracks[(h.args || {}).t] || {}; return v.track === 'drum' ? t.mode === 3 : v.track === 'mono' ? t.mode === 1 || t.mode === 2 : t.mode !== 3; };
          if (next) pick = find(next[0], next[1]) || null;
          if (!pick && U.lo.sheet && U.lo.sheet.kind === 'tracks' && v && v.track && !LO.kindOk(v.track)) pick = hs.find(h => h.cmd === 'track.select' && kindOk(h)) || null;
          const there = !next && !(v && v.track && !LO.kindOk(v.track));
          if (!pick && there && nearOk.length && r() < 0.7) pick = nearOk[Math.floor(r() * nearOk.length)];
          if (!pick && top && (!there || r() < 0.3)) pick = hs.find(h => /^lo\.(sh|mn)\.x$|^lo\.np\.CANCEL$|^lo\.kb\.cancel$|^dlg\.b0$/.test(h.id)) || null;
          if (!pick && U.lo.sheet && !there) pick = hs.find(h => h.id === 'lo.sh.x') || null;
          // (a view for another kind of track, STEPS on a drum track: the track first, or the views sheet opens and closes forever)
          if (!pick && next && next[0] === 'lo.view' && !U.lo.sheet && v && v.track && !LO.kindOk(v.track)) pick = hs.find(h => h.id === 'lo.trk') || null;
          if (!pick && next) pick = (next[0] === 'lo.view' ? hs.find(h => h.cmd === 'lo.sheet' && (h.args || {}).kind === 'views' && h.args.page === next[1].page) : null) || find(steps2[0][0], steps2[0][1]) || null;
          if (!pick && v && v.track && !LO.kindOk(v.track)) pick = hs.find(h => h.id === 'lo.trk') || null;
          if (!pick && there) { // below the fold, or one tap away: scroll, or anything on the page
            const sc = hs.filter(h => h.cmd === 'view.scroll'), pg = hs.filter(h => !h.layer && h.y >= LO.R.y && h.y + h.h <= LO.R.y + LO.R.h && !/^lo\.(tab|card|back)/.test(h.id) && h.cmd !== 'lo.view' && !(h.cmd === 'lo.sheet' && (h.args || {}).kind === 'views'));
            if (sweep && pg.length) { sweepI++; pick = sc.length && sweepI % (pg.length + 1) === 0 ? sc[0] : pg[sweepI % pg.length]; }
            else pick = sc.length && r() < 0.35 ? sc[Math.floor(r() * sc.length)] : pg.length ? pg[Math.floor(r() * pg.length)] : null;
          }
        }
        if (!pick && nearOk.length && r() < 0.5) pick = nearOk[Math.floor(r() * nearOk.length)];
      }
      }
      if (U.lo.explain) pick = hs.find(h => h.id === 'lo.info') || pick; // (the info mode only explains: out of it)
      if (!pick) { const calm = hs.filter(h => !(h.id === 'lo.info' && C.reached.has('lo.explain'))); pick = calm[Math.floor(r() * calm.length)] || hs[0]; }
      const stopped = V.chart().state === 'STOPPED' && !V.playing(), was = new Map(C.reached), from = node(), json0 = JSON.stringify(M.song);
      let g; try { g = gesture(pick, r); } catch (e) { failure = { at: i, why: ['threw: ' + (e && e.stack || e)] }; break; }
      if (!g) continue;
      n++; log.push(g + ' ' + pick.id); { const kk = pick.id + (pick.args ? JSON.stringify(pick.args) : ''); pressed.set(kk, (pressed.get(kk) || 0) + 1); } if (log.length > 40) log.shift();
      await settle(); K.menu && null;
      cmdsOf(pick).forEach(id => { const c = C.get(id); if (c && c.scope === 'ui') C.reached.set(id, (C.reached.get(id) || 0) + 1); });
      const ran = [...C.reached.entries()].filter(([id, k]) => k !== (was.get(id) || 0)).map(([id]) => id); ran.forEach(id => counts.set(id, (counts.get(id) || 0) + 1));
      if (sweep && queue.length && ran.includes(queue[0][0]) && queue.length > 1) { queue.shift(); stuck = 0; }
      seen.add(from + '|' + pick.id);
      if (stopped && !ran.some(id => STARTS.has(id)) && (V.playing() || V.chart().state !== 'STOPPED')) { failure = { at: i, why: ['the transport left STOPPED without a PLAY, LOOP or REC: ' + ran.join(' ')] }; break; }
      void json0;
      const bad = await check(i);
      if (bad.length) failure = { at: i, why: bad.concat(['after ' + g + ' on ' + pick.id + ' (ran ' + ran.join(' ') + ')']) };
    }
    const never = unreached().filter(id => !(H.touched && H.touched.has(id))).sort(); // (a scripted touch test, tests/ui/lores.js, may have reached it with a finger)
    const covered = { seed: SEED, steps: n, commands: want.size, reached: want.size - never.length, never, byTouchTests: unreached().filter(id => H.touched && H.touched.has(id)).sort(), counts: Object.fromEntries([...C.reached.entries()].filter(([id]) => want.has(id) || C.get(id)).sort()) };
    fs.writeFileSync(path.join(__dirname, file + '.json'), JSON.stringify(covered, null, 1) + '\n');
    console.log(`     walked ${n} gestures by touch (seed ${SEED}, LO-RES): ${covered.reached} of ${covered.commands} LO-RES routes reached`);
    await reset();
    if (failure) assert.fail('gesture ' + failure.at + ': ' + failure.why.join('\n') + '\nthe last gestures:\n  ' + log.slice(-15).join('\n  '));
    assert.deepStrictEqual(never, [], 'every command LO-RES reaches (LO.add covers, less LO.EXCLUDE) is reached by a finger, in the walk or in a touch test');
  }
  const back = async f => { try { await f(); } finally { LORES = false; U.lo.on = 0; H.frames(1); } };
  T['the command graph, walked: every command reached, the invariants after every step'] = () => back(() => walk(false, STEPS, 'commands-covered'));
  // LO-RES (13.6): the same invariants, and LO-RES's own lints (a target at least 26 px on its short side, nothing off
  // its page) in K.lint, after every step; view.lores, which leaves the mode, is reached by the tests (tests/ui/lores.js)
  T['the LO-RES walk, by touch: every command LO-RES reaches is reached with a finger, the invariants (and the finger-sized lint) after every gesture'] = () => back(() => touchWalk(STEPS_LO, 'commands-covered-lores'));
  return T;
};
