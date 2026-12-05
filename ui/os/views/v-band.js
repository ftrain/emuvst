// STELLATE 88 page: BAND. The Stellate composer (ui/stellate.js): every genre as a star on a map,
// coloured by family with faint lines to its kin; pan, zoom, search, a random genre; a genre's
// tempo, mode, band and four themes; BUILD a song, ADD A MEMBER from any genre, or DRAW A PATH
// across the stars for a song that travels through them.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, V = window.S88V, U = V.U;
const clamp = K.clamp;
window.S88C.def({ id: 'band.build', scope: 'band', label: (c, a) => 'BUILD A ' + (a.genre || '') + ' SONG', icon: 'pBand', when: (c, a) => !!a.genre,
  tip: 'A whole new song in this genre: its own instruments and sounds, effects, tempo, scenes and chords. It replaces this one; one undo brings it back',
  gen: (c, r) => { const gl = L.band().genres(); return gl.length ? { genre: gl[Math.floor(r() * gl.length)].name } : null; }, run: (c, a) => build(a.genre).then(() => null) });
V.add({ key: 'band', name: 'BAND', icon: 'pBand', tip: 'The Stellate band: a map of every genre; build a song in one, add members from others, draw a path', draw });
const ROLES = ['DRUMS', 'BASS', 'KEYS', 'LEAD'];
const FAM_COL = ['t0', 't1', 't2', 't3', 't4', 't5', 't6', 't7', 'sel', 'link', 'glide', 'ok', 'warn', 'wellHi', 'lcdText', 'accent'];

