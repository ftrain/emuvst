// STELLATE 88: LO-RES VOICE (spec 13.6, 13.7, 21.x; HI-RES's VOICE, the formant choir). WORDS: the words on the notes,
// a note at a time: each onset's syllable (a tap retypes it), LYRIC for the whole line, the language, another track's
// words, SAY IT; a note picked shows its word's sounds, where they came from, how early its consonants come, and the
// dictionary's other ways to say it. CHOIR: a sound without a singer gets one (MAKE A A VOICE ...); then the singers,
// how they sing together, their voice, and the vowels, consonants, breath, speed and vibrato as bars.
(function () {
'use strict';
const M = window.S88, K = window.S88K, V = window.S88V, U = V.U, C = window.S88C, LO = V.lo, W = V.W;

function words(r, p) {
  const b = LO.header(r, p), tr = V.tr(), pat = V.pattern(), info = W.notes(U.track, tr.cur), groups = W.onsets(pat);
  const now = (M.speechNow && M.speechNow.t === U.track && M.speechNow.word || '').toLowerCase();
  const from = tr.wordsFrom >= 0 && M.song.tracks[tr.wordsFrom] ? M.song.tracks[tr.wordsFrom].name : null;
  const rows = [
    { row: [{ btn: { cmd: 'words.open', label: 'LYRIC', icon: 'pVoice' }, w: '2fr' }, { btn: { cmd: 'voice.say', label: 'SAY IT', icon: 'speaker' } }] },
    { row: [{ pick: 'track.lang', label: 'LANGUAGE' }, { pick: 'track.wordsFrom', label: 'WORDS OF' }], h: 34 },
    { head: from ? tr.name + ' SINGS THE WORDS OF ' + from : tr.name + ' SINGS A SYLLABLE A NOTE' },
  ];
  if (!groups.length) rows.push({ text: 'NO NOTES YET. DRAW SOME ON NOTES', col: 'g5' });
  const i0 = U.words.pick, picked = pat.notes[i0] ? i0 : -1;
  groups.forEach(g => {
    const i = g[0], n = pat.notes[i], x = info[i] || {}, kind = x.kind != null ? x.kind : W.kindOf(n), w = kind === 1 ? '-' : kind === 2 ? '_' : (x.w || W.text(n));
    const lab = (now && now === w.toLowerCase() ? '> ' : '') + M.noteName(n.n) + ' ' + (n.s + 1) + '  ' + (w || '-').toUpperCase() + (x.unknown ? '?' : '');
    // a row a note: a tap picks it (its word, its sounds, RETYPE ... open under it)
    rows.push({ btn: { cmd: 'words.pick', args: { i }, label: lab + (x.ph ? '  ' + x.ph : ''), tip: 'Tap for its sounds and to retype it', on: g.includes(picked), col: x.unknown ? 'amber' : 'select' } });
    if (g.includes(picked)) {
      const word = x.word;
      rows.push({ btn: { cmd: 'note.word', args: { i }, label: 'RETYPE ' + (w || '-').toUpperCase(), icon: 'rename', tip: 'Type what this note sings' } });
      rows.push({ text: (word ? word.toUpperCase() + '  ' : '') + (x.ph || ''), col: 'ink' });
      rows.push({ text: W.SRC[x.src] || '', col: x.unknown ? 'recDk' : 'g5' });
      const lead = x.lead >= 0 ? x.lead : Math.round(x.onset || 0);
      rows.push({ row: [{ btn: { cmd: 'note.lead', args: { i, value: lead + 20 }, label: 'EARLIER', tip: 'Its consonants start earlier' } }, { btn: { cmd: 'note.lead', args: { i, value: Math.max(0, lead - 20) }, label: 'LATER', tip: 'Its consonants start later' } },
        { btn: { cmd: 'note.lead', args: { i, value: -1 }, label: 'AS THEY COME', tip: 'Its consonants as long as they are' } }] });
      if (word) {
        rows.push({ row: [{ btn: { cmd: 'words.pron', args: { word }, label: 'SAY IT AS', icon: 'rename' } }, { btn: { cmd: 'words.unpron', args: { word }, label: 'AS IT WAS', disabled: !(M.song.pron && M.song.pron[word] != null) } }] });
        (W.pron(word, W.lang(tr)).alts || []).filter(a => a !== x.wph).slice(0, 3).forEach(a => rows.push({ btn: { cmd: 'words.pron', args: { word, value: a }, label: a, tip: 'Sing it this way, as the dictionary also has it' } }));
      }
    }
  });
  LO.form('lo.vc.w', b, rows);
}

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

LO.add({ key: 'voice', name: 'VOICE', icon: 'pVoice', tab: 'more', hi: 'voice', tip: 'The words and the choir',
  views: [{ key: 'words', name: 'WORDS', covers: ['words.open', 'words.set', 'voice.say', 'track.lang', 'track.wordsFrom', 'note.word', 'words.pick', 'note.lead', 'words.pron', 'words.unpron'] },
    { key: 'choir', name: 'CHOIR', covers: ['voice.make', 'voice.singers', 'voice.harmony', 'voice.type', 'voice.vowel', 'voice.cons', 'voice.breath', 'voice.rate', 'voice.vib'] }],
  draw(r, p) { if (LO.viewOf('voice') === 'choir') choir(r, p); else words(r, p); } });
})();
