#include "SmartMeter.h"
#include "Engine.h"
#include <chrono>
#include <cmath>
#include "Maths.h"

namespace s88 {
namespace smart {

namespace {
constexpr double SR = 24000; // (half the work: loudness lives below 12 kHz)
constexpr int BLOCK = 256;
constexpr double LANE_HOLD = 0.5; // (s: a CUTOFF lane's note, heard against the lane-less one)
// (s: a pad's hit, heard to here: an open hat's or a cymbal's long tail is choked or masked by the next hits; on
// the demo songs 250 ms fits best, its whole length worst, by 1.2 dB summed over nine drum tracks)
constexpr double HIT_SPAN = 0.25;
constexpr double MAX_HOLD = 4.5; // (s: a note held longer goes on at the power it has then; a 4 s swell still heard whole)
Meter* current = nullptr;
uint64_t fnv(uint64_t h, const std::string& s) { for (unsigned char ch : s) h = (h ^ ch) * 1099511628211ull; return (h ^ 0xFF) * 1099511628211ull; }
uint64_t mix(uint64_t h, uint64_t x) { return (h ^ x) * 1099511628211ull; }

// BS.1770's K-weighting at 48 kHz (its two stages, libebur128's analog prototypes; as Bank::index has them)
struct KWeight {
    double s0, s1, s2, sa1, sa2, ha1, ha2;
    double x1 = 0, x2 = 0, y1 = 0, y2 = 0, u1 = 0, u2 = 0, z1 = 0, z2 = 0;
    KWeight() {
        const double PI_ = 3.14159265358979323846;
        double f0 = 1681.974450955533, Q = 0.7071752369554196, K = s88m::tan(PI_ * f0 / SR), Vh = s88m::pow(10.0, 3.999843853973347 / 20), Vb = s88m::pow(Vh, 0.4996667741545416);
        double a0 = 1 + K / Q + K * K;
        s0 = (Vh + Vb * K / Q + K * K) / a0; s1 = 2 * (K * K - Vh) / a0; s2 = (Vh - Vb * K / Q + K * K) / a0; sa1 = 2 * (K * K - 1) / a0; sa2 = (1 - K / Q + K * K) / a0;
        f0 = 38.13547087602444; Q = 0.5003270373238773; K = s88m::tan(PI_ * f0 / SR); a0 = 1 + K / Q + K * K;
        ha1 = 2 * (K * K - 1) / a0; ha2 = (1 - K / Q + K * K) / a0;
    }
    double operator()(double x) {
        const double y = s0 * x + s1 * x1 + s2 * x2 - sa1 * y1 - sa2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y;
        const double z = y - 2 * u1 + u2 - ha1 * z1 - ha2 * z2; u2 = u1; u1 = y; z2 = z1; z1 = z;
        return z;
    }
};
// a note's spectrum (Welch: 2048-point Hann frames, half overlapping, their powers averaged) into the nine octave bands
// (the first takes what is under it, the last what is over); x and kx: the signal and the same K-weighted, each channel
void bandsOf(const std::vector<float>* x, int nch, double* out) {
    constexpr int N = 2048;
    static const std::vector<double> win = [] { std::vector<double> w(N); for (int i = 0; i < N; ++i) w[size_t(i)] = 0.5 - 0.5 * s88m::cos(2 * 3.14159265358979323846 * i / N); return w; }();
    std::vector<double> re(N), im(N);
    for (int b = 0; b < NB; ++b) out[b] = 0;
    for (int ch = 0; ch < nch; ++ch) {
        const std::vector<float>& v = x[ch];
        const size_t n = v.size();
        for (size_t f0 = 0; f0 + (n < N ? n : N) <= n; f0 += N / 2) {
            for (int i = 0; i < N; ++i) { const size_t j = f0 + size_t(i); re[size_t(i)] = j < n ? v[j] * win[size_t(i)] : 0.0; im[size_t(i)] = 0; }
            // (an in-place radix-2 FFT)
            for (int i = 1, j = 0; i < N; ++i) { int bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { std::swap(re[size_t(i)], re[size_t(j)]); std::swap(im[size_t(i)], im[size_t(j)]); } }
            for (int len = 2; len <= N; len <<= 1) {
                const double a = -2 * 3.14159265358979323846 / len, wr = s88m::cos(a), wi = s88m::sin(a);
                for (int i = 0; i < N; i += len) {
                    double cr = 1, ci = 0;
                    for (int k = 0; k < len / 2; ++k) {
                        const size_t p = size_t(i + k), q = size_t(i + k + len / 2);
                        const double tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr;
                        re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti;
                        const double nc = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nc;
                    }
                }
            }
            for (int k = 1; k < N / 2; ++k) out[bandOf(double(k) * SR / N)] += re[size_t(k)] * re[size_t(k)] + im[size_t(k)] * im[size_t(k)];
            if (n < N) break;
        }
    }
}
} // namespace

void useMeter(Meter* m) { current = m; }
Meter* meter() { return current; }

Meter::Meter(const Bank& b) : bank(b) {}
Meter::~Meter() = default;

int Meter::lenBucket(double held) { return std::clamp(int(std::lround(s88m::log(std::max(held, 0.04) / 0.04) / s88m::log(1.25))), 0, 40); }
double Meter::lenOf(int bucket) { return 0.04 * s88m::pow(1.25, bucket); }

void Meter::bind(const Json& doc) {
    keys.assign(size_t(numTracks) * 9, 0);
    const Json& tracks = doc["tracks"];
    // what else decides how a sound sounds: the machine (its converter), the song's tuning
    const uint64_t songH = fnv(fnv(1469598103934665603ull, doc["machine"].dump()), doc["tuning"].dump());
    for (size_t t = 0; t < tracks.size() && t < size_t(numTracks); ++t) {
        const Json& tr = tracks[t];
        uint64_t h = fnv(fnv(songH, tr["patch"].dump()), tr["kit"].dump());
        h = fnv(h, tr["decay"].dump()); h = fnv(h, tr["dac"].dump()); h = fnv(h, tr["tuning"].dump()); h = fnv(h, tr["mode"].dump());
        for (int src = -1; src < 8; ++src) keys[t * 9 + size_t(src + 1)] = mix(h, uint64_t(src + 2));
    }
}

double Meter::at(const Curve& c, double held) {
    const double bs = double(BLOCK) / SR;
    const size_t n = c.cum.size();
    if (n == 0) return 0;
    const double x = held / bs;
    double e, p;
    if (x >= double(n)) { // (past where it was held to: on at the power it settled at, falling as it fell; or as it ended)
        const double dt = (x - double(n)) * bs, p0 = c.sustain > 0 ? c.sustain : c.pow[n - 1], r = c.sustain > 0 ? c.rate : 0.0;
        p = p0 * s88m::exp(r * dt);
        e = c.cum[n - 1] + (std::fabs(r) > 1e-9 ? p0 * (s88m::exp(r * dt) - 1) / r : p0 * dt);
    } else {
        const size_t k = size_t(x);
        const double f = x - double(k), e0 = k > 0 ? c.cum[k - 1] : 0.0;
        e = e0 + (c.cum[k] - e0) * f;
        p = c.pow[k];
    }
    return e + p * c.tail;
}

double Meter::noteEnergy(const Song& s, int t, int src, int note, int vel, double held, int lane) {
    const int nb = noteBucket(note), vb = velBucket(vel), cb = laneBucket(lane);
    const size_t ki = size_t(t) * 9 + size_t(src + 1);
    const uint64_t base = ki < keys.size() ? keys[ki] : 0;
    // (rendered once, whatever length asks first: held until it settles, dies away or reaches MAX_HOLD, so any length reads
    // the same curve and SMART MIX gives the same answer twice)
    auto curve = [&](int lb) -> const Curve& {
        const uint64_t k = mix(mix(mix(base, uint64_t(nb)), uint64_t(vb)), uint64_t(lb + 1));
        auto it = cache.find(k);
        if (it == cache.end() || base == 0) it = cache.insert_or_assign(k, render(s, t, src, nb, vb, MAX_HOLD, lb, true)).first; // (not bound: measured, not remembered)
        return it->second;
    };
    const Curve& c = curve(-1);
    if (cb < 0) return at(c, held);
    // a CUTOFF lane's value: the filter moves the level, not the shape in time, so its note is heard for its first
    // LANE_HOLD alone, against the lane-less note over the same time, and the lane-less curve scaled by that
    const uint64_t k = mix(mix(mix(mix(base, uint64_t(nb)), uint64_t(vb)), uint64_t(cb + 1)), 0x1A4E);
    auto it = lanes.find(k);
    if (it == lanes.end() || base == 0) {
        const Curve lc = render(s, t, src, nb, vb, LANE_HOLD, cb, false);
        const size_t n = std::min(lc.cum.size(), c.cum.size());
        const double r = n > 0 && c.cum[n - 1] > 0 ? lc.cum[n - 1] / c.cum[n - 1] : 1.0;
        it = lanes.insert_or_assign(k, r).first;
    }
    return at(c, held) * it->second;
}

bool Meter::noteShape(const Song& s, int t, int src, int note, int lane, Shape& out) {
    const int nb = noteBucket(note), vb = velBucket(100), cb = laneBucket(lane);
    const size_t ki = size_t(t) * 9 + size_t(src + 1);
    const uint64_t base = ki < keys.size() ? keys[ki] : 0;
    const Curve* c = nullptr;
    Curve tmp;
    if (cb < 0) {
        const uint64_t k = mix(mix(mix(base, uint64_t(nb)), uint64_t(vb)), 0);
        auto it = cache.find(k);
        if (it == cache.end() || base == 0) it = cache.insert_or_assign(k, render(s, t, src, nb, vb, MAX_HOLD, -1, true)).first;
        c = &it->second;
    } else {
        const uint64_t k = mix(mix(mix(mix(base, uint64_t(nb)), uint64_t(vb)), uint64_t(cb + 1)), 0x5A4E);
        auto it = laneShapes.find(k);
        if (it == laneShapes.end() || base == 0) {
            tmp = render(s, t, src, nb, vb, LANE_HOLD, cb, false);
            Curve keep; for (int b = 0; b < NB; ++b) { keep.su[b] = tmp.su[b]; keep.sk[b] = tmp.sk[b]; }
            it = laneShapes.insert_or_assign(k, keep).first;
        }
        c = &it->second;
    }
    // (moved from the bucket's note to this one: each band's power slid by the fraction of an octave between them)
    const double sh = double(note - nb) / 12;
    Shape r;
    for (int b = 0; b < NB; ++b) {
        const double to = double(b) + sh;
        const int lo = int(std::floor(to));
        const double f = to - lo;
        const int b0 = std::clamp(lo, 0, NB - 1), b1 = std::clamp(lo + 1, 0, NB - 1);
        r.u[b0] += c->su[b] * (1 - f); r.u[b1] += c->su[b] * f;
        r.k[b0] += c->sk[b] * (1 - f); r.k[b1] += c->sk[b] * f;
    }
    const double tot = r.sumK();
    if (!(tot > 0)) return false;
    for (int b = 0; b < NB; ++b) { r.u[b] /= tot; r.k[b] /= tot; }
    out = r;
    return true;
}

double Meter::padEnergy(const Song& s, int t, int pad, int vel) {
    const int vb = velBucket(vel);
    const size_t ki = size_t(t) * 9;
    const uint64_t base = ki < keys.size() ? keys[ki] : 0;
    const uint64_t k = mix(mix(mix(base, uint64_t(pad & 7)), uint64_t(vb)), 0xD2);
    auto it = cache.find(k);
    if (it == cache.end() || base == 0) it = cache.insert_or_assign(k, render(s, t, -1, pad & 7, vb, HIT_SPAN, -1, false)).first;
    const Curve& c = it->second;
    return c.cum.empty() ? 0.0 : c.cum.back();
}

Meter::Curve Meter::render(const Song& s, int t, int src, int note, int vel, double secs, int lane, bool whole) {
    const auto t0 = std::chrono::steady_clock::now();
    // a fresh engine each time (3 ms): what a voice leaves in a track's runtime (its envelopes' DECAY, a glide's last
    // note, an LFO's phase) would make one note's measure hang on the one before it, and the cache keeps the first
    auto eng = std::make_unique<Engine>();
    eng->prepare(SR, BLOCK);
    // the song's machine, one track: this one's sound at a flat strip at unity, no inserts, no sends, nothing playing
    auto snap = std::make_unique<Snapshot>();
    Song& m = snap->song;
    m = s; // (the machine: its converter, its tuning, the pool)
    m.tracks[0] = s.tracks[size_t(t)];
    m.nTracks = 1;
    m.scenes.clear(); m.sections.clear();
    Track& tr = m.tracks[0];
    if (src >= 0 && src < int(tr.layers.size())) { tr.patch = tr.layers[size_t(src)].patch; }
    tr.layers.clear();
    tr.progs.clear();
    tr.patterns.clear();
    if (tr.mode == MODE_DRUMS) { // (a pad: its own strip flat, nothing muted; the kit's bus is the track's strip, below)
        for (Patch& P : tr.kit) P.strip = PadStrip();
        tr.padMute = 0; tr.padSolo = 0;
    } else if (tr.mode != MODE_POLY && tr.mode != MODE_MONO) tr.mode = MODE_POLY; // (an ARP's or a chord's note: one note)
    tr.level = 100; tr.pan = 0; tr.width = 100; tr.mute = 0; tr.solo = 0; tr.out = 0; tr.phase = 0;
    tr.sends[0] = tr.sends[1] = tr.sends[2] = 0; tr.sendPre = 0;
    tr.nInserts = 0;
    tr.eq = EqSettings(); tr.baseEq = tr.eq;
    snap->bank = bank;
    eng->setSnapshot(std::move(snap));
    std::vector<float> L(BLOCK), R(BLOCK);
    std::vector<std::vector<float>> outs(2 * numTracks, std::vector<float>(BLOCK));
    float* op[2 * numTracks];
    for (int k = 0; k < 2 * numTracks; ++k) op[k] = outs[size_t(k)].data();
    for (int b = 0; b < 2; ++b) eng->process(L.data(), R.data(), op, BLOCK); // (the snapshot taken)
    const double g = s88m::pow(10.0, -0.0691) / SR;
    KWeight kl, kr;
    // (the spectrum's span, 50 to 400 ms: the two sides plain and K-weighted, for noteShape)
    const size_t sp0 = size_t(0.05 * SR), sp1 = size_t(0.4 * SR);
    size_t pos = 0;
    std::vector<float> sx[4];
    auto block = [&]() {
        eng->process(L.data(), R.data(), op, BLOCK);
        double be = 0;
        for (int i = 0; i < BLOCK; ++i) {
            const double a = kl(outs[0][size_t(i)]), b = kr(outs[1][size_t(i)]); be += a * a + b * b;
            if (pos >= sp0 && pos < sp1) { sx[0].push_back(outs[0][size_t(i)]); sx[1].push_back(outs[1][size_t(i)]); sx[2].push_back(float(a)); sx[3].push_back(float(b)); }
            ++pos;
        }
        return be * g;
    };
    // (a CUTOFF lane as the sequencer sets it: from where the patch's cut is, a driver's FILTER table moved with it)
    for (int d = LD_NONE + 1; d < LD_COUNT; ++d) eng->setLane(0, d, d == LD_CUTOFF ? float(lane) : -1.f);
    eng->noteOn(0, note, vel);
    Curve c;
    const int heldBlocks = std::max(1, int(std::lround(secs * SR / BLOCK)));
    const double bs = double(BLOCK) / SR;
    double e = 0, peak = 0, recent = 0;
    std::vector<double> be(static_cast<size_t>(heldBlocks), 0.0);
    // held until it settles: its power over the last three 250 ms windows changing at a steady rate (within 0.3 dB
    // between the two steps, twice running, after the first 600 ms): held level, or fading as a pluck or a sample does,
    // so a longer note goes on the same way; a swell or a sweep is still changing its rate, and is held on. Or until it
    // has died away (40 dB under its loudest), or MAX_HOLD.
    const int q = std::max(1, int(0.25 * SR / BLOCK));
    int held = heldBlocks, steady = 0;
    for (int b = 0; b < heldBlocks; ++b) {
        be[size_t(b)] = block(); e += be[size_t(b)]; peak = std::max(peak, be[size_t(b)]); c.cum.push_back(e);
        if (whole && b + 1 >= 3 * q && double(b + 1) * bs >= 0.6 && (b + 1) % q == 0) {
            const size_t i = size_t(b);
            const double a2 = c.cum[i] - c.cum[i - size_t(q)], a1 = c.cum[i - size_t(q)] - c.cum[i - size_t(2 * q)], a0 = c.cum[i - size_t(2 * q)] - (i >= size_t(3 * q) ? c.cum[i - size_t(3 * q)] : 0.0);
            if (a2 < peak * 1e-4 * double(q)) { held = b + 1; break; } // (died away)
            const bool ok = a0 > 0 && a1 > 0 && a2 > 0;
            const double d1 = ok ? 10 * s88m::log10(a2 / a1) : 0, d0 = ok ? 10 * s88m::log10(a1 / a0) : 99;
            steady = ok && std::fabs(d1 - d0) < 0.3 ? steady + 1 : 0;
            if (steady >= 2) { held = b + 1; c.sustain = a2 / (double(q) * bs); c.rate = std::min(0.0, s88m::log(a2 / a1) / (double(q) * bs)); break; }
        }
    }
    be.resize(size_t(held));
    const int heldDone = held;
    if (!sx[0].empty()) { bandsOf(sx, 2, c.su); bandsOf(sx + 2, 2, c.sk); }
    // the power a note let go at block b has: the last 20 ms's (a block's alone swings with a low note's cycle)
    const int win = std::max(1, int(0.02 * SR / BLOCK));
    for (int b = 0; b < heldDone; ++b) { recent += be[size_t(b)]; if (b >= win) recent -= be[size_t(b - win)]; c.pow.push_back(std::max(0.0, recent) / (double(std::min(b + 1, win)) * bs)); }
    if (!whole) { audioSecs += double(heldDone) * bs; ++rendered; renderMs += std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count(); return c; } // (a lane's: its held part alone)
    eng->noteOff(0, note);
    // the release, until it is 50 dB under the note's loudest block for 50 ms (at most 2 s): its energy over the power
    // it let go at, so a shorter note's release is its own power at the time times this
    int quiet = 0, tailBlocks = 0;
    double rel = 0;
    for (int b = 0; b < int(2 * SR / BLOCK) && quiet < int(0.05 * SR / BLOCK) + 1; ++b, ++tailBlocks) { const double x = block(); rel += x; quiet = x < peak * 1e-5 ? quiet + 1 : 0; }
    c.tail = c.pow.back() > 0 ? rel / c.pow.back() : 0;
    audioSecs += double(heldDone + tailBlocks) * bs;
    ++rendered;
    renderMs += std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
    return c;
}

std::vector<double> Meter::excerpt(const Song& s, double secs, uint64_t key) {
    auto it = excerpts.find(key);
    if (it != excerpts.end()) return it->second;
    const auto t0 = std::chrono::steady_clock::now();
    auto eng = std::make_unique<Engine>();
    eng->prepare(SR, BLOCK);
    auto snap = std::make_unique<Snapshot>();
    snap->song = s;
    snap->bank = bank;
    eng->setSnapshot(std::move(snap));
    std::vector<float> L(BLOCK), R(BLOCK);
    std::vector<std::vector<float>> outs(2 * numTracks, std::vector<float>(BLOCK));
    float* op[2 * numTracks];
    for (int k = 0; k < 2 * numTracks; ++k) op[k] = outs[size_t(k)].data();
    for (int b = 0; b < 2; ++b) eng->process(L.data(), R.data(), op, BLOCK); // (the snapshot taken)
    eng->command({ Command::SetMode, 1 }); // (the song: its sections in order)
    eng->command({ Command::Play });
    const int nt = std::min(s.nTracks, int(numTracks));
    std::vector<KWeight> kw(size_t(2 * nt));
    const size_t hop = size_t(0.1 * SR), n = size_t(secs * SR);
    std::vector<std::vector<double>> e(size_t(nt), std::vector<double>(n / hop + 1, 0.0)); // (K-weighted energy per 100 ms)
    for (size_t i0 = 0; i0 < n; i0 += BLOCK) {
        eng->process(L.data(), R.data(), op, BLOCK);
        for (int t = 0; t < nt; ++t) {
            KWeight &kl = kw[size_t(2 * t)], &kr = kw[size_t(2 * t + 1)];
            const float *a = outs[size_t(2 * t)].data(), *b = outs[size_t(2 * t + 1)].data();
            std::vector<double>& et = e[size_t(t)];
            for (int i = 0; i < BLOCK && i0 + size_t(i) < n; ++i) { const double x = kl(a[i]), y = kr(b[i]); et[(i0 + size_t(i)) / hop] += x * x + y * y; }
        }
    }
    // BS.1770's integrated loudness: 400 ms blocks at 75% overlap, gated at -70 LUFS and then 10 LU under their mean
    std::vector<double> out(size_t(s.nTracks), -100.0);
    const size_t nh = n / hop;
    auto lk = [](double ms) { return ms > 0 ? -0.691 + 10 * s88m::log10(ms) : -200.0; };
    for (int t = 0; t < nt; ++t) {
        const std::vector<double>& et = e[size_t(t)];
        std::vector<double> bl;
        for (size_t k = 3; k < nh; ++k) bl.push_back((et[k] + et[k - 1] + et[k - 2] + et[k - 3]) / double(4 * hop));
        double sum = 0;
        int c = 0;
        for (double ms : bl) if (lk(ms) > -70) { sum += ms; ++c; }
        if (c == 0) continue;
        const double rel = lk(sum / c) - 10;
        sum = 0; c = 0;
        for (double ms : bl) if (lk(ms) > -70 && lk(ms) > rel) { sum += ms; ++c; }
        if (c > 0) out[size_t(t)] = lk(sum / c);
    }
    excerptMs += std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
    excerpts.insert_or_assign(key, out);
    return out;
}

} // namespace smart
} // namespace s88
