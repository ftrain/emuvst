// STELLATE 88: the VOICE operator's choir director (spec 21), no page of its own: SOUND draws a VOICE operator's card,
// expanded, with V.voicePanel. The commands of the choir (its singers, each with its tract, and how they sing together:
// PURE, SCATTER, SPREAD, BLEND, STAGE, BREATH SYNC, SHAPE), of the singer (the glottis, the tract, the pitch, the
// vibrato) and of the vowel square (Story's two shapes of the tract as a plane: a point to sing toward, and a path to
// move along, aimed as the cube's automorph is). The words are NOTES's (spec 21.x).
(function () {
'use strict';
const Host = window.S88Host;
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops;
const clamp = Host.clamp;
const { sp, ENG_SHORT, GLOTTIS, isPath, SQ, VELUM_AT } = window.S88App.voiceParts; // (os/app/voice.js)

// what the singer sings now, written beside its picture (the throat's, the cube's): the phoneme large, the word
// under it, then the lines given (dim). In the box (x, y, w, h), centred in it; what does not fit is left out
/** @param {string} id @param {number} x @param {number} y @param {number} w @param {number} h @param {string[]} [more] */
const readout = (id, x, y, w, h, more = []) => {
  const sp = M.speechNow || {}, k = sp.k ? String(sp.k) : '', word = k && sp.word ? String(sp.word).toUpperCase() : '';
  const big = G.FONTS.title.size + 4, sm = G.FONTS.small.size + 3;
  /** @type {[string, string, string, number][]} */
  let rows = [[k || 'AT REST', k ? 'amber' : 'wellText', k && G.tw(k, 'title') <= w ? 'title' : 'small', 0]];
  rows[0][3] = rows[0][2] === 'title' ? big : sm;
  if (word) rows.push([word, 'wellHi', 'small', sm]);
  more.forEach(m => rows.push([m, 'wellDim', 'small', sm]));
  while (rows.length > 1 && rows.reduce((a, r) => a + r[3], 0) > h) rows.pop();
  if (rows[0][3] > h || w < 12) return;
  let cy = y + (h - rows.reduce((a, r) => a + r[3], 0)) / 2;
  rows.forEach((r, i) => { K.elide(id + '.r' + i, x, Math.round(cy + r[3] / 2), w, r[0], r[1], r[2], 'center'); cy += r[3]; });
};
// THE THROAT (spec 21.8): the tract from the side, fitted to its box and centred in it at any size. The line runs 11
// units across (glottis to lips) and 13 up; the fixed walls stand R from it, the nose 1.2 over the roof, the glottis's
// light under the bottom. What is sung is written in the room under the chin (the tongue never reaches it), or, in a
// box much wider than the tract, beside it
/** @param {string} id @param {number} x @param {number} y @param {number} w @param {number} h @param {{ label?: boolean }} [o] */
V.tractView = (id, x, y, w, h, o = {}) => {
  G.well(x, y, w, h, 'well');
  const area = V.tractNow(), line = V.tractLine(), sp = M.speechNow || {};
  const R = 2.4, L = -R - 0.4, RT = 11.8, T = -3 - R - 1.7, B = 11.3, bw = RT - L, bh = B - T;
  const sm = G.FONTS.small.size + 2, names = o.label !== false && Math.min((w - 10) / bw, (h - 8 - sm) / bh) >= 6; // (the parts named where there is room)
  const top = names ? sm : 0; // (NOSE, over the nose)
  let u = Math.min((w - 10) / bw, (h - 8 - top) / bh);
  const side = o.label !== false && w - 10 - bw * u >= 84; // (a wide box: what is sung beside the tract, not under its chin)
  const sw = side ? Math.min(132, w - 10 - bw * u - 8) : 0;
  u = Math.max(1, u);
  const gx = x + (w - bw * u - (side ? sw + 8 : 0)) / 2, gy = y + top + (h - top - bh * u) / 2, ox = gx - L * u, oy = gy - T * u;
  /** @param {{ x: number, y: number, nx: number, ny: number }} q @param {number} off @returns {[number, number]} */
  const P = (q, off) => [ox + (q.x + q.nx * off) * u, oy + (q.y + q.ny * off) * u];
  const d = (/** @type {number} */ a) => Math.min(2 * R - 0.2, Math.max(0, 1.1 * Math.sqrt(Math.max(0, a)))); // the opening (units) from the area (cm2)
  // the air in the tract: between the fixed wall (+R) and the moving one (+R - opening)
  const wall = line.map((/** @type {{ x: number, y: number, nx: number, ny: number }} */ q) => P(q, R)), floor = line.map((/** @type {{ x: number, y: number, nx: number, ny: number }} */ q, /** @type {number} */ j) => P(q, R - d(area[j])));
  G.fillPoly(wall.concat(floor.slice().reverse()), 'wellLine2');
  // the nose: up from the velum, open as far as the velum is (0 to 2 cm2), to the nostrils
  const vel = Math.max(0, Math.min(1, (+sp.velum || 0) / 1.2)), v0 = P(line[VELUM_AT], R);
  const nose = [[v0[0], v0[1]], [v0[0] + 0.8 * u, v0[1] - 1.2 * u], [ox + 9.5 * u, v0[1] - 1.2 * u], [ox + 10.6 * u, v0[1] - 0.4 * u]];
  G.poly(nose, vel > 0.05 ? 'amberDk' : 'wellText', Math.max(1, Math.round(1 + vel * 3 * u / 4)));
  // the walls: the roof and back fixed, the tongue and floor the singer's
  G.poly(wall, 'wellText', 1);
  G.poly(floor, 'amber', Math.max(1, Math.round(u / 3)));
  // the lips: closing as the last points close
  const lipA = Math.min(area[42], area[43]), lp = P(line[43], R), lf = P(line[43], R - d(lipA));
  G.fill(lp[0] - 1, lp[1] - 2, Math.max(2, u / 2), 3, 'rec'); G.fill(lf[0] - 1, lf[1] - 1, Math.max(2, u / 2), 3, 'rec');
  // the glottis: lit while it voices
  const g = P(line[0], R / 2), on = (+sp.voice || 0) > 0.05 && V.playing();
  G.disc(g[0], g[1] + u / 2, Math.max(2, u / 2), on ? 'amber' : 'g8');
  if (o.label !== false) {
    // the room under the chin: right of the throat's front wall at its widest, under the mouth's floor at its lowest
    const cx0 = ox + (R + 0.7) * u, cx1 = ox + RT * u, cy0 = oy + (-3 + R + 0.5) * u, cy1 = oy + B * u;
    let ry0 = cy0, ry1 = cy1;
    if (names) {
      const nm = (/** @type {string} */ key, /** @type {string} */ s, /** @type {number} */ lx, /** @type {number} */ cy) => K.label(id + '.' + key, lx, Math.round(cy), G.tw(s, 'small') + 1, s, 'wellDim', 'small');
      nm('nose', vel > 0.05 ? 'NOSE OPEN' : 'NOSE', v0[0] + 1.2 * u, v0[1] - 1.2 * u - sm / 2 - 2);
      nm('lips', 'LIPS', cx1 - G.tw('LIPS', 'small') - 1, cy0 + sm / 2);
      nm('glot', on ? 'VOICED' : 'GLOTTIS', cx0, cy1 - sm / 2);
      ry0 += sm + 2; ry1 -= sm + 2;
    }
    if (side) readout(id, gx + bw * u + 8, y + 4, sw, h - 8);
    else readout(id, cx0, ry0, cx1 - cx0, ry1 - ry0);
  }
  K.region(x, y, w, h, { id, cursor: 'arrow', tip: 'The throat as it sings: the tongue and the lips, the nose open or shut' });
};

// the square drawn in (x, y, s): its grid, the vowels, the point, the path; clicks set the point (or, aiming, add to the path)
/** @param {string} id @param {number} x @param {number} y @param {number} s @param {{ legs?: boolean }} [o] */
V.vowelSquare = (id, x, y, s, o = {}) => {
  const op = V.patch().ops.find(q => q.type === 'VOICE'); if (!op) return;
  const px = (/** @type {number} */ v) => x + 4 + v / 127 * (s - 8), py = (/** @type {number} */ v) => y + s - 4 - v / 127 * (s - 8);
  G.well(x, y, s, s, 'well');
  for (let i = 1; i < 4; ++i) { G.fill(x + i * s / 4, y + 2, 1, s - 4, 'wellLine2'); G.fill(x + 2, y + i * s / 4, s - 4, 1, 'wellLine2'); }
  // each vowel's name right of its dot; where that would cover a name already drawn (IH and E, close in a small
  // square), left of it, then above, then below
  /** @type {Rect[]} */
  const placed = [], clash = (/** @type {Rect} */ r) => placed.some(q => r.x < q.x + q.w && q.x < r.x + r.w && r.y < q.y + q.h && q.y < r.y + r.h);
  for (const v of V.VOWEL_SQUARE) {
    const dx = px(v.x), dy = py(v.y), tw = G.tw(v.k, 'small'), dot = { x: dx - 1, y: dy - 1, w: 3, h: 3 };
    G.fill(dot.x, dot.y, 3, 3, 'wellText'); placed.push(dot);
    const tries = [[dx + 4, dy], [dx - 4 - tw, dy], [dx - tw / 2, dy - 8], [dx - tw / 2, dy + 8]];
    const at = tries.find(([lx, ly]) => !clash({ x: lx, y: ly - 3, w: tw, h: 6 })) || tries[0];
    placed.push({ x: at[0], y: at[1] - 3, w: tw, h: 6 });
    K.label(id + '.v' + v.k, at[0], at[1], tw + 2, v.k, 'wellText', 'small');
  }
  const m = isPath(op.morph) && op.morph.stages.length ? op.morph : null;
  if (m) {
    const mf = /** @type {number | { x: number, y: number }} */ (m.from); // (a path's start is a point)
    let ax = px(mf && typeof mf === 'object' ? mf.x : op.pos || 0), ay = py(mf && typeof mf === 'object' ? mf.y : op.posY || 0);
    m.stages.forEach((st, k) => { const bx = px(st.x || 0), by = py(st.y || 0); G.alpha(m.on ? 0.9 : 0.4); G.line(ax, ay, bx, by, 'amberDk', 1); G.alpha(1); G.ring(bx, by, 3, 'amberDk', 1);
      if (o.legs !== false) { const lx = (ax + bx) / 2, ly = (ay + by) / 2, t = K.ms(st.time || 400), tw = G.tw(t, 'small') + 4;
        G.fill(lx - 1, ly - 6, tw, 11, 'well'); K.label(id + '.leg' + k, lx + 1, ly, tw, t, 'amber', 'small');
        K.region(lx - 1, ly - 6, tw, 11, { id: id + '.legr' + k, float: true, cursor: 'ew', cmd: 'voice.leg', tip: 'Leg ' + (k + 1) + ': ' + t + '. Drag across to change it',
          move: (mx, my, dx) => { const dd = /** @type {KitDrag} */ (K.drag); dd.acc += dx; const steps = Math.trunc(dd.acc / 4); if (!steps) return; dd.acc -= steps * 4; C.exec('voice.leg', { k, steps }, { merge: 'drag:' + dd.t0 }); } }); }
      ax = bx; ay = by; });
  }
  const on = (op.vsq || 0) > 0;
  if (on || op.pos || op.posY) G.disc(px(op.pos || 0), py(op.posY || 0), 5, on ? 'amber' : 'g8');
  if (on || op.pos || op.posY) G.ring(px(op.pos || 0), py(op.posY || 0), 8, on ? 'amber' : 'g8', 1);
  const at = (/** @type {number} */ mx, /** @type {number} */ my) => ({ x: clamp(Math.round((mx - x - 4) / (s - 8) * 127), 0, 127), y: clamp(Math.round((y + s - 4 - my) / (s - 8) * 127), 0, 127) });
  K.region(x, y, s, s, { id, cursor: SQ.aim ? 'bullseye' : 'finger', cmd: SQ.aim ? 'voice.aimPoint' : 'voice.square', cmds: ['voice.square', 'voice.aimPoint'],
    tip: SQ.aim ? 'Click to add a point to the path' : 'The vowels as the throat shapes them. Click or drag to sing toward one',
    down: (mx, my) => { const p = at(mx, my); C.exec(SQ.aim ? 'voice.aimPoint' : 'voice.square', p); },
    move: (mx, my) => { if (!SQ.aim) C.exec('voice.square', at(mx, my), { merge: 'drag:' + /** @type {KitDrag} */ (K.drag).t0 }); } });
};

 // (the track it was expanded on)
/** @param {Operator} op @param {number} k @param {number} x @param {number} y @param {number} w @param {number} h */
V.voicePanel = (op, k, x, y, w, h) => {
  // (the words are NOTES's: what this track sings, and SAY IT)
  const words = V.W ? V.W.summary(V.tr()) : '';
  K.elide('vc.words', x + 4, y + 10, w - 304, words ? '“' + words + '”' : 'NO WORDS YET. TYPE THEM IN NOTES', words ? 'ink' : 'g5', 'ui');
  K.button('vc.say', x + w - 90, y + 1, 90, 18, { cmd: 'voice.say' });
  const sy = y + 26, sh = h - 26;
  // the singers' tuning, beside the words they sing (the panels below are full)
  K.field('vc.coarse', x + w - 298, y + 1, 98, 18, Object.assign(C.bind('voice.coarse'), { label: 'COARSE', lw: 52 }));
  K.field('vc.fine', x + w - 194, y + 1, 98, 18, Object.assign(C.bind('voice.fine'), { label: 'FINE', lw: 52 }));
  const w1 = Math.floor(w * 0.27), w3 = Math.min(Math.floor(w * 0.24), sh + 10), w2 = w - w1 - w3 - 16;
  const x1 = x, x2 = x1 + w1 + 8, x3 = x2 + w2 + 8;
  /** @param {string} id @param {string} cmd @param {number} cx @param {number} cy @param {number} cw @param {number} [lw] */
  const F = (id, cmd, cx, cy, cw, lw) => K.field(id, cx, cy, cw, 18, Object.assign(C.bind(cmd), { label: /** @type {string | undefined} */ (C.bind(cmd).label), lw: lw || 70 }));
  /** @type {Record<string, (v: number) => string>} */
  const SHORT = { 'voice.type': v => ['BASS', 'TEN', 'ALTO', 'SOP', 'ROBOT', 'WHSP', 'CHILD', 'OLD M', 'OLD W', 'GLCTS', 'CHIP', 'DIVA', 'MONK'][v] || (D.VOICE_TYPES[v] || '').split(' ')[0].slice(0, 7), 'voice.glottis': v => GLOTTIS[v] || '', 'voice.engine': v => ['KLT', 'TUBE', 'FOF', 'CUBE'][v] || '', 'voice.harmony': v => (D.HARMONY[v] || '').slice(0, 4) };
  /** @param {string} id @param {string} cmd @param {number} cx @param {number} cy @param {number} cw @param {number} [lw] */
  const P = (id, cmd, cx, cy, cw, lw) => K.pick(id, cx, cy, cw, 18, Object.assign(C.bind(cmd), { label: /** @type {string | undefined} */ (C.bind(cmd).label), lw: lw || 70, short: SHORT[cmd] }));
  // ---- THE CHOIR: the singers (each its engine), how they sing together
  const cr = K.panel(x1, sy, w1, sh, 'THE CHOIR', { col: 'g3', icon: 'oVOICE' });
  const n = op.choir || 1, eng = (/** @type {number} */ s) => { const e = (op.seng || [])[s]; return e != null && e >= 0 ? e : op.engine | 0; };
  const hs = Math.floor(cr.w / 4);
  for (let s = 0; s < 4; ++s) {
    const hx = cr.x + s * hs, hy = cr.y + 2, lit = s < n;
    G.icon('pVoice', hx, hy, lit ? G.TRACK[U.track % 8] + 'd' : 'g9', null, 24);
    K.region(hx, hy, 24, 24, { id: 'vc.head' + s, cursor: 'finger', cmd: 'voice.singers', tip: (s + 1) + ' singer' + (s ? 's' : ''), click: () => C.exec('voice.singers', { value: s + 1 }) });
    if (lit) K.pick('vc.seng' + s, hx + 26, hy + 3, Math.min(34, hs - 30), 18, { cmd: 'voice.singerEngine', args: { s }, opts: ENG_SHORT, get: () => eng(s), set: v => C.exec('voice.singerEngine', { s, value: v }), tip: C.tipOf('voice.singerEngine', { s }), short: v => ENG_SHORT[v] });
  }
  const fit = Math.max(1, Math.min(7, Math.floor((cr.h - 30 + 4) / 22))); // (a drum pad's card is shorter: the last rows go)
  const g = K.grid(cr.x, cr.y + 30, cr.w, 22 * 7, 2, 7, 6), at = (/** @type {number} */ i, /** @type {number} */ j) => g(i, j);
  const F0 = F, P0 = P, rowOf = (/** @type {number} */ cy) => Math.round((cy - (cr.y + 30)) / 22);
  { const Fx = /** @type {(id: string, cmd: string, cx: number, cy: number, cw: number, lw?: number) => void} */ ((id, cmd, cx, cy, cw, lw) => { if (rowOf(cy) < fit) F0(id, cmd, cx, cy, cw, lw); }); const Px = /** @type {(id: string, cmd: string, cx: number, cy: number, cw: number, lw?: number) => void} */ ((id, cmd, cx, cy, cw, lw) => { if (rowOf(cy) < fit) P0(id, cmd, cx, cy, cw, lw); });
  const F = Fx, P = Px;
  F('vc.choir', 'voice.singers', at(0, 0).x, at(0, 0).y, at(0, 0).w, 58); P('vc.harm', 'voice.harmony', at(1, 0).x, at(1, 0).y, at(1, 0).w, 36);
  P('vc.eng', 'voice.engine', at(0, 1).x, at(0, 1).y, at(0, 1).w, 48); F('vc.just', 'voice.just', at(1, 1).x, at(1, 1).y, at(1, 1).w, 58);
  F('vc.scatter', 'voice.scatter', at(0, 2).x, at(0, 2).y, at(0, 2).w, 58); F('vc.spread', 'voice.spread', at(1, 2).x, at(1, 2).y, at(1, 2).w, 58);
  F('vc.blend', 'voice.blend', at(0, 3).x, at(0, 3).y, at(0, 3).w, 58); F('vc.stage', 'voice.stage', at(1, 3).x, at(1, 3).y, at(1, 3).w, 58);
  F('vc.inhale', 'voice.inhale', at(0, 4).x, at(0, 4).y, at(0, 4).w, 58); F('vc.shape', 'voice.shape', at(1, 4).x, at(1, 4).y, at(1, 4).w, 58);
  F('vc.diction', 'voice.diction', at(0, 5).x, at(0, 5).y, at(0, 5).w, 58); F('vc.legato', 'voice.legato', at(1, 5).x, at(1, 5).y, at(1, 5).w, 58);
  F('vc.cons', 'voice.cons', at(0, 6).x, at(0, 6).y, at(0, 6).w, 58); F('vc.breath', 'voice.breath', at(1, 6).x, at(1, 6).y, at(1, 6).w, 58); }
  // ---- THE SINGER: the throat, the glottis, the pitch (three columns)
  const own = !!U.voiceValues; // THE VOICE: the voice's own values in THE SINGER's place
  const wv = own ? x3 + w3 - x2 : w2; // (THE VOICE takes the square's room too: its values in four columns)
  const srr = K.panel(x2, sy, wv, sh, own ? 'THE VOICE' : 'THE SINGER', { col: 'g3', icon: 'pVoice' });
  K.button('vc.values', x2 + wv - 64, sy + 2, 60, 16, { cmd: 'voice.values', label: own ? 'SINGER' : 'VOICE', font: 'small', icon: null });
  if (own) K.menuButton('vc.presets', x2 + wv - 134, sy + 2, 66, 16, { cmd: 'menu.voicePreset', label: 'VOICES', font: 'small', icon: 'star', menuW: 220, items: () => window.S88App.voiceItems() });
  const rows = Math.max(1, Math.floor((srr.h - 2) / 22));
  const sg = K.grid(srr.x, srr.y + 2, srr.w, 22 * rows, 3, rows, 6);
  if (own) { // every value of the voice it sings with (its own once one is changed; choosing a VOICE writes them), the square's room too
    const vg = K.grid(srr.x, srr.y + 2, srr.w, 22 * rows, 4, rows, 6);
    window.S88App.VOICE_FIELDS.forEach((key, i) => { const cl = vg(i % 4, Math.floor(i / 4)); if (Math.floor(i / 4) < rows) F('vc.v.' + key, 'voice.own.' + key, cl.x, cl.y, cl.w, 68); });
    return; }
  const cells = [['P', 'vc.type', 'voice.type'], ['P', 'vc.glot', 'voice.glottis'], ['F', 'vc.len', 'voice.len'], ['F', 'vc.rd', 'voice.rd'], ['F', 'vc.effort', 'voice.effort'], ['F', 'vc.ring', 'voice.ring'],
    ['F', 'vc.open', 'voice.open'], ['F', 'vc.tongue', 'voice.tongue'], ['F', 'vc.nasal', 'voice.nasal'], ['F', 'vc.growl', 'voice.growl'], ['F', 'vc.fry', 'voice.fry'], ['F', 'vc.vowel', 'voice.vowel'],
    ['F', 'vc.vibRate', 'voice.vibRate'], ['F', 'vc.vibDelay', 'voice.vibDelay'], ['F', 'vc.vibReg', 'voice.vibReg'], ['F', 'vc.scoop', 'voice.scoop'], ['F', 'vc.overshoot', 'voice.overshoot'], ['F', 'vc.whistle', 'voice.whistle'],
    ['F', 'vc.wharm', 'voice.wharm'], ['F', 'vc.vib', 'voice.vib'], ['F', 'vc.srate', 'voice.rate']]; // (the last two the patch's: its vibrato's depth, the words' speed)
  if (own) cells.length = 0;
  if (!own && (op.glottis | 0) === 1) cells.push(['W', 'vc.wave', 'voice.wave'], ['F', 'vc.wavePos', 'voice.wavePos']);
  cells.forEach(([kind, id, cmd], i) => { const cl = sg(i % 3, Math.floor(i / 3)); if (Math.floor(i / 3) >= rows) return;
    if (kind === 'F') F(id, cmd, cl.x, cl.y, cl.w, 68);
    else if (kind === 'W') { const sets = D.tableSets(M.song); K.pick(id, cl.x, cl.y, cl.w, 18, { cmd, opts: sets.map(s => ({ label: s.name, icon: s.rom ? 'oTABLE' : 'pencil' })), short: v => ((sets[v] || {}).name || '').replace(/ CUBE$/, '').slice(0, 8), // (a card set's long name, shown short in the narrow cell; whole in the list)
      get: () => Math.max(0, sets.findIndex(s => s.name === op.table)), set: v => C.exec(cmd, { value: v }), tip: C.tipOf(cmd) }); }
    else P(id, cmd, cl.x, cl.y, cl.w, 54); });
  // ---- THE VOWEL SQUARE
  const vr = K.panel(x3, sy, w3, sh, U.voiceThroat ? 'THE THROAT' : 'THE VOWEL SQUARE', { col: 'g3', icon: 'pVoice' });
  K.button('vc.throat', x3 + w3 - 64, sy + 2, 60, 16, { cmd: 'voice.throat', label: U.voiceThroat ? 'SQUARE' : 'THROAT', font: 'small', icon: null });
  if (U.voiceThroat) { V.tractView('vc.tract', vr.x, vr.y + 2, vr.w, vr.h - 4); return; }
  const side = Math.max(40, Math.min(vr.w, vr.h - 46));
  V.vowelSquare('vc.square', vr.x + (vr.w - side) / 2, vr.y + 2, side);
  const by = vr.y + side + 6, bw = (vr.w - 12) / 4;
  K.field('vc.pull', vr.x, by, vr.w, 18, Object.assign(C.bind('voice.pull'), { label: 'PULL', lw: 46 }));
  K.button('vc.aim', vr.x, by + 22, bw, 18, { cmd: 'voice.aim', label: 'AIM', font: 'small' });
  K.button('vc.pathOn', vr.x + bw + 4, by + 22, bw, 18, { cmd: 'voice.pathOn', label: 'ON', font: 'small', icon: null });
  K.pick('vc.loop', vr.x + 2 * (bw + 4), by + 22, bw, 18, { cmd: 'voice.pathLoop', opts: ['ONCE', 'LOOP', 'BACK'], get: () => (op.morph || {}).loop | 0, set: v => C.exec('voice.pathLoop', { value: v }), tip: C.tipOf('voice.pathLoop'), short: v => ['1', 'LP', 'BF'][v] });
  K.button('vc.clear', vr.x + 3 * (bw + 4), by + 22, bw, 18, { cmd: 'voice.pathClear', label: 'CLEAR', font: 'small', icon: null });
};
})();
