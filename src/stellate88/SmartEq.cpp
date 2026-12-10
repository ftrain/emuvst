// SMART MIX's EQ and dynamics: each track's spectrum from its model, and the moves (SmartEq.h). No audio is made.
#include "SmartEq.h"
#include "SmartMix.h"
#include "Eq.h"
#include "Insert.h"
#include "Mix.h"
#include "VoiceDsp.h"
#include "SmartEqFit.h"
#include <algorithm>
#include <cmath>
#include <complex>
#include <numeric>
#include <cstdio>
#include <string>
#include "Maths.h"

namespace s88 {
namespace smart {

const char* const BAND_NAMES[NB] = { "31", "63", "125", "250", "500", "1K", "2K", "4K", "8K" };
int bandOf(double hz) { return std::clamp(int(std::floor(s88m::log2(std::max(1.0, hz) / BAND0))), 0, NB - 1); }
double erbsIn(int b) {
    auto rate = [](double f) { return 21.4 * s88m::log10(1 + 0.00437 * f); };
    return rate(bandLo(b) * 2) - rate(bandLo(b));
}

namespace {
const EqCalib* eqOverride = nullptr;
inline double db10(double p) { return p > 1e-30 ? 10 * s88m::log10(p) : -300; }
inline double fromDb10(double d) { return s88m::pow(10.0, d / 10); }
// BS.1770's K-weighting at 48 kHz as a power gain at f (SmartMix.cpp has the same)
double kw2exact(double f) {
    const double w = 2 * PI * f / 48000;
    auto mag2 = [&](double b0, double b1, double b2, double a1, double a2) {
        const double c1 = s88m::cos(w), s1 = s88m::sin(w), c2 = s88m::cos(2 * w), s2 = s88m::sin(2 * w);
        const double nr = b0 + b1 * c1 + b2 * c2, ni = -(b1 * s1 + b2 * s2), dr = 1 + a1 * c1 + a2 * c2, di = -(a1 * s1 + a2 * s2);
        return (nr * nr + ni * ni) / (dr * dr + di * di);
    };
    return mag2(1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585) *
           mag2(1.0, -2.0, 1.0, -1.99004745483398, 0.99007225036621);
}
// (the same from a table a 48th of an octave apart, 10 Hz .. 24 kHz)
double kw2(double f) {
    static const std::vector<double> T = [] { std::vector<double> v; for (int i = 0; i <= 540; ++i) v.push_back(kw2exact(10 * s88m::pow(2.0, i / 48.0))); return v; }();
    const double x = std::clamp(s88m::log2(std::max(10.0, f) / 10) * 48, 0.0, 539.999);
    const int i = int(x);
    return T[size_t(i)] + (T[size_t(i) + 1] - T[size_t(i)]) * (x - i);
}
// the voice's filter as a power gain at f (Filter.h: the SVF's k = 2 - 1.92 res, the ladder's feedback 4.3 res)
double filterPow(int mode, double fc, double res, double f) {
    if (mode <= 0 || fc <= 0) return 1;
    const double x = f / fc;
    const std::complex<double> s(0, x);
    if (mode == 2 || mode == 6) { // the ladder: four one-poles in a loop
        const std::complex<double> h1 = 1.0 / (1.0 + s), pi4 = h1 * h1 * h1 * h1;
        const double K = 4.3 * std::clamp(res, 0.0, 0.97);
        return std::norm(pi4 / (1.0 + K * pi4));
    }
    const double k = std::max(0.08, 2 - 1.92 * std::clamp(res, 0.0, 1.0));
    const std::complex<double> D = s * s + k * s + 1.0;
    switch (mode) {
    case 1: return std::norm(1.0 / D);
    case 3: return std::norm(k * s / D);
    case 4: return std::norm(s * s / D);
    case 5: return std::norm((s * s + 1.0) / D);
    default: return 1;
    }
}
inline double lp2(double f, double fc) { const double x = f / std::max(1.0, fc); return 1 / (1 + x * x * x * x); }

// partials into bands, through the filter and the K-weighting
struct Acc {
    int mode = 0; double fc = 0, res = 0;
    double u[NB] = {}, k[NB] = {};
    std::vector<std::pair<double, double>> parts; // (f, power after the filter)
    double top = 0;
    void add(double f, double p) {
        if (!(f > 0) || !(p > 0) || f > 20000) return;
        const double g = p * filterPow(mode, fc, res, f), kg = g * kw2(f);
        // (a partial within a quarter tone of a band's edge shares itself with the next: detune, vibrato and the notes'
        // own edges smear it there)
        const double x = s88m::log2(f / BAND0);
        const int b = std::clamp(int(std::floor(x)), 0, NB - 1);
        const double fr = x - std::floor(x), w = 1.0 / 24;
        double lo = 0, hi = 0;
        if (fr < w && b > 0 && x >= 1) lo = 0.5 - fr / (2 * w);
        else if (fr > 1 - w && b < NB - 1 && x >= 0) hi = 0.5 - (1 - fr) / (2 * w);
        u[b] += g * (1 - lo - hi); k[b] += kg * (1 - lo - hi);
        if (lo > 0) { u[b - 1] += g * lo; k[b - 1] += kg * lo; }
        if (hi > 0) { u[b + 1] += g * hi; k[b + 1] += kg * hi; }
        parts.emplace_back(f, g);
        top = std::max(top, g);
    }
    // a continuous spectrum (power density per octave, dens(f)), sampled twelve points an octave from 20 Hz
    template <class F> void cont(F dens) { for (double f = 20; f < 20000; f *= 1.0594630943592953) add(f, dens(f) / 12); }
    double lowest() const { double lo = 0; for (const auto& p : parts) if (p.second >= top * 0.01 && (lo <= 0 || p.first < lo)) lo = p.first; return lo; }
};
inline double lognorm(double f, double centre, double sigmaOct) { const double z = s88m::log2(f / centre) / sigmaOct; return s88m::exp(-0.5 * z * z); }

// a 256-point single cycle's harmonics (power), 1..64
void cycleHarmonics(const float* x, int n, double* out, int H) {
    for (int h = 1; h <= H; ++h) {
        double re = 0, im = 0;
        for (int i = 0; i < n; ++i) { const double a = 2 * PI * h * i / n; re += x[i] * s88m::cos(a); im -= x[i] * s88m::sin(a); }
        out[h - 1] = (re * re + im * im) / (double(n) * n);
    }
}
// a drum model's circuit (Drums.cpp): its parts as (centre Hz, width in octaves, power share; tonal: tuned with it)
struct DrumPart { double hz, oct, w; bool tonal; };
const std::vector<DrumPart>& drumParts(int model) {
    static const std::vector<DrumPart> P[DR_COUNT] = {
        { { 55, 0.25, 1, true }, { 110, 0.3, 0.04, true }, { 2500, 1.2, 0.01, false } },                         // 808 kick
        { { 62, 0.35, 1, true }, { 180, 0.4, 0.12, true }, { 3000, 1.1, 0.04, false } },                         // 909 kick
        { { 180, 0.15, 0.35, true }, { 330, 0.15, 0.15, true }, { 5000, 0.9, 0.5, false } },                     // 808 snare
        { { 200, 0.2, 0.25, true }, { 360, 0.2, 0.12, true }, { 2600, 1.2, 0.63, false } },                      // 909 snare
        { { 135, 0.25, 0.9, true }, { 1200, 1.0, 0.1, false } },                                                 // tom
        { { 345, 0.2, 0.85, true }, { 2500, 1.0, 0.15, false } },                                                // conga
        { { 455, 0.15, 0.4, true }, { 1667, 0.15, 0.4, true }, { 4000, 1.2, 0.2, false } },                      // rim
        { { 1050, 0.6, 1, false } },                                                                             // clap
        { { 8500, 0.45, 0.8, false }, { 3440, 0.3, 0.2, false } },                                               // closed hat
        { { 8500, 0.5, 0.8, false }, { 3440, 0.3, 0.2, false } },                                                // open hat
        { { 3440, 0.35, 0.3, false }, { 7100, 0.35, 0.4, false }, { 11000, 0.6, 0.3, false } },                  // cymbal
        { { 540, 0.1, 0.35, true }, { 800, 0.1, 0.35, true }, { 2000, 0.6, 0.3, true } },                        // cowbell
    };
    return P[std::clamp(model, 0, DR_COUNT - 1)];
}
// a sung vowel's tract (an open AH, Speech.cpp's formants scaled by the voice type): its power gain at f, each formant a
// peak over a level line (the cascade's fall above each one made up, as the higher poles' correction does)
double tract(double f, double scale) {
    static const double F[5] = { 700, 1220, 2600, 3300, 3850 }, Bw[5] = { 90, 100, 130, 200, 250 };
    double g = 1;
    for (int i = 0; i < 5; ++i) {
        const double fi = F[i] * scale, bi = Bw[i] * scale;
        const double re = fi * fi - f * f, im = f * bi;
        g *= (fi * fi) * (fi * fi) / (re * re + im * im) * std::max(1.0, f / fi);
    }
    return g;
}
// the harmonic slope a sample's measured RMS frequency implies (power n^-a): rms(a) = f0 sqrt(sum n^(2-a) / sum n^-a)
double slopeFor(double ratio, int H) {
    auto rms = [&](double a) { double s0 = 0, s2 = 0; for (int n = 1; n <= H; ++n) { const double p = s88m::pow(double(n), -a); s0 += p; s2 += p * n * n; } return std::sqrt(s2 / s0); };
    double lo = 0.2, hi = 10;
    if (rms(lo) <= ratio) return lo;
    for (int i = 0; i < 30; ++i) { const double m = (lo + hi) / 2; if (rms(m) > ratio) lo = m; else hi = m; }
    return (lo + hi) / 2;
}
} // namespace

const EqCalib& eqFitted() {
    static const EqCalib c = eqfit::make();
    return eqOverride ? *eqOverride : c;
}
void useEqCalib(const EqCalib* c) { eqOverride = c; }

void carrierShape(const Patch& P, int k, int note, const Bank& bank, double fc, double w, Shape& out) {
    const EqCalib& c = eqFitted();
    const Op& o = P.ops[size_t(k)];
    Acc a; a.mode = P.filter; a.fc = fc; a.res = std::clamp(double(P.res) / 100 * c.resQ, 0.0, 1.0);
    const double ratio = RATIOS[std::clamp(o.ratio, 0, 19)] / RATIOS[3];
    const double f0 = o.fixed && o.type != OP_DRUM ? double(o.hz) : 440 * s88m::pow(2.0, (note - 69) / 12.0) * (o.type == OP_DRUM ? 1.0 : ratio);
    const double drv = std::clamp(double(P.drive) / 100, 0.0, 1.0) * c.drive; // (the voice's drive: its harmonics up)
    const int H = std::max(1, std::min(400, int(20000 / std::max(10.0, f0))));
    // the harmonics one by one up to the 32nd, then in groups a sixth of an octave wide (each the sum of its own)
    auto series = [&](auto pn) {
        for (int n = 1; n <= H;) {
            if (n <= 32) { const double p = pn(n); if (p > 0) a.add(f0 * n, p * s88m::pow(double(n), drv)); ++n; continue; }
            const int n2 = std::min(H + 1, std::max(n + 1, int(n * 1.1225)));
            const int m = (n + n2 - 1) / 2;
            const double p = (pn(n) + pn(m) + pn(n2 - 1)) / 3 * (n2 - n);
            if (p > 0) a.add(f0 * std::sqrt(double(n) * (n2 - 1)), p * s88m::pow(double(m), drv));
            n = n2;
        }
    };
    switch (o.type) {
    case OP_OSC:
        switch (o.wave) {
        case W_SINE: a.add(f0, 1); break;
        case W_TRIANGLE: series([](int n) { return n % 2 ? s88m::pow(double(n), -4) : 0.0; }); break;
        case W_PULSE: { const double d = std::clamp(double(o.pw) / 100, 0.02, 0.98); series([d](int n) { const double s = s88m::sin(PI * n * d); return s * s / (double(n) * n); }); break; }
        case W_NOISE: { // white through its own one-pole (pos darkens it)
            const double nfc = s88m::exp(-std::clamp(double(o.pos), 0.0, 127.0) / 127 * 5) * 48000 / (2 * PI);
            a.cont([nfc](double f) { return f / (1 + (f / nfc) * (f / nfc)); });
            break;
        }
        case W_METAL: series([](int n) { return 1.0 / n; }); break;
        default: series([](int n) { return 1.0 / (double(n) * n); });
        }
        break;
    case OP_FM: {
        const Algo A = algoOf(P);
        double mod = 0;
        for (int m = 0; m < A.numMods[k]; ++m) { const Op& mo = P.ops[size_t(A.mods[k][m])]; if (mo.type != OP_OFF) mod += mo.level / 100; }
        if (mod <= 0 && o.fb <= 0) a.add(f0, 1);
        else { const double al = 4.5 - 2.5 * std::min(1.0, mod + o.fb / 200); series([al](int n) { return s88m::pow(double(n), -al); }); }
        break;
    }
    case OP_TABLE: {
        const WaveSet* ws = o.tab;
        if (!ws || ws->frames <= 0 || !ws->raw) { series([](int n) { return 1.0 / (double(n) * n); }); break; }
        const int fx = int(std::lround(std::clamp(double(o.pos), 0.0, 127.0) / 127 * (ws->dims[0] - 1)));
        const int fy = int(std::lround(std::clamp(double(o.posY), 0.0, 127.0) / 127 * (ws->dims[1] - 1)));
        const int fz = int(std::lround(std::clamp(double(o.posZ), 0.0, 127.0) / 127 * (ws->dims[2] - 1)));
        const int fr = std::clamp(ws->frameAt(fx, fy, fz), 0, ws->frames - 1);
        double h[64];
        cycleHarmonics(ws->raw->data() + size_t(fr) * 256, 256, h, 64);
        series([&](int n) { return n <= 64 ? h[n - 1] : h[63] * s88m::pow(64.0 / n, 2); });
        break;
    }
    case OP_PD: {
        float x[256];
        const float amt = float(std::clamp(double(o.pos) / 127, 0.0, 1.0));
        for (int i = 0; i < 256; ++i) x[i] = eng::pdWave(o.wave, i / 256.0, amt);
        double h[64];
        cycleHarmonics(x, 256, h, 64);
        series([&](int n) { return n <= 64 ? h[n - 1] : h[63] * s88m::pow(64.0 / n, 2); });
        break;
    }
    case OP_PLUCK: {
        const double al = 2 + o.damp / 50 + (o.wave == PL_NOISE ? -0.4 : o.wave == PL_SOFT ? 0.6 : 0);
        series([al](int n) { return s88m::pow(double(n), -al); });
        break;
    }
    case OP_VOICE: {
        static const double SC[6] = { 0.9, 1.0, 1.12, 1.2, 1.0, 1.0 }; // (the classic six; a character's from its tract)
        const int vt = std::clamp(o.voiceType, 0, VT_COUNT - 1);
        const double sc = o.ownVoice ? 17.5 / double(o.voice.len) : vt < 6 ? SC[vt] : 17.5 / double(voiceTypeLen(vt)); // (a voice of its own: from its tract)
        const bool unv = voiceOf(o).unvoiced;
        // its singers (Speech.cpp: one to four, the harmony's intervals, a singer an octave down a longer tract)
        static const int IV[HM_COUNT][4] = { { 0, 0, 0, 0 }, { 0, -12, 12, -12 }, { 0, 7, -5, 12 }, { 0, 4, 7, -12 }, { 0, -12, 12, 19 } };
        const int ns = std::clamp(o.choir, 1, 4), hm = std::clamp(o.harmony, 0, HM_COUNT - 1);
        if (!unv) for (int i = 0; i < ns; ++i) {
            const int iv = IV[hm][i];
            const double fi = f0 * s88m::pow(2.0, iv / 12.0), si = sc * (iv < 0 ? 0.94 : iv > 7 ? 1.06 : 1);
            const int Hi = std::max(1, std::min(400, int(20000 / std::max(10.0, fi))));
            for (int n = 1; n <= Hi; ++n) a.add(fi * n, s88m::pow(double(n), -2) * tract(fi * n, si) / ns);
        }
        const double br = unv ? 1 : std::clamp(double(o.breath), 0.0, 100.0) / 100 * 0.05;
        if (br > 0) a.cont([&](double f) { return br * 0.02 * tract(f, sc) * f / 1000; });
        break;
    }
    case OP_SAMPLE: {
        int rr = 0;
        const int z = bank.pick(o.sample, note, 100, 0, rr, 0);
        if (z < 0 || z >= int(bank.samples.size())) { series([](int n) { return 1.0 / (double(n) * n); }); break; }
        const Sample& sm = bank.samples[size_t(z)];
        const double tr = s88m::pow(2.0, (note - sm.root) / 12.0), rms = double(sm.rmsHz) * tr;
        if (!sm.spec3.empty()) { // (its own spectrum, measured when the library loaded, moved with the pitch it plays at)
            for (int b = 0; b < Sample::SPEC3; ++b) if (sm.spec3[size_t(b)] > 0) a.add(Sample::SPEC3_LO * s88m::pow(2.0, (b + 0.5) / 3) * tr, double(sm.spec3[size_t(b)]));
        }
        else if (rms > f0 * 1.05) { const double al = slopeFor(rms / f0, std::min(H, 200)); series([al](int n) { return s88m::pow(double(n), -al); }); }
        else a.add(f0, 1);
        break;
    }
    case OP_DRUM: {
        for (const DrumPart& d : drumParts(o.wave)) {
            const double hz = d.tonal ? d.hz * ratio : d.hz;
            double norm = 0;
            for (double f = 20; f < 20000; f *= 1.0594630943592953) norm += lognorm(f, hz, d.oct);
            a.cont([&](double f) { return d.w * lognorm(f, hz, d.oct) * 12 / std::max(1e-9, norm); });
        }
        break;
    }
    default: return;
    }
    // the notes' own edges (their attacks and releases, the envelopes' clicks): a floor 40 dB under the carrier, an equal
    // share an octave
    {
        double tot = 0;
        for (int b = 0; b < NB; ++b) tot += a.u[b];
        for (int b = 0; b < NB; ++b) { const double fl = tot * 1e-4 / NB; a.u[b] += fl; a.k[b] += fl * kw2(bandMid(b)); }
    }
    // the kind's (or the drum model's) correction, fitted against renders
    const float* corr = o.type == OP_DRUM ? c.drum[std::clamp(o.wave, 0, DR_COUNT - 1)] : c.kind[std::clamp(o.type, 0, OP_TYPE_COUNT - 1)];
    double sk = 0;
    for (int b = 0; b < NB; ++b) { const double g = fromDb10(corr[b]); a.u[b] *= g; a.k[b] *= g; sk += a.k[b]; }
    if (sk <= 0) return;
    for (int b = 0; b < NB; ++b) { out.u[b] += a.u[b] / sk * w; out.k[b] += a.k[b] / sk * w; }
    const double lo = a.lowest();
    if (lo > 0 && (out.lowHz <= 0 || lo < out.lowHz)) out.lowHz = lo;
}

void insertShape(const Track& tr, Shape& s) {
    for (int q = 0; q < tr.nInserts; ++q) {
        const InsertSlot& in = tr.inserts[size_t(q)];
        if (!in.on || in.mix <= 0) continue;
        const double mix = std::clamp(double(in.mix), 0.0, 100.0) / 100;
        double g[NB];
        for (int b = 0; b < NB; ++b) g[b] = 1;
        if (in.type == INS_DRIVE || in.type == INS_CRUSHER || in.type == INS_FUZZ) {
            // the clipper's harmonics: some of each band's power an octave and a half up; then the tone's low-pass (a FUZZ:
            // its SUSTAIN the drive, its stages' 4.2 kHz)
            const double drive = std::clamp(double(in.type == INS_DRIVE || in.type == INS_FUZZ ? in.p[0] : in.p[2]), 0.0, 100.0) / 100, h = 0.3 * drive;
            const double fc = in.type == INS_FUZZ ? 4200 : in.type == INS_DRIVE ? 800 + std::clamp(double(in.p[1]), 0.0, 100.0) / 100 * 16000 : 1000 + std::clamp(double(in.p[3]), 0.0, 100.0) / 100 * 17000;
            double u[NB], k[NB];
            for (int b = 0; b < NB; ++b) { u[b] = s.u[b] * (1 - h); k[b] = s.k[b] * (1 - h); }
            for (int b = 0; b < NB; ++b) for (int up : { 1, 2 }) if (b + up < NB) {
                const double share = h * (up == 1 ? 0.45 : 0.55), kw = kw2(bandMid(b + up)) / std::max(1e-9, kw2(bandMid(b)));
                u[b + up] += s.u[b] * share; k[b + up] += s.k[b] * share * kw;
            }
            for (int b = 0; b < NB; ++b) {
                const double t = lp2(bandMid(b), fc), wu = (1 - mix) + mix * std::sqrt(t), wd = wu * wu;
                s.u[b] = s.u[b] * (1 - mix) + u[b] * mix * t; s.k[b] = s.k[b] * (1 - mix) + k[b] * mix * t;
                (void)wd;
            }
            continue;
        }
        if (in.type == INS_FILTER) { // a sweep around its base: the mean of its response
            const double base = 40 * s88m::pow(2.0, std::clamp(double(in.p[0]), 0.0, 100.0) / 100 * 8.6), dep = std::clamp(double(in.p[2]), 0.0, 100.0) / 100 * 4;
            const double kk = 2 - std::clamp(double(in.p[1]), 0.0, 100.0) / 100 * 1.9, res = (2 - kk) / 1.92;
            const int mode = in.mode == 1 ? 3 : in.mode == 2 ? 4 : 1;
            for (int b = 0; b < NB; ++b) {
                double m = 0;
                for (int i = 0; i < 8; ++i) m += filterPow(mode, base * s88m::pow(2.0, dep * s88m::sin(2 * PI * i / 8)), res, bandMid(b)) / 8;
                const double a = (1 - mix) + mix * std::sqrt(m);
                g[b] = a * a;
            }
        }
        for (int b = 0; b < NB; ++b) { s.u[b] *= g[b]; s.k[b] *= g[b]; }
    }
}

double eqBandPower(const EqSettings& e, int b) {
    if (e.flat()) return 1;
    double m = 0;
    for (int i = 0; i < 4; ++i) m += eq::stripPower(e, bandLo(b) * s88m::pow(2.0, (i + 0.5) / 4)) / 4;
    return m;
}
double eqLoudDb(const EqSettings& e, const double* k) {
    if (e.flat()) return 0;
    double a = 0, b2 = 0;
    for (int b = 0; b < NB; ++b) { a += k[b] * eqBandPower(e, b); b2 += k[b]; }
    return b2 > 0 && a > 0 ? db10(a / b2) : 0;
}

// ============================================================================================ the plans
namespace {
// a role's key in the profiles (ui/stellate.js B.MIX_PROFILES: drums bass keys pad lead voice)
const char* roleKey(int role) {
    switch (role) { case ROLE_DRUMS: return "drums"; case ROLE_BASS: return "bass"; case ROLE_PAD: return "pad"; case ROLE_LEAD: return "lead"; case ROLE_VOICE: return "voice"; default: return "keys"; }
}
const char* roleWord(int role) { return ROLE_NAMES[std::clamp(role, 0, ROLE_COUNT - 1)]; }
// a number of the profile's: o[k][role] when o[k] is an object, o[k] when a number, else the default
double pval(const Json& o, const char* k, const char* role, double def) {
    const Json& x = o[k];
    if (x.isNumber()) return x.num();
    if (x.isObject() && role && x[role].isNumber()) return x[role].num();
    return def;
}
std::string fmt(const char* f, double a) { char b[64]; std::snprintf(b, sizeof b, f, a); return b; }
std::string hzText(double hz) { return hz >= 1000 ? fmt(hz >= 9950 ? "%.0fK" : "%.1fK", hz / 1000) : fmt("%.0f HZ", hz); }
std::string dbText(double db) { return fmt(std::fabs(db) < 0.05 ? "0 DB" : "%+.1f DB", db); }
const char* const NOTE_NAMES[12] = { "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B" };
std::string noteName(int n) { return std::string(NOTE_NAMES[((n % 12) + 12) % 12]) + std::to_string(n / 12 - 1); }
// the strip's 0..127 from dB and Hz (Eq.h's scales inverted), to a tenth
inline double r10(double v) { return std::round(std::clamp(v, 0.0, 127.0) * 10) / 10; }
double gainVal(double db) { return r10(64 + (db >= 0 ? db / 15 * 63 : db / 15 * 64)); }
double logVal(double f, double lo, double mid, double hi, double d) { return r10(f <= mid ? d * s88m::log(f / lo) / s88m::log(mid / lo) : d + (127 - d) * s88m::log(f / mid) / s88m::log(hi / mid)); }
double lowVal(double hz) { return logVal(std::clamp(hz, 20.0, 500.0), 20, 100, 500, 64); }
double midVal(double hz) { return logVal(std::clamp(hz, 200.0, 8000.0), 200, 1000, 8000, 55); }
double qVal(double q) { return logVal(std::clamp(q, 0.3, 6.0), 0.3, 1, 6, 51); }
double highVal(double hz) { return logVal(std::clamp(hz, 1500.0, 16000.0), 1500, 8000, 16000, 90); }
double cutVal(double hz) { return std::max(0.1, lowVal(hz)); }

// a band of the strip's EQ SMART MIX would like: a gain (dB) at a frequency, and why
struct Wish { bool on = false; double db = 0, hz = 0, q = 0.7071; std::string why; };
struct Plan { Wish cut, low, mid, high; };

Json setOp(Json path, Json value) { Json op = Json::object(); op.set("op", "set"); op.set("path", std::move(path)); op.set("value", std::move(value)); return op; }
Json pathOf(int t, const char* a, const char* b = nullptr) { Json p = Json::array(); p.push("tracks"); p.push(t); p.push(a); if (b) p.push(b); return p; }
} // namespace

void eqPlan(const PlanIn& in, Song& after, Json& ops, std::vector<Json>& per, Json& notes) {
    const Song& s = in.s;
    const SongEst& e = in.e;
    const int n = s.nTracks;
    const EqCalib& c = eqFitted();
    const Json none = Json::object();
    const Json& P = in.profile.isObject() && in.profile["eq"].isObject() ? in.profile["eq"] : none;
    const double scale = std::clamp(pval(P, "scale", nullptr, 1), 0.0, 1.5), margin = std::clamp(pval(P, "margin", nullptr, 0.71), 0.4, 1.0);
    // each track as SMART MIX will place it: its spectrum at its role's place (K-weighted loudness at the place's dB),
    // the beats it plays in
    struct T { bool on = false; int role = 0; const char* rk = "keys"; double N[NB] = {}; double act = 0; std::vector<char> beats; double lowHz = 0; };
    std::vector<T> tr(static_cast<size_t>(n));
    const double floor70 = fromDb10(-70);
    for (int t = 0; t < n; ++t) {
        const TrackEst& x = e.tracks[size_t(t)];
        T& q = tr[size_t(t)];
        const double sk = x.spec.sumK();
        if (!x.sounds || s.tracks[size_t(t)].mute || sk <= 0) continue;
        q.on = true; q.role = x.role; q.rk = roleKey(x.role); q.act = x.activity; q.lowHz = x.lowHz;
        const double place = fromDb10(t < int(in.offsetDb.size()) ? in.offsetDb[size_t(t)] : 0);
        for (int b = 0; b < NB; ++b) q.N[b] = x.spec.u[b] / sk * place;
        q.beats.resize(x.bins.size());
        for (size_t b = 0; b < x.bins.size(); ++b) q.beats[b] = x.bins[b] > floor70;
    }
    auto co = [&](int i, int j) { // the share of i's beats j plays in too
        const T &a = tr[size_t(i)], &b = tr[size_t(j)];
        size_t ai = 0, both = 0;
        for (size_t k = 0; k < a.beats.size() && k < b.beats.size(); ++k) if (a.beats[k]) { ++ai; both += b.beats[k] != 0; }
        return ai ? double(both) / double(ai) : 0.0;
    };
    auto peakDb = [&](const T& q) { double m = 0; for (double v : q.N) m = std::max(m, v); return db10(m); };
    std::vector<Plan> plan(static_cast<size_t>(n));
    // ---- the low end: one or two owners (the kick and the bass), which wins under 60 Hz
    int kick = -1, bass = -1;
    double kickLow = 0, bassLow = 0;
    for (int t = 0; t < n; ++t) {
        const T& q = tr[size_t(t)];
        if (!q.on) continue;
        const double low = q.N[0] + q.N[1], all = std::accumulate(q.N, q.N + NB, 0.0);
        // (the kick: the kit most of whose sound is under 125 Hz, a kick's track before a kit that also has one)
        if (q.role == ROLE_DRUMS && q.lowHz > 0 && q.lowHz < 120 && low >= all * 0.05 && low / all > kickLow) { kick = t; kickLow = low / all; }
        if (q.role == ROLE_BASS && low + q.N[2] > bassLow) { bass = t; bassLow = low + q.N[2]; }
    }
    int other = -1; // no kick and no bass: the part with the most low end owns it (a drone, an organ's pedal)
    if (kick < 0 && bass < 0) {
        double best = 0;
        // (no kick and no bass: the part that goes lowest owns the low end, a drone, a choir's basses, an organ's pedal)
        for (int t = 0; t < n; ++t) { const T& q = tr[size_t(t)]; if (q.on && q.lowHz > 0 && (other < 0 || q.lowHz < best * 0.97 || (q.lowHz < best * 1.03 && q.N[0] + q.N[1] + q.N[2] > tr[size_t(other)].N[0] + tr[size_t(other)].N[1] + tr[size_t(other)].N[2]))) { best = q.lowHz; other = t; } }
    }
    auto owner = [&](int t) { return t == kick || t == bass || t == other; };
    std::string sub = P["lowOwner"].str("");
    if (kick >= 0 && bass >= 0) {
        const T &K = tr[size_t(kick)], &Bs = tr[size_t(bass)];
        if (sub != "kick" && sub != "bass") sub = K.N[0] >= Bs.N[0] ? "kick" : "bass";
        const int win = sub == "kick" ? kick : bass, lose = sub == "kick" ? bass : kick;
        const T &W = tr[size_t(win)], &L = tr[size_t(lose)];
        const double o = db10(L.N[0]) - db10(W.N[0]);
        if (o > -6 && db10(L.N[0]) > peakDb(L) - 15) {
            Wish& w = plan[size_t(lose)].low;
            w.on = true; w.hz = 60; w.db = -std::clamp(2 + (o + 6) / 3, 2.0, 4.0) * scale;
            w.why = std::string("leaves the bottom under 60 Hz to ") + s.tracks[size_t(win)].name;
        }
    }
    Json own = Json::array();
    for (int t : { kick, bass, other }) if (t >= 0) own.push(s.tracks[size_t(t)].name);
    notes.set("lowEnd", own);
    if (!sub.empty() && kick >= 0 && bass >= 0) notes.set("under60", sub == "kick" ? s.tracks[size_t(kick)].name : s.tracks[size_t(bass)].name);
    // the owners' weight, the genre's (a dub bass deep, post-rock's drums huge): a low shelf where it has the energy
    for (int t : { kick, bass }) {
        if (t < 0 || plan[size_t(t)].low.on) continue;
        const T& q = tr[size_t(t)];
        const double db = pval(P, "low", q.rk, 0) * scale, hz = pval(P, "lowHz", q.rk, 80);
        if (std::fabs(db) < 0.5 || db10(q.N[bandOf(hz)]) < peakDb(q) - 15) continue;
        Wish& w = plan[size_t(t)].low;
        w.on = true; w.hz = hz; w.db = std::clamp(db, -6.0, 6.0); w.why = db > 0 ? "more weight, as the genre has it" : "lighter, as the genre has it";
    }
    // the rest: cut under the lowest note, half an octave down; what is left under 125 Hz shelved for the owners
    double ownLow = 0;
    for (int t = 0; t < n; ++t) if (tr[size_t(t)].on && owner(t)) ownLow = std::max(ownLow, tr[size_t(t)].N[0] + tr[size_t(t)].N[1]);
    std::string ownName = bass >= 0 ? s.tracks[size_t(bass)].name : kick >= 0 ? s.tracks[size_t(kick)].name : other >= 0 ? s.tracks[size_t(other)].name : "";
    for (int t = 0; t < n; ++t) {
        T& q = tr[size_t(t)];
        if (!q.on || owner(t)) continue;
        double cutHz = 0;
        if (q.lowHz > 0 && q.lowHz * margin >= 50) { // (under 50 Hz a cut takes nothing anyone hears: left)
            cutHz = std::min(300.0, q.lowHz * margin);
            Wish& w = plan[size_t(t)].cut;
            w.on = true; w.hz = cutHz;
            const int ln = e.tracks[size_t(t)].lowNote;
            w.why = ln >= 0 && std::fabs(440 * s88m::pow(2.0, (ln - 69) / 12.0) - q.lowHz) < q.lowHz * 0.03 ? "under its lowest note, " + noteName(ln) : "under its lowest part, " + hzText(q.lowHz);
        }
        if (ownLow <= 0) continue;
        double low = 0;
        for (int b = 0; b < 2; ++b) {
            double g = 1;
            if (cutHz > 0) { EqSettings x; x.cut = float(cutVal(cutHz)); g = eqBandPower(x, b); }
            low += q.N[b] * g;
        }
        double cmax = 0;
        for (int o2 : { kick, bass, other }) if (o2 >= 0) cmax = std::max(cmax, co(t, o2));
        const double o = db10(low) - db10(ownLow);
        const double most = pval(P, "clear", q.rk, q.role == ROLE_PAD ? 5 : q.role == ROLE_KEYS || q.role == ROLE_OTHER ? 4 : 3);
        if (o > -14 && cmax > 0.2 && db10(low) > peakDb(q) - 12 && most >= 1.5) {
            Wish& w = plan[size_t(t)].low;
            w.on = true; w.hz = 150; w.db = -std::clamp(1.5 + (o + 14) / 4, 1.5, most) * scale * std::min(1.0, cmax + 0.3);
            w.why = "room under 125 Hz for " + ownName;
        }
    }
    // ---- crowding: a lesser part (keys, pad, another) dipped where the lead or the voice sits, where both play
    auto prio = [](int role) { return role == ROLE_VOICE ? 5 : role == ROLE_LEAD ? 4 : role == ROLE_KEYS ? 2 : role == ROLE_PAD || role == ROLE_OTHER ? 1 : 0; };
    const double maskMax = pval(P, "mask", nullptr, 3);
    for (int j = 0; j < n; ++j) {
        const T& J = tr[size_t(j)];
        if (!J.on || prio(J.role) == 0 || J.role == ROLE_VOICE) continue;
        double best = 0; int bb = -1, by = -1; double bo = 0;
        for (int i = 0; i < n; ++i) {
            const T& I = tr[size_t(i)];
            if (!I.on || i == j || prio(I.role) < 4 || prio(I.role) <= prio(J.role)) continue;
            const double cij = co(i, j);
            if (cij < 0.25) continue;
            double core = 0; // (where it carries: 500 Hz .. 8 kHz; under that is the build-up's, below)
            for (int b = 4; b <= 7; ++b) core = std::max(core, I.N[b]);
            for (int b = 4; b <= 7; ++b) {
                if (db10(I.N[b]) < db10(core) - 6) continue;
                const double o = db10(J.N[b]) - db10(I.N[b]);
                if (o <= -6) continue;
                const double d = std::clamp(1.5 + (o + 6) / 3, 1.5, maskMax) * std::sqrt(cij);
                if (d > best + 1e-9) { best = d; bb = b; by = i; bo = o; }
            }
        }
        if (bb >= 0 && best * scale >= 1) {
            Wish& w = plan[size_t(j)].mid;
            w.on = true; w.hz = bandMid(bb); w.q = 1.4; w.db = -best * scale;
            w.why = std::string("under ") + s.tracks[size_t(by)].name + " at " + hzText(bandMid(bb)) + (bo >= 0 ? ", where it is louder" : ", where both sit");
        }
    }
    // ---- presence (the lead's and the voice's bell) and air (the high shelf) by role and genre
    for (int t = 0; t < n; ++t) {
        const T& q = tr[size_t(t)];
        if (!q.on) continue;
        const double total = std::accumulate(q.N, q.N + NB, 0.0);
        const double top = q.N[7] + q.N[8], body = q.N[5] + q.N[6];
        const int ri = std::clamp(q.role, 0, 7);
        if ((q.role == ROLE_LEAD || q.role == ROLE_VOICE) && !plan[size_t(t)].mid.on) {
            const double want = pval(P, "presence", q.rk, q.role == ROLE_VOICE ? 2 : 1.5) * scale;
            const double pr = db10(q.N[6]) - db10((q.N[4] + q.N[5]) / 2);
            const double db = want * std::clamp(1 - (pr - c.presence[ri]) / 10, 0.0, 1.5);
            if (db >= 1 && db10(q.N[6]) > db10(total) - 25) {
                Wish& w = plan[size_t(t)].mid;
                w.on = true; w.hz = q.role == ROLE_VOICE ? 3000 : 2500; w.q = 1; w.db = std::min(db, 4.0);
                w.why = pr < c.presence[ri] - 2 ? "presence, it sits back" : P["presence"].isObject() ? "presence, as the genre has it" : "presence, as a " + std::string(roleWord(q.role)) + " has";
            }
        }
        const double want = pval(P, "air", q.rk, q.role == ROLE_DRUMS ? 1 : q.role == ROLE_LEAD ? 1.5 : q.role == ROLE_VOICE ? 2 : q.role == ROLE_PAD ? -1.5 : 0) * scale;
        if (std::fabs(want) < 0.5 || db10(top) < db10(total) - 40) continue; // (nothing up there to lift or darken)
        const double br = db10(top) - db10(body), rel = br - c.bright[ri];
        const double db = want > 0 ? want * std::clamp(1 - rel / 12, 0.0, 1.5) : want * std::clamp(1 + rel / 12, 0.0, 1.5);
        if (std::fabs(db) < 1) continue;
        Wish& w = plan[size_t(t)].high;
        w.on = true; w.hz = pval(P, "airHz", q.rk, q.role == ROLE_VOICE || q.role == ROLE_DRUMS ? 10000 : 8000); w.db = std::clamp(db, -6.0, 6.0);
        w.why = db > 0 ? (rel < -3 ? "air, it is dull" : P["air"].isObject() ? "air, as the genre has it" : "air, as " + std::string(q.role == ROLE_DRUMS ? "the hats have" : "a " + std::string(roleWord(q.role)) + " has")) : (rel > 3 ? "darker, it is bright for a " + std::string(roleWord(q.role)) : "darker, back in the mix");
    }
    // ---- the build-up at 125-500 Hz over the whole mix, with the moves above: dipped on the parts that make most of it
    {
        double S[NB] = {};
        std::vector<std::array<double, NB>> part(static_cast<size_t>(n));
        for (int t = 0; t < n; ++t) {
            const T& q = tr[size_t(t)];
            if (!q.on) continue;
            EqSettings x;
            const Plan& pl = plan[size_t(t)];
            if (pl.cut.on) x.cut = float(cutVal(pl.cut.hz));
            if (pl.low.on) { x.low = float(gainVal(pl.low.db)); x.lowF = float(lowVal(pl.low.hz)); }
            if (pl.mid.on) { x.mid = float(gainVal(pl.mid.db)); x.midF = float(midVal(pl.mid.hz)); x.midQ = float(qVal(pl.mid.q)); }
            if (pl.high.on) { x.high = float(gainVal(pl.high.db)); x.highF = float(highVal(pl.high.hz)); }
            for (int b = 0; b < NB; ++b) { part[size_t(t)][size_t(b)] = q.N[b] * q.act * eqBandPower(x, b); S[b] += part[size_t(t)][size_t(b)]; }
        }
        double mean = 0;
        for (int b = 2; b <= 8; ++b) mean += db10(S[b]) / 7;
        const double ex3 = db10(S[3]) - mean - c.mixRef[3], ex2 = db10(S[2]) - mean - c.mixRef[2];
        const int mb = ex3 >= ex2 ? 3 : 2;
        const double excess = std::max(ex3, ex2), mudMax = pval(P, "mud", nullptr, 3);
        Json mud = Json::object();
        mud.set("excess", std::round(excess * 10) / 10);
        mud.set("band", BAND_NAMES[mb]);
        if (excess > 1.5 && S[mb] > 0) {
            std::vector<std::pair<double, int>> who;
            for (int t = 0; t < n; ++t) if (tr[size_t(t)].on && !owner(t) && !plan[size_t(t)].mid.on && tr[size_t(t)].role != ROLE_VOICE && tr[size_t(t)].role != ROLE_DRUMS)
                who.emplace_back(part[size_t(t)][size_t(mb)] / S[mb], t);
            std::sort(who.begin(), who.end(), [](const auto& a, const auto& b) { return a.first > b.first || (a.first == b.first && a.second < b.second); });
            Json dipped = Json::array();
            for (size_t i = 0; i < who.size() && i < 2; ++i) {
                if (who[i].first < 0.15) break;
                Wish& w = plan[size_t(who[i].second)].mid;
                w.on = true; w.hz = mb == 3 ? 350 : 220; w.q = 1; w.db = -std::clamp(excess * std::min(1.0, who[i].first * 2), 1.5, mudMax) * scale;
                w.why = "the mix is thick at " + std::string(mb == 3 ? "250-500" : "125-250") + " Hz, " + fmt("%.0f%% of it here", who[i].first * 100);
                if (std::fabs(w.db) < 1) w.on = false;
                else dipped.push(s.tracks[size_t(who[i].second)].name);
            }
            mud.set("dipped", dipped);
        }
        notes.set("mud", mud);
    }
    // ---- against what is there: a band already doing as much (or more, the same way) is left; one doing the opposite
    // is kept (it was set on purpose); else the wish
    for (int t = 0; t < n; ++t) {
        const Plan& pl = plan[size_t(t)];
        if (!pl.cut.on && !pl.low.on && !pl.mid.on && !pl.high.on) continue;
        const EqSettings& cur = s.tracks[size_t(t)].eq;
        const bool hadEq = in.doc["tracks"][size_t(t)]["eq"].isObject();
        EqSettings nx = cur;
        if (!cur.on) { // (the strip's EQ switched off: left as it is)
            Json k = Json::object(); k.set("what", "EQ"); k.set("kept", true); k.set("why", "the EQ is off on this strip");
            Json arr = per[size_t(t)]["eq"].isArray() ? per[size_t(t)]["eq"] : Json::array(); arr.push(k); per[size_t(t)].set("eq", arr);
            continue;
        }
        Json list = Json::array();
        auto note = [&](const char* what, const std::string& from, const std::string& to, const std::string& why, bool kept) {
            Json r = Json::object(); r.set("what", what); r.set("from", from); r.set("to", to); r.set("why", why); if (kept) r.set("kept", true); list.push(r);
        };
        if (pl.cut.on) {
            const double curHz = eq::cutHz(cur.cut);
            if (curHz > 0 && curHz >= pl.cut.hz / 1.19) {}
            else { nx.cut = float(cutVal(pl.cut.hz)); note("LOW CUT", curHz > 0 ? hzText(curHz) : "OFF", hzText(eq::cutHz(nx.cut)), pl.cut.why, false); }
        }
        auto band = [&](const char* what, const Wish& w, float& gain, float& freq, float* q, double (*toF)(double), double (*fromF)(double), double octTol) {
            if (!w.on) return;
            const double g = eq::gainDb(gain), f = fromF(freq);
            const bool flatNow = std::fabs(g) < 0.3;
            if (!flatNow) {
                const bool same = (g > 0) == (w.db > 0), near = std::fabs(s88m::log2(f / w.hz)) <= octTol;
                if (same && near && std::fabs(g) >= std::fabs(w.db) - 0.75) return; // already
                if (!same || !near) { note(what, dbText(g) + " AT " + hzText(f), dbText(g) + " AT " + hzText(f), "kept as set, SMART MIX would " + std::string(w.db < 0 ? "dip " : "lift ") + hzText(w.hz), true); return; }
            }
            gain = float(gainVal(w.db)); freq = float(toF(w.hz));
            if (q) *q = float(qVal(w.q));
            note(what, flatNow ? "0 DB" : dbText(g) + " AT " + hzText(f), dbText(eq::gainDb(gain)) + " AT " + hzText(fromF(freq)), w.why, false);
        };
        band("LOW", pl.low, nx.low, nx.lowF, nullptr, lowVal, eq::lowHz, 1.0);
        band("MID", pl.mid, nx.mid, nx.midF, &nx.midQ, midVal, eq::midHz, 1.0);
        band("HIGH", pl.high, nx.high, nx.highF, nullptr, highVal, eq::highHz, 1.0);
        bool changed = false;
        for (const auto& r : list.items()) changed |= !r["kept"].isNumber();
        if (changed) {
            Json o = Json::object();
            o.set("on", 1); o.set("low", double(nx.low)); o.set("lowF", double(nx.lowF)); o.set("mid", double(nx.mid)); o.set("midF", double(nx.midF));
            o.set("midQ", double(nx.midQ)); o.set("high", double(nx.high)); o.set("highF", double(nx.highF));
            if (nx.cut > 0 || (hadEq && in.doc["tracks"][size_t(t)]["eq"]["cut"].isNumber())) o.set("cut", double(nx.cut));
            ops.push(setOp(pathOf(t, "eq"), o));
            after.tracks[size_t(t)].eq = nx;
            after.tracks[size_t(t)].baseEq = nx;
        }
        if (list.size()) {
            Json arr = per[size_t(t)]["eq"].isArray() ? per[size_t(t)]["eq"] : Json::array();
            for (const auto& r : list.items()) arr.push(r);
            per[size_t(t)].set("eq", arr);
        }
    }
}

// ============================================================================================ the dynamics
void dynPlan(const PlanIn& in, Song& after, Json& ops, std::vector<Json>& per) {
    const Song& s = in.s;
    const SongEst& e = in.e;
    const Json none = Json::object();
    const Json& P = in.profile.isObject() && in.profile["dyn"].isObject() ? in.profile["dyn"] : none;
    const double beat = 60 / std::max(20.0, s.bpm);
    const Calib& cal = fitted();
    for (int t = 0; t < s.nTracks; ++t) {
        const Track& tr = s.tracks[size_t(t)];
        const TrackEst& x = e.tracks[size_t(t)];
        if (!x.sounds || tr.mute) continue;
        const bool drums = tr.mode == MODE_DRUMS;
        const char* rk = roleKey(x.role);
        std::vector<InsertSlot> list(tr.inserts.begin(), tr.inserts.begin() + std::clamp(tr.nInserts, 0, maxInserts));
        Json rep = Json::array();
        bool changed = false;
        const double crestDb = drums ? cal.crestK : cal.crestP, toMs = 0.691 - 3.01;
        const double spread = x.velHi - x.velLo;
        // the compressor's settings for what it hears at slot q: its loud beats a few dB down by role (more in parallel)
        auto compFor = [&](size_t q, double mix, float* p, std::string& why) {
            const double hi = q < x.insInHi.size() ? x.insInHi[q] : x.insInHi.empty() ? -100 : x.insInHi.back();
            const double dr = q < x.insDr.size() ? x.insDr[q] : x.insDr.empty() ? x.drDb : x.insDr.back(); // (what it hears: not its own work)
            if (hi < -60) return false;
            const bool par = mix < 70;
            const double lvl = hi + toMs + 0.5 * crestDb + (drums ? cal.compDetK : cal.compDet); // (the detector: half its peak, half its mean square)
            double gr = x.role == ROLE_DRUMS ? 4 : x.role == ROLE_BASS ? 4 : x.role == ROLE_VOICE ? 3 : x.role == ROLE_LEAD ? 3 : x.role == ROLE_PAD ? 1.5 : 2.5;
            if (par) gr = 9;
            gr += std::clamp((dr - 8) / 4, 0.0, 2.0);
            gr *= std::clamp(pval(P, "squeeze", rk, 1), 0.3, 2.0);
            const double ratio = par ? 8 : x.role == ROLE_DRUMS || x.role == ROLE_BASS ? 4 : x.role == ROLE_LEAD ? 3 : x.role == ROLE_VOICE ? 2.5 : 2;
            double lo = -60, hi2 = 0; // the threshold that takes gr off its loud beats (the soft knee included)
            for (int i = 0; i < 40; ++i) { const double m = (lo + hi2) / 2; if (-dyn::compGainDb(float(lvl), float(m), float(ratio)) > gr) lo = m; else hi2 = m; }
            const double thr = (lo + hi2) / 2;
            // attack: the hits through (a kit's, a plucked bass's), a singer's consonants held; release: the notes' spacing
            const double atk = drums ? (par ? 3 : 12) : x.role == ROLE_BASS ? std::clamp(x.atkMs * 0.5 + 6, 4.0, 30.0) : x.role == ROLE_VOICE ? 8 : x.role == ROLE_PAD ? 30 : 12;
            const double spacing = x.ioi > 0 ? x.ioi : beat;
            const double rel = std::clamp(spacing * 1000 * (drums ? 0.6 : 0.8), drums ? 50.0 : 60.0, std::clamp(beat * 1000, 100.0, 600.0)); // (back within a beat)
            p[0] = float(std::clamp((thr + 60) / 0.6, 0.0, 100.0));
            p[1] = float(std::clamp(100 * s88m::log(ratio) / s88m::log(20.0), 0.0, 100.0));
            p[2] = float(std::clamp(100 * s88m::log10(atk / 0.1) / 3, 0.0, 100.0));
            p[3] = float(std::clamp(100 * s88m::log(rel / 10) / s88m::log(100.0), 0.0, 100.0));
            why = fmt("%.0f dB off its peaks", gr) + fmt(", %.0f to 1", ratio) + ", release " + fmt("%.0f ms", rel) + (par ? ", parallel" : "");
            return true;
        };
        for (size_t q = 0; q < list.size(); ++q) {
            InsertSlot& in2 = list[q];
            if (!in2.on) continue;
            float p[4] = { in2.p[0], in2.p[1], in2.p[2], in2.p[3] };
            std::string why;
            if (in2.type == INS_COMPRESSOR) { if (!compFor(q, in2.mix, p, why)) continue; }
            else if (in2.type == INS_TRANSIENT) {
                // attack by role and genre (a kit's hits: the genre's punch); sustain tighter on a busy kit, longer where
                // the genre wants ring; speed with the tempo
                const double punch = pval(P, "punch", rk, drums ? 30 : 15), ring = pval(P, "ring", rk, 0);
                const double busy = drums && x.poly > 3 ? -6 : 0;
                p[0] = float(std::clamp(50 + punch * 0.6, 50.0, 90.0));
                p[1] = float(std::clamp(50 + ring + busy, 30.0, 75.0));
                p[2] = float(std::clamp(50 + (s.bpm - 120) / 3, 30.0, 70.0));
                why = punch >= 40 ? "more attack, the genre's punch" : "a little more attack";
                if (busy < 0) why += ", shorter on a busy kit";
            } else continue;
            bool moved = false;
            for (int k = 0; k < 4; ++k) if (std::fabs(p[k] - in2.p[k]) > 2.5) moved = true;
            if (!moved) continue;
            Json r = Json::object();
            r.set("slot", int(q)); r.set("type", INSERT_NAMES[in2.type]); r.set("what", "set");
            Json from = Json::array(), to = Json::array();
            for (int k = 0; k < 4; ++k) { from.push(std::round(in2.p[k])); to.push(std::round(p[k] * 10) / 10); in2.p[k] = float(std::round(p[k] * 10) / 10); }
            r.set("from", from); r.set("to", to); r.set("why", why);
            rep.push(r);
            changed = true;
        }
        // a part that swings: a COMPRESSOR added where the genre allows it (never on a pad; on drums only if it says)
        bool hasComp = false;
        for (const InsertSlot& q : list) hasComp |= q.type == INS_COMPRESSOR;
        // (the genre's list of the roles it may add one to; none: the bass, the voice and the lead)
        const double allow = P["add"].isObject() ? P["add"][rk].num(0) : x.role == ROLE_BASS || x.role == ROLE_VOICE || x.role == ROLE_LEAD ? 1 : 0;
        const double drMax = x.role == ROLE_BASS ? 9 : x.role == ROLE_DRUMS ? 12 : 10;
        const double drIn = x.insDr.empty() ? x.drDb : x.insDr.back(); // (the swing its inserts leave, before the strip)
        const bool uneven = drIn > drMax || (!drums && spread > 45);
        if (!hasComp && allow > 0 && uneven && list.size() < size_t(maxInserts)) {
            InsertSlot c;
            c.type = INS_COMPRESSOR; c.mix = 100; c.on = 1;
            std::string why;
            if (compFor(list.size(), 100, c.p, why)) {
                for (float& v : c.p) v = std::round(v * 10) / 10;
                list.push_back(c);
                Json r = Json::object();
                r.set("slot", int(list.size() - 1)); r.set("type", "COMPRESSOR"); r.set("what", "added");
                Json to = Json::array();
                for (float v : c.p) to.push(double(v));
                r.set("to", to);
                r.set("why", drIn > drMax ? fmt("uneven, its level swings %.0f dB", drIn) : fmt("uneven, velocities %.0f", x.velLo) + fmt(" to %.0f", x.velHi));
                rep.push(r);
                changed = true;
            }
        }
        if (!changed) continue;
        Json arr = Json::array();
        const Json& old = in.doc["tracks"][size_t(t)]["inserts"];
        for (size_t q = 0; q < list.size(); ++q) {
            Json o = q < old.size() && old[q].isObject() ? old[q] : Json::object();
            const InsertSlot& v = list[q];
            o.set("type", INSERT_NAMES[v.type]);
            Json p = Json::array();
            for (float f : v.p) p.push(double(f));
            o.set("p", p);
            if (!o["steps"].isNumber()) o.set("steps", v.steps);
            if (!o["mix"].isNumber()) o.set("mix", double(v.mix));
            if (!o["on"].isNumber()) o.set("on", v.on);
            if (!o["mode"].isNumber()) o.set("mode", v.mode);
            arr.push(o);
        }
        ops.push(setOp(pathOf(t, "inserts"), arr));
        if (in.doc["tracks"][size_t(t)]["insert"].isObject() && !list.empty()) { // (a song's old single insert: the first one on)
            for (const auto& o : arr.items()) if (o["on"].num(1) != 0) { Json o2 = o; Json clean = Json::object(); for (const auto& kv : o2.members()) if (kv.first != "on") clean.set(kv.first, kv.second); ops.push(setOp(pathOf(t, "insert"), clean)); break; }
        }
        Track& at = after.tracks[size_t(t)];
        at.nInserts = int(list.size());
        for (size_t q = 0; q < list.size(); ++q) at.inserts[q] = list[q];
        per[size_t(t)].set("inserts", rep);
    }
}

} // namespace smart
} // namespace s88
