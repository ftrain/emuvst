// STELLATE 88: review sheets for the icon quality pass. Every icon at every size it has, at 1x, 2x and 4x on a
// resting button face, with what the lint (tools/icons/lint.mjs) says of it; and the worst N side by side, before
// and after.
//   node tools/icon_review.mjs all OUTDIR [icons.js]                     every icon: OUTDIR/all-NN.png
//   node tools/icon_review.mjs worst OUT.png BEFORE.js [AFTER.js] [N=30] the N worst in BEFORE, then AFTER beside
//     (ONLY=regex: just the icons whose names match)
//   node tools/icon_review.mjs lint [icons.js]                          the bitmap rules only (no pen notes), as text
// Needs Chrome (CHROME=path to override).
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, loadG, cells, FAMILIES, familyOf, sizesOf, renderPages, fontFace } from './icons/lib.mjs';
import { lint, report, scores } from './icons/lint.mjs';

const [mode, a1, a2, a3, a4] = process.argv.slice(2);
const load = f => loadG(f ? path.resolve(f) : undefined);
const bitmapsOf = G => Object.fromEntries(Object.entries(G.ICONS).map(([k, v]) => [k, Array.isArray(v) ? { [v.length]: v } : v]));
const order = G => { const fams = FAMILIES.map(f => f[0]).concat(['other']); return Object.keys(G.ICONS).sort((p, q) => fams.indexOf(familyOf(p)) - fams.indexOf(familyOf(q))); };
const rulesBy = findings => { const m = new Map(); for (const f of findings) { const k = f.name + '@' + f.n; m.set(k, (m.get(k) || []).concat(f.rule)); } return m; };
const icon = (G, name, rules) => ({ name, sizes: sizesOf(G, name).map(n => ({ n, px: cells(G, name, n, 'ink'), rules: rules.get(name + '@' + n) || [] })) });

const PAGE = (body, script) => `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${fontFace('Departure Mono', 'DepartureMono-Regular.woff2', 'woff2')}</style></head>
<body><canvas id="c"></canvas><script>
const F = '12px "Departure Mono"', FACE = '${loadG().col('g12')}';
const cv = document.getElementById('c'), g = cv.getContext('2d');
const bitmap = (cs, x, y, s) => cs.forEach((r, j) => r.forEach((c, i) => { if (c) { g.fillStyle = c; g.fillRect(x + i * s, y + j * s, s, s); } }));
// one size of one icon at 1x, 2x and 4x, on the face; returns the width used
const strip = (sz, x, y) => { const n = sz.n; let cx = x;
  for (const s of [1, 2, 4]) { const w = n * s + 6; g.fillStyle = FACE; g.fillRect(cx, y, w, w); bitmap(sz.px, cx + 3, y + 3, s); if (s === 4) { g.fillStyle = 'rgba(0,0,0,0.08)'; for (let i = 0; i <= n; ++i) { g.fillRect(cx + 3 + i * 4, y + 3, 1, n * 4); g.fillRect(cx + 3, y + 3 + i * 4, n * 4, 1); } } cx += w + 4; }
  return cx - x; };
const stripW = n => n * 7 + 18 + 8;
${body}
document.fonts.load(F).then(() => { window.READY = true; });
</script></body></html>`;

