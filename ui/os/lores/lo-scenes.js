// STELLATE 88: LO-RES SCENES (spec 13.6). The scenes as big tiles, six to a screen: a tap launches one (playing, from
// the next bar; stopped, it is the scene you are on); the one you are on is lit. Under them: keep
// what plays as a new scene, loop the scene, and the pages. On a phone this is the screen you play a set from.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, V = window.S88V, U = V.U, C = window.S88C, LO = V.lo;
const clamp = K.clamp;
const PER = 6;
C.defs('lores', [
  { id: 'lo.scenes', label: (c, a) => a.d < 0 ? 'SCENES BEFORE' : 'MORE SCENES', icon: (c, a) => a.d < 0 ? 'left' : 'right', when: (c, a) => { const n = Math.ceil(c.s.scenes.length / PER); return U.lo.scene + a.d >= 0 && U.lo.scene + a.d < n; },
    tip: (c, a) => a.d < 0 ? 'The six scenes before' : 'The next six scenes', gen: (c, r) => ({ d: r() < 0.5 ? -1 : 1 }), run: (c, a) => { U.lo.scene = Math.max(0, U.lo.scene + a.d); } },
]);
LO.add({ key: 'scenes', draw(r) {
  const s = M.song, n = s.scenes.length, pages = Math.max(1, Math.ceil(n / PER)), x = r.x + 2, w = r.w - 4;
  U.lo.scene = clamp(U.lo.scene | 0, 0, pages - 1);
  const pg = U.lo.scene, g = K.grid(x, r.y + 2, w, 108, 3, 2, 3), playing = V.playing();
  for (let k = 0; k < PER; ++k) {
    const i = pg * PER + k, sc = s.scenes[i], c = g(k % 3, Math.floor(k / 3)), id = 'lo.sc.' + i;
    if (!sc) { G.dither(c.x, c.y, c.w, c.h, 'g10', 'face'); continue; }
    const cur = s.curScene === i, pr = K.isDrag(id), col = sc.color || G.TRACK[i % 8];
    K.bevel3(c.x, c.y, c.w, c.h, pr, cur ? col : 'g12');
    if (!cur) G.fill(c.x + 2, c.y + 2, c.w - 4, 5, col);
    K.elide(id + '.n', c.x + 6, c.y + 20, c.w - 12, sc.name, 'ink', 'title');
    // what it plays: a dot a track, lit where it has a pattern
    s.tracks.slice(0, 16).forEach((t, j) => G.fill(c.x + 6 + j * 6, c.y + c.h - 16, 4, 4, sc.pats[j] >= 0 ? G.TRACK[j % 8] : 'g9'));
    K.label(id + '.i', c.x + 6, c.y + c.h - 7, c.w - 12, (i + 1) + (cur ? (playing ? ' · PLAYING' : ' · HERE') : ''), cur ? 'ink' : 'g6', 'small');
    if (cur && playing) G.icon('play', c.x + c.w - 16, c.y + 4, 'ink');
    K.region(c.x, c.y, c.w, c.h, { id, cursor: 'finger', cmd: 'scene.launch', tip: C.tipOf('scene.launch', { i }), click: () => C.exec('scene.launch', { i }) });
  }
  // keep what plays, loop the scene, the pages
  const y = r.y + r.h - 28, f = K.flow(x, y, 2);
  LO.btn('lo.sc.add', f.take(96), y, 96, 26, { cmd: 'scene.capture', label: 'ADD SCENE', face: 'plus', inkOff: 'white' });
  LO.btn('lo.sc.loop', f.take(96), y, 96, 26, { cmd: 'transport.loop', label: 'LOOP', col: 'select' });
  LO.btn('lo.sc.pgL', x + w - 92, y, 30, 26, { cmd: 'lo.scenes', args: { d: -1 }, label: '' });
  K.label('lo.sc.pg', x + w - 60, y + 13, 28, (pg + 1) + '/' + pages, 'ink', 'small', 'center');
  LO.btn('lo.sc.pgR', x + w - 30, y, 30, 26, { cmd: 'lo.scenes', args: { d: 1 }, label: '' });
} });
})();
