// STELLATE 88 page: VOICE. The formant choir: the words on the notes (a syllable a note: spec 20.x), their sounds, the
// singers (one to four, their harmony and voice), and the vowel chart with the singer on it.
(function () {
'use strict';
const W = window.S88V.W, M = window.S88, G = window.S88G, K = window.S88K, D = window.S88D, V = window.S88V, U = V.U, C = window.S88C, O = window.S88Ops;
const clamp = K.clamp;
V.add({ key: 'voice', name: 'VOICE', icon: 'pVoice', tip: 'The singing voice: the lyric, the choir, the vowels', draw });
const rnd = (r, n) => Math.floor(r() * n);
const PP = c => c.drum ? ['tracks', c.t, 'kit', Math.min(U.pad, (c.tr.kit || []).length - 1)] : ['tracks', c.t, 'patch'];
const pt = c => O.get(c.s, PP(c));
const vop = c => { const p = pt(c); return p ? p.ops.findIndex(o => o.type === 'VOICE') : -1; };
const opV = (key, extra) => Object.assign({ path: c => PP(c).concat('ops', Math.max(0, vop(c)), key) }, extra);
const sp = (key, extra) => Object.assign({ path: c => PP(c).concat('speech', key) }, extra);
const hasV = c => vop(c) >= 0;
C.defs('voice', [
  { id: 'voice.say', label: 'SAY IT', short: 'SAY IT', icon: 'speaker', tip: 'Speak the words of this pattern once', gen: () => ({}), run: c => { if (M.say) M.say(c.t); } },
  // a sound without a VOICE operator: one made a VOICE (the first empty one, or the one you pick); the lyric works without
  { id: 'voice.make', label: (c, a) => 'MAKE ' + 'ABCD'[a.k | 0] + ' A VOICE', short: (c, a) => 'MAKE ' + 'ABCD'[a.k | 0] + ' A VOICE', icon: 'oVOICE', when: (c, a) => !hasV(c) && (a.k | 0) >= 0 && (a.k | 0) < 4,
    tip: (c, a) => { const o = pt(c).ops[a.k | 0] || {}; return 'Turn operator ' + 'ABCD'[a.k | 0] + ' (' + ((o.type || 'OFF') === 'OFF' ? 'empty' : 'now ' + o.type) + ') into the formant singer: it sings the lyric'; }, gen: (c, r) => ({ k: rnd(r, 4) }),
    run: (c, a) => { const k = a.k | 0, o = Object.assign({}, pt(c).ops[k], { type: 'VOICE' }); Object.keys(D.opDefaults).forEach(q => { if (o[q] === undefined) o[q] = D.opDefaults[q]; }); return [O.set(PP(c).concat('ops', k), o)]; } },
  { id: 'voice.singers', label: 'SINGERS', short: 'SINGERS', noIcon: 'a number', when: hasV, tip: 'One to four singers in each voice', value: opV('choir', { min: 1, max: 4 }), gen: (c, r) => ({ value: 1 + rnd(r, 4) }) },
  { id: 'voice.harmony', label: 'SING', short: 'SING', noIcon: 'a choice', when: hasV, tip: 'Unison, octaves, fifths, a triad in the scale, or spread', value: opV('harmony', { choices: () => D.HARMONY }), gen: (c, r) => ({ value: rnd(r, 5) }) },
  { id: 'voice.type', label: 'VOICE TYPE', short: 'VOICE', noIcon: 'a choice', when: hasV, tip: 'Bass to soprano, a robot, a whisper', value: opV('voiceType', { choices: () => D.VOICE_TYPES }), gen: (c, r) => ({ value: rnd(r, 6) }) },
  { id: 'voice.vowel', label: 'VOWEL', short: 'VOWEL', noIcon: 'a number', when: hasV, tip: 'Shift the vowels', value: opV('vowel', { fmt: K.signed }), gen: (c, r) => ({ value: rnd(r, 201) - 100 }) },
  { id: 'voice.cons', label: 'CONSONANTS', short: 'CONSONANTS', noIcon: 'a number', when: hasV, tip: 'How strong the consonants are', value: opV('cons'), gen: (c, r) => ({ value: rnd(r, 101) }) },
  { id: 'voice.breath', label: 'BREATH', short: 'BREATH', noIcon: 'a number', when: hasV, tip: 'Breathiness', value: opV('breath', { def: 10 }), gen: (c, r) => ({ value: rnd(r, 101) }) },
  { id: 'voice.rate', label: 'SPEED', short: 'SPEED', noIcon: 'a number', when: hasV, tip: 'How fast it talks', value: sp('rate', { min: 25, max: 300, fmt: K.pct }), gen: (c, r) => ({ value: 25 + rnd(r, 276) }) },
  { id: 'voice.vib', label: 'VIBRATO', short: 'VIBRATO', noIcon: 'a number', when: hasV, tip: 'Vibrato', value: sp('vib'), gen: (c, r) => ({ value: rnd(r, 101) }) },
]);

function draw(r) {
  const tr = V.tr(), pt = V.patch();
  const c = V.header(r, 'VOICE', 'pVoice', G.tc(U.track, 'd'));
  K.button('vc.say', r.x + r.w - 96, r.y + 4, 90, 18, { cmd: 'voice.say' });
  // the lyric: how the words fall on the notes of the pattern, a card an onset: its syllable (a word the dictionary does
  // not know in amber, marked ?), its sounds, the note. A click shows its word beside (and fixes how it is said); a
  // double click retypes it. LYRIC types the whole line (or the notes picked on NOTES)
  const pat = V.pattern(), ctx = C.ctx(), groups = W.onsets(pat), info = W.notes(U.track, tr.cur);
  const now = (M.speechNow && M.speechNow.t === U.track && M.speechNow.word || '').toLowerCase();
  const sideW = 250, cw0 = c.w - 12 - sideW - 8;
  const cards = groups.map(g => { const i = g[0], n = pat.notes[i], x = info[i] || {}, kind = x.kind != null ? x.kind : W.kindOf(n), w = kind === 1 ? '-' : kind === 2 ? '_' : (x.w || W.text(n) || '-');
    const ph = x.ph || '', sung = M.noteName(n.n) + ' · STEP ' + (n.s + 1);
    return { i, w: w + (x.unknown ? '?' : ''), ph, sung, kind, unknown: !!x.unknown, ww: Math.min(cw0 - 12, Math.max(G.tw(w + '?', 'ui'), G.tw(ph, 'small'), G.tw(sung, 'small')) + 18) }; });
  const iw = cw0 - 12; let rowsN = 1, xx = 0; for (const cd of cards) { if (xx + cd.ww > iw) { rowsN++; xx = 0; } xx += cd.ww + 6; }
  rowsN = Math.min(3, Math.max(1, cards.length ? rowsN : 1));
  const lh = 18 + 6 + 26 + 6 + Math.max(rowsN * 52, 84) + 4;
  const from = tr.wordsFrom >= 0 && M.song.tracks[tr.wordsFrom] ? M.song.tracks[tr.wordsFrom].name : null;
  const lr = K.panel(c.x + 6, c.y, c.w - 12, lh, 'LYRIC · ' + tr.name + (from ? ' SINGS THE WORDS OF ' + from : ' SINGS A SYLLABLE A NOTE'), { col: 'g3', icon: 'pVoice' });
  { const f = K.flow(lr.x, lr.y, 6);
    K.button('vc.lyric', f.take(90), lr.y, 90, 22, { cmd: 'words.open' });
    if (tr.mode !== 3) K.pick('vc.lang', f.take(220), lr.y + 2, 220, 18, Object.assign(C.bind('track.lang'), { label: 'LANGUAGE' }));
    if (tr.mode !== 3) K.pick('vc.from', f.take(250), lr.y + 2, 250, 18, Object.assign(C.bind('track.wordsFrom'), { label: 'SAME WORDS AS' })); }
  let x = lr.x, y = lr.y + 32;
  if (!cards.length) K.label('vc.nowords', lr.x + 4, y + 20, cw0 - 8, 'No notes yet: draw some on NOTES, then type their words with LYRIC.', 'g4');
  cards.forEach((cd, k) => {
    if (x + cd.ww > lr.x + cw0) { x = lr.x; y += 52; } if (y + 46 > lr.y + lr.h + 4) return;
    const on = !!now && now === cd.w.replace(/\?$/, '').toLowerCase(), picked = U.words.pick === cd.i;
    G.bevel(x, y, cd.ww, 46, !on, on ? 'amber' : cd.unknown ? 'tip' : cd.kind ? 'g12' : 'paper', 'white', 'g6'); if (on || picked) G.frame(x - 1, y - 1, cd.ww + 2, 48, picked ? 'select' : 'ink');
    K.label('vc.w' + k, x + 8, y + 10, cd.ww - 12, G.fit(cd.w, cd.ww - 12, 'ui'), cd.unknown ? 'amberDk' : 'ink');
    K.label('vc.p' + k, x + 8, y + 24, cd.ww - 12, G.fit(cd.ph, cd.ww - 12, 'small'), 'g4', 'small');
    K.label('vc.n' + k, x + 8, y + 37, cd.ww - 12, G.fit(cd.sung, cd.ww - 12, 'small'), on ? 'ink' : 'amberDk', 'small');
    K.region(x, y, cd.ww, 46, { id: 'vc.word' + k, cursor: 'finger', cmd: 'words.pick', tip: cd.kind === 1 ? 'Carries the vowel on. Double click to retype it' : cd.kind === 2 ? 'A breath. Double click to retype it' : 'Click for how it is said. Double click to retype it',
      click: () => C.exec('words.pick', { i: cd.i }), dbl: () => C.exec('note.word', { i: cd.i }) });
    x += cd.ww + 6;
  });
  W.side(lr.x + cw0 + 8, lr.y + 28, sideW, lh - 28 - 22);
  void ctx;
  // the singers
  const vops = pt.ops.map((o, k) => [o, k]).filter(([o]) => o.type === 'VOICE');
  const sw = 420, sy = c.y + lh + 8, sh = c.h - lh - 14;
  const sr = K.panel(c.x + 6, sy, sw, sh, 'THE CHOIR', { col: 'g3', icon: 'oVOICE' });
  if (!vops.length) {
    // nothing sings this lyric yet: say so, and make one (the first empty operator; none empty: you pick which)
    const free = pt.ops.findIndex(o => (o.type || 'OFF') === 'OFF');
    K.elide('vc.none', sr.x, sr.y + 10, sr.w, pt.name + ' has no VOICE operator: nothing sings the words yet.', 'ink');
    if (free >= 0) K.button('vc.add', sr.x, sr.y + 28, 240, 24, { cmd: 'voice.make', args: { k: free } });
    else {
      K.label('vc.which', sr.x, sr.y + 36, 150, 'WHICH OPERATOR SINGS?', 'g4', 'small');
      pt.ops.forEach((o, k) => K.button('vc.add' + k, sr.x + 150 + k * 62, sr.y + 26, 58, 22, { cmd: 'voice.make', args: { k }, label: 'ABCD'[k] + ' ' + (o.type || 'OFF').slice(0, 5), font: 'small', icon: null }));
    }
    K.label('vc.none2', sr.x, sr.y + 66, sr.w, 'The words above are kept either way.', 'g4', 'small');
  } else {
    const [o, k] = vops[0];
    K.label('vc.op', sr.x, sr.y + 8, sr.w, 'OPERATOR ' + 'ABCD'[k] + (vops.length > 1 ? ' (AND ' + (vops.length - 1) + ' MORE)' : ''), 'g4', 'small');
    // the singers, drawn as heads
    const n = o.choir || 1;
    for (let s = 0; s < 4; ++s) { const hx = sr.x + 10 + s * 52, hy = sr.y + 20, lit = s < n; G.icon('pVoice', hx, hy, lit ? G.TRACK[U.track % 8] + 'd' : 'g9', null, 24); K.region(hx, hy, 40, 24, { id: 'vc.head' + s, cursor: 'finger', cmd: 'voice.singers', tip: (s + 1) + ' singer' + (s ? 's' : ''), click: () => C.exec('voice.singers', { value: s + 1 }) }); }
    const g = K.grid(sr.x, sr.y + 54, sr.w, 22 * 4, 2, 4, 6);
    K.field('vc.choir', g(0, 0).x, g(0, 0).y, g(0, 0).w, 18, C.bind('voice.singers'));
    K.pick('vc.harm', g(1, 0).x, g(1, 0).y, g(1, 0).w, 18, C.bind('voice.harmony'));
    K.pick('vc.type', g(0, 1).x, g(0, 1).y, g(0, 1).w, 18, C.bind('voice.type'));
    K.field('vc.vowel', g(1, 1).x, g(1, 1).y, g(1, 1).w, 18, C.bind('voice.vowel'));
    K.field('vc.cons', g(0, 2).x, g(0, 2).y, g(0, 2).w, 18, C.bind('voice.cons'));
    K.field('vc.breath', g(1, 2).x, g(1, 2).y, g(1, 2).w, 18, C.bind('voice.breath'));
    K.field('vc.rate', g(0, 3).x, g(0, 3).y, g(0, 3).w, 18, C.bind('voice.rate'));
    K.field('vc.vib', g(1, 3).x, g(1, 3).y, g(1, 3).w, 18, C.bind('voice.vib'));
    // how loud it sings and how each word swells and fades: the operator's level, pan and envelope, here as on SOUND
    let yy = sr.y + 54 + 22 * 4 + 10;
    if (yy + 66 <= sr.y + sr.h) {
      K.label('vc.shape', sr.x, yy + 6, sr.w, 'HOW LOUD, AND EACH WORD\'S SWELL AND FADE (OPERATOR ' + 'ABCD'[k] + ')', 'g4', 'small'); yy += 14;
      const g2 = K.grid(sr.x, yy, sr.w, 18 * 3 + 8, 2, 3, 4);
      K.slider('vc.level', g2(0, 0).x, g2(0, 0).y, g2(0, 0).w, 18, Object.assign(C.bind('op.value', { k, key: 'level' }), { label: 'LEVEL', lw: 46, vw: 26, col: 'opVOICE' }));
      K.field('vc.pan', g2(1, 0).x, g2(1, 0).y, g2(1, 0).w, 18, Object.assign(C.bind('op.value', { k, key: 'pan' }), { label: 'PAN', lw: 40, fmt: K.pan }));
      [['a', 'ATTACK', K.ms], ['d', 'DECAY', K.ms], ['s', 'SUSTAIN', K.pct], ['r', 'RELEASE', K.ms]].forEach(([key, lab, fmt], j) => { const cell = g2(j % 2, 1 + (j >> 1));
        K.field('vc.env' + key, cell.x, cell.y, cell.w, 18, Object.assign(C.bind('env.value', { where: 'op', k, key }), { label: lab, lw: 64, fmt })); });
    }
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
