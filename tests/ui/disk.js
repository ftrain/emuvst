// FACES DISK 1 (docs/STELLATE88.md 43.32): eight pixel faces for WORDS beside TYPE CARTRIDGE 1's, drawn by the chip
// (the real one, its WebAssembly in node); the disk in or out of its drive on SETUP of both screens; out, its faces
// are SANS and the song says so, whatever the cartridge does.
'use strict';
const fs = require('fs'), path = require('path');
module.exports = (H, assert) => {
  const { M, V } = H, C = window.S88C;
  const T = {};
  const UI = path.join(__dirname, '..', '..', 'ui');
  T['disk: FACES DISK 1: eight pixel faces more for WORDS; out of the drive they are SANS and the song says so; on SETUP of both screens'] = async () => {
    const vid = V.vid, K = window.S88K, say0 = K.say, said = [];
    vid.useFactory(require(path.join(UI, 'vse88.js'))); vid.wasmBinary = fs.readFileSync(path.join(UI, 'vse88.wasm'));
    H.page('vid'); await vid.load(); await H.tick(3); assert(vid.ready(), 'the chip');
    K.say = m => { said.push(m); return say0(m); };
    const hash = () => { vid.step(5); const px = vid.rgba(); let h = 2166136261; for (let i = 0; i < px.length; i += 7) h = Math.imul(h ^ px[i], 16777619) >>> 0; return h; };
    const pic = font => { C.exec('vid.font', { ch: 0, value: vid.FONTS.indexOf(font) }); H.frames(1); return hash(); };
    try {
      const faces = vid.FONTS.slice(vid.DISK.first);
      assert.deepStrictEqual(faces, ['BLOCK', 'DOTS', 'OUTLINE', 'STRIPES', 'SLANT', 'SHADOW', 'BUBBLE', 'TALL'], 'the disk\'s eight, after the cartridge\'s');
      assert(faces.every(f => vid.isDiskFace(f) && !vid.isCartFace(f)) && vid.isCartFace('NEWS') && !vid.isDiskFace('NEWS') && !vid.isDiskFace('SANS'), 'a face is the ROM\'s, the cartridge\'s or the disk\'s');
      C.exec('vid.gen', { ch: 0, value: vid.GENS.indexOf('WORDS') }); C.exec('vid.text', { ch: 0, value: 'SIDE B' });
      C.exec('vid.look', { ch: 0, value: vid.LOOKS.indexOf('SOLID') }); C.exec('vid.speed', { ch: 0, value: 0 }); if (!vid.get(M.song, 0, 'solo')) C.exec('vid.solo', { ch: 0 });
      const sans = pic('SANS'), seen = new Set([sans]);
      for (const f of faces) { const h = pic(f); assert(!seen.has(h), f + ' draws its own letters'); seen.add(h); }
      assert(vid.diskIn(), 'in, at first');
      const block = pic('BLOCK');
      // the cartridge out: the disk's faces are still the disk's
      C.exec('vid.cart'); H.frames(1); assert(!vid.cartIn() && hash() === block && !vid.cartMissing(M.song).length, 'the cartridge out: BLOCK still, and nothing wanted of it');
      C.exec('vid.cart'); H.frames(1);
      // the disk out
      C.exec('vid.disk'); H.frames(1);
      assert(!vid.diskIn() && vid.diskMissing(M.song).join() === 'BLOCK', 'out: the song wants BLOCK');
      assert(hash() === sans, 'out of the drive, BLOCK is drawn as SANS');
      assert(said.some(m => /FACES DISK 1 \(BLOCK\)\. It is out/.test(m)), 'the song says so: ' + said.join(' | '));
      assert.strictEqual(vid.chan(M.song, 0).font, 'BLOCK', 'and keeps its face');
      C.exec('vid.view', { value: 1 }); H.page('vid'); assert(H.hit('vid.disk') && H.hit('vid.cart'), 'the disk beside the cartridge on SETUP');
      assert(H.texts.some(x => /DISK OUT\. THIS SONG WANTS IT: BLOCK/.test(x.s)), 'SETUP says the song wants it');
      H.click(...H.center(H.hit('vid.disk'))); H.frames(1); assert(vid.diskIn() && hash() === block, 'put back in by its button: BLOCK again');
      assert(H.texts.some(x => /^DISK: BLOCK DOTS/.test(x.s)), 'its faces named');
      assert(window.S88V.lo.parity().missing.indexOf('vid.disk') < 0, 'LO-RES has a way in to it');
    } finally { K.say = say0; if (!vid.diskIn()) vid.setDisk(true); if (!vid.cartIn()) vid.setCart(true); H.frames(1); H.page('notes'); }
  };
  T['disk: BLOCKS and PAINT\'s TEXT offer the faces that are in: the disk\'s eight while it is in the drive, whatever the cartridge does'] = async () => {
    const vid = V.vid, TX = window.S88App.paint.text, faces = () => C.describe('vid.boxFont', { n: 0 }).opts.map(o => typeof o === 'string' ? o : o.label);
    const d0 = vid.diskIn(), c0 = vid.cartIn(), disk = vid.FONTS.slice(vid.DISK.first), cart = vid.FONTS.slice(vid.CART.first, vid.DISK.first), rom = vid.FONTS.slice(0, vid.CART.first);
    try {
      vid.setDisk(true); vid.setCart(true);
      assert.deepStrictEqual(faces(), vid.FONTS, 'both in: all twenty'); assert.deepStrictEqual(TX.faces(), vid.FONTS);
      vid.setDisk(false); assert.deepStrictEqual(faces(), rom.concat(cart), 'the disk out: its eight gone'); assert.deepStrictEqual(TX.faces(), rom.concat(cart));
      vid.setCart(false); vid.setDisk(true); assert.deepStrictEqual(faces(), rom.concat(disk), 'the cartridge out, the disk in'); assert.deepStrictEqual(TX.faces(), rom.concat(disk));
      assert.strictEqual(TX.font(rom.length), vid.DISK.first, 'the disk\'s first face set in its own font of the chip');
    } finally { vid.setDisk(d0); vid.setCart(c0); }
  };
  return T;
};
