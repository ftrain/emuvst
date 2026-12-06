// STELLATE 88: LO-RES VOICE (spec 13.6, 13.7, 21; HI-RES's VOICE, the choir director's). WORDS: the lyric, typed with
// the keyboard, SAY IT, and each word with the note that sings it. CHOIR: a sound without a singer gets one (MAKE A A
// VOICE ...); then the singers, their engines, how they sing together. SINGER: the glottis, the tract, the pitch and
// the vibrato, as bars. VOWEL: the vowel square by touch, its pull, and a path aimed through it.
(function () {
'use strict';
const M = window.S88, K = window.S88K, D = window.S88D, V = window.S88V, C = window.S88C, LO = V.lo;
const ENG_SHORT = ['K', 'T', 'F'];
const voiceOp = () => (V.patch().ops || []).find(o => o && o.type === 'VOICE');
LO.opts['voice.singerEngine'] = () => ['KLATT', 'TUBE', 'FOF'];
LO.gets['voice.singerEngine'] = a => { const o = voiceOp() || {}, e = (o.seng || [])[a.s | 0]; return e != null && e >= 0 ? e : o.engine | 0; };
LO.opts['voice.wave'] = () => D.tableSets(M.song).map(s => s.name);
LO.gets['voice.wave'] = () => Math.max(0, D.tableSets(M.song).findIndex(s => s.name === (voiceOp() || {}).table));
LO.opts['voice.pathLoop'] = () => ['ONCE', 'LOOP', 'BACK AND FORTH'];
LO.gets['voice.pathLoop'] = () => ((voiceOp() || {}).morph || {}).loop | 0;

function words(r, p) {
  const b = LO.header(r, p), tr = V.tr();
  const ws = M.lyricWords ? M.lyricWords(tr.lyric) : String(tr.lyric || '').split(/\s+/).filter(Boolean);
  const notes = V.pattern().notes.slice().sort((a, q) => a.s - q.s || q.n - a.n).filter((n, i, a) => !i || n.s !== a[i - 1].s);
  const now = (M.speechNow && M.speechNow.word || '').toLowerCase();
  const rows = [
    { row: [{ draw: (x, y, w, h) => K.textField('lo.vc.lyric', x, y, w, h, Object.assign(C.bind('track.lyric'), { upper: false, max: 2000, allowEmpty: true, elide: true, font: 'small', title: 'THE WORDS ' + tr.name + ' SINGS', placeholder: 'TYPE THE WORDS' })), w: '3fr' },
      { btn: { cmd: 'voice.say', label: 'SAY IT', icon: 'speaker' } }] },
    { head: tr.name + ' SINGS A WORD A NOTE' },
  ];
  if (!ws.length) rows.push({ text: 'NO WORDS YET. TYPE SOME ABOVE', col: 'g5' });
  ws.forEach((w, i) => { const nt = notes.length ? notes[i % notes.length] : null, ph = M.wordPhonemes ? M.wordPhonemes(w).join(' ') : '';
    rows.push({ text: (now && now === w.toLowerCase() ? '> ' : '') + w.toUpperCase() + '  ' + (nt ? M.noteName(nt.n) + ' STEP ' + (nt.s + 1) : 'NO NOTES') + (ph ? '  ' + ph : ''), col: now && now === w.toLowerCase() ? 'recDk' : 'ink' }); });
  LO.form('lo.vc.w', b, rows);
}

const noSinger = rows => {
  rows.push({ text: 'THIS SOUND HAS NO SINGER. MAKE ONE OF ITS OPERATORS A VOICE', col: 'g4' });
  rows.push({ row: [0, 1, 2, 3].map(k => ({ btn: { cmd: 'voice.make', args: { k }, label: 'MAKE ' + 'ABCD'[k], icon: 'oVOICE' } })) });
};

function choir(r, p) {
  const b = LO.header(r, p), o = voiceOp(), rows = [];
  if (!o) noSinger(rows);
  else {
    rows.push({ row: [{ num: 'voice.singers', label: 'SINGERS' }, { pick: 'voice.harmony', label: 'SING' }], h: 34 });
    rows.push({ pick: 'voice.engine', label: 'ENGINE' });
    rows.push({ row: [0, 1, 2, 3].map(s => s < (o.choir || 1) ? { pick: 'voice.singerEngine', args: { s }, label: String(s + 1), fmt: v => ENG_SHORT[v] } : { label: '' }) });
    rows.push({ head: 'TOGETHER' });
    ['voice.just', 'voice.scatter', 'voice.spread', 'voice.blend', 'voice.stage', 'voice.inhale', 'voice.shape'].forEach(cmd => rows.push({ bar: cmd, col: 'select' }));
    rows.push({ head: 'THE WORDS' });
    ['voice.rate', 'voice.diction', 'voice.cons', 'voice.legato'].forEach(cmd => rows.push({ bar: cmd, col: 'select' }));
  }
  LO.form('lo.vc.c', b, rows);
}

function singer(r, p) {
  const b = LO.header(r, p), o = voiceOp(), rows = [];
  if (!o) noSinger(rows);
  else {
    rows.push({ row: [{ pick: 'voice.type', label: 'VOICE' }, { pick: 'voice.glottis', label: 'GLOTTIS' }] });
    if ((o.glottis | 0) === 1) rows.push({ row: [{ pick: 'voice.wave', label: 'WAVE' }, { bar: 'voice.wavePos', col: 'select' }] });
    rows.push({ head: 'THE THROAT' });
    ['voice.len', 'voice.rd', 'voice.effort', 'voice.ring', 'voice.open', 'voice.tongue', 'voice.nasal', 'voice.breath', 'voice.growl', 'voice.fry'].forEach(cmd => rows.push({ bar: cmd, col: 'select' }));
    rows.push({ head: 'THE PITCH' });
    ['voice.vib', 'voice.vibRate', 'voice.vibDelay', 'voice.vibReg', 'voice.scoop', 'voice.overshoot', 'voice.whistle', 'voice.wharm'].forEach(cmd => rows.push({ bar: cmd, col: 'select' }));
  }
  LO.form('lo.vc.s', b, rows);
}

function vowel(r, p) {
  const b = LO.header(r, p), o = voiceOp(), rows = [];
  if (!o) noSinger(rows);
  else {
    const side = Math.min(b.w - 8, 120);
    rows.push({ h: side, draw: (x, y, w) => V.vowelSquare('lo.vc.sq', x + (w - side) / 2, y, side, { legs: false }) });
    rows.push({ bar: 'voice.pull', col: 'select' });
    rows.push({ bar: 'voice.vowel', col: 'select' });
    rows.push({ row: [{ btn: { cmd: 'voice.aim', label: 'AIM', icon: 'bullseye16' } }, { btn: { cmd: 'voice.pathOn', label: 'ON' } }, { btn: { cmd: 'voice.pathClear', label: 'CLEAR' } }] });
    rows.push({ pick: 'voice.pathLoop', label: 'AT THE END' });
    const st = (o.morph && o.morph.stages) || [];
    st.forEach((s, k) => rows.push({ row: [{ label: 'LEG ' + (k + 1) + '  ' + K.ms(s.time || 400) }, { btn: { cmd: 'voice.leg', args: { k, steps: -4 }, label: 'SHORTER' } }, { btn: { cmd: 'voice.leg', args: { k, steps: 4 }, label: 'LONGER' } }] }));
  }
  LO.form('lo.vc.v', b, rows);
}

LO.add({ key: 'voice', name: 'VOICE', icon: 'pVoice', tab: 'more', hi: 'voice', tip: 'VOICE: the words, the choir, the singer and the vowels',
  views: [{ key: 'words', name: 'WORDS', covers: ['track.lyric', 'voice.say'] },
    { key: 'choir', name: 'CHOIR', covers: ['voice.make', 'voice.singers', 'voice.harmony', 'voice.engine', 'voice.singerEngine', 'voice.just', 'voice.scatter', 'voice.spread', 'voice.blend', 'voice.stage', 'voice.inhale', 'voice.shape', 'voice.rate', 'voice.diction', 'voice.cons', 'voice.legato'] },
    { key: 'singer', name: 'SINGER', covers: ['voice.type', 'voice.glottis', 'voice.wave', 'voice.wavePos', 'voice.len', 'voice.rd', 'voice.effort', 'voice.ring', 'voice.open', 'voice.tongue', 'voice.nasal', 'voice.breath', 'voice.growl', 'voice.fry',
      'voice.vib', 'voice.vibRate', 'voice.vibDelay', 'voice.vibReg', 'voice.scoop', 'voice.overshoot', 'voice.whistle', 'voice.wharm'] },
    { key: 'vowel', name: 'VOWEL', covers: ['voice.square', 'voice.aimPoint', 'voice.pull', 'voice.vowel', 'voice.aim', 'voice.pathOn', 'voice.pathClear', 'voice.pathLoop', 'voice.leg'] }],
  draw(r, p) { const v = LO.viewOf('voice'); if (v === 'choir') choir(r, p); else if (v === 'singer') singer(r, p); else if (v === 'vowel') vowel(r, p); else words(r, p); } });
})();
