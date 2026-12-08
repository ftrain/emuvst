// The screen's whole JS under TypeScript's checker (tsconfig.ui.json, not strict), held to a baseline: what it found
// when it began (tools/tsc-ui-baseline.txt, each looked at), as "file: TScode: message", lines left out so an edit
// above one does not move it. A finding not in the baseline fails; one the baseline has and the code no longer does is
// said (run with --write to take it out).
//   node tools/tsc_ui.mjs            check
//   node tools/tsc_ui.mjs --write    write the baseline from what it finds now
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), BASE = path.join(ROOT, 'tools/tsc-ui-baseline.txt');
let out = '';
try { out = execFileSync(path.join(ROOT, 'node_modules/.bin/tsc'), ['-p', 'tsconfig.ui.json'], { cwd: ROOT, encoding: 'utf8' }); } catch (e) { out = String(e.stdout || ''); }
const found = out.split('\n').map(l => /^(\S+?)\(\d+,\d+\): error (TS\d+): (.*)$/.exec(l)).filter(Boolean).map(m => m[1] + ': ' + m[2] + ': ' + m[3]);
const count = list => list.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map());
if (process.argv.includes('--write')) { fs.writeFileSync(BASE, found.sort().join('\n') + '\n'); console.log(found.length + ' findings -> tools/tsc-ui-baseline.txt'); process.exit(0); }
const base = count(fs.existsSync(BASE) ? fs.readFileSync(BASE, 'utf8').split('\n').filter(Boolean) : []), now = count(found);
const fresh = [...now].filter(([k, n]) => n > (base.get(k) || 0)).map(([k]) => k), gone = [...base].filter(([k, n]) => n > (now.get(k) || 0)).map(([k]) => k);
if (gone.length) console.log(gone.length + ' baseline findings gone (node tools/tsc_ui.mjs --write takes them out)');
if (fresh.length) { console.error('new type errors in the screen:\n  ' + fresh.join('\n  ')); process.exit(1); }
console.log('the screen: no new type errors (' + found.length + ' in the baseline)');