// ======================================================================= the genres: from the band, or ui/genres.json, laid out once
let G0 = null, famList = [], famIdx = {}, byName = new Map(), fileGenres = null;
const LANES = 'KSCHOTRB', LANE_NAME = { K: 'KICK', S: 'SNARE', C: 'CLAP', H: 'HAT', O: 'OPEN HAT', T: 'TOM', R: 'RIM', B: 'BELL' };
L.fetchJSON('genres.json').then(v => { const a = v && (Array.isArray(v) ? v : v.genres); if (Array.isArray(a) && a.length) { fileGenres = a; G0 = null; } });
function genres() {
  const band = L.band();
  let list = !band.stub ? band.genres() : (fileGenres || band.genres());
  if (!list.length && fileGenres) list = fileGenres;
  if (G0 && G0.src === list && G0.n === list.length && G0.f === fileGenres) return G0.list;
  const file = new Map((fileGenres || []).map(g => [String(g.name).toUpperCase(), g]));
  const out = list.map(g => {
    const f = file.get(String(g.name).toUpperCase()) || {};
    const rec = Object.assign({}, f, g);
    rec.family = String(g.family || f.family || g.plan || 'OTHER').toUpperCase();
    rec.name = String(g.name).toUpperCase();
    rec.parent = f.parent || g.parent || null; rec.kin = f.kin || g.kin || []; rec.mode = f.mode || g.mode;
    return rec;
  });
  famList = [...new Set(out.map(g => g.family))].sort(); famIdx = {}; famList.forEach((f, i) => { famIdx[f] = i; });
  const hasXY = out.some(g => typeof g.x === 'number' && typeof g.y === 'number');
  if (hasXY) {
    // rank-normalise x and y (Stellate's space bunches in the middle), then a gentle repulsion so no two stars sit on each other
    const rank = key => { const idx = out.map((g, i) => [g[key] || 0, i]).sort((a, b) => a[0] - b[0]); const r = new Float64Array(out.length); idx.forEach(([, i], k) => { r[i] = k / Math.max(1, out.length - 1); }); return r; };
    const rx = rank('x'), ry = rank('y');
    out.forEach((g, i) => { g.nx = 0.06 + 0.88 * (0.75 * rx[i] + 0.25 * ((g.x || 0))); g.ny = 0.06 + 0.88 * (0.75 * ry[i] + 0.25 * ((g.y || 0))); });
    const n = out.length, minD = 0.016;
    for (let it = 0; it < 14; ++it) for (let i = 0; i < n; ++i) for (let j = i + 1; j < n; ++j) {
      const a = out[i], b = out[j]; let dx = b.nx - a.nx, dy = b.ny - a.ny; const d2 = dx * dx + dy * dy; if (d2 >= minD * minD) continue;
      const d = Math.sqrt(d2) || 1e-4; if (d2 === 0) { dx = Math.cos(i); dy = Math.sin(j); } const push = (minD - d) / 2 / (d || 1);
      a.nx -= dx * push; a.ny -= dy * push; b.nx += dx * push; b.ny += dy * push;
    }
    out.forEach(g => { g.nx = clamp(g.nx, 0.02, 0.98); g.ny = clamp(g.ny, 0.02, 0.98); });
  } else {
    const per = {}; out.forEach(g => { (per[g.family] = per[g.family] || []).push(g); });
    famList.forEach((f, fi) => {
      const arm = fi / famList.length * Math.PI * 2, list2 = per[f];
      list2.forEach((g, k) => { const t = (k + 1) / (list2.length + 1), r = 0.08 + 0.38 * Math.sqrt(t), a = arm + t * 2.4 + Math.sin(k * 12.9898) * 0.16, j = 1 + Math.sin(k * 78.233) * 0.07; g.nx = 0.5 + Math.cos(a) * r * j; g.ny = 0.5 + Math.sin(a) * r * j; });
    });
  }
  out.forEach(g => { g.rank = (g.parent ? 0 : 100) + (g.kin ? g.kin.length : 0); });
  byName = new Map(out.map(g => [g.name, g])); recCache.clear();
  G0 = { src: list, n: list.length, list: out, f: fileGenres };
  return out;
}
const recCache = new Map();
const genreRec = name => {
  if (recCache.has(name)) return recCache.get(name);
  const band = L.band(); let r = null;
  if (!band.stub) { try { r = band.genre(name); } catch (e) { r = null; } }
  r = r || byName.get(name) || null; if (r) recCache.set(name, r); return r;
};
const famCol = f => FAM_COL[(famIdx[f] || 0) % FAM_COL.length];
const kinOf = g => [].concat(g.kin || [], g.parent ? [g.parent] : []).map(n => byName.get(String(n).toUpperCase())).filter(Boolean);
// drums are lanes keyed by letter ({K: 'x...x...', H: '.x.x'}): as text, Stellate's own 'Kx...x...Hx.x.'
const lanesText = d => { if (!d) return ''; if (typeof d === 'string') return d; const B = L.band(); if (B.drumText) try { return B.drumText(d); } catch (e) { /* ours */ } return LANES.split('').filter(k => d[k] && /[xX]/.test(d[k])).map(k => k + d[k]).join(''); };
const parseLanes = t => { const o = {}; let cur = null; for (const ch of String(t || '')) { if (LANES.includes(ch)) { cur = ch; o[cur] = ''; } else if (cur && '.xX-'.includes(ch)) o[cur] += ch === '-' ? '.' : ch; } return o; };
const lanesToText = o => LANES.split('').filter(k => o[k] && /[xX]/.test(o[k])).map(k => k + o[k]).join('');
function themesOf(rec) {
  if (!rec) return ['', '', '', ''];
  const t = rec.themes;
  if (Array.isArray(t)) return [lanesText(rec.drums), t[0] || '', t[1] || '', t[2] || ''];
  if (t && typeof t === 'object') return [lanesText(t.drums || rec.drums), t.bass || '', t.keys || '', t.lead || ''];
  return [lanesText(rec.drums), '', '', ''];
}
function bandOf(rec) {
  if (!rec) return [];
  if (Array.isArray(rec.sounds)) return rec.sounds.map((s, i) => [ROLES[i] || 'PART ' + (i + 1), String(s).split(':').pop()]);
  if (rec.band && typeof rec.band === 'object') return Object.entries(rec.band).map(([k, v]) => [k.toUpperCase(), String(v)]);
  if (Array.isArray(rec.who)) return [['DRUMS', 'KIT']].concat(rec.who.map((w, i) => [ROLES[i + 1] || 'PART', w]));
  return [];
}
function select(name) { U.band.genre = name; const rec = genreRec(name); U.band.themes = themesOf(rec); }

