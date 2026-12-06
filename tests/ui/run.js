// The STELLATE 88 screen's tests: node tests/ui/run.js [only]
// Sweeps every page and control against a fake plugin backend; checks menus, renames, the PNG
// round trip, the piano roll, folds, mangles, perform ramps, scenes, tracks, and the layout lint.
'use strict';
const assert = require('assert');
const { boot } = require('./harness');
const only = process.argv[2];
const results = [];
(async () => {
  const H = boot();
  await H.ready;
  const tests = Object.assign(require('./tests')(H, assert), require('./kernel')(H, assert), require('./lores')(H, assert), require('./walk')(H, assert));
  for (const [name, fn] of Object.entries(tests)) {
    if (only && !name.includes(only)) continue;
    const before = H.errors.length;
    try { await fn(); if (H.errors.length > before) throw new Error('errors: ' + H.errors.slice(before, before + 3).join(' | ')); results.push([name, 'ok']); }
    catch (e) { results.push([name, 'FAIL', e && e.message ? e.message.slice(0, 1500) + (process.env.STACK ? '\n' + e.stack : '') : String(e)]); }
  }
  let fails = 0;
  for (const [n, r, m] of results) { if (r !== 'ok') fails++; process.stdout.write(`${r === 'ok' ? 'ok  ' : 'FAIL'} ${n}${m ? '\n     ' + m.replace(/\n/g, '\n     ') : ''}\n`); }
  process.stdout.write(`\n${results.length - fails} of ${results.length} passed\n`);
  process.exit(fails ? 1 : 0);
})().catch(e => { process.stdout.write('HARNESS ' + (e && e.stack || e) + '\n'); process.exit(2); });
