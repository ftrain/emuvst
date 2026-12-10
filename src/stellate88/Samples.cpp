#include "Samples.h"
#include "Json.h"
#include "Model.h"
#include <algorithm>
#include <cmath>
#include <complex>
#include <map>
#include "Maths.h"

namespace s88 {

bool Bank::loadLibrary(const std::string& json, const uint8_t* wav, size_t size) {
    samples.clear();
    bool ok = false;
    const Json meta = Json::parse(json, &ok);
    const uint8_t* data = nullptr;
    size_t bytes = 0;
    int bits = 0, ch = 0, rate = 0;
    if (ok && meta.isArray() && wavData(wav, size, data, bytes, bits, ch, rate) && ch == 1) {
        const size_t width = size_t(bits / 8), total = bytes / width;
        romSampleBytes = total * 2; // (the ROM holds the data once, however many entries read it: 16 bits a frame)
        for (const auto& m : meta.items()) {
            const size_t off = size_t(std::max(0, m["offset"].integer(0))), len = size_t(std::max(0, m["len"].integer(0)));
            if (off + len > total || len == 0) continue;
            Sample s;
            s.name = m["name"].str("");
            s.group = m["group"].str(s.name);
            s.cat = m["cat"].str("USER");
            s.vel = m["vel"].integer(1);
            s.rr = m["rr"].integer(1);
            s.rate = m["rate"].integer(32000);
            s.root = m["root"].integer(60);
            s.tune = float(m["tune"].num(0)) + float(m["root"].num(60) - s.root) * 100; // cents: a "tune" field, or a fractional root
            const Json& lp = m["loop"]; // a start, or [start, end] (relative to the sample)
            s.loop = lp.isArray() ? lp[0].integer(-1) : lp.isNull() ? -1 : lp.integer(-1);
            s.loopEnd = lp.isArray() ? std::clamp(lp[1].integer(int(len)), 0, int(len)) : -1;
            if (s.loop >= (s.loopEnd > 0 ? s.loopEnd : int(len)) - 1) { s.loop = -1; s.loopEnd = -1; }
            s.lo = std::clamp(m["lo"].integer(0), 0, 127);
            s.hi = std::clamp(m["hi"].integer(127), s.lo, 127);
            s.card = m["card"].str("");
            if (!s.card.empty()) romSampleBytes -= std::min(romSampleBytes, len * 2); // (a card's own data, kept apart)
            s.zone = m["zone"].isString() ? m["zone"].str() : m["zone"].isNumber() ? std::to_string(m["zone"].integer(0)) : std::string();
            auto d = std::make_shared<std::vector<float>>(len);
            if (width == 2) {
                const uint8_t* p = data + off * 2;
                for (size_t i = 0; i < len; ++i) (*d)[i] = float(int16_t(uint16_t(p[2 * i] | p[2 * i + 1] << 8))) / 32768.f;
            } else {
                for (size_t i = 0; i < len; ++i) (*d)[i] = float(int(data[off + i]) - 128) / 128.f;
            }
            s.data = std::move(d);
            samples.push_back(std::move(s));
        }
    }
    if (samples.empty()) { // as engine.js: a synthetic blip so sample operators still sound
        const int r = 32000;
        auto d = std::make_shared<std::vector<float>>(size_t(r * 0.3));
        for (size_t i = 0; i < d->size(); ++i) (*d)[i] = float(s88m::sin(2 * 3.141592653589793 * 261.6 * double(i) / r) * s88m::exp(-double(i) / r * 8));
        Sample s;
        s.name = s.group = "BLIP";
        s.cat = "USER";
        s.user = true;
        s.data = std::move(d);
        samples.push_back(std::move(s));
    }
    index();
    return !samples.empty() && !samples[0].user;
}

bool Bank::loadTables(const std::string& json, const uint8_t* wav, size_t size) {
    tables = loadTableRom(json, wav, size);
    return tables != builtinTableRom();
}

void Bank::index() {
    // each sample's loudest 400 ms, K-weighted as BS.1770 weighs it (its two stages at the sample's rate, libebur128's
    // analog prototypes), its loop played on to fill the window: SMART MIX's figure for a zone (SmartMix.cpp)
    for (auto& sm : samples) {
        if (sm.loudDb > -199 || !sm.data || sm.data->empty()) continue;
        const std::vector<float>& d = *sm.data;
        const double sr = std::max(8000, sm.rate);
        double f0 = 1681.974450955533, Q = 0.7071752369554196, K = s88m::tan(PI * f0 / sr), Vh = s88m::pow(10.0, 3.999843853973347 / 20), Vb = s88m::pow(Vh, 0.4996667741545416);
        double a0 = 1 + K / Q + K * K;
        const double s0 = (Vh + Vb * K / Q + K * K) / a0, s1 = 2 * (K * K - Vh) / a0, s2 = (Vh - Vb * K / Q + K * K) / a0, sa1 = 2 * (K * K - 1) / a0, sa2 = (1 - K / Q + K * K) / a0;
        f0 = 38.13547087602444; Q = 0.5003270373238773; K = s88m::tan(PI * f0 / sr); a0 = 1 + K / Q + K * K;
        const double ha1 = 2 * (K * K - 1) / a0, ha2 = (1 - K / Q + K * K) / a0;
        double x1 = 0, x2 = 0, y1 = 0, y2 = 0, u1 = 0, u2 = 0, z1 = 0, z2 = 0;
        const size_t w = std::max<size_t>(1, size_t(sr * 0.4));
        const bool loops = sm.loop >= 0 && sm.loop < int(d.size()) - 8;
        const size_t lend = sm.loopEnd > sm.loop + 8 ? std::min(d.size(), size_t(sm.loopEnd)) : d.size();
        const size_t total = std::max(d.size(), loops ? w + size_t(std::min<size_t>(d.size(), w)) : d.size());
        std::vector<double> e(total);
        double acc = 0, best = 0;
        size_t bestAt = 0;
        for (size_t i = 0; i < total; ++i) {
            const size_t j = i < lend ? i : size_t(sm.loop) + (i - lend) % (lend - size_t(sm.loop));
            const double x = j < d.size() ? d[j] : 0.0;
            const double y = s0 * x + s1 * x1 + s2 * x2 - sa1 * y1 - sa2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y;
            const double z = y - 2 * u1 + u2 - ha1 * z1 - ha2 * z2; u2 = u1; u1 = y; z2 = z1; z1 = z;
            e[i] = z * z;
            acc += e[i];
            if (i >= w) acc -= e[i - w];
            if ((i + 1 >= w || i + 1 == total) && acc > best) { best = acc; bestAt = i + 1 >= w ? i + 1 - w : 0; }
            if (!loops && i + 1 >= d.size()) break;
        }
        sm.loudDb = float(10 * s88m::log10(std::max(best / double(w), 1e-12)));
        { // how it dies away: each 50 ms frame's mean square against the loudest 400 ms's (to 8 s, or its end)
            const size_t fw = std::max<size_t>(1, size_t(sr * Sample::DECAY_DT)), have = loops ? total : std::min(total, d.size());
            const double ref = std::max(best / double(w), 1e-12);
            sm.decay.clear();
            for (size_t f = 0; f * fw < have && sm.decay.size() < 160; ++f) {
                if (loops && (f + 1) * fw > have) break; // (a looped one's last frame holds: a whole one, never a part)
                double q = 0; size_t n = 0;
                for (size_t i = f * fw; i < std::min(have, (f + 1) * fw); ++i) { q += e[i]; ++n; }
                sm.decay.push_back(float(q / double(fw) / ref)); // (a last part-frame counted over a whole one: its silence in it)
                (void)n;
            }
        }
        { // its RMS frequency: sqrt(E[x'^2] / E[x^2]) / 2 pi (a sine's own frequency; a noise's spread)
            double e0 = 0, e1 = 0;
            for (size_t i = 1; i < d.size(); ++i) { const double dx = double(d[i]) - d[i - 1]; e0 += double(d[i]) * d[i]; e1 += dx * dx; }
            const double r = e0 > 0 ? std::min(1.99, std::sqrt(e1 / e0)) : 0; // (|2 sin(w/2)|: the difference's gain at w)
            sm.rmsHz = float(2 * s88m::asin(r / 2) * sr / (2 * PI));
        }
        { // its spectrum in third octaves (Samples.h spec3): 8192 points from where its loudest 400 ms begin, Hann
            const size_t N = 8192;
            std::vector<std::complex<double>> a(N);
            for (size_t i = 0; i < N; ++i) {
                const size_t k = bestAt + i, j = k < lend ? k : loops ? size_t(sm.loop) + (k - lend) % (lend - size_t(sm.loop)) : d.size();
                a[i] = (j < d.size() ? double(d[j]) : 0.0) * (0.5 - 0.5 * s88m::cos(2 * PI * double(i) / double(N)));
            }
            for (size_t i = 1, j = 0; i < N; ++i) { size_t bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) std::swap(a[i], a[j]); }
            for (size_t len = 2; len <= N; len <<= 1) {
                const std::complex<double> wl(s88m::cos(-2 * PI / double(len)), s88m::sin(-2 * PI / double(len)));
                for (size_t i = 0; i < N; i += len) { std::complex<double> wv(1); for (size_t j = 0; j < len / 2; ++j) { const auto u = a[i + j], v = a[i + j + len / 2] * wv; a[i + j] = u + v; a[i + j + len / 2] = u - v; wv *= wl; } }
            }
            std::vector<double> p(Sample::SPEC3, 0.0);
            double tot = 0;
            for (size_t k = 1; k < N / 2; ++k) {
                const double hz = double(k) * sr / double(N);
                const int b = int(std::floor(s88m::log2(hz / Sample::SPEC3_LO) * 3));
                if (b < 0 || b >= Sample::SPEC3) continue;
                p[size_t(b)] += std::norm(a[k]); tot += std::norm(a[k]);
            }
            if (tot > 0) { sm.spec3.resize(Sample::SPEC3); for (int b = 0; b < Sample::SPEC3; ++b) sm.spec3[size_t(b)] = float(p[size_t(b)] / tot); }
        }
    }
    groups.clear();
    std::map<std::pair<std::string, bool>, int> ids;
    for (size_t i = 0; i < samples.size(); ++i) {
        auto key = std::make_pair(samples[i].group, samples[i].user);
        auto it = ids.find(key);
        if (it == ids.end()) { it = ids.emplace(key, int(groups.size())).first; groups.emplace_back(); }
        samples[i].groupIndex = it->second;
        groups[size_t(it->second)].size++;
    }
    std::vector<std::vector<std::string>> zoneKeys(groups.size());
    for (size_t i = 0; i < samples.size(); ++i) {
        const Sample& s = samples[i];
        SampleGroup& g = groups[size_t(s.groupIndex)];
        auto& keys = zoneKeys[size_t(s.groupIndex)];
        const std::string zk = !s.zone.empty() ? s.zone : std::to_string(s.lo) + ":" + std::to_string(s.hi);
        size_t z = 0;
        while (z < keys.size() && keys[z] != zk) ++z;
        if (z == keys.size()) {
            keys.push_back(zk);
            SampleZone nz;
            nz.lo = s.lo;
            nz.hi = s.hi;
            g.zones.push_back(nz);
        }
        SampleZone& Z = g.zones[z];
        Z.lo = std::min(Z.lo, s.lo);
        Z.hi = std::max(Z.hi, s.hi);
        const int v = s.vel;
        auto at = std::lower_bound(Z.layers.begin(), Z.layers.end(), v);
        if (at == Z.layers.end() || *at != v) {
            const auto k = at - Z.layers.begin();
            Z.layers.insert(at, v);
            Z.cands.insert(Z.cands.begin() + k, std::vector<int>());
        }
        const auto k = size_t(std::lower_bound(Z.layers.begin(), Z.layers.end(), v) - Z.layers.begin());
        Z.cands[k].push_back(int(i));
    }
    for (auto& g : groups) std::sort(g.zones.begin(), g.zones.end(), [](const SampleZone& a, const SampleZone& b) { return a.lo < b.lo; });
}

