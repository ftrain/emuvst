# A small SoundFont 2 reader for the STELLATE 88 library tools: presets, instruments, zones with their
# generators merged the way the SF2 spec says (instrument global zone as defaults, preset generators added),
# and the 16-bit sample pool. Pure Python + numpy. Usage as a module; `python3 -I tools/sf2.py FILE.sf2`
# lists the presets.
import math, os, struct, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from audio import resample, xfade_loop, fade_out, trim_tail  # (the rendering below)

# generator numbers we use
G_START, G_END, G_SLOOP, G_ELOOP, G_START_C = 0, 1, 2, 3, 4
G_END_C, G_PAN, G_KEYRANGE, G_VELRANGE, G_SLOOP_C = 12, 17, 43, 44, 45
G_ATTEN, G_ELOOP_C, G_COARSE, G_FINE, G_SAMPLE, G_MODES, G_SCALE, G_ROOT = 48, 50, 51, 52, 53, 54, 56, 58
G_INSTRUMENT = 41
G_RELEASE = 38
ADDITIVE_ONLY = {G_KEYRANGE, G_VELRANGE}  # ranges intersect instead of adding


def _chunks(b, o, e):
    while o + 8 <= e:
        cid = b[o:o + 4]
        sz = struct.unpack('<I', b[o + 4:o + 8])[0]
        yield cid, o + 8, sz
        o += 8 + sz + (sz & 1)


class Sample:
    __slots__ = ('name', 'start', 'end', 'sloop', 'eloop', 'rate', 'pitch', 'corr', 'link', 'type')


class Region:
    """One instrument zone as heard through one preset zone: the merged generators and the sample."""
    def __init__(self, gens, sample):
        self.g = gens
        self.sample = sample

    def get(self, k, d=0):
        return self.g.get(k, d)

    @property
    def keys(self):
        r = self.g.get(G_KEYRANGE, (0, 127))
        return r

    @property
    def vels(self):
        return self.g.get(G_VELRANGE, (0, 127))

    def root(self):
        r = self.g.get(G_ROOT, -1)
        return r if r >= 0 else self.sample.pitch

    def cents_at(self, key):
        """Pitch shift in cents (from the sample's native rate) this region plays key `key` at."""
        st = self.g.get(G_SCALE, 100)
        return (key - self.root()) * st + self.g.get(G_COARSE, 0) * 100 + self.g.get(G_FINE, 0) + self.sample.corr

    def addrs(self):
        s = self.sample
        st = s.start + self.get(G_START) + 32768 * self.get(G_START_C)
        en = s.end + self.get(G_END) + 32768 * self.get(G_END_C)
        ls = s.sloop + self.get(G_SLOOP) + 32768 * self.get(G_SLOOP_C)
        le = s.eloop + self.get(G_ELOOP) + 32768 * self.get(G_ELOOP_C)
        return st, en, ls, le

    def looped(self):
        return self.get(G_MODES, 0) in (1, 3)


