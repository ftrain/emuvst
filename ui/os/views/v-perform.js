// STELLATE 88 page: PERFORM. Per track: the mute pad, the pattern, and level, cutoff, resonance,
// drive, filter envelope, decay, age and the three sends, each a gesture smoothed in time (JUMP,
// STEP, a beat, a bar, two bars, four bars) by the engine. The master, the returns, the STUTTER.
// Scenes, with a bright + tile to keep what is playing as a new one.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, L = window.S88L, V = window.S88V, U = V.U;
const clamp = K.clamp;
V.add({ key: 'perform', name: 'PERFORM', icon: 'pPerform', tip: 'Play the song live: mutes, filters, levels and sends, smoothed in time; scenes; the stutter', draw });

const PARAMS = [
  { k: 'LEVEL', name: 'LEVEL', get: t => t.level, set: (t, v) => { t.level = v; }, min: 0, max: 100, tip: 'Track level' },
  { k: 'CUTOFF', name: 'CUTOFF', get: t => pp(t).cut, set: (t, v) => { pp(t).cut = v; }, min: 0, max: 127, tip: 'Filter cutoff' },
  { k: 'RES', name: 'RESO', get: t => pp(t).res, set: (t, v) => { pp(t).res = v; }, min: 0, max: 100, tip: 'Filter resonance' },
  { k: 'DRIVE', name: 'DRIVE', get: t => pp(t).drive || 0, set: (t, v) => { pp(t).drive = v; }, min: 0, max: 100, tip: 'Drive' },
  { k: 'ENV', name: 'ENV', get: t => pp(t).fenv || 0, set: (t, v) => { pp(t).fenv = v; }, min: -100, max: 100, tip: 'Filter envelope amount' },
  { k: 'DECAY', name: 'DECAY', get: t => t.decay == null ? 50 : t.decay, set: (t, v) => { t.decay = v; }, min: 0, max: 100, tip: 'Decay: shorter or longer notes (50 is as the sound is)' },
  { k: 'AGE', name: 'AGE', get: t => pp(t).age || 0, set: (t, v) => { pp(t).age = v; }, min: 0, max: 100, tip: 'Age: drift and wobble' },
  { k: 'SENDA', name: 'SEND A', get: t => t.sends[0], set: (t, v) => { t.sends[0] = v; }, min: 0, max: 100, tip: 'Send to effect A' },
  { k: 'SENDB', name: 'SEND B', get: t => t.sends[1], set: (t, v) => { t.sends[1] = v; }, min: 0, max: 100, tip: 'Send to effect B' },
  { k: 'SENDC', name: 'SEND C', get: t => t.sends[2], set: (t, v) => { t.sends[2] = v; }, min: 0, max: 100, tip: 'Send to effect C' },
];
function pp(t) { return t.patch || (t.kit && t.kit[0]) || {}; }
const paramIndex = (t, k) => M.paramIndex ? M.paramIndex(t, k) : D.param(t, k);
const masterIndex = k => M.paramIndex ? M.paramIndex(-1, k) : D.MASTER_PARAMS[k];
const smoothNow = () => (M.song.perform && M.song.perform.smooth) || 'STEP';
// a gesture: JUMP moves at once; anything else shows the target and ramps on release
function gesture(param, value, local, final) {
  const sm = K.mouse.shift ? 'JUMP' : smoothNow();
  if (sm === 'JUMP') { local.set(value); if (final) V.ramp(param, value, 'JUMP'); return; }
  U.perform.targets[param] = value;
  if (final) { V.ramp(param, value, sm, local); delete U.perform.targets[param]; if (M.call) local.setQuiet && local.setQuiet(value); }
}

