// SOLID's LIBRARY (ui/os/app/solid-lib.js; docs/STELLATE88.md 43.34), in node: every item builds within the chip's
// limits and the library's own (closed, the right way out, at most eight corners a face, in the ball), goes into the
// scene list and comes back as the chip reads it, and draws; the folders hold hundreds; finding by words; a model
// brought in (OBJ, STL ASCII and binary) read, thinned to fit and packed into the song's compact form and back.
//   node tests/solidlib.test.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert';
const require = createRequire(import.meta.url);
const MO = require('../ui/os/app/motion-core.js'), SO = require('../ui/os/app/solid-core.js'), LIB = require('../ui/os/app/solid-lib.js');
let n = 0; const T = (name, f) => { f(); n++; console.log('ok  ' + name); };

T('every item builds within limits: closed, the right way out, faces of 3 to 8 corners, in the ball; the scene list takes it and the chip reads it back', () => {
  const bad = [];
  for (const it of LIB.items()) {
    const m = LIB.mesh(it.id), p = LIB.check(m, { closed: !it.as });
    if (p.length) { bad.push(it.id + ': ' + p.join(', ')); continue; }
    const sh = it.as ? MO.defShape(it.as.kind, { n: it.as.n || 12, text: it.as.text || '' }) : MO.defShape('MODEL', { item: it.id });
    const sc = Object.assign(MO.defScene(), { shapes: [sh] }), L = MO.decode(MO.encode(sc));
    if (!L || L.shapes.length !== 1 || L.shapes[0].mesh.f.length !== SO.mesh(sh).f.length) bad.push(it.id + ': the chip did not read it whole');
    else if (L.shapes[0].kind >= MO.CHIP_KINDS) bad.push(it.id + ': a kind the chip does not know');
  }
  assert.deepStrictEqual(bad, []);
});
T('hundreds of items in twelve folders, each folder with a score or more; names unique; the ids those of old songs (SOLID\'s own kinds) among them', () => {
  const items = LIB.items(); assert(items.length >= 500, items.length + ' items');
  assert.strictEqual(LIB.FOLDERS.length, 12);
  for (const f of LIB.FOLDERS) assert(LIB.inFolder(f).length >= 20, f + ': ' + LIB.inFolder(f).length);
  assert.strictEqual(new Set(items.map(it => it.id)).size, items.length, 'ids unique');
  for (const k of MO.SOLIDS.filter(k => k !== 'MODEL')) assert(items.some(it => it.as && it.as.kind === k), k + ' is in the library');
  for (const it of items) assert(it.folder.length && it.name.length <= 32 && it.name === it.name.toUpperCase(), it.id);
});
T('a MODEL draws: pixels, triangles priced; one the library does not have is a cube', () => {
  for (const id of ['POLYHEDRA/SNUB DODECAHEDRON', 'VEHICLES/CAR', 'NATURE/TREE', 'ABSTRACT/TORUS KNOT 2-3']) {
    const sc = Object.assign(MO.defScene(), { shapes: [MO.defShape('MODEL', { item: id, w: 140, keys: [Object.assign(MO.defKey(0), { rx: 20, ry: 30 })] })] });
    const r = MO.render(sc, 0); assert(r.pixels > 1500 && r.tris > 10 && r.cost < 512000, id + ': ' + JSON.stringify({ px: r.pixels, tris: r.tris, cost: r.cost }));
  }
  assert.strictEqual(SO.mesh(MO.defShape('MODEL', { item: 'NOWHERE/NOTHING' })).v.length, 8);
});
T('finding: words in names and what an item is, in a folder or in all; nothing found is nothing', () => {
  assert(LIB.find('STAR', null).length >= 8); assert(LIB.find('star', 'SYMBOLS').every(it => it.folder === 'SYMBOLS'));
  assert(LIB.find('KNOT TORUS', null).every(it => it.folder === 'ABSTRACT')); assert(LIB.find('fruit', null).some(it => it.name === 'APPLE'));
  assert.strictEqual(LIB.find('ZZQX', null).length, 0); assert.strictEqual(LIB.find('', 'FOOD').length, LIB.inFolder('FOOD').length);
});
T('a model brought in: an OBJ (quads, negative corners) and an STL (ASCII and binary) read, thinned to fit, packed and unpacked the same', () => {
  // a ball of many corners as OBJ
  const lat = 40, lon = 60, v = [], f = [];
  for (let i = 0; i <= lat; ++i) for (let j = 0; j < lon; ++j) { const a = Math.PI * i / lat, b = 2 * Math.PI * j / lon; v.push([Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]); }
  for (let i = 0; i < lat; ++i) for (let j = 0; j < lon; ++j) { const a = i * lon + j + 1, b = i * lon + (j + 1) % lon + 1; f.push([a, b, b + lon, a + lon]); }
  const obj = v.map(p => 'v ' + p.join(' ')).join('\n') + '\n' + f.map(q => 'f ' + q.map(k => k + '/1/1').join(' ')).join('\n') + '\nf -1 -2 -3\n';
  const m = LIB.parse('ball.obj', new TextEncoder().encode(obj)); assert(m && m.v.length === v.length && m.f.length === f.length * 2 + 1, 'read: ' + (m && m.f.length));
  const d = LIB.decimate(m); assert(d.v.length <= LIB.IMPORT.verts && d.f.length <= LIB.IMPORT.tris && d.f.length > 100, 'thinned: ' + d.v.length + ' ' + d.f.length);
  const s = LIB.pack(d), u = LIB.unpack(s); assert(s.length < 16384, s.length + ' bytes');
  assert.strictEqual(u.f.length, d.f.length); assert(u.v.every((p, i) => p.every((x, k) => Math.abs(x - d.v[i][k]) < 0.01)));
  const sc = Object.assign(MO.defScene(), { shapes: [MO.defShape('MODEL', { item: 'IMPORT', mesh: s, w: 120 })] }); assert(MO.render(sc, 0).pixels > 2000, 'it draws');
  // an STL, ASCII then binary: a tetrahedron
  const P = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]], F = [[0, 2, 1], [0, 1, 3], [0, 3, 2], [1, 2, 3]];
  const ascii = 'solid t\n' + F.map(q => 'facet normal 0 0 0\nouter loop\n' + q.map(i => 'vertex ' + P[i].join(' ')).join('\n') + '\nendloop\nendfacet').join('\n') + '\nendsolid t\n';
  const a = LIB.parse('t.stl', new TextEncoder().encode(ascii)); assert(a && a.v.length === 4 && a.f.length === 4, 'ASCII STL welded');
  const bin = new Uint8Array(84 + 50 * F.length), dv = new DataView(bin.buffer); dv.setUint32(80, F.length, true);
  F.forEach((q, i) => q.forEach((k, j) => P[k].forEach((x, c) => dv.setFloat32(84 + i * 50 + 12 + j * 12 + c * 4, x, true))));
  const b = LIB.parse('t.stl', bin); assert(b && b.v.length === 4 && b.f.length === 4, 'binary STL welded');
  assert.strictEqual(LIB.parse('x.obj', new TextEncoder().encode('hello')), null, 'nothing in it');
  assert.strictEqual(LIB.unpack('!!'), null);
});
T('a thumbnail: the item drawn small, clear where it is not', () => {
  const t = LIB.thumb('POLYHEDRA/ICOSAHEDRON', 48, 36); let on = 0; for (let i = 3; i < t.length; i += 4) if (t[i]) on++;
  assert(on > 300 && on < 48 * 36, on + ' pixels'); assert.strictEqual(LIB.thumb('POLYHEDRA/ICOSAHEDRON', 48, 36), t, 'made once');
});
console.log('\n' + n + ' passed');