// ======================================================================= the page
function draw(r) {
  const list = genres(), band = L.band();
  if (!U.band.view) U.band.view = { cx: 0.5, cy: 0.5, z: 1 };
  if (!U.band.genre && list.length) select((M.song.band && M.song.band.genre) || list[0].name);
  const c = V.header(r, 'BAND', 'pBand');
  K.label('bd.n', r.x + 104, r.y + 13, 230, list.length + ' GENRES · ' + famList.length + ' FAMILIES', 'g11', 'small');
  if (band.stub) K.region(r.x + 104, r.y + 4, 230, 18, { id: 'bd.stub', tip: 'The Stellate composer (ui/stellate.js) is not here yet: the map shows what it can, BUILD sets the tempo and key only' });
  K.seg('bd.mode', r.x + 340, r.y + 4, 150, 18, { opts: [{ label: 'MAP', icon: 'star', tip: 'The genres as a star map' }, { label: 'LIST', icon: 'folder', tip: 'The genres by family, with the ones derived from them' }], get: () => U.band.list ? 1 : 0, set: v => { U.band.list = v; } });
  K.textField('bd.search', r.x + 498, r.y + 4, 180, 18, { get: () => U.band.q || '', set: v => { U.band.q = v; const hit = list.find(g => g.name.startsWith(v.toUpperCase())) || list.find(g => g.name.includes(v.toUpperCase())); if (hit) { select(hit.name); fly(hit); } }, allowEmpty: true, placeholder: 'search a genre…', max: 24, tip: 'Type a genre and press return: the map flies to it' });
  K.button('bd.dice', r.x + 684, r.y + 4, 64, 18, { icon: 'dice', label: 'ANY', tip: 'A random genre', click: () => { const g = list[Math.floor(Math.random() * list.length)]; if (g) { select(g.name); fly(g); } } });
  const pw = 318, mx = c.x + 6, mw = c.w - 12 - pw - 8, my = c.y, mh = c.h - 6;
  if (U.band.list) genreList(list, mx, my, mw, mh); else map(list, mx, my, mw, mh);
  panel(c.x + c.w - 6 - pw, c.y, pw, mh);
}
function fly(g) { const v = U.band.view; v.cx = g.nx; v.cy = g.ny; v.z = Math.max(v.z, 2.5); }