const SampleZone& SampleGroup::zoneFor(int note) const {
    size_t best = 0;
    int bd = 1 << 30;
    for (size_t z = 0; z < zones.size(); ++z) {
        const SampleZone& Z = zones[z];
        const int d = note < Z.lo ? Z.lo - note : note > Z.hi ? note - Z.hi : 0;
        if (d < bd) { bd = d; best = z; }
        if (d == 0) break;
    }
    return zones[best];
}

int Bank::pick(int smp, int note, int vel, int rrMode, int& rr, uint32_t rnd) const {
    if (smp < 0 || size_t(smp) >= samples.size()) return smp;
    const int gi = samples[size_t(smp)].groupIndex;
    if (gi < 0 || size_t(gi) >= groups.size()) return smp;
    const SampleGroup& g = groups[size_t(gi)];
    if (g.zones.empty()) return smp;
    const bool zoned = g.zones.size() > 1;
    if (!zoned && (rrMode == 0 || g.size <= 1)) return smp;
    const SampleZone& Z = zoned ? g.zoneFor(note) : g.zones[0];
    const int nl = int(Z.layers.size());
    if (nl == 0) return smp;
    const auto& cands = Z.cands[size_t(std::min(nl - 1, int(float(vel) / 128 * float(nl))))];
    if (cands.empty()) return smp;
    if (rrMode == 0) return cands[0];
    if (rrMode == 2) return cands[size_t(rnd % cands.size())];
    rr = (rr + 1) % int(cands.size());
    return cands[size_t(rr)];
}

