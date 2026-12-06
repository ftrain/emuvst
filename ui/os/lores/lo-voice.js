// STELLATE 88: LO-RES VOICE (spec 13.6, 13.7; HI-RES's VOICE, the formant choir). WORDS: the lyric, typed with the
// keyboard, SAY IT, and each word with the note that sings it. CHOIR: a sound without a singer gets one (MAKE A A
// VOICE ...); then the singers, how they sing together, their voice, and the vowels, consonants, breath, speed and
// vibrato as bars.
(function () {
'use strict';
const M = window.S88, K = window.S88K, V = window.S88V, U = V.U, C = window.S88C, LO = V.lo;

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

function choir(r, p) {
  const b = LO.header(r, p), pt = V.patch(), has = (pt.ops || []).some(o => o && o.type === 'VOICE');
  const rows = [];
  if (!has) {
    rows.push({ text: 'THIS SOUND HAS NO SINGER. MAKE ONE OF ITS OPERATORS A VOICE', col: 'g4' });
    rows.push({ row: [0, 1, 2, 3].map(k => ({ btn: { cmd: 'voice.make', args: { k }, label: 'MAKE ' + 'ABCD'[k], icon: 'oVOICE' } })) });
  } else {
    rows.push({ row: [{ num: 'voice.singers', label: 'SINGERS' }, { pick: 'voice.harmony', label: 'SING' }], h: 34 });
    rows.push({ pick: 'voice.type', label: 'VOICE' });
    rows.push({ head: 'THE VOWELS' });
    ['voice.vowel', 'voice.cons', 'voice.breath', 'voice.rate', 'voice.vib'].forEach(cmd => rows.push({ bar: cmd, col: 'select' }));
  }
  LO.form('lo.vc.c', b, rows);
}

LO.add({ key: 'voice', name: 'VOICE', icon: 'pVoice', tab: 'more', hi: 'voice', tip: 'VOICE: the words the track sings, and its choir',
  views: [{ key: 'words', name: 'WORDS', covers: ['track.lyric', 'voice.say'] },
    { key: 'choir', name: 'CHOIR', covers: ['voice.make', 'voice.singers', 'voice.harmony', 'voice.type', 'voice.vowel', 'voice.cons', 'voice.breath', 'voice.rate', 'voice.vib'] }],
  draw(r, p) { if (LO.viewOf('voice') === 'choir') choir(r, p); else words(r, p); } });
})();