function map(list, x, y, w, h) {
  const v = U.band.view, tool = U.band.tool || 0;
  G.fill(x, y, w, h, 'black'); G.frame(x - 1, y - 1, w + 2, h + 2, 'g5');
  G.clip(x, y, w, h);
  const sx = nx => x + w / 2 + (nx - v.cx) * v.z * Math.min(w, h), sy = ny => y + h / 2 + (ny - v.cy) * v.z * Math.min(w, h);
  // the faint far stars, then nebulae: a dithered cloud at the heart of each family
  for (let i = 0; i < 90; ++i) { const px = x + ((i * 97.3) % w), py = y + ((i * 57.7 + i * i * 0.31) % h); G.fill(px, py, 1, 1, i % 3 ? 'g3' : 'g5'); }
  const famLabels = [];
  const cent = {}; for (const g of list) { const c2 = cent[g.family] = cent[g.family] || { x: 0, y: 0, n: 0 }; c2.x += g.nx; c2.y += g.ny; c2.n++; }
  for (const [f, c2] of Object.entries(cent)) {
    const cx = sx(c2.x / c2.n), cy = sy(c2.y / c2.n), rad = Math.max(16, Math.sqrt(c2.n) * 9 * v.z);
    const nc = famCol(f) + (G.C[famCol(f) + 'd'] ? 'd' : '');
    for (let ring = 3; ring >= 1; --ring) { const rr = rad * ring / 3; G.alpha(0.13); for (let dy = -rr * 0.7; dy < rr * 0.7; dy += 2) { const hw = rr * Math.sqrt(Math.max(0, 1 - (dy / (rr * 0.7)) ** 2)); G.dither(cx - hw, cy + dy, hw * 2, 2, nc, null); } }
    G.alpha(1);
    if (v.z < 3 && c2.n > 2) famLabels.push([f, cx, cy - rad * 0.7 - 6]);
  }
  // threads only for the genre you point at or have picked: its parent and its kin, nothing else
  // (all of them at once were a hairball)
  const inMap = K.over(x, y + 28, w, h - 28);
  const hov0 = inMap ? list.find(g => Math.abs(K.mouse.x - sx(g.nx)) < 5 && Math.abs(K.mouse.y - sy(g.ny)) < 5) : null;
  const threads = (g, c, a) => {
    if (!g) return; G.alpha(a);
    const par = g.parent ? byName.get(String(g.parent).toUpperCase()) : null;
    for (const k of kinOf(g)) G.line(sx(g.nx), sy(g.ny), sx(k.nx), sy(k.ny), k === par ? c : famCol(k.family));
    G.alpha(1);
  };
  const selG = byName.get(U.band.genre);
  threads(selG, 'white', 0.75);
  if (hov0 && hov0 !== selG) threads(hov0, 'amber', 0.9);
  // the path being drawn, or the song's path
  const path = (U.band.path && U.band.path.length ? U.band.path : (M.song.band && M.song.band.path) || []).map(p => byName.get(String(p.genre || p).toUpperCase())).filter(Boolean);
  if (path.length > 1) G.poly(path.map(g => [sx(g.nx), sy(g.ny)]), 'amber', 2);
  // the stars
  const sel = U.band.genre, now = playingGenre();
  let hover = null; const vis = [];
  for (const g of list) {
    const px = sx(g.nx), py = sy(g.ny); if (px < x - 4 || px > x + w + 4 || py < y - 4 || py > y + h + 4) continue;
    vis.push([g, px, py]);
    const big = g.name === sel || g.name === now, s = big ? 2 : v.z > 2.5 ? 2 : 1;
    G.fill(px - s, py - s, s * 2 + 1, s * 2 + 1, famCol(g.family));
    if (g.name === now) G.ring(px, py, 9 + (K.now() / 120 % 4), 'play', 1);
    if (Math.abs(K.mouse.x - px) < 5 && Math.abs(K.mouse.y - py) < 5) hover = g;
  }
  // the selected star: a crosshair
  const sg = byName.get(sel);
  if (sg) { const px = sx(sg.nx), py = sy(sg.ny); G.alpha(0.55); G.fill(x, py, px - 7 - x, 1, 'white'); G.fill(px + 8, py, x + w - px - 8, 1, 'white'); G.fill(px, y, 1, py - 7 - y, 'white'); G.fill(px, py + 8, 1, y + h - py - 8, 'white'); G.alpha(1); G.frame(px - 5, py - 5, 11, 11, 'white'); }
  // labels: the selected and the playing first, then the templates, then the rest as zoom allows; never two on top of each other
  const placed = [], famPlaced = []; for (const [f, fx, fy] of famLabels) { const tw = G.tw(f, 'small'); if (famPlaced.some(p => Math.abs(p[0] - fx) < (tw + p[2]) / 2 + 4 && Math.abs(p[1] - fy) < 12)) continue; famPlaced.push([fx, fy, tw]); G.text(fx - tw / 2, fy, f, 'g6', 'small'); }
  placed.push(...famPlaced.map(p => [p[0] - p[2] / 2 - 2, p[1] - 6, p[2] + 4, 12]));
  const fits = (bx, by, bw, bh) => !placed.some(p => bx < p[0] + p[2] && bx + bw > p[0] && by < p[1] + p[3] && by + bh > p[1]);
  const order = vis.slice().sort((a, b) => ((b[0].name === sel || b[0].name === now) - (a[0].name === sel || a[0].name === now)) || (b[0].rank - a[0].rank));
  const maxLabels = Math.round(14 * v.z * v.z);
  let count = 0;
  for (const [g, px, py] of order) {
    const key = g.name === sel || g.name === now;
    if (!key && count >= maxLabels) break;
    const tw = G.tw(g.name, 'small') + 2, bx = px + 6, by = py - 9;
    if (!fits(bx - 1, by - 1, tw + 2, 11) || bx + tw > x + w - 2) continue;
    placed.push([bx - 1, by - 1, tw + 2, 11]); count++;
    if (key) { G.fill(bx - 1, by - 1, tw + 2, 11, 'black'); }
    G.text(bx, by + 4, g.name, key ? 'white' : g.parent ? 'g8' : 'g11', 'small');
  }
  G.unclip();
  // the tools on the map
  K.seg('bd.tool', x + 6, y + 6, 190, 18, { opts: [{ label: 'LOOK', icon: 'hand', tip: 'Drag to pan, scroll to zoom, click a star to pick it' }, { label: 'PATH', icon: 'pencil', tip: 'Draw a path across the stars: a song that travels through them' }], get: () => tool, set: t2 => { U.band.tool = t2; U.band.path = []; } });
  K.button('bd.zin', x + w - 54, y + 6, 22, 18, { icon: 'plus', tip: 'Zoom in', click: () => { v.z = Math.min(12, v.z * 1.5); } });
  K.button('bd.zout', x + w - 28, y + 6, 22, 18, { icon: 'minus', tip: 'Zoom out', click: () => { v.z = Math.max(0.6, v.z / 1.5); } });
  const tipOf = g => g.name + (yearOf(g) != null ? ' · ' + yearText(g) : '') + (g.place ? ' · ' + g.place : '') + ' · ' + (g.family || '') + ' · ' + (g.bpm || '?') + ' BPM' + (g.mode ? ' · ' + g.mode : '') + (bandOf(genreRec(g.name)).length ? ' · ' + bandOf(genreRec(g.name)).map(b => b[1]).join(', ') : '');
  K.region(x, y + 28, w, h - 28, { id: 'bd.map', cursor: tool ? 'pencil' : 'hand', tip: hover ? tipOf(hover) : tool ? 'Drag across the stars to draw a path' : 'The genres: drag to pan, scroll to zoom, click a star',
    down: () => { K.drag.cx = v.cx; K.drag.cy = v.cy; if (tool) U.band.path = []; },
    move: (mx2, my2) => {
      const d = K.drag; const k = v.z * Math.min(w, h);
      if (!tool) { v.cx = d.cx - (mx2 - d.x0) / k; v.cy = d.cy - (my2 - d.y0) / k; return; }
      const near = list.find(g => Math.abs(sx(g.nx) - mx2) < 7 && Math.abs(sy(g.ny) - my2) < 7);
      if (near && U.band.path[U.band.path.length - 1] !== near.name) U.band.path.push(near.name);
    },
    up: (mx2, my2, d) => {
      if (!d.moved) { const near = list.find(g => Math.abs(sx(g.nx) - mx2) < 7 && Math.abs(sy(g.ny) - my2) < 7); if (near) select(near.name); return; }
      if (tool && U.band.path.length >= 2) buildPath(U.band.path.slice());
    },
    wheel: dd => { v.z = clamp(v.z * (dd > 0 ? 1.25 : 0.8), 0.6, 12); } });
  if (U.band.path && U.band.path.length) K.elide('bd.pathl', x + 8, y + h - 10, w - 16, 'PATH: ' + U.band.path.join(' > '), 'amber', 'small');
}
function playingGenre() {
  const b = M.song.band; if (!b || !V.playing()) return null;
  const bar0 = Math.floor((M.transport.posSteps || 0) / 16) + 0;
  if (Array.isArray(b.form) && b.form.length && b.form[0].genre) { const sec = b.form.find(sc => bar0 >= sc.start && bar0 < sc.start + sc.bars) || b.form[b.form.length - 1]; return String(sec.genre).toUpperCase(); }
  if (Array.isArray(b.path) && b.path.length) {
    const bar = Math.floor((M.transport.posSteps || 0) / 16) + 0;
    let at = 0; for (const p of b.path) { const bars = p.bars || 8; if (bar < at + bars) return String(p.genre || p).toUpperCase(); at += bars; }
    return String(b.path[b.path.length - 1].genre || b.path[b.path.length - 1]).toUpperCase();
  }
  return b.genre ? String(b.genre).toUpperCase() : null;
}
// the LIST: a table, NAME YEAR PLACE FAMILY BPM MODE; a header sorts by its column (again: the other way). Sorted by
// year, it falls into decades (or centuries, before 1900) under headers. The year is the genre's year, or its range's
// first; a genre without one sorts last. (By FAMILY, the old order: each genre followed by the ones derived from it.)
const COLS = [['NAME', 'name', 0.34], ['YEAR', 'year', 0.12], ['PLACE', 'place', 0.2], ['FAMILY', 'family', 0.14], ['BPM', 'bpm', 0.08], ['MODE', 'mode', 0.12]];
const yearOf = g => { const y = Array.isArray(g.year) ? g.year[0] : g.year; return typeof y === 'number' && isFinite(y) ? y : null; };
const yr = y => y < 0 ? (-y) + ' BC' : String(y);
const yearText = g => Array.isArray(g.year) ? yr(g.year[0]) + '–' + yr(g.year[1]) : yearOf(g) != null ? yr(yearOf(g)) : '—';
const era = y => y == null ? 'NO YEAR' : y < 0 ? (Math.ceil(-y / 100) * 100) + 's BC' : y < 1900 ? (Math.floor(y / 100) * 100) + 's' : (Math.floor(y / 10) * 10) + 's';
window.S88C.def({ id: 'band.sort', scope: 'band', label: (c, a) => 'SORT BY ' + a.col, noIcon: 'its column', tip: (c, a) => 'Sort the genres by ' + String(a.col).toLowerCase() + ' (again: the other way)', when: (c, a) => COLS.some(k => k[0] === a.col),
  gen: (c, r) => ({ col: COLS[Math.floor(r() * COLS.length)][0] }), run: (c, a) => { const B = U.band; if (B.sort === a.col) B.desc = B.desc ? 0 : 1; else { B.sort = a.col; B.desc = 0; } } });
