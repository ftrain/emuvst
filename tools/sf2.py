# A small SoundFont 2 reader for the STELLATE 88 library tools: presets, instruments, zones with their
# generators merged the way the SF2 spec says (instrument global zone as defaults, preset generators added),
# and the 16-bit sample pool. Pure Python + numpy. Usage as a module; `python3 -I tools/sf2.py FILE.sf2`
# lists the presets.
import struct, sys
import numpy as np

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


if __name__ == '__main__':
    f = SF2(sys.argv[1])
    for (bank, prog), (name, _) in sorted(f.presets.items()):
        print(bank, prog, name)
