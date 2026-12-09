// STELLATE 88 system software: the browser's own services, put in as the host's (os/host/host.js) wherever there is
// a page: the file picker and the download. A native app puts in its own (a document picker, a share sheet); the
// headless host has neither.
(function () {
'use strict';
if (typeof document === 'undefined' || !document.createElement) return;
window.S88Host.use({
  // a file the person picks: an <input type=file>, clicked; its bytes when they choose one
  pickFile: (/** @type {string[]} */ exts) => new Promise(resolve => {
    try {
      const inp = document.createElement('input'); inp.type = 'file'; inp.accept = (exts || []).map(e => '.' + e).join(',');
      inp.style.display = 'none'; document.body.appendChild(inp);
      inp.addEventListener('change', async () => { const f = inp.files && inp.files[0]; inp.remove(); if (!f) return resolve(null); resolve({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) }); });
      inp.click();
    } catch (e) { resolve(null); }
  }),
  // a download the page starts: an <a download> on a blob (not a data: address, which some browsers refuse past a size)
  download: (/** @type {string} */ name, /** @type {Uint8Array} */ bytes, /** @type {string} */ mime) => {
    try {
      const url = URL.createObjectURL(new Blob([bytes], { type: mime || 'application/octet-stream' }));
      const a = document.createElement('a'); a.href = url; a.download = name; a.style.display = 'none';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); return true;
    } catch (e) { return false; }
  },
});
})();