class SF2:
    def __init__(self, path):
        b = open(path, 'rb').read()
        assert b[:4] == b'RIFF' and b[8:12] == b'sfbk', 'not a SoundFont'
        self.info = {}
        pd = {}
        smpl = None
        for cid, o, sz in _chunks(b, 12, len(b)):
            if cid != b'LIST':
                continue
            kind = b[o:o + 4]
            for c2, o2, s2 in _chunks(b, o + 4, o + sz):
                if kind == b'INFO':
                    self.info[c2.decode('latin1')] = b[o2:o2 + s2].split(b'\0')[0].decode('latin1', 'replace')
                elif kind == b'sdta' and c2 == b'smpl':
                    smpl = np.frombuffer(b, dtype='<i2', count=s2 // 2, offset=o2)
                elif kind == b'pdta':
                    pd[c2.decode('latin1')] = b[o2:o2 + s2]
        self.data = smpl
        self._parse(pd)

    def _parse(self, pd):
        def recs(name, size, fmt):
            raw = pd[name]
            return [struct.unpack(fmt, raw[i:i + size]) for i in range(0, len(raw), size)]
        phdr = recs('phdr', 38, '<20sHHHIII')
        pbag = recs('pbag', 4, '<HH')
        pgen = recs('pgen', 4, '<HH')
        inst = recs('inst', 22, '<20sH')
        ibag = recs('ibag', 4, '<HH')
        igen = recs('igen', 4, '<HH')
        shdr = recs('shdr', 46, '<20sIIIIIBbHH')
        self.samples = []
        for r in shdr[:-1]:
            s = Sample()
            s.name = r[0].split(b'\0')[0].decode('latin1')
            s.start, s.end, s.sloop, s.eloop, s.rate, s.pitch, s.corr, s.link, s.type = r[1:]
            self.samples.append(s)

        def gens(glist, a, b_):
            g = {}
            for op, amt in glist[a:b_]:
                if op in (G_KEYRANGE, G_VELRANGE):
                    g[op] = (amt & 0xFF, amt >> 8)
                elif op in (G_SAMPLE, G_INSTRUMENT, G_MODES):
                    g[op] = amt
                else:
                    g[op] = amt - 65536 if amt >= 32768 else amt
            return g

        def zones(hdr, bags, glist, link_gen):
            out = []
            for i in range(len(hdr) - 1):
                b0 = hdr[i][-1]
                b1 = hdr[i + 1][-1]
                zs = [gens(glist, bags[j][0], bags[j + 1][0]) for j in range(b0, b1)]
                glob = {}
                if zs and link_gen not in zs[0]:
                    glob = zs.pop(0)
                out.append((glob, [z for z in zs if link_gen in z]))
            return out

        inst_h = [(r[0], r[1]) for r in inst]
        self.instruments = zones(inst_h, ibag, igen, G_SAMPLE)
        self.inst_names = [r[0].split(b'\0')[0].decode('latin1') for r in inst[:-1]]
        ph = [(r[0], r[1], r[2], r[3]) for r in phdr]
        pz = zones([(r[0], r[3]) for r in ph], pbag, pgen, G_INSTRUMENT)
        self.presets = {}
        for i in range(len(ph) - 1):
            name = ph[i][0].split(b'\0')[0].decode('latin1')
            self.presets[(ph[i][2], ph[i][1])] = (name, pz[i])

    def regions(self, bank, prog):
        """Every region of a preset: instrument zones merged with their preset zones."""
        name, (pglob, pzones) = self.presets[(bank, prog)]
        out = []
        for pzr in pzones:
            pg = dict(pglob)
            pg.update(pzr)
            iglob, izones = self.instruments[pg[G_INSTRUMENT]]
            for iz in izones:
                g = dict(iglob)
                g.update(iz)
                # ranges intersect
                ok = True
                for rk in (G_KEYRANGE, G_VELRANGE):
                    a = g.get(rk, (0, 127))
                    p = pg.get(rk, (0, 127))
                    lo, hi = max(a[0], p[0]), min(a[1], p[1])
                    if lo > hi:
                        ok = False
                    g[rk] = (lo, hi)
                if not ok:
                    continue
                for k, v in pg.items():  # preset generators add to the instrument's
                    if k in (G_KEYRANGE, G_VELRANGE, G_INSTRUMENT, G_SAMPLE, G_MODES, G_ROOT, G_SCALE):
                        continue
                    g[k] = g.get(k, 0) + v
                out.append(Region(g, self.samples[g[G_SAMPLE]]))
        return out

    def find(self, bank, prog, key, vel=100):
        return [r for r in self.regions(bank, prog)
                if r.keys[0] <= key <= r.keys[1] and r.vels[0] <= vel <= r.vels[1]]

    def sample_data(self, s, a, b_):
        return self.data[a:b_].astype(np.float32) / 32768.0



# ------------------------------------------------------------------ rendering (the library's and THE GM CARD's)
# A region played at a key, resampled to the machine's rate with its tuning folded in, its loop kept or made
# (tools/make_library.py, tools/make_gm_card.py).
def hz(note):
    return 440.0 * 2 ** ((note - 69) / 12)


def make_loop(y, rate, root, secs_loop):
    """A crossfaded loop over the end of y, a whole number of periods of `root` long."""
    per = rate / hz(root)
    L = max(per, secs_loop * rate)
    L = int(round(round(L / per) * per)) if L > per else int(round(per))
    L = max(2, min(L, len(y) // 2))
    return xfade_loop(y, L)


def render(x, ls, le, looped, sr, cents, rate, secs, mode, root):
    """x at sr (native); the region played `cents` from native. -> (float y at `rate`, loop or None)."""
    step0 = sr / rate * 2 ** (cents / 1200)
    maxn = int(secs * rate)
    good_loop = looped and le - ls >= 8 and 0 <= ls < le <= len(x)
    if good_loop:
        L_in = le - ls
        if mode == 'sus':
            L_out = int(round(L_in / step0))
            if L_out >= 2:
                step = L_in / L_out
                out_ls = int(math.ceil(ls / step)) + 1
                if out_ls + L_out <= maxn * 1.3:
                    n = out_ls + L_out
                    reps = int((n * step - ls) / L_in) + 3
                    xe = np.concatenate([x[:le]] + [x[ls:le]] * reps)
                    return resample(xe, step, n), (out_ls, n)
        reps = int(max(0, (maxn * step0 - ls)) / L_in) + 3
        xe = np.concatenate([x[:le]] + [x[ls:le]] * reps)
    else:
        xe = x
    n = int(min(maxn, (len(xe) - 2) / step0))
    y = resample(xe, step0, n)
    if mode == 'shot':
        y = trim_tail(y)
        return fade_out(y, max(64, len(y) // 8)), None
    if mode == 'raw':
        return y, None
    if mode == 'tail':
        return make_loop(y, rate, root, min(0.12, len(y) / rate / 4))
    return make_loop(y, rate, root, min(0.35, len(y) / rate / 3))


def pick_regions(regs):
    """The regions to sound for one key: a linked stereo pair with matching loops summed, else the loudest one."""
    regs = sorted(regs, key=lambda r: r.get(G_ATTEN, 0))
    a = regs[0]
    for b in regs[1:]:
        if b.sample is not a.sample and b.keys == a.keys:
            sa, sb = a.addrs(), b.addrs()
            if sa[1] - sa[0] == sb[1] - sb[0] and sa[3] - sa[2] == sb[3] - sb[2] and sa[2] - sa[0] == sb[2] - sb[0] \
                    and a.root() == b.root() and a.sample.type in (2, 4) and b.sample.type in (2, 4):
                return [a, b]
    return [a]


def region_render(sf, reg_list, key, rate, secs, mode):
    out, lp = None, None
    for r in reg_list:
        st, en, ls, le = r.addrs()
        x = sf.data[st:en].astype(np.float64) / 32768
        g = 10 ** (-r.get(G_ATTEN, 0) / 200)
        y, l = render(x * g, ls - st, le - st, r.looped(), r.sample.rate, r.cents_at(key), rate, secs, mode, key)
        if out is None:
            out, lp = y, l
        else:
            n = min(len(out), len(y))
            out = out[:n] + y[:n]
            if lp and lp[1] > n:
                lp = None
    return out, lp


def zones_for(sf, bank, prog, nz, vel):
    """Pick nz zone roots spread over the preset's range at velocity vel -> [(key, regions)]."""
    regs = [r for r in sf.regions(bank, prog) if r.vels[0] <= vel <= r.vels[1]]
    if not regs:
        regs = sf.regions(bank, prog)
    cands = {}
    for r in regs:
        eff = r.root() - (r.cents_at(r.root())) / 100.0
        k = int(round(min(max(eff, r.keys[0]), r.keys[1])))
        cands.setdefault(k, r)
    keys = sorted(cands)
    if nz == 1:
        # sound effects: the key the sample was made for
        r = max(regs, key=lambda r: r.sample.end - r.sample.start)
        k = int(round(r.root() - r.cents_at(r.root()) / 100))
        k = min(max(k, r.keys[0]), r.keys[1])
        return [(k, pick_regions([q for q in regs if q.keys[0] <= k <= q.keys[1]]))]
    lo, hi = keys[0], keys[-1]
    sparse = len(keys) < nz
    if sparse:  # few recordings: spread over the playable range anyway, the zones transposed copies
        lo = max(min(r.keys[0] for r in regs), 28)  # (band-limited here, so high notes don't alias)
        hi = min(max(r.keys[1] for r in regs), 96)
    chosen = []
    for i in range(nz):
        t = lo + (hi - lo) * (i + 0.5) / nz if nz > 1 else (lo + hi) / 2
        k = min(keys, key=lambda c: abs(c - t))
        if sparse and abs(k - t) > 3:
            k = int(round(t))
        if k not in chosen:
            chosen.append(k)
    chosen.sort()
    out = []
    for k in chosen:
        at = [q for q in regs if q.keys[0] <= k <= q.keys[1]]
        out.append((k, pick_regions(at)))
    return out


if __name__ == '__main__':
    f = SF2(sys.argv[1])
    for (bank, prog), (name, _) in sorted(f.presets.items()):
        print(bank, prog, name)
