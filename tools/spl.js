// SPL from the command line (docs/STELLATE88.md 54): the screen booted headless (tests/ui/harness.js), a script run
// through the app's host as RUN runs it (every command's checks; `use` from ui/spl), and the song it leaves written.
//   node tools/spl.js SCRIPT.spl [OUT.json]       run it from an empty machine (song.init), print what it SAYs,
//                                                 write the song (the demo songs: ui/spl/songs/NAME.spl -> ui/songs)
//   node tools/spl.js --keep SCRIPT.spl           run it on the factory's first song instead of an empty one
//   node tools/spl.js --commands [PART]           every command a script may run, with its arguments (PART: a filter)
'use strict';
const fs = require('fs'), path = require('path');
const { boot } = require('../tests/ui/harness');

(async () => {
  const argv = process.argv.slice(2), keep = argv.includes('--keep'), list = argv.includes('--commands');
  const rest = argv.filter(a => !a.startsWith('--'));
  if (!list && !rest.length) { process.stderr.write('node tools/spl.js SCRIPT.spl [OUT.json] | --commands [PART]\n'); process.exit(2); }
  const H = boot(); await H.ready;
  const A = global.window.S88App, C = global.window.S88C;
  if (list) {
    const want = rest[0] || '';
    for (const c of C.all().filter(c => A.splHost.has(c.id) && c.id.includes(want)).sort((a, b) => a.id < b.id ? -1 : 1))
      process.stdout.write(c.id + Object.entries(c.args || {}).map(([k, t]) => ' ' + k + '=' + t).join('') + '\n');
    process.exit(0);
  }
  const src = fs.readFileSync(rest[0], 'utf8');
  if (!keep) { await C.exec('song.init', {}, { confirmed: true }); H.frames(1); }
  const r = await global.window.S88Spl.run(src, A.splHost);
  for (const l of r.out) process.stdout.write(l + '\n');
  if (!r.ok) { process.stderr.write(rest[0] + ':' + r.line + ': ' + r.error + '\n'); process.exit(1); }
  process.stderr.write(r.cmds + ' commands, ' + r.steps + ' steps\n');
  if (rest[1]) { fs.writeFileSync(rest[1], JSON.stringify(global.window.S88.song, null, 1) + '\n'); process.stderr.write('wrote ' + path.relative(process.cwd(), rest[1]) + '\n'); }
  process.exit(0);
})().catch(e => { process.stderr.write(String(e && e.stack || e) + '\n'); process.exit(2); });