if (mode === 'lint') {
  const G = load(a1), L = lint(bitmapsOf(G));
  console.log(report(L.findings).join('\n')); console.log(L.findings.length + ' findings');
} else if (mode === 'all') {
  const G = load(a2), L = lint(bitmapsOf(G)), R = rulesBy(L.findings);
  const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null, items = order(G).filter(n => !only || only.test(n)).map(n => icon(G, n, R));
  const body = `const ITEMS = ${JSON.stringify(items)}, SW = 1600, MAXH = 2000;
const cellW = it => 12 + it.sizes.reduce((s, z) => s + stripW(z.n), 0), cellH = it => 22 + Math.max(...it.sizes.map(z => z.n * 4 + 6)) + 16;
const sheets = []; { let cur = [], x = 0, y = 30, rowH = 0;
  for (const it of ITEMS) { const w = cellW(it), h = cellH(it); if (x + w > SW - 10) { x = 0; y += rowH; rowH = 0; } if (y + h > MAXH) { sheets.push(cur); cur = []; x = 0; y = 30; rowH = 0; } cur.push({ it, x, y, h }); x += w; rowH = Math.max(rowH, h); }
  sheets.push(cur); }
window.COUNT = sheets.length;
window.draw = k => { const s = sheets[k]; cv.width = SW; cv.height = Math.max(...s.map(c => c.y + c.h)) + 10;
  g.fillStyle = '#e8e8ec'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#000'; g.font = F; g.fillText('STELLATE 88 ICONS ${path.basename(a2 || 'ui/os/toolkit/icons.js')}  ' + (k + 1) + '/' + sheets.length + '   each size at 1x, 2x, 4x; red: what the lint says', 10, 18);
  for (const { it, x, y } of s) { g.fillStyle = '#000'; g.font = F; g.fillText(it.name, 10 + x, y + 14); let sx = 10 + x;
    for (const z of it.sizes) { strip(z, sx, y + 20); if (z.rules.length) { g.fillStyle = '#c00'; g.fillText(z.rules.join(' '), sx, y + 20 + z.n * 4 + 6 + 12); } sx += stripW(z.n); } }
  return cv.toDataURL('image/png'); };`;
  const outDir = path.resolve(a1); fs.mkdirSync(outDir, { recursive: true });
  const pngs = await renderPages(PAGE(body), Array.from({ length: 12 }, (_, k) => `(${k} < window.COUNT ? draw(${k}) : 'data:,')`));
  pngs.forEach((b, k) => { if (!b.length) return; const f = path.join(outDir, 'all-' + String(k + 1).padStart(2, '0') + '.png'); fs.writeFileSync(f, b); console.log(f); });
} else if (mode === 'worst') {
  const B = load(a2), A = a3 ? load(a3) : null, N = +(a4 || 30);
  const LB = lint(bitmapsOf(B)), LA = A ? lint(bitmapsOf(A)) : null, SB = scores(LB.findings);
  const worst = [...SB].sort((p, q) => q[1] - p[1]).slice(0, N).map(([n]) => n);
  const rows = worst.map(n => ({ name: n, score: SB.get(n).toFixed(1), b: icon(B, n, rulesBy(LB.findings)), a: A && A.ICONS[n] ? icon(A, n, rulesBy(LA.findings)) : null }));
  const body = `const ROWS = ${JSON.stringify(rows)};
window.COUNT = 1;
window.draw = () => { const half = 860, rh = r => 30 + Math.max(...r.b.sizes.concat(r.a ? r.a.sizes : []).map(z => z.n * 4 + 6)) + 18;
  cv.width = 20 + half * 2; cv.height = 40 + ROWS.reduce((s, r) => s + rh(r), 0);
  g.fillStyle = '#e8e8ec'; g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = '#000'; g.font = F;
  g.fillText('THE ${N} WORST ICONS BY THE LINT (BEFORE), AND AFTER: each size at 1x, 2x, 4x', 10, 18); g.fillText('BEFORE', 10, 34); g.fillText('AFTER', 10 + half, 34);
  let y = 40; for (const r of ROWS) { g.fillStyle = '#000'; g.fillText(r.name + '   (lint score ' + r.score + ')', 10, y + 14);
    for (const [side, ic] of [[0, r.b], [1, r.a]]) { if (!ic) continue; let sx = 10 + side * half; for (const z of ic.sizes) { strip(z, sx, y + 20); g.fillStyle = z.rules.length ? '#c00' : '#060'; g.fillText(z.rules.length ? z.rules.join(' ') : 'clean', sx, y + 20 + z.n * 4 + 6 + 12); sx += stripW(z.n); } }
    g.fillStyle = '#bbb'; g.fillRect(10, y + rh(r) - 4, cv.width - 20, 1); y += rh(r); }
  return cv.toDataURL('image/png'); };`;
  const [png] = await renderPages(PAGE(body), ['draw()']);
  fs.writeFileSync(path.resolve(a1), png); console.log(path.resolve(a1));
} else {
  console.error('usage: node tools/icon_review.mjs all OUTDIR [icons.js] | worst OUT.png BEFORE.js [AFTER.js] [N] | lint [icons.js]'); process.exit(2);
}
