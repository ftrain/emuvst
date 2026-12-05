// STELLATE 88 system software: graphics. A logical 1024 x 640 screen drawn as vectors at the
// display's real resolution: every rectangle and glyph is placed on whole device pixels, nothing
// is ever bitmap-scaled. 256 colours chosen from 4,096, named in one table. Defines window.S88G.
(function () {
'use strict';
const G = window.S88G = {};
const W = G.W = 1024, H = G.H = 640;

// ======================================================================= palette: 256 of 4,096
// Every colour the screen draws is a 12-bit colour from this table, by name.
const NAMED = {
  // the case and the chrome (NeXT greys, a little warm)
  black: '000', ink: '111', g1: '222', g2: '333', g3: '444', g4: '555', g5: '666', g6: '777', g7: '888', g8: '999',
  g9: 'aaa', g10: 'bbb', g11: 'ccc', g12: 'ddd', g13: 'eee', white: 'fff',
  desk: '223', desk2: '334', face: 'aab', faceHi: 'dde', faceLo: '667', faceDk: '445', paper: 'eed', paper2: 'ddc',
  // the display wells: deep blue-green glass, a Fairlight's page R
  well: '012', well2: '023', wellLine: '134', wellLine2: '245', wellBar: '356', wellText: '8de', wellDim: '479', wellHi: 'bff',
  lcd: '120', lcdText: '9f6', lcdDim: '363',
  // signals
  play: '4d6', playDk: '183', rec: 'e33', recDk: '811', amber: 'fb3', amberDk: 'a60', sel: 'fc4', select: '36c', selectHi: '58e',
  link: '5bf', warn: 'f73', ok: '6e8', tip: 'ffd', tipLine: '553', glide: 'f6c', accent: 'ff5', plus: '3e9', plusDk: '186',
  // the eight track colours and their shades
  t0: 'f63', t0d: 'a32', t0l: 'fb9', t1: 'fb2', t1d: 'a70', t1l: 'fd8', t2: '9d4', t2d: '582', t2l: 'ce9',
  t3: '3cb', t3d: '177', t3l: '9ee', t4: '5af', t4d: '26a', t4l: 'adf', t5: '87f', t5d: '43a', t5l: 'ccf',
  t6: 'c6e', t6d: '738', t6l: 'ebf', t7: 'f7b', t7d: 'a35', t7l: 'fbd',
  // operator types
  opOFF: '667', opOSC: '5af', opFM: 'f73', opTABLE: '9d4', opPD: 'c6e', opPLUCK: 'fb2', opSAMPLE: '3cb', opVOICE: 'f7b', opDRUM: 'e44',
};
const PAL = []; const C = G.C = {}; const seen = new Set();
const hex = h => '#' + h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
for (const [k, h] of Object.entries(NAMED)) { C[k] = hex(h); if (!seen.has(h)) { seen.add(h); PAL.push(h); } }
// the rest of the 256: a 6-level cube and the grey ramp, as the hardware's default palette
for (const r of '0369cf') for (const g of '0369cf') for (const b of '0369cf') { if (PAL.length >= 256) break; const h = r + g + b; if (!seen.has(h)) { seen.add(h); PAL.push(h); } }
for (let i = 0; PAL.length < 256; ++i) { const h = (i * 0x111 + 0x123).toString(16).slice(-3).padStart(3, '0'); if (!seen.has(h)) { seen.add(h); PAL.push(h); } }
G.PALETTE = PAL.map(hex);
G.TRACK = ['t0', 't1', 't2', 't3', 't4', 't5', 't6', 't7'];
G.tc = (t, shade) => C['t' + (((t % 8) + 8) % 8) + (shade || '')];
G.inkOn = t => C.black;

// ======================================================================= the canvas
let cv = null, g = null;
G.S = 1; // device pixels per logical pixel
G.setup = canvas => { cv = canvas; g = G.g = canvas.getContext('2d'); G.resize(); };
G.resize = () => {
  if (!cv) return;
  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  const r = cv.getBoundingClientRect ? cv.getBoundingClientRect() : { width: W, height: H };
  const cssW = r.width || W;
  const devW = Math.max(W / 2, Math.round(cssW * dpr));
  G.S = devW / W;
  const devH = Math.round(H * G.S);
  if (cv.width !== devW || cv.height !== devH) { cv.width = devW; cv.height = devH; G.patCache = {}; G.iconCache = {}; }
  g.imageSmoothingEnabled = false;
};
G.begin = () => { g.setTransform(G.S, 0, 0, G.S, 0, 0); g.imageSmoothingEnabled = false; g.globalAlpha = 1; };
const snap = v => Math.round(v * G.S) / G.S;
G.snap = snap;
G.px = () => 1 / G.S; // one device pixel, in logical units

// ======================================================================= primitives
const col = c => c && c[0] !== '#' && C[c] ? C[c] : c;
G.col = col;
G.fill = (x, y, w, h, c) => {
  if (w <= 0 || h <= 0) return;
  const x0 = snap(x), y0 = snap(y), x1 = snap(x + w), y1 = snap(y + h);
  g.fillStyle = col(c); g.fillRect(x0, y0, Math.max(1 / G.S, x1 - x0), Math.max(1 / G.S, y1 - y0));
};
G.frame = (x, y, w, h, c, t = 1) => { G.fill(x, y, w, t, c); G.fill(x, y + h - t, w, t, c); G.fill(x, y + t, t, h - 2 * t, c); G.fill(x + w - t, y + t, t, h - 2 * t, c); };
G.hline = (x, y, w, c) => G.fill(x, y, w, 1, c);
G.vline = (x, y, h, c) => G.fill(x, y, 1, h, c);
// a raised or sunken bevel: the NeXT way, light from the top left
G.bevel = (x, y, w, h, up = true, face = 'face', hi = 'faceHi', lo = 'faceLo') => {
  if (face) G.fill(x, y, w, h, face);
  G.fill(x, y, w, 1, up ? hi : lo); G.fill(x, y, 1, h, up ? hi : lo);
  G.fill(x, y + h - 1, w, 1, up ? lo : hi); G.fill(x + w - 1, y, 1, h, up ? lo : hi);
};
G.well = (x, y, w, h, face = 'well') => { // a recessed display
  G.fill(x - 1, y - 1, w + 2, h + 2, 'faceHi'); G.fill(x - 1, y - 1, w + 1, h + 1, 'faceLo'); G.fill(x, y, w, h, face);
};
G.line = (x0, y0, x1, y1, c, wd = 1) => {
  g.strokeStyle = col(c); g.lineWidth = wd; g.lineCap = 'square';
  g.beginPath();
  if (x0 === x1) { const x = snap(x0) + 0.5 / G.S * (Math.round(wd * G.S) % 2); g.moveTo(x, y0); g.lineTo(x, y1); }
  else if (y0 === y1) { const y = snap(y0) + 0.5 / G.S * (Math.round(wd * G.S) % 2); g.moveTo(x0, y); g.lineTo(x1, y); }
  else { g.moveTo(x0, y0); g.lineTo(x1, y1); }
  g.stroke();
};
G.poly = (pts, c, wd = 1, close = false, fillc = null) => {
  if (pts.length < 2) return;
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; ++i) g.lineTo(pts[i][0], pts[i][1]);
  if (close) g.closePath();
  if (fillc) { g.fillStyle = col(fillc); g.fill(); }
  if (c) { g.strokeStyle = col(c); g.lineWidth = wd; g.lineJoin = 'round'; g.stroke(); }
};
G.disc = (x, y, r, c) => { g.fillStyle = col(c); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
G.ring = (x, y, r, c, wd = 1, a0 = 0, a1 = Math.PI * 2) => { g.strokeStyle = col(c); g.lineWidth = wd; g.beginPath(); g.arc(x, y, r, a0, a1); g.stroke(); };
G.clip = (x, y, w, h) => { g.save(); g.beginPath(); g.rect(snap(x), snap(y), snap(x + w) - snap(x), snap(y + h) - snap(y)); g.clip(); };
G.unclip = () => g.restore();
G.alpha = a => { g.globalAlpha = a; };

// a checkerboard of two palette colours, one logical pixel a cell, built at device resolution
G.patCache = {};
G.dither = (x, y, w, h, a, b) => {
  const key = a + '/' + b;
  let p = G.patCache[key];
  if (p === undefined) {
    p = null;
    try {
      const k = Math.max(1, Math.round(G.S)), c = document.createElement('canvas'); c.width = c.height = 2 * k;
      const x2 = c.getContext('2d');
      if (x2 && x2.fillRect) {
        x2.fillStyle = col(b) || 'rgba(0,0,0,0)'; if (b) x2.fillRect(0, 0, 2 * k, 2 * k);
        x2.fillStyle = col(a); x2.fillRect(0, 0, k, k); x2.fillRect(k, k, k, k);
        p = g.createPattern(c, 'repeat');
        if (p && p.setTransform && typeof DOMMatrix !== 'undefined') p.setTransform(new DOMMatrix([1 / G.S, 0, 0, 1 / G.S, 0, 0]));
      }
    } catch (e) { p = null; }
    G.patCache[key] = p;
  }
  if (!p) { G.fill(x, y, w, h, a); return; }
  const x0 = snap(x), y0 = snap(y);
  g.fillStyle = p; g.fillRect(x0, y0, snap(x + w) - x0, snap(y + h) - y0);
};

// ======================================================================= type
// Departure Mono (11 px grid), Silkscreen (8 px) and Pixelify Sans, all SIL OFL, in ui/fonts.
// Text is placed by its cap height so it sits in the vertical middle of whatever holds it.
G.FONTS = {
  ui: { css: '11px "Departure Mono", monospace', size: 11, cap: 8 },
  big: { css: '22px "Departure Mono", monospace', size: 22, cap: 16 },
  small: { css: '8px "Silkscreen", monospace', size: 8, cap: 5 },
  label: { css: '8px "Silkscreen", monospace', size: 8, cap: 5 },
  title: { css: '600 16px "Pixelify Sans", sans-serif', size: 16, cap: 11 },
  head: { css: '600 13px "Pixelify Sans", sans-serif', size: 13, cap: 9 },
  logo: { css: '700 20px "Pixelify Sans", sans-serif', size: 20, cap: 14 },
};
const TW = new Map();
G.measure = null; // tests put an exact measurer here (from the font files)
G.tw = (s, f = 'ui') => {
  s = String(s); const k = f + '\u0000' + s;
  let w = TW.get(k);
  if (w === undefined) {
    if (G.measure) w = G.measure(s, f);
    else { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.font = G.FONTS[f].css; w = g.measureText(s).width; g.restore(); }
    TW.set(k, w);
  }
  return w;
};
G.resetMeasure = () => TW.clear();
// draws s with its left edge at x and its cap-height box centred on cy
G.text = (x, cy, s, c = 'ink', f = 'ui') => {
  const F = G.FONTS[f]; g.font = F.css; g.fillStyle = col(c); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  g.fillText(String(s), snap(x), snap(cy + F.cap / 2));
};
G.textTop = (x, top, s, c, f = 'ui') => G.text(x, top + G.FONTS[f].cap / 2, s, c, f);
G.ctext = (x, cy, w, s, c, f) => G.text(x + (w - G.tw(s, f)) / 2, cy, s, c, f);
G.rtext = (x, cy, s, c, f) => G.text(x - G.tw(s, f), cy, s, c, f);
G.fit = (s, w, f = 'ui') => { s = String(s); if (G.tw(s, f) <= w) return s; while (s.length > 1 && G.tw(s + '…', f) > w) s = s.slice(0, -1); return s + '…'; };
G.wrap = (s, w, f = 'ui') => {
  const out = []; for (const para of String(s).split('\n')) {
    let line = ''; for (const word of para.split(' ')) { const t = line ? line + ' ' + word : word; if (G.tw(t, f) > w && line) { out.push(line); line = word; } else line = t; }
    out.push(line);
  }
  return out;
};

// ======================================================================= images (thumbnails, previews)
G.image = (img, x, y, w, h) => { try { g.imageSmoothingEnabled = false; g.drawImage(img, snap(x), snap(y), snap(x + w) - snap(x), snap(y + h) - snap(y)); } catch (e) { /* not ready */ } };
})();
