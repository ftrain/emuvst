// The tests, by name. Each gets the booted harness H.
'use strict';
module.exports = (H, assert) => {
  const { M, K, V, U, D, L, P } = H;
  const T = {};
  T['boots with the demo song'] = async () => {
    assert(M.song && M.song.tracks.length >= 1, 'a song');
    assert(V.pages.length >= 12, 'twelve pages, got ' + V.pages.length);
  };
  T['every page draws'] = async () => {
    for (const p of V.pages) { H.page(p.key); assert(H.K.hits.length > 20, p.key + ' has controls'); }
    assert.strictEqual(V.errors.length, 0, V.errors.slice(0, 2).join('\n'));
  };
  return T;
};