function draw(r) {
  const s = M.song, n = s.tracks.length;
  if (!s.perform) s.perform = { smooth: 'STEP' };
  const c = V.header(r, 'PERFORM', 'pPerform');
  K.label('pf.sml', r.x + 150, r.y + 13, 60, 'SMOOTH', 'g11', 'small');
  K.seg('pf.smooth', r.x + 200, r.y + 4, 380, 18, { opts: D.SMOOTH.map((sm, i) => ({ label: sm, icon: i === 0 ? 'jump' : i === 1 ? 'stairs' : null, tip: D.SMOOTH_TIP[i] })), get: () => Math.max(0, D.SMOOTH.indexOf(smoothNow())), set: i => { s.perform.smooth = D.SMOOTH[i]; }, col: 'amber', ink: 'ink', def: 1 });
  K.label('pf.hint', r.x + 590, r.y + 13, r.w - 596, 'shift: jump', 'g8', 'small');
  const masterW = 150, gx = c.x + 6, gw = c.w - 12 - masterW - 8, labW = 62, cw = (gw - labW) / n;
  let y = c.y;
  // ---- names and mute pads
  s.tracks.forEach((t, i) => {
    const x = gx + labW + i * cw, col = G.TRACK[i % 8], silent = t.mute || (s.tracks.some(q => q.solo) && !t.solo);
    G.fill(x + 1, y, cw - 2, 16, col); K.elide('pf.tn' + i, x + 3, y + 8, cw - 6, t.name, 'ink', cw > 50 ? 'ui' : 'small', 'center');
    const hv = K.isHover('pf.mute' + i);
    G.bevel(x + 1, y + 18, cw - 2, 38, silent, silent ? 'g3' : col + 'l', silent ? 'g2' : 'white', silent ? 'g4' : col + 'd'); G.frame(x, y + 17, cw, 40, hv ? 'white' : 'ink');
    const act = M.activity && M.activity[i];
    if (act) for (let v = 0; v < 8; ++v) if (act[v] > 0.05) G.fill(x + 4 + v * (cw - 8) / 8, y + 48, (cw - 8) / 8 - 1, 4, silent ? 'g6' : col + 'd');
    G.icon(silent ? 'mute' : 'speaker', x + cw / 2 - 6, y + 24, silent ? 'g7' : 'ink', silent ? 'rec' : 'ink');
    K.region(x + 1, y + 18, cw - 2, 38, { id: 'pf.mute' + i, cursor: 'finger', tip: (silent ? 'Unmute ' : 'Mute ') + t.name + ' now', click: () => { t.mute = t.mute ? 0 : 1; } });
  });
  K.label('pf.ml', gx, y + 37, labW - 4, 'MUTE', 'g3', 'small');
  y += 62;
  // ---- the pattern each track plays
  K.label('pf.pl', gx, y + 9, labW - 4, 'PATTERN', 'g3', 'small');
  s.tracks.forEach((t, i) => {
    const x = gx + labW + i * cw, q = M.trackState && M.trackState[i] ? M.trackState[i].queued : -1;
    K.pick('pf.pat' + i, x + 1, y, cw - 2, 18, { opts: t.patterns.map(p => p.name), short: v => String(v + 1), get: () => t.cur, set: v => { M.queuePattern(i, v); }, tip: t.name + ': the pattern playing; a new one starts at the next bar' + (q >= 0 ? ' (one is waiting)' : ''), ink: q >= 0 ? 'recDk' : 'ink' });
  });
  y += 24;
  // ---- the parameter matrix
  const rh = 23;
  PARAMS.forEach((P, pi) => {
    const ry = y + pi * rh;
    G.fill(gx, ry, gw, rh - 2, pi % 2 ? 'g11' : 'g12');
    K.label('pf.pn' + pi, gx + 4, ry + rh / 2 - 1, labW - 8, P.name, 'ink', 'small');
    s.tracks.forEach((t, i) => cell(t, i, P, gx + labW + i * cw + 2, ry + 2, cw - 4, rh - 6));
  });
  y += PARAMS.length * rh + 6;
  // ---- the master
  master(c.x + c.w - masterW - 6, c.y, masterW, y - c.y - 6);
  // ---- scenes
  scenes(gx, y, c.w - 12, c.y + c.h - y);
}