int Bank::find(const std::string& name) const {
    for (size_t i = 0; i < samples.size(); ++i) if (samples[i].name == name) return int(i);
    return 0;
}

int Bank::findGroup(const std::string& g) const {
    for (size_t i = 0; i < samples.size(); ++i) if (samples[i].group == g && !samples[i].user) return int(i);
    for (size_t i = 0; i < samples.size(); ++i) if (samples[i].name == g || samples[i].group == g) return int(i);
    return -1;
}

void resolveSamples(Song& s, const Bank& b) {
    auto fix = [&](Op& o) {
        if (o.type != OP_SAMPLE || o.sampleName.empty()) return;
        const int i = b.findGroup(o.sampleName);
        o.sample = i >= 0 ? i : 0;
    };
    for (auto& tr : s.tracks)
        for (int g = 0; g <= int(tr.progs.size()); ++g) {
            for (auto& o : tr.sound(g).ops) fix(o);
            for (auto& p : tr.kitOf(g)) for (auto& o : p.ops) fix(o);
            for (const auto& L : tr.layersOf(g)) { Op& o = tr.sound(g).ops[size_t(L.op)]; o.type = L.type; fix(o); o.type = OP_OFF; } // (a lifted SAMPLE: OFF in the track's patch)
        }
    for (auto& tr : s.tracks) refreshLayers(tr);
}