function genreList(list, x, y, w, h) {
  const B = U.band, col = COLS.find(k => k[0] === B.sort) || COLS[0], key = col[1], dir = B.desc ? -1 : 1, rows = [];
  if (B.sort === 'FAMILY') {
    for (const f of famList) {
      rows.push({ fam: f });
      const fam = list.filter(g => g.family === f), names = new Set(fam.map(g => g.name));
      const roots = fam.filter(g => !g.parent || !names.has(String(g.parent).toUpperCase()));
      const add = (g, depth) => { rows.push({ g, depth }); fam.filter(k => String(k.parent || '').toUpperCase() === g.name).forEach(k => add(k, depth + 1)); };
      roots.forEach(g => add(g, 0));
    }
    if (dir < 0) rows.reverse();
  } else {
    const val = g => key === 'year' ? yearOf(g) : g[key];
    const sorted = list.slice().sort((a, b) => { const va = val(a), vb = val(b); if (va == null && vb == null) return a.name < b.name ? -1 : 1; if (va == null) return 1; if (vb == null) return -1; return (va < vb ? -1 : va > vb ? 1 : a.name < b.name ? -1 : 1) * dir; });
    let last = null;
    for (const g of sorted) { if (key === 'year') { const e = era(yearOf(g)); if (e !== last) { rows.push({ fam: e }); last = e; } } rows.push({ g, depth: 0 }); }
  }
  // the header: a button a column, the sorted one with a pixel arrow
  const cx = []; let xx = x; for (const k of COLS) { const cw = Math.floor((w - 14) * k[2]); cx.push([xx, cw]); xx += cw; }
  COLS.forEach((k, i) => {
    const [hx, hw] = cx[i], on = col === k;
    K.button('bd.sort' + i, hx, y, hw - 2, 16, { cmd: 'band.sort', args: { col: k[0] }, label: k[0], font: 'small', col: 'select', on });
    if (on) { const ax = hx + hw - 12, ay = y + 6; for (let r = 0; r < 4; ++r) G.fill(ax + (B.desc ? r : 3 - r), ay + r, 7 - 2 * (B.desc ? r : 3 - r), 1, 'white'); }
  });
  const selRow = rows.findIndex(rw => rw.g && rw.g.name === U.band.genre);
  K.list('bd.list', x, y + 19, w, h - 19, { n: rows.length, rowH: 18, sel: selRow, cmds: ['list.choose'],
    draw: (i, lx, yy, ww, hh, hv, sel) => { const rw = rows[i]; if (rw.fam) { G.fill(lx, yy, ww, hh, 'g3'); K.label('bd.lf' + i, lx + 8, yy + hh / 2, ww - 16, rw.fam, 'white', 'small'); return; }
      const g = rw.g, ink = sel ? 'white' : 'ink', dim = sel ? 'white' : 'g5';
      G.fill(lx + 4 + rw.depth * 14, yy + 6, 6, 6, famCol(g.family)); if (rw.depth) G.fill(lx + rw.depth * 14, yy + 9, 6, 1, 'g6');
      K.elide('bd.lg' + i, lx + 14 + rw.depth * 14, yy + hh / 2, cx[0][1] - 16 - rw.depth * 14, g.name, ink);
      K.elide('bd.ly' + i, cx[1][0] + 2, yy + hh / 2, cx[1][1] - 4, yearText(g), dim, 'small');
      K.elide('bd.lp' + i, cx[2][0] + 2, yy + hh / 2, cx[2][1] - 4, String(g.place || '—').toUpperCase(), dim, 'small');
      K.elide('bd.lfm' + i, cx[3][0] + 2, yy + hh / 2, cx[3][1] - 4, g.family || '', dim, 'small');
      K.elide('bd.lb' + i, cx[4][0] + 2, yy + hh / 2, cx[4][1] - 4, String(g.bpm || ''), dim, 'small');
      K.elide('bd.lm' + i, cx[5][0] + 2, yy + hh / 2, cx[5][1] - 4, g.mode || '', dim, 'small'); },
    click: i => { if (rows[i].g) select(rows[i].g.name); }, dbl: i => { if (rows[i].g) { select(rows[i].g.name); U.band.list = 0; fly(rows[i].g); } },
    tip: i => rows[i].g ? rows[i].g.name + (yearOf(rows[i].g) != null ? ', ' + yearText(rows[i].g) : '') + (rows[i].g.place ? ', ' + rows[i].g.place : '') + ': click to pick, double-click to see it on the map' : rows[i].fam });
}

