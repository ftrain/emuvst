// The STELLATE 88 screen's tests: node tests/ui/run.js [only]
// Sweeps every page and control against a fake plugin backend; checks menus, renames, the PNG
// round trip, the piano roll, folds, mangles, perform ramps, scenes, tracks, and the layout lint.
'use strict';
const assert = require('assert');
const { boot } = require('./harness');
const only = process.argv[2]; // (a name's part, or /a regular expression/)
const picked = (/** @type {string} */ name) => !only || (/^\/.+\/$/.test(only) ? new RegExp(only.slice(1, -1)).test(name) : name.includes(only));
const results = [], times = []; // (TIMES=1: the slowest tests, after the results)
// a test awaiting what never comes (a real timer: the screen's run on the virtual clock) empties node's loop, and node
// would leave quietly with 0: say which, and fail
let current = '';
process.on('beforeExit', () => { process.stdout.write('HARNESS the test never finished (it awaited something that never came): ' + current + '\n'); process.exit(2); });
(async () => {
  const H = boot();
  await H.ready;
  const tests = Object.assign(require('./tests')(H, assert), require('./kernel')(H, assert), require('./lores')(H, assert), require('./boot')(H, assert), require('./walk')(H, assert), require('./copy')(H, assert), require('./scroll')(H, assert), require('./text')(H, assert), require('./opmangle')(H, assert), require('./widgets')(H, assert), require('./vid')(H, assert), require('./audio')(H, assert), require('./memory')(H, assert), require('./cube')(H, assert), require('./design')(H, assert), require('./paint')(H, assert), require('./paint-shapes')(H, assert), require('./paint-brush')(H, assert), require('./paint-move')(H, assert), require('./paint-palette')(H, assert), require('./paint-text')(H, assert), require('./help')(H, assert), require('./spl')(H, assert));
  // last, over everything the run drew in both modes: no icon asked for at a size it is not drawn at (G.icon never scales)
  tests['icons: every size any page asked for, over the whole run, is a size the icon is drawn at'] = async () => {
    assert.deepStrictEqual([...H.iconAsks].map(([k, w]) => k + ' (' + w + ')'), [], 'draw the size, or ask for one the icon has');
    // and every icon LO-RES shows has its drawing for two dots a pixel (twice the size, hand-drawn: never a doubled one)
    assert.deepStrictEqual([...H.iconAsks2].map(([k, w]) => k + ' (' + w + ')'), [], 'LO-RES icons without their two-dot drawing');
  };
  for (const [name, fn] of Object.entries(tests)) {
    if (!picked(name)) continue;
    const before = H.errors.length, t0 = Date.now(); current = name;
    try { await fn(); if (H.V.channel && H.V.channel.on()) { H.V.channel.stop(); throw new Error('the cable channel left running'); } if (H.V.vid && H.V.vid.cartIn && !H.V.vid.cartIn()) { H.V.vid.setCart(true); throw new Error('the type cartridge left out'); } if (H.errors.length > before) throw new Error('errors: ' + H.errors.slice(before, before + 3).join(' | ')); results.push([name, 'ok']); }
    catch (e) { results.push([name, 'FAIL', e && e.message ? e.message.slice(0, 1500) + (process.env.STACK ? '\n' + e.stack : '') : String(e)]); }
    times.push([Date.now() - t0, name]);
  }
  let fails = 0;
  for (const [n, r, m] of results) { if (r !== 'ok') fails++; process.stdout.write(`${r === 'ok' ? 'ok  ' : 'FAIL'} ${n}${m ? '\n     ' + m.replace(/\n/g, '\n     ') : ''}\n`); }
  if (process.env.TIMES) { process.stdout.write('\nthe slowest:\n'); for (const [ms, n] of times.sort((a, b) => b[0] - a[0]).slice(0, 12)) process.stdout.write(`  ${(ms / 1000).toFixed(1).padStart(6)} s  ${n.slice(0, 100)}\n`); }
  process.stdout.write(`\n${results.length - fails} of ${results.length} passed\n`);
  process.exit(fails ? 1 : 0);
})().catch(e => { process.stdout.write('HARNESS ' + (e && e.stack || e) + '\n'); process.exit(2); });