int Bank::numUser() const {
    int n = 0;
    for (const auto& s : samples) n += s.user ? 1 : 0;
    return n;
}

const std::vector<int>& Bank::chop(int si, int how, double gridFrames) {
    static const std::vector<int> none;
    if (si < 0 || size_t(si) >= samples.size() || !samples[size_t(si)].data) return none;
    Sample& s = samples[size_t(si)];
    const auto& d = *s.data;
    std::vector<int> out { 0 };
    if (gridFrames > 1) { // BY GRID: a slice every so many frames (a note length at the song's tempo)
        for (double p = gridFrames; p < double(d.size()) - gridFrames * 0.25 && out.size() < size_t(maxSlices); p += gridFrames) out.push_back(int(std::lround(p)));
    } else if (how == 0) { // BY TRANSIENTS: 5 ms windows; an onset where the level jumps 6 dB over the quietest of the 30 ms
        // before it, above -36 dB of the sample's loudest window, at least 60 ms after the last; the slice starts at the
        // window before the jump (so its attack is whole)
        const size_t win = std::max<size_t>(1, size_t(s.rate * 0.005));
        const size_t nw = d.size() / win;
        std::vector<double> e(nw);
        double peak = 0;
        for (size_t w = 0; w < nw; ++w) {
            double a = 0;
            for (size_t j = 0; j < win; ++j) a += double(d[w * win + j]) * d[w * win + j];
            e[w] = std::sqrt(a / double(win));
            peak = std::max(peak, e[w]);
        }
        const double floor = peak * 0.0158; // -36 dB
        const size_t gap = size_t(0.06 * s.rate / double(win)) + 1, back = 6, lead = size_t(0.02 * s.rate / double(win)) + 1;
        size_t last = 0;
        for (size_t w = 1; w < nw && out.size() < size_t(maxSlices); ++w) {
            double lo = e[w - 1];
            for (size_t b = 2; b <= back && b <= w; ++b) lo = std::min(lo, e[w - b]);
            const bool apart = out.size() == 1 ? w >= lead : w - last >= gap; // (not the sample's own start)
            if (apart && e[w] > floor && e[w] > std::max(lo, peak * 1e-3) * 2.0) { out.push_back(int((w - 1) * win)); last = w; }
        }
    } else { // EQUAL: how many even parts
        const int n = std::clamp(how, 2, maxSlices);
        for (int k = 1; k < n; ++k) out.push_back(int(double(d.size()) * k / n));
    }
    s.slices = std::move(out);
    return s.slices;
}

std::string Bank::labelFor(const std::string& base, int n) {
    std::string s = base + " " + std::to_string(n);
    return s.substr(0, 14);
}

int Bank::addSample(const float* src, size_t n, double rate, const std::string& name, size_t maxLen) {
    // engine.js picks the nearest earlier sample; this interpolates, which aliases less
    const double step = rate / 32000.0;
    size_t len = step > 0 ? size_t(double(n) / step) : 0;
    if (maxLen > 0) len = std::min(len, maxLen);
    auto out = std::make_shared<std::vector<float>>(len);
    float pk = 0;
    for (size_t i = 0; i < len; ++i) {
        const double p = double(i) * step;
        const size_t ix = size_t(p);
        const float fr = float(p - double(ix));
        const float a = src[std::min(ix, n - 1)], b = src[std::min(ix + 1, n - 1)];
        (*out)[i] = a + (b - a) * fr;
        pk = std::max(pk, std::fabs((*out)[i]));
    }
    for (auto& v : *out) v = std::round(v / (pk > 0 ? pk : 1) * 0.95f * 32767) / 32767; // 16-bit, as the chip stores it
    Sample s;
    s.name = name;
    s.group = "U" + std::to_string(samples.size());
    s.cat = "USER";
    s.user = true;
    s.data = std::move(out);
    samples.push_back(std::move(s));
    index();
    return int(samples.size()) - 1;
}

} // namespace s88
