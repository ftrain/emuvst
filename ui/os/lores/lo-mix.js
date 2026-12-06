// STELLATE 88: LO-RES MIX (spec 13.6; 14.2's MIX without knobs). One strip at a time: the track's header (the one
// before and the next, MUTE, SOLO), then its bars large, played as PERFORM plays them (with RECORD GESTURES on, into
// the pattern as lanes): LEVEL and PAN, the strip EQ (its switch, low, mid, high) and the three sends. Past the last
// track, the master: its level, the three effects' returns, and what the MXA-88 measures.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, V = window.S88V, U = V.U, C = window.S88C, LO = V.lo;
const clamp = K.clamp;
const SEND_COL = ['t3', 't5', 't6'];

// a value command as a bar (the PERFORM cell's look): drag, the wheel, a double tap resets. o is C.bind's
LO.bar = (id, x, y, w, h, o, label, col) => {
  const v = o.get(), f = clamp((v - o.min) / (o.max - o.min), 0, 1), hv = K.isHover(id) || K.isDrag(id);
  G.fill(x, y, w, h, 'well'); G.frame(x, y, w, h, hv ? 'white' : 'wellLine2');
  G.fill(x + 1, y + 1, (w - 2) * f, h - 2, col || 'select');
  K.label(id + '.n', x + 4, y + h / 2 + 1, w - 40, label, 'black', 'small'); K.label(id + '.nn', x + 3, y + h / 2, w - 40, label, 'white', 'small');
  const vs = o.fmt ? o.fmt(v) : String(v); K.label(id + '.v', x + w - 36, y + h / 2, 33, vs, 'white', 'small', 'right');
  const at = mx => clamp(Math.round(o.min + (mx - x) / w * (o.max - o.min)), o.min, o.max), set = nv => { if (nv !== o.get()) o.set(nv); };
  return K.region(x, y, w, h, { id, cursor: 'ew', kind: 'slider', cmd: o.cmd, tip: o.tip + '. Drag; double-tap resets', down: mx => set(at(mx)), move: mx => set(at(mx)),
    wheel: d => set(clamp(o.get() + d * Math.max(1, Math.round((o.max - o.min) / 100)), o.min, o.max)), dbl: o.def != null ? () => set(o.def) : null });
};

function strip(r) {
  const t = U.track, tr = M.song.tracks[t], x = r.x + 2, w = r.w - 4, col = G.TRACK[t % 8];
  // (its inserts: a tap lists them; a slot's sheet removes it, or moves or copies it to another strip)
  const ni = V.inserts(tr).length;
  LO.trackHeader(x, r.y + 1, w, 30, { extra: [{ id: 'lo.mx.fx', w: 30, o: { cmd: 'lo.sheet', args: { kind: 'inserts' }, label: 'FX' + (ni ? ni : ''), icon: null, on: ni > 0, col: 'select', tip: tr.name + "'s inserts (" + ni + '): tap for the list; a slot to remove it, move it or copy it' } }] });
  const y = r.y + 33, bh = 26, row = bh + 1, cw = Math.floor((w - 2) / 2), xb = x + cw + 2, eqOn = (tr.eq || {}).on !== 0;
  V.perfCell(t, 'LEVEL', x, y, cw, bh, { idp: 'lo.mx', label: 'LEVEL', col });
  V.perfCell(t, 'PAN', xb, y, cw, bh, { idp: 'lo.mx', label: 'PAN', col: 'g3' });
  // the EQ: its switch down the side, then low, mid, high
  LO.btn('lo.mx.eq', x, y + row, 28, 3 * row - 1, { cmd: 'track.eqOn', args: { t }, label: 'EQ', icon: null, col: 'select' });
  [['EQLO', 'EQ LOW'], ['EQMID', 'EQ MID'], ['EQHI', 'EQ HIGH']].forEach(([k, l], j) => V.perfCell(t, k, x + 30, y + (j + 1) * row, cw - 30, bh, { idp: 'lo.mx', label: l, col: eqOn ? col : 'g6' }));
  // the sends, each in its effect's colour
  [['SENDA', 'A'], ['SENDB', 'B'], ['SENDC', 'C']].forEach(([k, l], j) => V.perfCell(t, k, xb, y + (j + 1) * row, cw, bh, { idp: 'lo.mx', label: 'SEND ' + l + ' ' + ((M.song.fx[j] || {}).type || '').slice(0, 6), col: SEND_COL[j] }));
}

// the master: its level, the returns, the meters the MXA-88 reads
function master(r) {
  const x = r.x + 2, w = r.w - 4, m = M.status && M.status.mix, f1 = v => v == null ? '—' : v.toFixed(1);
  // SMART MIX (as on HI-RES's MIX): a tap, the engine sets the mix; then how many changes, and UNDO takes them all back
  const S = U.mix.smart, sm = S ? { cmd: 'mix.smartUndo', label: 'UNDO', icon: 'undo', col: 'plus' } : { cmd: 'mix.smart', label: U.mix.busy ? 'MIXING…' : 'SMART MIX', icon: U.mix.busy ? null : 'smartmix', face: U.mix.busy ? 'amber' : 'plus', disabled: !!U.mix.busy };
  LO.trackHeader(x, r.y + 1, w, 30, { title: 'MASTER', col: 'g3', extra: [{ id: 'lo.mx.smart', w: 80, o: sm }],
    line: S ? S.n + ' CHANGE' + (S.n === 1 ? '' : 'S') + ' · UNDO' + (S.stub ? ' · A STAND-IN' : '') : 'LUFS ' + f1(m && m.lufsS) + ' · PEAK ' + f1(m && m.truePeak) + ' DB' });
  const y = r.y + 33, bh = 26, row = bh + 1;
  LO.bar('lo.mx.master', x, y, w, bh, C.bind('song.master'), 'MASTER', 'g3');
  for (let k = 0; k < 3; ++k) LO.bar('lo.mx.ret' + k, x, y + (k + 1) * row, w, bh, C.bind('fx.ret', { k }), 'RETURN ' + 'ABC'[k] + ' ' + ((M.song.fx[k] || {}).type || 'OFF'), SEND_COL[k]);
}

LO.add({ key: 'mix', draw(r) { if (U.lo.master) master(r); else strip(r); } });
})();
