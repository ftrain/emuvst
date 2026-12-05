// STELLATE 88 page: VOICE. The formant choir: the lyric (a word a note), its phonemes, the
// singers (one to four, their harmony and voice), and the vowel chart with the singer on it.
(function () {
'use strict';
const M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U;
const clamp = K.clamp;
V.add({ key: 'voice', name: 'VOICE', icon: 'pVoice', tip: 'The singing voice: the lyric, the choir, the vowels', draw });

function draw(r) {
  const tr = V.tr(), pt = V.patch();
  const c = V.header(r, 'VOICE', 'pVoice', G.tc(U.track, 'd'));
  K.button('vc.say', r.x + r.w - 96, r.y + 4, 90, 18, { icon: 'speaker', label: 'SAY IT', tip: 'Speak the lyric once on this track', click: () => { if (M.say) M.say(U.track); } });
  // the lyric
  const lr = K.panel(c.x + 6, c.y, c.w - 12, 150, 'LYRIC · ' + tr.name + ' SINGS A WORD A NOTE', { col: 'g3', icon: 'pVoice' });
  K.textField('vc.lyric', lr.x, lr.y, lr.w, 24, { get: () => tr.lyric || '', set: v => { tr.lyric = v.toLowerCase(); tr.word = 0; }, upper: false, max: 120, allowEmpty: true, placeholder: 'type the words it sings…', tip: 'The words: each note sings the next one, and it loops' });
  const words = M.lyricWords ? M.lyricWords(tr.lyric) : String(tr.lyric || '').split(/\s+/).filter(Boolean);
  let x = lr.x, y = lr.y + 32;
  const now = (M.speechNow && M.speechNow.word || '').toLowerCase();
  words.forEach((w, i) => {
    const ph = M.wordPhonemes ? M.wordPhonemes(w).join(' ') : '', ww = Math.max(G.tw(w), G.tw(ph, 'small')) + 16;
    if (x + ww > lr.x + lr.w) { x = lr.x; y += 40; } if (y + 34 > lr.y + lr.h) return;
    const on = now && now === w.toLowerCase();
    G.bevel(x, y, ww, 34, !on, on ? 'amber' : 'paper', 'white', 'g6');
    K.label('vc.w' + i, x + 8, y + 11, ww - 12, w, 'ink');
    K.label('vc.p' + i, x + 8, y + 25, ww - 12, ph, 'g4', 'small');
    K.region(x, y, ww, 34, { id: 'vc.word' + i, tip: '"' + w + '" sung as ' + ph });
    x += ww + 6;
  });
  // the singers
  const vops = pt.ops.map((o, k) => [o, k]).filter(([o]) => o.type === 'VOICE');
  const sw = 420, sy = c.y + 158, sh = c.h - 164;
  const sr = K.panel(c.x + 6, sy, sw, sh, 'THE CHOIR', { col: 'g3', icon: 'oVOICE' });
  if (!vops.length) {
    K.label('vc.none', sr.x, sr.y + 10, sr.w, pt.name + ' has no VOICE operator.', 'ink');
    K.button('vc.add', sr.x, sr.y + 28, 240, 24, { icon: 'oVOICE', label: 'MAKE OPERATOR A A VOICE', tip: 'Turn operator A into the formant singer', click: () => { const o = pt.ops[0]; o.type = 'VOICE'; Object.keys(D.opDefaults).forEach(k => { if (o[k] === undefined) o[k] = D.opDefaults[k]; }); } });
  } else {
    const [o, k] = vops[0];
    K.label('vc.op', sr.x, sr.y + 8, sr.w, 'OPERATOR ' + 'ABCD'[k] + (vops.length > 1 ? ' (AND ' + (vops.length - 1) + ' MORE)' : ''), 'g4', 'small');
    // the singers, drawn as heads
    const n = o.choir || 1;
    for (let s = 0; s < 4; ++s) { const hx = sr.x + 10 + s * 52, hy = sr.y + 20, lit = s < n; G.icon('pVoice', hx, hy, lit ? G.TRACK[U.track % 8] + 'd' : 'g9', null, 24); K.region(hx, hy, 40, 24, { id: 'vc.head' + s, cursor: 'finger', tip: (s + 1) + ' singer' + (s ? 's' : ''), click: () => { o.choir = s + 1; } }); }
    const g = K.grid(sr.x, sr.y + 54, sr.w, 22 * 4, 2, 4, 6);
    const F = (id, cc, oo) => K.field('vc.' + id, cc.x, cc.y, cc.w, 18, oo), Pk = (id, cc, oo) => K.pick('vc.' + id, cc.x, cc.y, cc.w, 18, oo);
    F('choir', g(0, 0), { label: 'SINGERS', get: () => o.choir || 1, set: v => { o.choir = v; }, min: 1, max: 4, def: 1, tip: 'One to four singers in each voice' });
    Pk('harm', g(1, 0), { label: 'SING', opts: D.HARMONY, get: () => o.harmony || 0, set: v => { o.harmony = v; }, def: 0, tip: 'Unison, octaves, fifths, a triad in the scale, or spread' });
    Pk('type', g(0, 1), { label: 'VOICE', opts: D.VOICE_TYPES, get: () => o.voiceType == null ? 1 : o.voiceType, set: v => { o.voiceType = v; }, def: 1, tip: 'Bass to soprano, a robot, a whisper' });
    F('vowel', g(1, 1), { label: 'VOWEL', get: () => o.vowel || 0, set: v => { o.vowel = v; }, min: -100, max: 100, def: 0, fmt: K.signed, tip: 'Shift the vowels' });
    F('cons', g(0, 2), { label: 'CONSONANTS', get: () => o.cons == null ? 100 : o.cons, set: v => { o.cons = v; }, min: 0, max: 100, def: 100, tip: 'How strong the consonants are' });
    F('breath', g(1, 2), { label: 'BREATH', get: () => o.breath || 0, set: v => { o.breath = v; }, min: 0, max: 100, def: 10, tip: 'Breathiness' });
    const sp = pt.speech = pt.speech || { rate: 100, size: 100, vib: 30, glide: 35 };
    F('rate', g(0, 3), { label: 'SPEED', get: () => sp.rate, set: v => { sp.rate = v; }, min: 25, max: 300, def: 100, fmt: K.pct, tip: 'How fast it talks' });
    F('vib', g(1, 3), { label: 'VIBRATO', get: () => sp.vib, set: v => { sp.vib = v; }, min: 0, max: 100, def: 30, tip: 'Vibrato' });
  }
  // the vowel chart
  const vx = c.x + 6 + sw + 10, vw = c.x + c.w - 6 - vx;
  const vr = K.panel(vx, sy, vw, sh, 'VOWELS · F1 AGAINST F2', { col: 'g3', icon: 'pVoice' });
  G.well(vr.x, vr.y, vr.w, vr.h, 'well');
  const fx = f2 => vr.x + vr.w - 10 - (f2 - 600) / (2600 - 600) * (vr.w - 20), fy = f1 => vr.y + 10 + (f1 - 200) / (900 - 200) * (vr.h - 20);
  const PH = M.PH || {};
  for (const k of (M.VOWEL_CHART || [])) { const p = PH[k]; if (!p) continue; const x0 = fx(p.f2), y0 = fy(p.f1); G.fill(x0 - 2, y0 - 2, 5, 5, 'wellText'); K.label('vc.v' + k, x0 + 5, y0, 30, k, 'wellText', 'small'); }
  const sn = M.speechNow; if (sn && sn.f1) { const x0 = fx(clamp(sn.f2, 600, 2600)), y0 = fy(clamp(sn.f1, 200, 900)); G.disc(x0, y0, 6, 'amber'); G.ring(x0, y0, 9, 'amber', 1); }
  K.region(vr.x, vr.y, vr.w, vr.h, { id: 'vc.chart', tip: 'The vowels by their first two formants; the amber dot is the singer, now' });
}
})();
