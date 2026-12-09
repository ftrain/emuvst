// STELLATE 88: LO-RES VID (docs/STELLATE88.md 43; HI-RES's VID, os/hires/pages/v-vid.js). The VSE-88's picture as a
// card of MORE; its controls are HI-RES's until LO-RES's turn at the end of the roadmap.
(function () {
'use strict';
const G = window.S88G, K = window.S88K, V = window.S88V, LO = V.lo, vid = V.vid;
LO.EXCLUDE = LO.EXCLUDE || {};
LO.EXCLUDE['vid.*'] = "the VSE-88's VID page: its LO-RES controls come with the rest of LO-RES, at the end of the roadmap (Paul, 2026-12-08)";
// LO-RES (13.7): VID stands as a card of MORE, the picture alone; its controls are HI-RES's until LO-RES's turn
LO.add({ key: 'vid', name: 'VID', icon: 'pVid', tab: 'more', hi: 'vid', covers: [], tip: 'The VSE-88\'s picture', draw(r, p) {
  const b = LO.header(r, p);
  if (!vid.ready() && vid.state !== 'NONE') vid.load();
  vid.pump(K.now());
  const sc = Math.max(1, Math.min(Math.floor(b.w / vid.W), Math.floor((b.h - 14) / vid.H))), fw = Math.min(b.w, b.h - 14 > 0 ? (b.h - 14) * vid.W / vid.H : b.w);
  const w = sc * vid.W <= b.w && sc * vid.H <= b.h - 14 ? sc * vid.W : fw, h = w * vid.H / vid.W, x = b.x + (b.w - w) / 2, y = b.y;
  G.fill(x, y, w, h, 'black'); const cv = vid.canvas(); if (cv) G.image(cv, x, y, w, h);
  K.elide('lo.vid.say', b.x + 2, y + h + 7, b.w - 4, 'ITS CONTROLS ARE ON HI-RES', 'g5', 'small');
} });
})();
