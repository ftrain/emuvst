// STELLATE 88 page: VID's PAINT view, TEXT (docs/STELLATE88.md 43.18; os/app/paint-text.js is its model and commands):
// the panel (the words, the face, the size, the outline and the shadow, the words as they will be set, AS A BRUSH) and,
// while the TEXT tool is chosen, the box the words will take under the pointer. Added to v-paint.js's registries.
(function () {
'use strict';
const G = window.S88G, K = window.S88K, V = window.S88V, C = window.S88C;
const A = window.S88App, PT = A.paint, TX = PT.text;
// ======================================================================= the panel
// the words as TEXT will set them, in the picture's colours, shrunk to fit the box (and LO-RES's TEXT rows)
V.paintTextPreview = (x, y, w, ph) => {
  const u = PT.ui(), v = TX.get(), br = TX.brush(u.fg, u.bg, v), why = TX.why(v);
  G.fill(x, y, w, ph, 'well'); G.frame(x, y, w, ph, 'wellLine2');
  if (ph <= 8) return;
  if (br) {
    const pal = (PT.clip(window.S88.song, u.slot) || { pal: PT.defPal() }).pal, sc = Math.min(1, (w - 8) / br.w, (ph - 8) / br.h), d = Math.max(1, Math.floor(1 / sc));
    const ox = x + Math.floor((w - br.w * sc) / 2), oy = y + Math.floor((ph - br.h * sc) / 2);
    for (let j = 0; j < br.h; j += d) for (let i = 0; i < br.w; i += d) { const k = br.px[j * br.w + i]; if (k !== br.key) G.fill(ox + Math.floor(i * sc), oy + Math.floor(j * sc), Math.max(1, Math.ceil(d * sc)), Math.max(1, Math.ceil(d * sc)), V.hex12(pal[k] | 0)); }
  } else K.elide('paint.text.why', x + 6, y + Math.floor(ph / 2) + 3, w - 12, (why || 'NO LETTERS TO SET').toUpperCase(), 'g5', 'small');
  const over = br ? TX.over(v) : 0, cut = 'CUT: ' + over + ' PX PAST THE EDGE';
  if (over) K.label('paint.text.over', x + 4, y + ph - 4, w - 8, G.tw(cut, 'small') <= w - 8 ? cut : 'CUT: ' + over + ' PX', 'warn', 'small');
  K.region(x, y, w, ph, { id: 'paint.text.preview', tip: over ? 'The words are wider than the picture: the end is cut. A smaller SIZE fits them' : 'The words as TEXT will put them down' });
};
V.paintPanels.TEXT = (x, y, w, h) => {
  const u = PT.ui();
  K.textField('paint.text.words', x, y, w, 18, { cmd: 'paint.text.words', get: () => TX.get().words, set: s => C.exec('paint.text.words', { value: s }), upper: false, allowEmpty: true,
    max: TX.MAX, placeholder: 'the words', tip: C.tipOf('paint.text.words'), font: 'ui' });
  let yy = y + 22;
  K.pick('paint.text.face', x, yy, w, 18, Object.assign(C.bind('paint.text.face', {}), { label: 'FACE', lw: 46, opts: TX.faces() })); yy += 22;
  const half = K.cols(x, w, ['1fr', '1fr'], 4);
  for (const [id, bx, bw] of /** @type {[string, number, number][]} */ ([['size', x, w], ['outline', half[0][0], half[0][1]], ['shadow', half[1][0], half[1][1]]])) {
    const b = C.bind('paint.text.' + id, {});
    K.bar('paint.text.' + id, bx, yy, bw, 18, Object.assign(b, { label: C.describe('paint.text.' + id).label, col: 'amber', fmt: id === 'size' ? undefined : (/** @type {number} */ n) => n ? n + ' PX' : 'OFF', set: K.onChange({ get: b.get, set: b.set }) }));
    if (id !== 'outline') yy += 22;
  }
  // the words as they will be set, in the picture's colours, shrunk to fit
  const ph = Math.max(0, Math.min(56, y + h - yy - 24));
  if (V.paintTextPreview) V.paintTextPreview(x, yy, w, ph);
  yy += ph + 4;
  const cs = K.cols(x, w, ['1fr', '1fr'], 4);
  K.button('paint.text.tool', cs[0][0], yy, cs[0][1], 18, { cmd: 'paint.tool', args: { key: 'TEXT' }, label: 'PLACE', on: u.tool === 'TEXT', font: 'small' });
  K.button('paint.text.brush', cs[1][0], yy, cs[1][1], 18, { cmd: 'paint.text.brush', args: {}, label: 'AS A BRUSH', font: 'small' });
};
// ======================================================================= the box the words will take, under the pointer
V.paintOverlays.push({ key: 'TEXT', on: () => PT.ui().tool === 'TEXT' && K.mouse.inside,
  draw: v => {
    const u = PT.ui(), br = TX.brush(u.fg, u.bg), mx = K.mouse.x, my = K.mouse.y; if (!br || mx < v.x || my < v.y || mx >= v.x + v.w || my >= v.y + v.h) return;
    const p = [v.zx + Math.floor((mx - v.x) / v.scale) - br.ox, v.zy + Math.floor((my - v.y) / v.scale) - br.oy], at = V.paintAt(v, p), bw = br.w * v.scale, bh = br.h * v.scale;
    G.clip(v.x, v.y, v.w, v.h); G.frame(at[0] - 1, at[1] - 1, bw + 2, bh + 2, 'black'); G.frame(at[0], at[1], bw, bh, 'white'); G.unclip();
  } });
})();
