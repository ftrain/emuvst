// STELLATE 88: build the icon bitmaps from their vector sources.
//   node tools/make_icons.mjs            render tools/icons/src/*.mjs and write them into ui/os/icons.js
//   node tools/make_icons.mjs --check    fail if ui/os/icons.js is not what the sources make (for the tests)
// Each source module exports `icons` ({name: {is, 12: P => ..., 16: ..., fix: {12: [[x, y, ch], ...]}}}) and maybe
// `pointers` ({name: {is, w, h, hot: [x, y], draw: P => ...}}). A size may instead name another icon ('name' or
// 'name@16'). The drawings are vector shapes (tools/icons/pen.mjs) sampled at pixel centres, no antialiasing; then
// the per-pixel fixes. The strings written are the ones icons.js has always read: the run time does not change.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Pen, ScaledPen } from './icons/pen.mjs';
import { ROOT, loadG, usage, FAMILIES, familyOf } from './icons/lib.mjs';

const SRC = path.join(ROOT, 'tools/icons/src'), OUT = path.join(ROOT, 'ui/os/icons.js');
const BEGIN = '// ======================================================================= BEGIN GENERATED (tools/make_icons.mjs)';
const END = '// ======================================================================= END GENERATED';
// '.', '#', '+', a material (G.MAT, lower case) or a flat colour (icons.js FLAT, upper case)
const VALID = /^[.#+rygbcqosnmdwpekvKWSGRYNTPDALEJFUBHXZOQIVM]*$/;

export async function build() {
  const icons = {}, pointers = {}, is = {};
  for (const f of fs.readdirSync(SRC).filter(f => f.endsWith('.mjs')).sort()) {
    const m = await import(pathToFileURL(path.join(SRC, f)).href);
    for (const [k, v] of Object.entries(m.icons || {})) { if (icons[k]) throw new Error(`${k} twice (${f})`); icons[k] = v; }
    for (const [k, v] of Object.entries(m.pointers || {})) { if (pointers[k]) throw new Error(`pointer ${k} twice (${f})`); pointers[k] = v; }
  }
  const out = {}, errs = [];
  const render = (name, n, seen = new Set()) => {
    const d = icons[name]; if (!d) throw new Error('no icon ' + name);
    const f = d[n];
    if (typeof f === 'string') { const [nm, sz] = f.split('@'); if (seen.has(f)) throw new Error('alias loop ' + f); seen.add(f); return render(nm, sz ? +sz : n, seen); }
    if (Array.isArray(f)) return f.slice();
    const P = Pen(n); const r = f(P, n);
    const rows = Array.isArray(r) ? r : (r || P).rows();
    const fx = d.fix && d.fix[n];
    if (fx) { const c = rows.map(s => [...s]); for (const [x, y, ch] of fx) c[y][x] = ch; return c.map(s => s.join('')); }
    return rows;
  };
  // the same drawing at twice the pixels, for a screen of two dots a pixel (LO-RES, spec 13.6): every drawn size that
  // has no size of twice it; a bitmap given as rows stays as it is (the screen doubles it)
  const render2 = (name, n, seen = new Set()) => {
    const d = icons[name], f = d[n];
    if (typeof f === 'string') { const [nm, sz] = f.split('@'); if (seen.has(f)) throw new Error('alias loop ' + f); seen.add(f); return render2(nm, sz ? +sz : n, seen); }
    if (typeof f !== 'function') return null;
    const S = ScaledPen(n, 2), r = f(S, n);
    if (Array.isArray(r)) return null;
    const c = S.rows().map(s => [...s]), fx = d.fix && d.fix[n];
    if (fx) for (const [x, y, ch] of fx) for (let j = 0; j < 2; ++j) for (let i = 0; i < 2; ++i) c[y * 2 + j][x * 2 + i] = ch;
    return c.map(s => s.join(''));
  };
  const out2 = {};
  for (const [name, d] of Object.entries(icons)) {
    const sizes = Object.keys(d).filter(k => /^\d+$/.test(k)).map(Number);
    if (!sizes.length) errs.push(name + ': no sizes');
    out[name] = {};
    for (const n of sizes) {
      const rows = render(name, n);
      if (rows.length !== n || rows.some(r => r.length !== n || !VALID.test(r))) errs.push(`${name}@${n}: not ${n}x${n} of valid characters`);
      out[name][n] = rows;
    }
    is[name] = d.is || '';
    for (const n of sizes) { if (sizes.includes(n * 2)) continue; const rows = render2(name, n); if (!rows) continue;
      if (rows.length !== 2 * n || rows.some(r => r.length !== 2 * n || !VALID.test(r))) errs.push(`${name}@${n}x2: not ${2 * n}x${2 * n} of valid characters`);
      (out2[name] = out2[name] || {})[2 * n] = rows; }
  }
  const pout = {};
  for (const [name, d] of Object.entries(pointers)) {
    const P = Pen(d.w, d.h); const r = d.draw(P); const rows = Array.isArray(r) ? r : (r || P).rows();
    if (d.fix) { const c = rows.map(s => [...s]); for (const [x, y, ch] of d.fix) c[y][x] = ch; rows.splice(0, rows.length, ...c.map(s => s.join(''))); }
    pout[name] = { p: rows, h: d.hot }; is['pointer:' + name] = d.is || '';
  }
  // while a family is being redrawn, ICONS_LEGACY=an old icons.js fills in what the sources do not have yet
  if (process.env.ICONS_LEGACY) {
    const { loadG } = await import('./icons/lib.mjs'), L = loadG(path.resolve(process.env.ICONS_LEGACY));
    for (const [k, v] of Object.entries(L.ICONS)) if (!out[k]) { out[k] = Array.isArray(v) ? { [v.length]: v } : Object.fromEntries(Object.entries(v).filter(([, r]) => r)); is[k] = '(old) ' + k; }
    for (const [k, v] of Object.entries(L.POINTERS)) if (!pout[k]) { pout[k] = { p: v.p, h: v.h }; is['pointer:' + k] = '(old) ' + k; }
  }
  // every icon and pointer the screen has ever named is still here
  const req = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/icons/required.json'), 'utf8'));
  for (const k of req.icons) if (!out[k]) errs.push('missing icon ' + k);
  for (const k of req.pointers) if (!pout[k]) errs.push('missing pointer ' + k);
  if (errs.length) throw new Error(errs.join('\n'));
  return { icons: out, icons2: out2, pointers: pout, is };
}

const q = s => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
export function emit({ icons, icons2, pointers, is }) {
  const L = [BEGIN, '// The bitmaps, made from tools/icons/src/*.mjs (vector shapes, rasterised at pixel centres, then pixel fixes).',
    '// Edit those and run node tools/make_icons.mjs; never edit these rows by hand.', 'const I = G.ICONS = {'];
  for (const [k, v] of Object.entries(icons)) {
    L.push(`  // ${is[k] || k}`);
    L.push(`  ${/^[A-Za-z_$][\w$]*$/.test(k) ? k : q(k)}: { ${Object.entries(v).map(([n, rows]) => `${n}: [${rows.map(q).join(', ')}]`).join(', ')} },`);
  }
  L.push('};', '// the same drawings at twice the pixels (a screen of two dots a logical pixel: LO-RES, spec 13.6)', 'const I2 = G.ICONS2 = {');
  for (const [k, v] of Object.entries(icons2 || {})) L.push(`  ${/^[A-Za-z_$][\w$]*$/.test(k) ? k : q(k)}: { ${Object.entries(v).map(([n, rows]) => `${n}: [${rows.map(q).join(', ')}]`).join(', ')} },`);
  L.push('};', 'const PT = G.POINTERS = {');
  for (const [k, v] of Object.entries(pointers)) { L.push(`  // ${is['pointer:' + k] || k}`); L.push(`  ${k}: { h: [${v.h.join(', ')}], p: [${v.p.map(q).join(', ')}] },`); }
  L.push('};', END);
  return L.join('\n');
}

// docs/icons/METAPHORS.md: what each icon is a picture of, family by family, and who uses it
function metaphors(b) {
  const G = loadG(), uses = usage(G);
  const L = ['# What each icon is a picture of', '',
    'Generated by `node tools/make_icons.mjs` from the `is:` of each drawing in `tools/icons/src/*.mjs`; edit those.', '',
    'The rule (Susan Kare, Windows 3.1): every icon is a **thing**, not a squiggle. Before drawing, answer "what is',
    'the thing?" with an object a musician in 1988 would know; a button glyph (12 px) is two or three big shapes; a',
    'black outline round each shape; the material lit from the top left (its highlight there, its shade bottom',
    'right); flat VGA colours. Where a size names another icon, the two share a drawing.', ''];
  const fams = FAMILIES.map(f => [f[0], f[1]]).concat([['other', 'Other']]);
  for (const [key, title] of fams) {
    const names = Object.keys(b.icons).filter(n => familyOf(n) === key); if (!names.length) continue;
    L.push('## ' + title, '', '| icon | sizes | the thing | used by |', '|---|---|---|---|');
    for (const n of names) L.push(`| \`${n}\` | ${Object.keys(b.icons[n]).join(', ')} | ${b.is[n] || ''} | ${(uses.get(n) || []).slice(0, 6).join(', ')}${(uses.get(n) || []).length > 6 ? ', ...' : ''} |`);
    L.push('');
  }
  L.push('## Pointers', '', '| pointer | size | the thing |', '|---|---|---|');
  for (const [n, p] of Object.entries(b.pointers)) L.push(`| \`${n}\` | ${p.p[0].length}x${p.p.length} | ${b.is['pointer:' + n] || ''} |`);
  return L.join('\n') + '\n';
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const b = await build();
  const text = emit(b), cur = fs.readFileSync(OUT, 'utf8');
  const a = cur.indexOf(BEGIN), z = cur.indexOf(END);
  if (a < 0 || z < 0) throw new Error('ui/os/icons.js has no generated block');
  const next = cur.slice(0, a) + text + cur.slice(z + END.length);
  if (process.argv.includes('--check')) { if (next !== cur) { console.error('ui/os/icons.js is stale: run node tools/make_icons.mjs'); process.exit(1); } console.log('icons.js matches its sources'); }
  else {
    fs.writeFileSync(OUT, next);
    fs.writeFileSync(path.join(ROOT, 'docs/icons/METAPHORS.md'), metaphors(b));
    console.log(`${Object.keys(b.icons).length} icons, ${Object.keys(b.pointers).length} pointers -> ui/os/icons.js, docs/icons/METAPHORS.md`);
  }
}