// ======================================================================= the genre and the band
function panel(x, y, w, h) {
  const s = M.song, name = U.band.genre, rec = name ? genreRec(name) : null, g = name ? byName.get(name) : null;
  const r = K.panel(x, y, w, h, name || 'PICK A GENRE', { col: g ? famCol(g.family) + (G.C[famCol(g.family) + 'd'] ? 'd' : '') : 'g3', icon: 'star' });
  if (!rec) { K.label('bd.none', r.x, r.y + 10, r.w, 'Click a star.', 'g4'); return; }
  K.label('bd.fam', r.x, r.y + 6, r.w, (g && g.family || '') + (rec.parent ? ' · FROM ' + String(rec.parent).toUpperCase() : ''), 'g4', 'small');
  K.label('bd.meta', r.x, r.y + 20, r.w, (rec.bpm || '?') + ' BPM · ' + (M.NOTE_NAMES[rec.key || 0] || '') + ' ' + (rec.mode || '') + (rec.swing ? ' · SWING ' + rec.swing : '') + (rec.plan ? ' · ' + rec.plan : ''), 'ink');
  const bandL = bandOf(rec);
  K.label('bd.who', r.x, r.y + 36, r.w, bandL.length ? 'THE BAND: ' + bandL.map(b => b[1]).join(' · ') : 'THE BAND: DRUMS, BASS, KEYS, LEAD', 'g3', 'small');
  // the themes
  let yy = r.y + 48; U.band.themes = U.band.themes || themesOf(rec);
  // the drummer's lanes: a row a lane, click a step for a hit, again for an accent, again for nothing
  { const lanes = parseLanes(U.band.themes[0]), n = Math.max(16, ...Object.values(lanes).map(l => l.length)), lx = r.x + 46, lw = r.w - 46, cw = lw / n, rh = 7;
    K.label('bd.tl0', r.x, yy + 4, 44, 'DRUMS', 'ink', 'small');
    LANES.split('').forEach((ln, li) => {
      const row = lanes[ln] || '', ly = yy + li * (rh + 1);
      K.label('bd.ln' + ln, r.x + 34, ly + rh / 2, 10, ln, row ? 'ink' : 'g8', 'small');
      for (let st = 0; st < n; ++st) { const ch = row[st] || '.'; G.fill(lx + st * cw, ly, cw - 1, rh, ch === 'X' ? 'accent' : ch === 'x' ? G.TRACK[0] : st % 4 ? 'g10' : 'g9'); }
    });
    K.region(lx, yy, lw, 8 * (rh + 1), { id: 'bd.lanes', cursor: 'finger', tip: "The drummer's theme, a lane a row (K kick, S snare, C clap, H hat, O open hat, T tom, R rim, B bell): click a step for a hit, again for an accent",
      click: (mx, my) => { const st = clamp(Math.floor((mx - lx) / cw), 0, n - 1), ln = LANES[clamp(Math.floor((my - yy) / (rh + 1)), 0, 7)]; const row = (lanes[ln] || '.'.repeat(n)).padEnd(n, '.').split(''); row[st] = row[st] === '.' ? 'x' : row[st] === 'x' ? 'X' : '.'; lanes[ln] = row.join(''); U.band.themes[0] = lanesToText(lanes); } });
    yy += 8 * (rh + 1) + 6; }
  ROLES.forEach((role, k) => {
    if (k === 0) return;
    K.label('bd.tl' + k, r.x, yy + 9, 44, role, 'ink', 'small');
    K.textField('bd.th' + k, r.x + 46, yy, r.w - 46, 18, { get: () => U.band.themes[k], set: v => { U.band.themes[k] = v; }, upper: false, allowEmpty: true, max: 32, tip: role + "'s theme, a step a character: . rest, - hold, 1-9 scale degrees, a-i below", font: 'ui' });
    themeGrid(U.band.themes[k], r.x + 46, yy + 20, r.w - 46, 10, k);
    yy += 32;
  });
  const trackOpts = s.tracks.map((t, i) => (i + 1) + ' ' + t.name);
  K.field('bd.seed', r.x, yy, 120, 18, { label: 'SEED', get: () => U.band.seed, set: v => { U.band.seed = v; }, min: 1, max: 9999, def: 1, tip: 'The same seed builds the same song' });
  K.button('bd.reseed', r.x + 126, yy, 26, 18, { icon: 'dice', tip: 'A new seed', click: () => { U.band.seed = 1 + Math.floor(Math.random() * 9999); } });
  yy += 26;
  K.button('bd.build', r.x, yy, r.w, 32, { cmd: 'band.build', args: { genre: name }, label: 'BUILD A ' + name + ' SONG', face: 'plusDk', inkOff: 'white', font: 'head' });
  yy += 38;
  // add a member from this genre to the song as it is
  K.label('bd.al', r.x, yy + 6, r.w, 'OR ADD ONE MEMBER TO THIS SONG', 'g4', 'small'); yy += 14;
  U.band.addRole = U.band.addRole || 0; U.band.addTrack = U.band.addTrack == null ? -1 : U.band.addTrack;
  K.pick('bd.arole', r.x, yy, 110, 18, { opts: ROLES.map(x2 => ({ label: x2, icon: x2 === 'DRUMS' ? 'mDRUMS' : x2 === 'BASS' ? 'mMONO' : 'mPOLY' })), get: () => U.band.addRole, set: v => { U.band.addRole = v; }, tip: 'Which member to add' });
  K.pick('bd.atrk', r.x + 116, yy, r.w - 116, 18, { label: 'ON', lw: 22, opts: [{ label: 'A NEW TRACK', icon: 'plus' }].concat(trackOpts), get: () => U.band.addTrack + 1, set: v => { U.band.addTrack = v - 1; }, tip: 'A new track, or one to replace' });
  yy += 24;
  K.button('bd.add', r.x, yy, r.w, 26, { icon: 'plus', label: 'ADD A ' + name + ' ' + ROLES[U.band.addRole], face: 'plus', tip: 'Add a ' + ROLES[U.band.addRole].toLowerCase() + ' playing ' + name + ' to the song you have (say, a drumbeat under a chant)', click: () => addMember(name) });
}
function themeGrid(t, x, y, w, h, k) {
  const s = String(t || ''), n = Math.max(16, Math.min(32, s.length)), cw = w / n;
  for (let i = 0; i < n; ++i) { const ch = s[i] || '.'; const on = ch !== '.' && ch !== ' '; G.fill(x + i * cw, y, cw - 1, h, on ? (ch === '-' ? G.TRACK[k * 2] + 'd' : G.TRACK[k * 2]) : 'g10'); }
}
function result(r) { if (!r) return null; return typeof r === 'string' ? r : JSON.stringify(r); }
// BUILD: a whole new song for the genre (its own tracks and sounds, effects, tempo, scenes and chords), replacing
// this one outright: one undo step brings it back (the command band.build)
async function build(name) {
  const band = L.band();
  try {
    // a blank song of just the band (drums, bass, keys, lead) for the composer to fill: nothing of the old one stays
    const blank = V.INIT.song(); blank.tracks = [blank.tracks[0], blank.tracks[1], blank.tracks[2], blank.tracks[5]].map((t, i) => Object.assign(t, { name: ['DRUMS', 'BASS', 'KEYS', 'LEAD'][i], midiCh: i + 1 }));
    blank.scenes[0].pats = [0, 0, 0, 0];
    const themes = U.band.themes ? U.band.themes.slice(0, 4) : undefined, fresh = window.S88Schema.toV2(window.S88Schema.migrate(blank));
    let out = band.stub ? null : await band.build(fresh, { genre: name, themes, members: [0, 1, 2, 3], seed: U.band.seed, whole: true });
    if (!out) out = stubBuild(name);
    const song = typeof out === 'string' ? JSON.parse(out) : out;
    song.band = Object.assign({}, song.band || {}, { genre: name, seed: U.band.seed });
    V.setSong(song);
    K.say('BUILT ' + name + ' — UNDO TO GET YOUR SONG BACK');
  } catch (e) { K.say("Couldn't build: " + e.message); }
}
V.bandBuild = build;
async function addMember(name) {
  const band = L.band(), role = ROLES[U.band.addRole].toLowerCase();
  if (!band.addMember) { K.say('The composer cannot add members yet'); return; }
  try {
    const before = M.songJSON ? M.songJSON() : JSON.stringify(M.song);
    const out = await band.addMember(V.forBand(), { role, genre: name, track: U.band.addTrack < 0 ? 'new' : U.band.addTrack, seed: U.band.seed });
    if (out) { V.setSong(result(out)); V.pushHistory(before); K.say('Added a ' + name + ' ' + role); }
  } catch (e) { K.say("Couldn't add: " + e.message); }
}
function buildPath(names) {
  K.confirm('A SONG ALONG THE PATH', 'Build a song that travels ' + names.join(' > ') + '? It replaces ' + M.song.name + ' (undo brings it back).', 'BUILD', async () => {
    const band = L.band(), before = M.songJSON ? M.songJSON() : JSON.stringify(M.song);
    try {
      let out = band.buildPath ? await band.buildPath(V.forBand(), { genres: names, seed: U.band.seed, members: U.band.members.slice() }) : null;
      if (!out) { out = band.stub ? stubBuild(names[0]) : await band.build(V.forBand(), { genre: names[0], members: U.band.members.slice(), seed: U.band.seed }); K.say('The composer has no paths yet: built ' + names[0]); }
      V.setSong(result(out)); if (!M.song.band || !M.song.band.path) M.song.band = Object.assign({}, M.song.band || {}, { genre: names[0], path: names.map(n => ({ genre: n, bars: 8 })) });
      V.pushHistory(before); U.band.path = []; K.say('Built a song through ' + names.length + ' genres');
    } catch (e) { K.say("Couldn't build: " + e.message); }
  });
}
// without the composer: the genre's tempo, key and chords on an empty song
function stubBuild(name) {
  const rec = genreRec(name) || {}, s = V.INIT.song();
  s.name = name.slice(0, 20); s.bpm = rec.bpm || 120; s.swing = rec.swing ? clamp(50 + rec.swing, 50, 75) : 50; s.key = rec.key || 0;
  s.band = { genre: name, seed: U.band.seed };
  return s;
}
})();