function cell(t, i, P, x, y, w, h) {
  const id = 'pf.' + P.k + '.' + i, param = paramIndex(i, P.k), v = P.get(t), f = clamp((v - P.min) / (P.max - P.min), 0, 1), hv = K.isHover(id) || K.isDrag(id);
  G.fill(x, y, w, h, 'well'); G.frame(x, y, w, h, hv ? 'white' : 'wellLine2');
  const col = G.TRACK[i % 8];
  if (P.min < 0) { const z = x + w / 2, e = x + 1 + (w - 2) * f; G.fill(Math.min(z, e), y + 1, Math.abs(e - z), h - 2, col); G.fill(z, y, 1, h, 'wellText'); }
  else G.fill(x + 1, y + 1, (w - 2) * f, h - 2, col);
  const tgt = U.perform.targets[param];
  if (tgt != null) { const tf = clamp((tgt - P.min) / (P.max - P.min), 0, 1); G.fill(x + 1 + (w - 4) * tf, y - 1, 3, h + 2, 'amber'); }
  if (w > 34) { const vs = String(Math.round(tgt != null ? tgt : v)); K.label(id + '.vs', x + 4, y + h / 2 + 1, w - 6, vs, 'black', 'small', 'right'); K.label(id + '.v', x + 3, y + h / 2, w - 6, vs, 'white', 'small', 'right'); }
  const local = { get: () => P.get(t), set: v2 => P.set(t, v2) };
  const val = mx => clamp(Math.round(P.min + (mx - x) / w * (P.max - P.min)), P.min, P.max);
  K.region(x, y - 2, w, h + 4, { id, cursor: 'ew', kind: 'perf', tip: `${t.name} ${P.tip}. Drag; it moves ${smoothNow() === 'JUMP' ? 'at once' : 'smoothly over ' + smoothNow()} (shift: at once). Double-click resets`,
    down: mx => gesture(param, val(mx), local, false), move: mx => gesture(param, val(mx), local, false), up: mx => gesture(param, val(mx), local, true),
    dbl: () => { const def = P.k === 'LEVEL' ? 80 : P.k === 'CUTOFF' ? 110 : P.k === 'DECAY' ? 50 : 0; V.ramp(param, def, smoothNow(), local); } });
}

function master(x, y, w, h) {
  const s = M.song;
  G.bevel(x, y, w, h, true, 'g12'); G.frame(x - 1, y - 1, w + 2, h + 2, 'g5');
  K.label('pf.mt', x + 8, y + 10, w - 16, 'MASTER', 'ink', 'head');
  const fx = s.fx || [];
  const faders = [{ k: 'MASTER', name: 'OUT', get: () => s.master == null ? 85 : s.master, set: v => { s.master = v; }, col: 'g3' }].concat([0, 1, 2].map(k => ({ k: 'RETURN' + 'ABC'[k], name: 'RET ' + 'ABC'[k], get: () => fx[k] ? fx[k].ret : 0, set: v => { if (fx[k]) fx[k].ret = v; }, col: ['t3', 't5', 't6'][k] })));
  const fh = Math.max(60, h - 170), fw = (w - 16) / 4;
  faders.forEach((F, k) => {
    const fx0 = x + 8 + k * fw, param = masterIndex(F.k);
    K.vslider('pf.m' + k, fx0 + 2, y + 26, fw - 4, fh, { get: F.get, set: v => gesture(param, v, F, false), up: () => gesture(param, U.perform.targets[param] != null ? U.perform.targets[param] : F.get(), F, true), min: 0, max: 100, def: 85, col: F.col, target: U.perform.targets[param], tip: F.name + ': drag (smoothed); double-click resets' });
    K.label('pf.mn' + k, fx0, y + 34 + fh, fw, F.name, 'ink', 'small', 'center');
  });
  // the stutter
  const sy = y + fh + 48, st = U.perform.stutter = U.perform.stutter || { on: false, len: 2, mix: 100 };
  K.button('pf.stutter', x + 8, sy, w - 16, 40, { icon: 'stutter', label: 'STUTTER', iconSize: 24, on: st.on, col: 'rec', ink: 'white', tip: 'Hold: the master repeats its last slice', hold: on => { st.on = on; L.api('stutter', on, st.len, st.mix); } });
  K.pick('pf.stlen', x + 8, sy + 46, w - 16, 18, { label: 'LEN', opts: D.STUTTER_LENS, get: () => st.len, set: v => { st.len = v; }, def: 2, tip: 'Stutter slice: a quarter down to a 32nd, or shrinking' });
  K.slider('pf.stmix', x + 8, sy + 70, w - 16, 18, { label: 'MIX', lw: 30, vw: 30, get: () => st.mix, set: v => { st.mix = v; }, min: 0, max: 100, def: 100, col: 'rec', tip: 'Stutter mix: how much of the repeat you hear' });
}

