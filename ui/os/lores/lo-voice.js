// STELLATE 88: LO-RES VOICE (spec 13.6, 13.7; HI-RES's VOICE, the formant choir). CHOIR: a sound without a singer gets
// one (MAKE A A VOICE ...); then the singers, how they sing together, their voice, and the vowels, consonants, breath,
// speed and vibrato as bars. (The words are on NOTES: its LYRIC and WORDS views, spec 21.x.)
(function () {
'use strict';
const K = window.S88K, V = window.S88V, LO = V.lo;

function choir(r, p) {
  const b = LO.header(r, p), pt = V.patch(), has = (pt.ops || []).some(o => o && o.type === 'VOICE');
  const rows = [];
  if (!has) {
    rows.push({ text: 'NO SINGER', col: 'g4' });
    rows.push({ row: [0, 1, 2, 3].map(k => ({ btn: { cmd: 'voice.make', args: { k }, label: 'MAKE ' + 'ABCD'[k], icon: 'oVOICE' } })) });
  } else {
    rows.push({ row: [{ num: 'voice.singers', label: 'SINGERS' }, { pick: 'voice.harmony', label: 'SING' }], h: 34 });
    rows.push({ pick: 'voice.type', label: 'VOICE' });
    rows.push({ head: 'THE VOWELS' });
    ['voice.vowel', 'voice.cons', 'voice.breath', 'voice.rate', 'voice.vib'].forEach(cmd => rows.push({ bar: cmd, col: 'select' }));
  }
  LO.form('lo.vc.c', b, rows);
}

LO.add({ key: 'voice', name: 'VOICE', icon: 'pVoice', tab: 'more', hi: 'voice', tip: 'The choir',
  views: [{ key: 'choir', name: 'CHOIR', covers: ['voice.make', 'voice.singers', 'voice.harmony', 'voice.type', 'voice.vowel', 'voice.cons', 'voice.breath', 'voice.rate', 'voice.vib'] }],
  draw(r, p) { choir(r, p); } });
})();
