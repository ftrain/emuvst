// HELP, the machine's manual (roadmap 11; ui/os/app/help.js, ui/os/hires/pages/v-help.js, ui/manual): every command a
// person can run is explained in one chapter's area, so the manual cannot fall behind the machine; each chapter is
// well formed (its words within their lengths, plain ASCII); the HELP page draws every chapter cleanly (the lints);
// F1 over a control opens the manual at it, lit, and BACK returns; the icon glossary is every icon there is; and each
// tutorial, played step by step, makes its song.
'use strict';
module.exports = (H, assert) => {
  const { M, K, V, U, L } = H, C = window.S88C, A = window.S88App;
  const T = {};
  const lints = what => { K.lint.clear(); K.cmdless.clear(); K.tipless.clear(); H.frames(1); K.overlaps.clear(); K.bounds.clear(); H.frames(1);
    assert.deepStrictEqual([[...K.lint.keys()], [...K.cmdless], [...K.tipless], [...K.overlapCheck()], [...K.boundsCheck()]], [[], [], [], [], []], 'the lints hold on ' + what); };
  const ready = async () => { await A.help.load(); H.frames(1); };
  T['help: every command a person can run is in exactly one chapter, and every chapter is well formed'] = async () => {
    await ready();
    const H2 = A.help, seen = new Map(), bad = [];
    const ascii = s => /^[\x20-\x7e]*$/.test(s);
    const str = (w, s, max) => { if (typeof s !== 'string' || !s.length) bad.push(w + ': missing'); else { if (s.length > max) bad.push(w + ': ' + s.length + ' characters (at most ' + max + ')'); if (!ascii(s)) bad.push(w + ': not plain ASCII'); } };
    for (const k of H2.CHAPTERS) {
      const c = H2.ch[k]; if (!c) { bad.push(k + ': no chapter'); continue; }
      assert.strictEqual(c.key, k, k + ': its key');
      str(k + ' title', c.title, 40); str(k + ' lead', c.lead, 400);
      (c.about || []).forEach((p, i) => str(k + ' about ' + i, p, 400));
      for (const a of c.areas || []) {
        str(k + ' area name', a.name, 40); str(k + ' ' + a.name, a.text, 400); if (a.where) str(k + ' ' + a.name + ' where', a.where, 80);
        for (const id of a.cmds || []) { if (!C.get(id)) bad.push(k + ' ' + a.name + ': no command ' + id); if (seen.has(id)) bad.push(id + ': in ' + seen.get(id) + ' and ' + k); else seen.set(id, k); }
      }
      for (const h of c.howto || []) { str(k + ' how-to', h.title, 60); h.steps.forEach((s, i) => str(k + ' ' + h.title + ' ' + (i + 1), s, 160)); }
    }
    const missing = C.all().filter(c => c.scope !== 'lores' && c.scope !== 'ui' && !/^test\./.test(c.id) && !seen.has(c.id)).map(c => c.scope + ' ' + c.id);
    assert.deepStrictEqual(bad, [], 'the chapters');
    assert.deepStrictEqual(missing, [], 'every command explained in one chapter (put a new one in its page\'s chapter, ui/manual)');
  };
  T['help: the HELP page draws every chapter, the icons and the tutorials, the lints holding'] = async () => {
    await ready();
    H.page('notes'); C.exec('help.open', { cmd: '' }); H.frames(2);
    assert.strictEqual(U.page, 'help'); assert.strictEqual(U.help.ch, 'notes', 'opened at the page it was opened from');
    for (const ch of A.help.CHAPTERS.concat(A.help.EXTRA)) {
      C.exec('help.chapter', { ch }); H.frames(1); lints('HELP ' + ch);
      // scrolled to the end, too
      const sc = K.scrolls['hp.text']; sc.v = 1e6; H.frames(1); lints('HELP ' + ch + ' at its end'); sc.v = 0;
    }
    // THE BLOCKS: every node kind of the three microcodes, a page each, its sockets and settings
    const fams = A.help.blocks(), count = o => Object.keys(o.NODES).length;
    assert.deepStrictEqual(fams.map(f => f.nodes.length), [count(window.S88Micro), count(window.S88Note), count(window.S88Pix)], 'every node kind');
    const lp = fams[0].nodes.find(b => b.type === 'LOWPASS'); assert(lp && /HZ \(C\)/.test(lp.ins) && /Q 0.1 TO 40 \(0.707\)/.test(lp.params), 'its sockets and settings: ' + JSON.stringify(lp));
    C.exec('help.chapter', { ch: 'blocks' }); H.frames(1); assert(H.texts.some(x => x.s === 'THE BLOCKS'), 'THE BLOCKS drawn');
    // a sound block heard: its own small patch round the test sound, made on the screen; NATIVE none
    const c0 = L.calls.length; C.exec('help.hear', { type: 'LOWPASS' });
    assert.deepStrictEqual(L.calls.slice(c0).filter(x => x[0] === 'playBuffer'), [['playBuffer', 2, 64000, 32000]], 'two seconds of it');
    assert.strictEqual(C.exec('help.hear', { type: 'NATIVE' }), false, 'NATIVE: nothing to hear');
    const s = window.S88Micro.demoSound('DELAY', 32000), dry = window.S88Micro.demoSound('IN', 32000); assert(s && dry && s.L.some((v, i) => Math.abs(v - dry.L[i]) > 0.01), 'the DELAY heard as itself, not the dry sound');
    C.exec('help.back'); H.frames(1);
    assert.strictEqual(U.page, 'notes', 'BACK returns to the page');
  };
  T['help: F1 over a control opens the manual at it, lit'] = async () => {
    await ready();
    H.page('mix'); H.frames(1);
    const b = H.hit('t.play'); assert.ok(b, 'PLAY on the top bar');
    H.move(...H.center(b)); H.frames(1);
    H.key('F1'); H.frames(2);
    assert.strictEqual(U.page, 'help'); assert.strictEqual(U.help.ch, 'machine'); assert.strictEqual(U.help.cmd, 'transport.play');
    const lit = K.hits.find(h => /^hp\.text\.\d+$/.test(h.id) && K.scrolls['hp.text']);
    assert.ok(lit, 'the chapter drawn');
    lints('HELP at PLAY');
    C.exec('help.back'); H.frames(1); assert.strictEqual(U.page, 'mix');
    // and a page's own control: its chapter
    C.exec('help.open', { cmd: 'mix.smart' }); H.frames(1);
    assert.strictEqual(U.help.ch, 'mix');
    C.exec('help.back'); H.frames(1);
  };
  T['help: the icon glossary is every icon there is, each what it is a picture of'] = async () => {
    await ready();
    const named = new Set(A.help.icons.flatMap(f => f.icons.map(i => i.name)));
    const all = Object.keys(window.S88G.ICONS).filter(n => !named.has(n));
    assert.deepStrictEqual(all, [], 'icons with no entry (each drawing\'s is:, tools/icons/src; node tools/make_icons.mjs)');
  };
  T['help: each tutorial, played step by step, makes its song'] = async () => {
    await ready();
    assert.ok(A.help.tuts.length >= 3, 'three first songs');
    for (const t of A.help.tuts) {
      C.exec('song.init', {}, { confirmed: true }); H.frames(1);
      C.exec('tutorial.start', { key: t.key }); H.frames(1);
      for (let i = 0; i < t.steps.length; ++i) {
        const s = t.steps[i]; assert.strictEqual(U.help.step, i, t.key + ': on step ' + (i + 1));
        if (s.page) H.page(s.page);
        const id = s.cmd || s.cmds[0], c = C.get(id); assert.ok(c, t.key + ' step ' + (i + 1) + ': no command ' + id);
        let args = Object.assign({}, s.try || {}, s.args || {});
        if (!s.try && !s.args && c.gen) { const g = c.gen(C.ctx(), () => 0.5); if (g) args = g; }
        assert.ok(C.when(id, args), t.key + ' step ' + (i + 1) + ' (' + s.text + '): ' + id + ' cannot run now');
        const r = C.exec(id, args, { confirmed: true }); if (r && typeof r.then === 'function') await r; H.frames(1);
        lints(t.key + ' step ' + (i + 1));
      }
      assert.strictEqual(A.help.step(), null, t.key + ': every step done');
      C.exec('tutorial.stop'); H.frames(1);
    }
  };
  return T;
};