function scenes(x, y, w, h) {
  const s = M.song, n = s.tracks.length;
  G.fill(x, y, w, 1, 'g6');
  K.label('pf.sc', x, y + 10, 70, 'SCENES', 'g3', 'head');
  // two rows of tiles; the + tile always at the right; more scenes scroll
  const plusW = 96, gap = 6, ty = y + 18, th = (h - 22 - gap) / 2, area = w - 70 - plusW - gap;
  const cols = Math.max(1, Math.floor((area + gap) / (112 + gap))), tw = (area - (cols - 1) * gap) / cols, per = cols * 2;
  const pages = Math.max(1, Math.ceil(s.scenes.length / per)); U.perform.scenePage = K.clamp(U.perform.scenePage || 0, 0, pages - 1);
  const first = U.perform.scenePage * per;
  if (pages > 1) {
    K.button('pf.scup', x, y + 24, 30, 20, { icon: 'up', disabled: U.perform.scenePage === 0, tip: 'Earlier scenes', click: () => { U.perform.scenePage--; } });
    K.button('pf.scdn', x + 34, y + 24, 30, 20, { icon: 'down', disabled: U.perform.scenePage >= pages - 1, tip: 'More scenes', click: () => { U.perform.scenePage++; } });
    K.label('pf.scpg', x, y + 54, 64, (U.perform.scenePage + 1) + ' OF ' + pages, 'g4', 'small');
  }
  s.scenes.slice(first, first + per).forEach((sc, j) => {
    const k = first + j, tx = x + 70 + (j % cols) * (tw + gap), tyk = ty + Math.floor(j / cols) * (th + gap);
    const on = s.curScene === k, hv = K.isHover('pf.scene' + k), col = sc.color && G.C[sc.color] ? sc.color : 'select';
    G.bevel(tx, tyk, tw, th, !on, on ? col : hv ? 'g13' : 'g12', 'white', 'g5'); G.frame(tx - 1, tyk - 1, tw + 2, th + 2, on ? 'white' : 'ink');
    K.elide('pf.scn' + k, tx + 6, tyk + 9, tw - 50, sc.name, on ? 'white' : 'ink');
    // what it does: a cell a track, lit if on
    const mw = (tw - 12) / n, my = tyk + 18, mh = th - 23;
    for (let t = 0; t < n; ++t) G.fill(tx + 6 + t * mw, my, Math.max(1, mw - 1), mh, (sc.on ? sc.on[t] : 1) ? G.TRACK[t % 8] : 'g8');
    const desc = s.tracks.map((tr, t) => (sc.on && !sc.on[t]) ? null : tr.name + ' ' + (tr.patterns[sc.pats ? sc.pats[t] : 0] || {}).name).filter(Boolean).join(', ');
    K.region(tx, tyk, tw, th, { id: 'pf.scene' + k, cursor: 'finger', tip: 'Scene ' + sc.name + ': ' + (desc || 'everything muted') + '. Click to switch at the next bar', click: () => { M.launchScene(k); s.curScene = k; K.say('Scene ' + sc.name + ' from the next bar'); }, wheel: d => { U.perform.scenePage = K.clamp(U.perform.scenePage - d, 0, pages - 1); } });
    if (on || hv) {
      K.button('pf.scren' + k, tx + tw - 22, tyk + 2, 18, 14, { icon: 'rename', flat: true, tip: 'Rename this scene', click: () => K.prompt('RENAME SCENE', "The scene's name:", sc.name, v => { sc.name = v; }, { max: 10 }) });
      K.button('pf.scdel' + k, tx + tw - 42, tyk + 2, 18, 14, { icon: 'trash', flat: true, tip: 'Delete this scene (undo brings it back)', click: () => { s.scenes.splice(k, 1); if (s.curScene >= s.scenes.length) s.curScene = s.scenes.length - 1; } });
    }
  });
  // the + tile: keep what is playing now as a scene
  const tx = x + w - plusW, th2 = h - 22, hv = K.isHover('pf.addscene');
  G.bevel(tx, ty, plusW, th2, !hv, hv ? 'plus' : 'plusDk', 'white', 'g3'); G.frame(tx - 1, ty - 1, plusW + 2, th2 + 2, 'ink');
  G.icon('plus', tx + plusW / 2 - 12, ty + th2 / 2 - 20, 'white', 'white', 24);
  K.label('pf.addl', tx + 4, ty + th2 / 2 + 14, plusW - 8, 'ADD SCENE', 'white', 'ui', 'center');
  K.region(tx, ty, plusW, th2, { id: 'pf.addscene', cursor: 'finger', tip: 'Keep what is playing now (patterns and mutes) as a new scene',
    click: () => {
      if (M.captureScene) M.captureScene(); else s.scenes.push({ name: 'SCENE ' + (s.scenes.length + 1), pats: s.tracks.map(t => t.cur), on: s.tracks.map(t => t.mute ? 0 : 1) });
      const sc = s.scenes[s.scenes.length - 1]; if (sc && !sc.color) sc.color = G.TRACK[(s.scenes.length - 1) % 8];
      U.perform.scenePage = Math.floor((s.scenes.length - 1) / per);
      K.say('Kept what is playing as ' + (sc ? sc.name : 'a scene'));
    } });
}
})();
