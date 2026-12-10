// SMART MIX: each track's loudness and dynamics estimated from the model, no audio made (SmartMix.h).
#include "MixConst.h"
#include "SmartMix.h"
#include "SmartMeter.h"
#include "Dests.h"
#include "Eq.h"
#include "Mangles.h"
#include "Mix.h"
#include "Insert.h"
#include "SmartMixFit.h"
#include "SmartMixPresets.h"
#include "Fx.h"
#include <memory>
#include <mutex>
#include "Audio.h"
#include <unordered_map>
#include <algorithm>
#include <cmath>
#include <map>
#include <tuple>
#include "Maths.h"

namespace s88 {
namespace smart {

const Calib& fitted() { static const Calib c = fit::make(); return c; }

uint32_t soundPrint(const Patch& P) {
    uint32_t h = 2166136261u;
    auto mix = [&](uint32_t x) { h = (h ^ x) * 16777619u; };
    auto str = [&](const std::string& x) { for (char ch : x) mix(uint32_t(static_cast<unsigned char>(ch))); mix(0xFFu); };
    mix(uint32_t(P.algo)); mix(uint32_t(P.filter));
    for (const Op& o : P.ops) {
        mix(uint32_t(o.type));
        if (o.type == OP_OFF) continue;
        mix(uint32_t(o.wave)); mix(uint32_t(o.ratio)); mix(uint32_t(o.fixed));
        if (o.type == OP_SAMPLE) str(o.sampleName);
        if (o.type == OP_TABLE) str(o.table);
        if (o.type == OP_VOICE) { mix(uint32_t(o.choir)); mix(uint32_t(o.harmony)); mix(uint32_t(o.voiceType)); }
    }
    return h;
}

namespace {
std::unordered_multimap<std::string, PresetTrim> trimTable(const std::vector<PresetTrim>& v) {
    std::unordered_multimap<std::string, PresetTrim> m;
    for (const PresetTrim& t : v) m.emplace(t.name, t);
    return m;
}
const std::unordered_multimap<std::string, PresetTrim>* trimOverride = nullptr;
} // namespace
void usePresetTrims(const std::vector<PresetTrim>* trims) {
    static std::unordered_multimap<std::string, PresetTrim> mine;
    if (trims) { mine = trimTable(*trims); trimOverride = &mine; } else trimOverride = nullptr;
}
double presetTrimDb(const Patch& P, int note) {
    static const std::unordered_multimap<std::string, PresetTrim> builtIn = [] {
        std::vector<PresetTrim> v;
        for (const presets::Trim& t : presets::TRIMS) { PresetTrim x; x.name = t.name; x.print = t.print; for (int i = 0; i < 4; ++i) x.db[i] = t.db[i]; v.push_back(x); }
        return trimTable(v);
    }();
    const auto& byName = trimOverride ? *trimOverride : builtIn;
    const auto range = byName.equal_range(P.name);
    if (range.first == range.second) return 0;
    const uint32_t pr = soundPrint(P);
    for (auto it = range.first; it != range.second; ++it) {
        const PresetTrim& t = it->second;
        if (t.print != pr) continue;
        const double x = std::clamp((note - 36) / 12.0, 0.0, 3.0); // C1 C2 C3 C4 (and up)
        const int i = std::min(2, int(x));
        return t.db[i] + (t.db[i + 1] - t.db[i]) * (x - i);
    }
    return 0;
}

namespace {
constexpr double DT = 0.01; // s: the envelopes' step
// (SmartEq.h) the spectra of one smartMix call's estimates, kept between them: by track, note (or pad) and cut lane, and
// the inserts' tone (its patches do not change within the call; its EQ, inserts and levels may)
thread_local std::map<std::tuple<int, long, long>, Shape>* spectrumCache = nullptr;
inline double db10(double p) { return p > 1e-30 ? 10 * s88m::log10(p) : -300; }
inline double fromDb10(double d) { return s88m::pow(10.0, d / 10); }

// an operator's envelope (Synth.cpp envStep): a line up over a ms, then toward s with a time constant of d / 4.6; let go,
// down with r / 4.6
inline double envHeld(const Env& e, double ms) {
    if (ms < e.a) return e.a > 0 ? ms / e.a : 1.0;
    const double s = e.s / 100;
    return e.d > 0 ? s + (1 - s) * s88m::exp(-4.6 * (ms - e.a) / e.d) : s;
}

// BS.1770's K-weighting at 48 kHz (its two biquads), as a power gain at f
double kw2(double f) {
    const double w = 2 * PI * f / 48000;
    auto mag2 = [&](double b0, double b1, double b2, double a1, double a2) {
        const double c1 = s88m::cos(w), s1 = s88m::sin(w), c2 = s88m::cos(2 * w), s2 = s88m::sin(2 * w);
        const double nr = b0 + b1 * c1 + b2 * c2, ni = -(b1 * s1 + b2 * s2), dr = 1 + a1 * c1 + a2 * c2, di = -(a1 * s1 + a2 * s2);
        return (nr * nr + ni * ni) / (dr * dr + di * di);
    };
    return mag2(1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585) *
           mag2(1.0, -2.0, 1.0, -1.99004745483398, 0.99007225036621);
}
// the voice's filter as a power gain at f: its mode, two poles (12 dB) or four (24 dB)
double filt2(int mode, double fc, double f) {
    const double x = f / std::max(1.0, fc), x4 = s88m::pow(x, 4);
    switch (mode) {
    case 1: return 1 / (1 + x4);
    case 2: case 6: return 1 / (1 + x4 * x4);
    case 3: { const double q = x - 1 / x; return 1 / (1 + q * q); }
    case 4: return x4 / (1 + x4);
    default: return 1;
    }
}
// the patch's cut at a note: keytracked, opened by its envelope where it is (menv 0..1); a CUTOFF lane's value instead of
// the patch's own (lane >= 0)
double cutHz(const Patch& P, int note, double menv, double lane) {
    const double base = lane >= 0 ? lane : P.cut;
    double fenv = P.fenv; // the filter envelope, and the mod envelope routed to the cut (Synth.cpp: x 127 per 100)
    for (const Route& r : P.mod) if (r.src == 1 && r.code == 2) fenv += r.amt * 1.27; // (code 2: CUTOFF)
    const double cc = std::clamp(base + P.keytrack / 100 * double(note - 60) + fenv * menv, 0.0, 127.0);
    return 20 * s88m::pow(2.0, cc / 127 * 9.8);
}
// a carrier's spectrum at a note, through the filter and the K-weighting, against its unweighted unfiltered power (dB):
// harmonics falling as n^-alpha (alpha 0: a flat noise from 50 Hz up)
double spectrumDb(double alpha, double f0, int mode, double fc, double noiseFc = 1e9) {
    double num = 0, den = 0;
    if (alpha <= 0) { // a noise: white through its own one-pole (pos darkens it)
        for (double f = 50; f < 20000; f *= 1.05) { const double wgt = f / (1 + (f / noiseFc) * (f / noiseFc)); num += wgt * kw2(f) * filt2(mode, fc, f); den += f; }
        return db10(num / den);
    }
    for (int n = 1; n <= 64; ++n) {
        const double f = f0 * n;
        if (f > 20000) break;
        const double a = s88m::pow(double(n), -alpha);
        num += a * kw2(f) * filt2(mode, fc, f);
        den += a;
        if (alpha > 50) break; // a sine
    }
    return db10(num / den);
}
// how a carrier's harmonics fall (power ~ n^-alpha): by its kind and wave
double alphaOf(const Patch& P, int k) {
    const Op& o = P.ops[size_t(k)];
    switch (o.type) {
    case OP_OSC:
        switch (o.wave) { case W_SINE: return 99; case W_TRIANGLE: return 4; case W_NOISE: return 0; case W_METAL: return 1; default: return 2; }
    case OP_FM: {
        const Algo A = algoOf(P);
        double mod = 0;
        for (int m = 0; m < A.numMods[k]; ++m) { const Op& mo = P.ops[size_t(A.mods[k][m])]; if (mo.type != OP_OFF) mod += mo.level / 100; }
        return mod <= 0 && o.fb <= 0 ? 99 : 4.5 - 2.5 * std::min(1.0, mod + o.fb / 200);
    }
    case OP_PLUCK: return 2 + o.damp / 50;
    case OP_VOICE: return 2.5;
    default: return 2;
    }
}

// a carrier's constant (dB) at a note: its kind, wave, zone
double opClass(const Patch& P, int k, int note, int vel, const Bank& bank, const Calib& c) {
    const Op& o = P.ops[size_t(k)];
    switch (o.type) {
    case OP_OSC: return c.osc[std::clamp(o.wave, 0, W_COUNT - 1)];
    case OP_FM: {
        const Algo A = algoOf(P);
        double mod = 0;
        for (int m = 0; m < A.numMods[k]; ++m) { const Op& mo = P.ops[size_t(A.mods[k][m])]; if (mo.type != OP_OFF) mod += mo.level / 100; }
        return c.fm + c.fmBright * std::min(2.0, mod);
    }
    case OP_TABLE: return c.table;
    case OP_PD: return c.pd;
    case OP_PLUCK: return c.pluck;
    case OP_VOICE: { // EFFORT (the velocity moves it): the singer's level, 4 dB a 50 above or below 50 (Speech.cpp levelK)
        const double eff = std::clamp(double(o.effort) + (vel - 100) * 0.5, 0.0, 100.0);
        return c.voice + (eff - 50) / 50 * 4; }
    case OP_SAMPLE: {
        int rr = 0;
        const int z = bank.pick(o.sample, note, vel, 0, rr, 0);
        const float l = z >= 0 && z < int(bank.samples.size()) ? bank.samples[size_t(z)].loudDb : -60.f;
        return c.sample + double(l);
    }
    case OP_DRUM: return c.drum[std::clamp(o.wave, 0, DR_COUNT - 1)] + c.drumDecay * s88m::log2(std::max(10.f, o.env.d) / 400);
    default: return -300;
    }
}

// a voice of a patch at a note and velocity: its carriers' weights, and how each one's power runs in time
struct Voice {
    static constexpr int NM = 5; // the mod envelope's levels the filter is worked out at: 0, 1/4 .. 1
    struct Car {
        double w[NM] = {}; Env e; double pluckK = 0; double sampleSecs = 1e9;
        // a sample's own dying away (Sample::decay), read at its speed (played above its root it goes by faster)
        const std::vector<float>* decay = nullptr; double speed = 1; bool loops = false;
        double own(double t) const {
            if (!decay || decay->empty()) return 1;
            const double x = t * speed / Sample::DECAY_DT;
            const size_t n = decay->size();
            if (x >= double(n - 1)) return loops ? double(decay->back()) : x >= double(n) ? 0.0 : double(decay->back());
            const size_t i = size_t(x); const double f = x - double(i);
            return double((*decay)[i]) + (double((*decay)[i + 1]) - double((*decay)[i])) * f;
        }
    };
    std::vector<Car> cars;
    Env menv;
    double tone = 1; // the share of its power an insert's tone low-pass passes (the carriers' at their peak, weighted)
    double gainDb = 0; // patch.level, the compensation, patch.gain
    Shape shape;       // (SmartEq.h) its spectrum, K-weighted power 1; the lowest partial that counts
    mutable double used = 0; // the energy its notes have played (for the track's spectrum and its lowest partial)
    // the summed carrier power t seconds into a note held for held seconds; the filter where the mod envelope has it then
    double power(double t, double held) const {
        const double m = t < held ? envHeld(menv, t * 1000) : envHeld(menv, held * 1000) * s88m::exp(-4.6 * (t - held) * 1000 / std::max(1.f, menv.r));
        const double x = std::clamp(m, 0.0, 1.0) * (NM - 1);
        const int i = std::min(NM - 2, int(x));
        const double f = x - i;
        double p = 0;
        for (const Car& c : cars) {
            if (t >= c.sampleSecs) continue;
            double a = t < held ? envHeld(c.e, t * 1000) : envHeld(c.e, held * 1000) * s88m::exp(-4.6 * (t - held) * 1000 / std::max(1.f, c.e.r));
            if (c.pluckK > 0) a *= s88m::exp(-c.pluckK * t);
            p += (c.w[i] + (c.w[i + 1] - c.w[i]) * f) * a * a * c.own(t);
        }
        return p * fromDb10(gainDb);
    }
    double tail(double held) const { double r = 0; for (const Car& c : cars) r = std::max(r, double(c.e.r)); return held + std::min(4.0, 3 * r / 1000); }
};

// a drum model's RMS frequency (Drums.cpp: where its circuit's energy sits), Hz
double drumHz(int model) {
    static const double HZ[DR_COUNT] = { 70, 90, 1800, 2500, 180, 400, 1600, 1400, 8000, 8000, 7500, 2000 };
    return HZ[std::clamp(model, 0, DR_COUNT - 1)];
}
// a two-pole low-pass (Q 0.7) as a power gain at f
inline double lp2(double f, double fc) { const double x = f / std::max(1.0, fc); return 1 / (1 + x * x * x * x); }

Voice voiceOf(const Patch& P, int note, int vel, const Bank& bank, const Calib& c, bool comp, double cutLane = -1, double toneFc = 0, bool spectrum = false) {
    if (P.drv.on) { // a driven patch as its tables leave it (section 24): the wave its WAVE table settles on, the cutoff its FILTER table sets
        Patch q = P;
        q.drv.on = false;
        const DrvTable& W = P.drv.tab[DT_WAVE];
        for (int i = W.n - 1; i >= 0; --i) if (W.rows[size_t(i)].c == DC_ROW && W.rows[size_t(i)].v >= 0) {
            for (int k = 0; k < numOps; ++k) if ((W.ops >> k) & 1) { Op& o = q.ops[size_t(k)]; if (o.type == OP_OSC) o.wave = oscWave(W.rows[size_t(i)].v); }
            break;
        }
        // the cutoff its FILTER table sets first, and the resonance (the 12 dB low-pass for a patch without a filter)
        const DrvTable& F = P.drv.tab[DT_FILTER];
        for (int i = 0; i < F.n; ++i) if (F.rows[size_t(i)].c == DC_ROW && F.rows[size_t(i)].m == 0) { q.cut = float(F.rows[size_t(i)].v); if (F.rows[size_t(i)].r >= 0) q.res = F.rows[size_t(i)].r; if (q.filter == 0) q.filter = 1; break; }
        return voiceOf(q, note, vel, bank, c, comp, cutLane, toneFc, spectrum);
    }
    Voice v;
    v.menv = P.menv;
    double tw = 0, tp = 0; // the carriers' power, all and through the tone
    std::vector<std::pair<double, Shape>> shapes;
    const Algo A = algoOf(P);
    for (int k = 0; k < numOps; ++k) {
        const Op& o = P.ops[size_t(k)];
        if (o.type == OP_OFF || !A.out[k] || o.level <= 0) continue;
        Voice::Car car;
        const double vf = 1 - o.vel / 100 * (1 - double(vel) / 127);
        const int nu = o.type == OP_VOICE || o.type == OP_PLUCK || o.type == OP_DRUM ? 1 : std::max(1, o.unison);
        const double a = o.level / 100 * vf;
        const double f0 = 440 * s88m::pow(2.0, (note - 69) / 12.0) * (o.type == OP_DRUM ? 1.0 : RATIOS[std::clamp(o.ratio, 0, 19)] / RATIOS[3]);
        // the spectrum: a sample's is in its zone's (K-weighted) figure, so only the filter's part counts for it
        const double fq = o.fixed ? o.hz : f0;
        const double noiseFc = o.type == OP_OSC && o.wave == W_NOISE ? s88m::exp(-std::clamp(o.pos, 0.f, 127.f) / 127 * 5) * 48000 / (2 * PI) : 1e9;
        const double base = a * a * fromDb10(opClass(P, k, note, vel, bank, c)) / nu, alpha = alphaOf(P, k);
        const bool swept = P.filter != 0 && cutHz(P, note, 0, cutLane) != cutHz(P, note, 1, cutLane);
        for (int m = 0; m < Voice::NM; ++m) {
            if (m > 0 && !swept) { car.w[m] = car.w[0]; continue; }
            const double fc = cutHz(P, note, double(m) / (Voice::NM - 1), cutLane);
            const double spec = o.type == OP_DRUM ? 0.0 : o.type == OP_SAMPLE ? (P.filter ? spectrumDb(2, fq, P.filter, fc) - spectrumDb(2, fq, 0, 1) : 0.0)
                                                        : spectrumDb(alpha, fq, P.filter, fc, noiseFc);
            car.w[m] = base * fromDb10(spec);
        }
        car.e = o.env;
        if (o.type == OP_PLUCK && o.wave != PL_BOWED) car.pluckK = 6.9 / (10 * s88m::pow(0.005, o.damp / 100)); // its loop's t60 (Synth.cpp), as amplitude (a bow sustains)
        if (o.type == OP_SAMPLE) {
            int rr = 0;
            const int z = bank.pick(o.sample, note, vel, 0, rr, 0);
            if (z >= 0 && z < int(bank.samples.size())) {
                const Sample& sm = bank.samples[size_t(z)];
                const double hz = 440 * s88m::pow(2.0, (note - 69) / 12.0), root = 440 * s88m::pow(2.0, (sm.root - 69) / 12.0);
                if (sm.loop < 0 && sm.rate > 0) car.sampleSecs = double(sm.length()) / sm.rate * root / hz;
                // its own dying away, against its loudest 400 ms (a shorter one's silence in that figure: its frames above 1)
                if (!sm.decay.empty()) { car.decay = &sm.decay; car.speed = hz / root; car.loops = sm.loop >= 0; }
                else if (sm.loop < 0 && sm.rate > 0) {
                    const double nat = double(sm.length()) / sm.rate;
                    if (nat > 0.005 && nat < 0.4) for (double& w : car.w) w *= 0.4 / nat;
                }
            }
        }
        if (o.type == OP_DRUM) { car.e = Env { 0, std::max(20.f, o.env.d), 0, 50 }; }
        if (spectrum) { // (SmartEq.h) its spectrum from 50 to 400 ms: where a swept filter is, as loud as the carrier is then
            Shape cs;
            double wsum = 0;
            const bool sweeps = P.filter != 0 && cutHz(P, note, 0, cutLane) != cutHz(P, note, 1, cutLane);
            for (int q = 0; q < (sweeps ? 8 : 1); ++q) {
                const double ms = sweeps ? q * 50.0 + 50 : 0, m = std::clamp(sweeps ? envHeld(P.menv, ms) : 0.0, 0.0, 1.0);
                const double a2 = sweeps ? s88m::pow(envHeld(car.e, ms), 2) : 1;
                const double mx = m * (Voice::NM - 1);
                const int mi = std::min(Voice::NM - 2, int(mx));
                const double wq = (car.w[mi] + (car.w[mi + 1] - car.w[mi]) * (mx - mi)) * a2;
                if (wq <= 0) continue;
                carrierShape(P, k, note, bank, P.filter ? cutHz(P, note, m, cutLane) : 0, wq, cs);
                wsum += wq;
            }
            shapes.emplace_back(wsum, cs);
        }
        if (toneFc > 0) {
            double share = 1;
            if (o.type == OP_DRUM) share = lp2(drumHz(o.wave) * RATIOS[std::clamp(o.ratio, 0, 19)] / RATIOS[3], toneFc);
            else if (o.type == OP_SAMPLE) {
                int rr = 0;
                const int z = bank.pick(o.sample, note, vel, 0, rr, 0);
                if (z >= 0 && z < int(bank.samples.size())) {
                    const Sample& sm = bank.samples[size_t(z)];
                    share = lp2(double(sm.rmsHz) * s88m::pow(2.0, (note - sm.root) / 12.0), toneFc);
                }
            } else {
                const double fc0 = cutHz(P, note, 0, cutLane);
                const double all = fromDb10(spectrumDb(alphaOf(P, k), o.fixed ? o.hz : f0, P.filter, fc0));
                double num = 0, den = 0; // the same harmonics through the tone as well
                const double alK = alphaOf(P, k), fqK = o.fixed ? o.hz : f0;
                for (int n = 1; n <= 64; ++n) {
                    const double f = fqK * n;
                    if (f > 20000) break;
                    const double a2 = alK <= 0 ? 1.0 : s88m::pow(double(n), -alK), g = a2 * kw2(f) * filt2(P.filter, fc0, f);
                    num += g * lp2(f, toneFc); den += g;
                    if (alK > 50) break;
                }
                share = den > 0 && all > 0 ? num / den : 1;
            }
            tw += car.w[0]; tp += car.w[0] * share;
        }
        v.cars.push_back(car);
    }
    v.gainDb = 20 * s88m::log10(std::max(1e-3f, P.level / 100)) + (comp ? loudnessCompDb(P.filter, P.drive, P.res) : 0) + P.gain;
    if (c.presets) v.gainDb += presetTrimDb(P, note);
    if (toneFc > 0 && tw > 0) v.tone = tp / tw;
    { // the voice's spectrum, K-weighted power 1; its lowest partial: of the carriers within 13 dB of the strongest
        double top = 0;
        for (const auto& x : shapes) top = std::max(top, x.first);
        for (const auto& x : shapes) {
            v.shape.add(x.second, 1);
            if (x.first >= top * 0.05 && x.second.lowHz > 0 && (v.shape.lowHz <= 0 || x.second.lowHz < v.shape.lowHz)) v.shape.lowHz = x.second.lowHz;
        }
        const double sk = v.shape.sumK();
        if (sk > 0) for (int b = 0; b < NB; ++b) { v.shape.u[b] /= sk; v.shape.k[b] /= sk; }
    }
    return v;
}
// what the trim adds after the inserts (Mix.cpp): the preset's trim and the drive/resonance compensation; a kit's
// pads' mean
double trackGainDb(const Track& tr, bool comp) {
    if (tr.mode != MODE_DRUMS) return tr.patch.gain + (comp ? loudnessCompDb(tr.patch.filter, tr.patch.drive, tr.patch.res) : 0);
    double d = 0;
    for (const Patch& P : tr.kit) d += P.gain + (comp ? loudnessCompDb(P.filter, P.drive, P.res) : 0);
    return d / double(std::max<size_t>(1, tr.kit.size()));
}
// the voice as the track's inserts hear it: without what the trim adds after them
double preInsertDb(const Patch& P, bool comp) { return -(P.gain + (comp ? loudnessCompDb(P.filter, P.drive, P.res) : 0)); }
// a saturating stage (DRIVE, CRUSHER) on a beat's mean square ms: its gain g2 (power) under its ceiling top (the mean
// square of a square wave at the clip), the signal's crest (power) meeting it first
double saturate(double ms, double g2, double top, double crest, double knee) {
    const double lin = g2 * ms;
    return lin / s88m::pow(1 + s88m::pow(lin * crest / std::max(1e-12, top), knee), 1 / knee);
}

// the best 400 ms of a note held 1.2 s: the mean power
double refPower(const Voice& v) {
    std::vector<double> p;
    for (double t = 0; t < 1.6; t += DT) p.push_back(v.power(t, 1.2));
    const size_t w = size_t(0.4 / DT + 0.5); // NOLINT(bugprone-incorrect-roundings): positive
    double acc = 0, best = 0;
    for (size_t i = 0; i < p.size(); ++i) { acc += p[i]; if (i >= w) acc -= p[i - w]; if (i + 1 >= w) best = std::max(best, acc); }
    return best / double(w);
}

double pct(std::vector<double> v, double q) {
    if (v.empty()) return 0;
    std::sort(v.begin(), v.end());
    return v[std::min(v.size() - 1, size_t(q / 100 * double(v.size() - 1) + 0.5))]; // NOLINT(bugprone-incorrect-roundings): positive
}
// BS.1770's gating over blocks of mean power (linear, already in loudness units): -70 absolute, then -10 relative
double gated(const std::vector<float>& bins, double offsetDb, double* activity = nullptr) {
    double sum = 0;
    int n = 0;
    const double abs = fromDb10(-70 - offsetDb);
    for (float b : bins) if (b > abs) { sum += b; ++n; }
    if (n == 0) { if (activity) *activity = 0; return -100; }
    const double rel = sum / n * fromDb10(-10);
    double s2 = 0;
    int n2 = 0;
    for (float b : bins) if (b > abs && b > rel) { s2 += b; ++n2; }
    if (activity) *activity = double(n) / double(std::max<size_t>(1, bins.size()));
    return db10(s2 / std::max(1, n2)) + offsetDb;
}
} // namespace

namespace {
// (SmartEq.h) the track's spectrum from its voices' and pads' (each by the energy it played), its lowest partial that
// counts (of the sounds that played at least 0.5% of its energy), the median time between onsets, its attack
void trackShape(const Track& tr, TrackEst& te, const std::map<long, Voice>& voices, const std::map<int, std::pair<Shape, double>>& padSpec, std::vector<double>& onsets) {
    double total = 0;
    for (const auto& kv : voices) total += kv.second.used;
    for (const auto& kv : padSpec) total += kv.second.second;
    for (const auto& kv : voices) {
        const Voice& v = kv.second;
        te.spec.add(v.shape, v.used);
        if (v.used >= total * 0.005 && v.shape.lowHz > 0 && (te.lowHz <= 0 || v.shape.lowHz < te.lowHz)) te.lowHz = v.shape.lowHz;
    }
    for (const auto& kv : padSpec) {
        Shape p = kv.second.first; // (a sampled pad's correction as songs play kits, fitted: SmartEqFit.h)
        const Patch* P = tr.mode == MODE_DRUMS && size_t(kv.first) < tr.kit.size() ? &tr.kit[size_t(kv.first)] : nullptr;
        bool sampled = false;
        if (P) { int best = -1; for (int k = 0; k < numOps; ++k) if (P->ops[size_t(k)].type != OP_OFF && (best < 0 || P->ops[size_t(k)].level > P->ops[size_t(best)].level)) best = k; sampled = best >= 0 && P->ops[size_t(best)].type == OP_SAMPLE; }
        if (sampled) for (int b = 0; b < NB; ++b) { const double g = s88m::pow(10.0, eqFitted().kit[b] / 10); p.u[b] *= g; p.k[b] *= g; }
        te.spec.add(p, kv.second.second);
        if (kv.second.second >= total * 0.005 && kv.second.first.lowHz > 0 && (te.lowHz <= 0 || kv.second.first.lowHz < te.lowHz)) te.lowHz = kv.second.first.lowHz;
    }
    std::sort(onsets.begin(), onsets.end());
    std::vector<double> gaps;
    for (size_t i = 1; i < onsets.size(); ++i) if (onsets[i] - onsets[i - 1] > 0.001) gaps.push_back(onsets[i] - onsets[i - 1]);
    te.ioi = gaps.empty() ? 0 : pct(gaps, 50);
    if (tr.mode != MODE_DRUMS) {
        const Patch& P = tr.patch;
        const Algo A = algoOf(P);
        int best = -1;
        for (int k = 0; k < numOps; ++k) if (P.ops[size_t(k)].type != OP_OFF && A.out[k] && (best < 0 || P.ops[size_t(k)].level > P.ops[size_t(best)].level)) best = k;
        te.atkMs = best >= 0 ? double(P.ops[size_t(best)].env.a) : 0;
    }
}
// an AUDIO track (section 44): its clips heard as they play, at 48 kHz, K-weighted (BS.1770's two stages), into the
// beats (energy, as the notes' are) and the nine bands (each an octave's band-pass on the mid); measured, never modelled
void audioTrack(const Track& tr, TrackEst& te, double B, size_t nb) {
    constexpr double SR = 48000;
    struct Bq { double b0, b1, b2, a1, a2, z1 = 0, z2 = 0; double run(double x) { const double y = b0 * x + z1; z1 = b1 * x - a1 * y + z2; z2 = b2 * x - a2 * y; return y; } };
    const Bq k1 { 1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585 };
    const Bq k2 { 1.0, -2.0, 1.0, -1.99004745483398, 0.99007225036621 };
    Bq band[NB];
    for (int b = 0; b < NB; ++b) { // (RBJ's band-pass, 0 dB at its middle, an octave wide)
        const double w = 2 * PI * bandMid(b) / SR, al = s88m::sin(w) * s88m::sinh(s88m::log(2.0) / 2 * 1.0 * w / s88m::sin(w)), a0 = 1 + al;
        band[b] = { al / a0, 0, -al / a0, -2 * s88m::cos(w) / a0, (1 - al) / a0 };
    }
    double bandE[NB] = {}, totK = 0;
    const double secPerStep = B / 4, ds = 1 / (SR * secPerStep);
    constexpr int CH = 4096;
    std::vector<float> L(CH), R(CH);
    for (const Clip& c : tr.clips) {
        if (!c.pcm || c.frames() <= 0) continue;
        Bq kl1 = k1, kl2 = k2, kr1 = k1, kr2 = k2;
        StretchRt st;
        const double end = c.at + clipSteps(c, secPerStep);
        for (double s0 = c.at; s0 < end; s0 += CH * ds) {
            if (s0 / 4 >= double(nb)) break;
            std::fill(L.begin(), L.end(), 0.f); std::fill(R.begin(), R.end(), 0.f);
            renderClip(c, s0, ds, CH, SR, secPerStep, L.data(), R.data(), &st);
            for (int i = 0; i < CH; ++i) {
                const double step = s0 + i * ds;
                const size_t bt = size_t(step / 4);
                const double l = kl2.run(kl1.run(L[size_t(i)])), r = kr2.run(kr1.run(R[size_t(i)]));
                const double e = (l * l + r * r) / SR * fromDb10(-0.691);
                if (bt < nb) te.bins[bt] += float(e);
                totK += e;
                const double m = 0.5 * (double(L[size_t(i)]) + double(R[size_t(i)]));
                for (int b = 0; b < NB; ++b) { const double y = band[b].run(m); bandE[b] += y * y; }
            }
        }
    }
    double kSum = 0;
    for (int b = 0; b < NB; ++b) kSum += bandE[b] * kw2(bandMid(b));
    double top = 0;
    for (int b = 0; b < NB; ++b) {
        const double g = kSum > 0 ? totK / kSum : 0;
        te.spec.u[b] = bandE[b] * g;
        te.spec.k[b] = bandE[b] * kw2(bandMid(b)) * g;
        top = std::max(top, te.spec.u[b]);
    }
    for (int b = 0; b < NB; ++b) if (top > 0 && te.spec.u[b] > top * 0.01) { te.lowHz = te.spec.lowHz = bandLo(b); break; }
    te.atkMs = 10;
}
// what an insert hears: the track's gated loudness and its loud beats' (dB per beat, as the bins are)
void insertInput(TrackEst& te) {
    const double g = gated(te.bins, 0);
    te.insIn.push_back(g);
    std::vector<double> act, near;
    for (float x : te.bins) if (x > 0 && db10(x) > -70) { act.push_back(db10(x)); if (db10(x) > g - 20) near.push_back(db10(x)); }
    te.insInHi.push_back(act.empty() ? -100 : pct(act, 90));
    te.insDr.push_back(near.size() > 2 ? pct(near, 95) - pct(near, 10) : 0); // (as drDb is worked out)
}
} // namespace

Shape patchSpectrum(const Patch& P, const Bank& bank, int note, const Calib& c) { return voiceOf(P, note, 100, bank, c, true, -1, 0, true).shape; }

double patchLoudness(const Patch& P, const Bank& bank, int note, const Calib& c) {
    return db10(refPower(voiceOf(P, note, 100, bank, c, true)));
}

// ---- the MXA-88 desk (section 35), never rendered: a pad's strip, a GROUP's, a KEY's ducking
// a strip's balance as power (its pan's two gains, squared, halved)
inline double panPow2(double pan) { const double p = std::clamp(pan / 100.0, -1.0, 1.0); return (s88m::pow(std::min(1.0, 1 - p), 2) + s88m::pow(std::min(1.0, 1 + p), 2)) / 2; }
// a pad's strip on a hit's power: its level, pan, EQ (on the pad's spectrum) and a TRANSIENT's (as a kit's, 17.3)
double padStripPow(const PadStrip& st, const double* k) {
    if (st.pass()) return 1;
    double g = s88m::pow(std::clamp(st.level, 0.f, 127.f) / 100.0, 2) * panPow2(st.pan) * fromDb10(eqLoudDb(st.eq, k));
    const InsertSlot& in = st.insert;
    if (in.on && in.type == INS_TRANSIENT) {
        const double mix = std::clamp(in.mix, 0.f, 100.f) / 100, db = dyn::transientAmount(in.p[0]) * fitted().trA + dyn::transientAmount(in.p[1]) * fitted().trS + dyn::outputDb(in.p[3]);
        const double a = (1 - mix) + mix * s88m::pow(10.0, db / 20);
        g *= a * a;
    }
    return g;
}
// a track's GROUP on its power: the group's level, pan and EQ (on the track's spectrum); muted, nothing
double groupPow(const Song& s, const Track& tr, const double* k) {
    const int o = s.outOf(tr);
    if (o <= 0) return 1;
    const GroupBus& g = s.groups[size_t(o - 1)];
    if (g.mute) return 0;
    return s88m::pow(std::clamp(g.level, 0.f, 200.f) / 100.0, 2) * panPow2(g.pan) * fromDb10(eqLoudDb(g.eq, k));
}
// the stats of a track's beats again, after the desk moved them (the loudness while it plays, its mean, its peak)
void restat(TrackEst& te, double nb) {
    const double was = te.activeDb;
    double act = 0;
    te.activeDb = gated(te.bins, 0, &act);
    te.activity = act;
    te.sounds = te.activeDb > -70;
    double sum = 0;
    for (float x : te.bins) sum += x;
    te.meanDb = db10(sum / std::max(1.0, nb));
    if (te.peakDb > -100 && was > -100) te.peakDb += te.activeDb - was;
}
// After every track: a keyed COMPRESSOR ducks its track beat by beat as its key plays (the key's level that beat
// through the curve, held for its release and the hit, the rest of the beat untouched; no makeup), a keyed NOISE GATE
// opens for as long and shuts by its RANGE the rest; then each GROUP's COMPRESSORs on what its tracks sum to, the gain
// shared by them. (Tracks carried over from an earlier estimate have theirs already.)
void deskPass(const Song& s, const Calib& c, SongEst& out, size_t nb, double B) {
    const double toMs = fromDb10(0.691) / 2;
    for (int t = 0; t < s.nTracks; ++t) {
        const Track& tr = s.tracks[size_t(t)];
        TrackEst& te = out.tracks[size_t(t)];
        if (te.desked || tr.mute || te.bins.size() != nb) continue;
        bool moved = false;
        for (int q = 0; q < tr.nInserts; ++q) {
            const InsertSlot& in = tr.inserts[size_t(q)];
            if (!in.on || !insertKeyed(in.type) || in.key < 0 || in.key >= s.nTracks) continue;
            const Track& kt = s.tracks[size_t(in.key)];
            const TrackEst& ke = out.tracks[size_t(in.key)];
            const bool padKey = in.keyPad >= 0 && kt.mode == MODE_DRUMS;
            const std::vector<float>* kb = padKey ? (ke.padRaw.size() == 8 ? &ke.padRaw[size_t(std::min(in.keyPad, 7))] : nullptr) : &ke.raw;
            if (!kb || kb->size() != nb) continue;
            const double mix = std::clamp(in.mix, 0.f, 100.f) / 100;
            // the key's hit dies away over its decay (a pad's envelope; a track's, a quarter second): 60 dB in that time
            double decay = 0.25;
            if (padKey && size_t(in.keyPad) < kt.kit.size()) { double d = 0; for (const Op& o : kt.kit[size_t(in.keyPad)].ops) if (o.type != OP_OFF) d = std::max(d, double(o.env.d) * (o.type == OP_DRUM ? 1.9 : 1.0)); if (d > 0) decay = std::max(0.05, d / 1000); } // (a DRUM's decay: its body 60 dB down in about twice its D, Drums.cpp)
            // a beat in 5 ms steps: the key's level falling from the hit, the gain the curve wants, glided by the attack
            // and the release (a gate: open over the threshold, held, then closing over its release, to its RANGE)
            const int steps = std::max(1, int(B / 0.005));
            const double rel = s88m::exp(-0.005 / (double(in.type == INS_COMPRESSOR ? dyn::releaseMs(in.p[3]) : dyn::gateReleaseMs(in.p[3])) * 0.001));
            for (size_t b = 0; b < nb; ++b) {
                if ((*kb)[b] <= 0 && in.type == INS_COMPRESSOR) continue;
                // (the hit's peak over the beat's mean: a beat's energy in a decay of tau, its power 10 log(B / tau) over the mean)
                const double tau = std::min(B, decay / 13.8), lvl0 = (*kb)[b] > 0 ? db10((*kb)[b] * toMs) + db10(B / tau) : -200;
                double gr = 0, sum = 0; // (dB; the gain's power summed)
                for (int k = 0; k < steps; ++k) {
                    const double lv = lvl0 - 60 * (k * 0.005) / decay;
                    double want;
                    if (in.type == INS_COMPRESSOR) want = dyn::compGainDb(float(lv), dyn::thresholdDb(in.p[0]), dyn::ratio(in.p[1]));
                    else want = lv > dyn::gateThresholdDb(in.p[0]) - dyn::GATE_HYST_DB || (k * 0.005 < dyn::GATE_HOLD_MS * 0.001 && lvl0 > dyn::gateThresholdDb(in.p[0])) ? 0 : -dyn::gateRangeDb(in.p[1]);
                    gr = want < gr ? want : want + (gr - want) * rel;
                    sum += fromDb10(gr);
                }
                const double gb = sum / steps;
                const double a = (1 - mix) + mix * std::sqrt(std::max(0.0, gb));
                te.bins[b] = float(te.bins[b] * a * a);
            }
            moved = true;
        }
        if (moved) restat(te, double(nb));
        te.desked = true;
    }
    for (int g = 0; g < s.nGroups; ++g) {
        const GroupBus& G = s.groups[size_t(g)];
        std::vector<int> in;
        bool kit = false;
        for (int t = 0; t < s.nTracks; ++t) if (s.outOf(s.tracks[size_t(t)]) == g + 1 && out.tracks[size_t(t)].bins.size() == nb && !out.tracks[size_t(t)].grouped) { in.push_back(t); kit |= s.tracks[size_t(t)].mode == MODE_DRUMS; }
        if (in.empty()) continue;
        std::vector<double> sum(nb, 0.0), gain(nb, 1.0);
        for (int t : in) for (size_t b = 0; b < nb; ++b) sum[b] += out.tracks[size_t(t)].bins[b];
        bool any = false;
        for (int q = 0; q < G.nInserts; ++q) {
            const InsertSlot& x = G.inserts[size_t(q)];
            if (!x.on || x.type != INS_COMPRESSOR || x.key >= 0) continue;
            const double thr = dyn::thresholdDb(x.p[0]), rat = dyn::ratio(x.p[1]), mk = dyn::makeupDb(float(thr), float(rat)), mix = std::clamp(x.mix, 0.f, 100.f) / 100;
            for (size_t b = 0; b < nb; ++b) {
                const double p = sum[b] * gain[b];
                if (p <= 0) continue;
                const double lvl = db10(p * toMs) + 0.5 * (kit ? c.crestK : c.crestP) + (kit ? c.compDetK : c.compDet);
                const double a = (1 - mix) + mix * std::sqrt(fromDb10(dyn::compGainDb(float(lvl), float(thr), float(rat)) + mk));
                gain[b] *= a * a;
            }
            any = true;
        }
        for (int t : in) {
            TrackEst& te = out.tracks[size_t(t)];
            if (any) { for (size_t b = 0; b < nb; ++b) te.bins[b] = float(te.bins[b] * gain[b]); restat(te, double(nb)); }
            te.grouped = true;
        }
    }
}

SongEst estimate(const Song& s, const Bank& bank, const Calib& c, double maxSecs) { return estimate(s, bank, c, maxSecs, nullptr, nullptr); }
SongEst estimate(const Song& s, const Bank& bank, const Calib& c, double maxSecs, const SongEst* reuse, const std::vector<double>* scale) {
    SongEst out;
    const double B = 60 / std::max(20.0, s.bpm); // a beat
    // the song: its sections in order, repeats included, at most 512 bars
    struct Sec { int scene, bars; double at; };
    std::vector<Sec> secs;
    double at = 0;
    for (const Section& x : s.sections) for (int r = 0; r < std::max(1, x.repeat); ++r) {
        if (at / (4 * B) >= 512) break;
        secs.push_back({ x.scene, std::max(1, x.bars), at });
        at += double(std::max(1, x.bars)) * 4 * B;
    }
    if (secs.empty() && !s.scenes.empty()) { secs.push_back({ 0, 8, 0 }); at = 32 * B; }
    if (maxSecs > 0 && at > maxSecs) at = maxSecs; // (the bins past it are left out of everything below)
    const size_t nb = size_t(std::ceil(at / B)) + (maxSecs > 0 ? 0 : 8); // (and the last notes' tails)
    out.beats = double(nb);
    out.seconds = at;
    const bool comp = s.mix.comp != 0;
    out.tracks.resize(size_t(s.nTracks));
    for (int t = 0; t < s.nTracks; ++t) {
        const Track& tr = s.tracks[size_t(t)];
        TrackEst& te = out.tracks[size_t(t)];
        if (reuse && scale && size_t(t) < scale->size() && (*scale)[size_t(t)] >= 0 && size_t(t) < reuse->tracks.size() && reuse->tracks[size_t(t)].bins.size() == nb) {
            te = reuse->tracks[size_t(t)]; // (as it was, its power times the new fader's)
            const double g = (*scale)[size_t(t)];
            if (g != 1) {
                for (float& x : te.bins) x = float(x * g);
                const double d = db10(std::max(1e-30, g));
                te.activeDb += d; te.meanDb += d; if (te.peakDb > -100) te.peakDb += d;
                double act = 0;
                te.activeDb = gated(te.bins, 0, &act); te.activity = act; te.sounds = te.activeDb > -70;
            }
            continue;
        }
        te.role = inferRole(tr);
        te.bins.assign(nb, 0.f);
        if (tr.mute) continue;
        const bool drums = tr.mode == MODE_DRUMS;
        const double stepSec = DIV_STEPS[std::clamp(tr.div, 0, 4)] * B / 4;
        std::vector<double> vels;
        std::vector<double> laneW(nb, 0.0); // the LEVEL lanes' power against the fader's, less one, per beat
        double noteSecs = 0;
        std::map<long, Voice> voices; // by note, velocity and a cut lane
        std::map<int, double> padRatio; // (SmartMeter.h) a pad's hit measured over modelled, by pad and velocity
        std::map<long, double> heardRatio; // (SmartMeter.h) measured over modelled, by source, note, velocity, length and lane
        std::map<long, Shape> spectra; // (SmartEq.h) by note and cut lane
        std::map<int, std::pair<double, double>> pads; // a pad's energy per hit at a velocity, and its share through the tone
        std::map<int, std::pair<Shape, double>> padSpec; // (SmartEq.h) a pad's spectrum, and the energy it has played
        double padPre[8] = { 1, 1, 1, 1, 1, 1, 1, 1 };    // (section 35) a pad's hit before its strip, against after it
        std::vector<double> onsets;
        // a pad's energy by how long it rings before something cuts it (its next hit, or a pad of its choke group: Engine.cpp
        // noteOn releases those, steal() fades a retriggered one in 4 ms): its share of its first 400 ms, at 10 ms steps
        std::map<int, std::vector<double>> padCum;
        auto cutShare = [&](int pad, const Patch& P, double T) {
            if (T >= 0.4) return 1.0;
            auto it = padCum.find(pad);
            if (it == padCum.end()) {
                Voice pv = voiceOf(P, P.note, 100, bank, c, comp);
                std::vector<double> cum(41, 0.0);
                double acc2 = 0;
                for (int k = 0; k < 40; ++k) { acc2 += pv.power((k + 0.5) * DT, 0.4); cum[size_t(k + 1)] = acc2; }
                for (double& x : cum) x = acc2 > 0 ? x / acc2 : 1.0;
                it = padCum.emplace(pad, std::move(cum)).first;
            }
            const double x = std::clamp(T / DT, 0.0, 40.0);
            const size_t k = std::min<size_t>(39, size_t(x));
            return it->second[k] + (it->second[k + 1] - it->second[k]) * (x - double(k));
        };
        // the inserts' tone (a DRIVE's or a CRUSHER's low-pass after its clipper): what passes it, note by note, into toned
        double toneFc = 0;
        for (int q = 0; q < tr.nInserts; ++q) {
            const InsertSlot& in = tr.inserts[size_t(q)];
            if (!in.on || in.mix <= 0) continue;
            const double fc = in.type == INS_DRIVE ? 800 + std::clamp(in.p[1], 0.f, 100.f) / 100 * 16000 : in.type == INS_CRUSHER ? 1000 + std::clamp(in.p[3], 0.f, 100.f) / 100 * 17000 : 0;
            if (fc > 0) toneFc = toneFc > 0 ? std::min(toneFc, fc) : fc;
        }
        std::vector<float> toned(toneFc > 0 ? nb : 0, 0.f);
        // the sound a note plays: the track's patch (src -1) or a MANGLE operator's layer's (its own notes, below)
        int src = -1;
        auto voiceAt = [&](int note, int vel, int lane) -> const Voice& {
            const Patch& SP = src < 0 ? tr.patch : tr.layers[size_t(src)].patch;
            const long key = (long(note) * 128 + vel) * 130 + (lane + 1) + long(src + 1) * 4000000L;
            auto it = voices.find(key);
            if (it == voices.end()) {
                Voice v = voiceOf(SP, note, vel, bank, c, comp, lane, toneFc);
                v.gainDb += preInsertDb(SP, comp);
                if (meter() && c.presets) v.gainDb -= presetTrimDb(SP, note); // (measured instead: the note's ratio below)
                // its spectrum: by note and cut lane (the velocity's part in it left out: a velocity 100's), once
                const long sk = long(note) * 130 + (lane + 1) + long(src + 1) * 20000L;
                auto si = spectra.find(sk);
                if (si == spectra.end()) {
                    const auto ck = std::make_tuple(t, sk, long(std::lround(toneFc)));
                    if (spectrumCache && spectrumCache->count(ck)) si = spectra.emplace(sk, spectrumCache->at(ck)).first;
                    else {
                        Shape sh = voiceOf(SP, note, 100, bank, c, comp, lane, toneFc, true).shape;
                        // (with the meter: over 1 kHz the note's measured slope, where the model's harmonics and filter
                        // curves guess worst; under it the model, which the measured note's attack and velocity would
                        // brighten. s88smarteq: 54% of the demo tracks' bands within 3 dB to 57%, 2K 42% to 53%, 8K 24% to 38%)
                        Shape m;
                        if (meter() && meter()->shapes && meter()->noteShape(s, t, src, note, lane, m) && m.u[5] > 0 && m.k[5] > 0) {
                            for (int b = 6; b < NB; ++b) { sh.u[b] = sh.u[5] * m.u[b] / m.u[5]; sh.k[b] = sh.k[5] * m.k[b] / m.k[5]; }
                            const double tk = sh.sumK();
                            if (tk > 0) for (int b = 0; b < NB; ++b) { sh.u[b] /= tk; sh.k[b] /= tk; }
                        }
                        si = spectra.emplace(sk, sh).first;
                        if (spectrumCache) spectrumCache->emplace(ck, si->second);
                    }
                }
                v.shape = si->second;
                it = voices.emplace(key, std::move(v)).first;
            }
            return it->second;
        };
        // the cache of the rendered notes: a pattern under a scene for some bars
        std::map<std::tuple<int, int, int, int>, std::pair<Json, int>> rendered;
        const int nsrc = drums ? 0 : int(tr.layers.size());
        if (tr.mode == MODE_AUDIO) audioTrack(tr, te, B, nb);
        for (src = tr.mode == MODE_AUDIO ? nsrc : -1; src < nsrc; ++src) // the track's notes, then each layer's (its chain's notes, on its own sound)
        for (const Sec& x : secs) {
            if (x.scene < 0 || x.scene >= int(s.scenes.size())) continue;
            const int p = s.scenes[size_t(x.scene)].pats[t];
            if (p < 0 || p >= int(tr.patterns.size())) continue;
            // (a pattern with SUBs: the section as it plays, up to 128 bars, so each variant counts its share of the loops)
            const int bars = std::min(x.bars, tr.patterns[size_t(p)].subs.empty() ? 32 : 128);
            auto key = std::make_tuple(x.scene, p, bars, src);
            auto it = rendered.find(key);
            if (it == rendered.end()) { int len = 16; Json notes = renderPattern(s, t, p, bars, x.scene, len, src); it = rendered.emplace(key, std::make_pair(std::move(notes), len)).first; }
            const Json& notes = it->second.first;
            const Pattern& pat = tr.patterns[size_t(p)];
            const LaneDef* cutL = nullptr;
            const LaneDef* lvlL = nullptr;
            for (const LaneDef& l : pat.lanes) { if (!l.on) continue; if (l.dst == LD_CUTOFF) cutL = &l; if (l.dst == LD_LEVEL) lvlL = &l; }
            const double span = double(bars) * 4 * B;
            // a LEVEL lane (Process.cpp: the strip's level is the lane's value, 0..127 over 0..100, while it holds one; a
            // step's -1 holds the last; a pattern without the lane, the fader): its power against the fader's, step by
            // step, into the beats the steps fall in
            if (lvlL && tr.level > 0 && src < 0) {
                const long steps = long(std::ceil(double(x.bars) * 4 * B / stepSec - 1e-9));
                double held = -1;
                for (long k = 0; k < steps; ++k) {
                    const int v = laneValue(*lvlL, int(k % std::max(1, pat.len)), int(k / std::max(1, pat.len)), pat.len);
                    if (v >= 0) held = v;
                    const double f = held >= 0 ? s88m::pow(held / 127 * 100 / double(tr.level), 2) : 1.0;
                    const double a0 = x.at + double(k) * stepSec, a1 = a0 + stepSec;
                    // the beats the step overlaps, by index (a step at most a bar: a few beats; a boundary's rounding
                    // cannot hold it in place)
                    const size_t b0 = size_t(std::max(0.0, a0 / B)), b1 = std::min(nb, size_t(std::max(0.0, a1 / B)) + 1);
                    for (size_t b = b0; b < b1 && b < b0 + 64; ++b) {
                        const double ov = std::min(a1, double(b + 1) * B) - std::max(a0, double(b) * B);
                        if (ov > 0) laneW[b] += ov / B * (f - 1);
                    }
                }
            }
            // a drum track's pads that do not play here (Sequencer.cpp): muted live, dropped by the scene, or by a PAD n MUTE
            // lane at the step (a lane's -1 holds the value before it); they neither sound nor choke
            const int padOff = drums ? livePadMask(tr) | s.scenes[size_t(x.scene)].padMute[t] : 0;
            const LaneDef* padL[8] = {};
            if (drums) for (const LaneDef& l : pat.lanes) if (l.on && l.dst == LD_DEST && l.dest >= padMuteDest(0) && l.dest <= padMuteDest(7)) padL[l.dest - padMuteDest(0)] = &l;
            const int plen = std::max(1, pat.len), barK = std::max(1, int(std::lround(16 / DIV_STEPS[std::clamp(tr.div, 0, 4)])));
            auto padLaneMuted = [&](int pad, long k) {
                if (!padL[pad]) return false;
                for (long j = k; j >= 0 && j > k - 2L * plen - 1; --j) { const int v = laneValue(*padL[pad], int(j % plen), int(j / plen), plen); if (v >= 0) return v >= 64; }
                return false;
            };
            for (int rep = 0; rep * bars < x.bars; ++rep) {
                const double t0 = x.at + double(rep) * span;
                // MONO: a note ends where the next begins
                std::vector<std::tuple<double, int, int, double, int, int, int>> ns; // start, note, vel, length, accent, cut lane, level lane
                for (const auto& n : notes.items()) {
                    if (n["c"].integer(0) == 4) continue; // a FILL step (no fill held)
                    const double st = t0 + (double(n["s"].integer(0)) + double(n["o"].num(0)) / 100) * stepSec;
                    if (st >= x.at + double(x.bars) * 4 * B) continue;
                    if (drums) {
                        const int pad = int(((n["n"].integer(0) % 8) + 8) % 8);
                        if ((padOff >> pad) & 1 || padLaneMuted(pad, long(n["s"].integer(0)) + long(rep) * bars * barK)) continue;
                    }
                    const int local = int(n["s"].integer(0)) % std::max(1, pat.len);
                    const int cl = cutL ? laneValue(*cutL, local, rep, pat.len) : -1, ll = lvlL ? laneValue(*lvlL, local, rep, pat.len) : -1;
                    ns.emplace_back(st, int(n["n"].integer(60)), int(std::clamp<long>(n["v"].integer(100), 1, 127)), double(std::max<long>(1, n["l"].integer(1))) * stepSec, int(n["a"].integer(0)), cl, ll);
                }
                std::sort(ns.begin(), ns.end());
                // a driver that folds a chord onto one voice (section 24), or an ARP: notes struck within 30 ms of the one before sound as one
                bool arp = false; // (an ARP plays the notes held one at a time)
                for (const MangleDef& m : pat.mangles) arp = arp || (m.on && m.type == MG_ARP);
                if (!drums && ((tr.patch.drv.on && tr.patch.drv.chord > 0) || arp) && ns.size() > 1) {
                    size_t w = 1;
                    for (size_t i = 1; i < ns.size(); ++i) if (std::get<0>(ns[i]) - std::get<0>(ns[w - 1]) > 0.03) ns[w++] = ns[i];
                    ns.resize(w);
                }
                // (drums: hits on one step play the higher pad first, so of a choke group the lower one sounds on)
                if (drums) std::stable_sort(ns.begin(), ns.end(), [](const auto& a, const auto& b) { return std::get<0>(a) < std::get<0>(b) - 1e-9 || (std::fabs(std::get<0>(a) - std::get<0>(b)) <= 1e-9 && std::get<1>(a) > std::get<1>(b)); });
                for (size_t i = 0; i < ns.size(); ++i) {
                    auto [st, note, vel, len, acc, cl, ll] = ns[i];
                    (void)ll;
                    const double lvl = 1.0;
                    vels.push_back(vel);
                    if (drums) {
                        const int pad = ((note % 8) + 8) % 8;
                        const Patch& P = tr.kit.size() > size_t(pad) ? tr.kit[size_t(pad)] : tr.patch;
                        const int pkey = pad * 256 + vel * 2 + (acc ? 1 : 0);
                        auto pit = pads.find(pkey);
                        if (pit == pads.end()) {
                            const auto ck = std::make_tuple(t, -1L - pad, long(std::lround(toneFc)));
                            const bool cached = spectrumCache && spectrumCache->count(ck) && !padSpec.count(pad);
                            Voice pv = voiceOf(P, P.note, vel, bank, c, comp, -1, toneFc, !padSpec.count(pad) && !cached);
                            if (cached) pv.shape = spectrumCache->at(ck);
                            else if (spectrumCache && !padSpec.count(pad)) spectrumCache->emplace(ck, pv.shape);
                            pv.gainDb += preInsertDb(P, comp);
                            double e = refPower(pv) * 0.4;
                            // measured (SmartMeter.h): the pad's hit alone, rendered, against the model's figure for it
                            if (Meter* M = meter()) {
                                const int vbk = Meter::velBucket(vel), rk = pad * 256 + vbk;
                                auto ri = padRatio.find(rk);
                                if (ri == padRatio.end()) {
                                    Voice pb = voiceOf(P, P.note, vbk, bank, c, comp, -1, toneFc, false);
                                    pb.gainDb += preInsertDb(P, comp);
                                    const double em = refPower(pb) * 0.4 * fromDb10(trackGainDb(tr, comp)), meas = M->padEnergy(s, t, pad, vbk);
                                    ri = padRatio.emplace(rk, em > 1e-15 && meas > 0 ? std::clamp(meas / em, 1e-4, 1e4) : 1.0).first;
                                }
                                e *= ri->second;
                            }
                            if (acc) e *= s88m::pow(1 + 0.6 * P.accent / 100, 2);
                            if (!padSpec.count(pad)) padSpec.emplace(pad, std::make_pair(pv.shape, 0.0));
                            // (the desk, section 35: the energy before its pad's strip, for a key; then through the strip)
                            const double ps = padStripPow(P.strip, padSpec[pad].first.k);
                            pit = pads.emplace(pkey, std::make_pair(e * ps, pv.tone)).first;
                            padPre[pad] = ps > 0 ? 1 / ps : 0;
                        }
                        // what cuts it: the next hit of this pad, or of another in its choke group
                        double cutT = 1e9;
                        for (size_t j = i + 1; j < ns.size() && std::get<0>(ns[j]) - st < 0.4; ++j) {
                            const int q = ((std::get<1>(ns[j]) % 8) + 8) % 8;
                            const int qc = tr.kit.size() > size_t(q) ? tr.kit[size_t(q)].choke : 0;
                            if (q == pad || (P.choke && qc == P.choke)) { cutT = std::get<0>(ns[j]) - st + 0.004; break; }
                        }
                        const double cut = cutT < 0.4 ? cutShare(pad, P, cutT) : 1.0;
                        const size_t b = size_t(std::max(0.0, st / B));
                        if (b < nb) { te.bins[b] += float(pit->second.first * lvl * cut); if (!toned.empty()) toned[b] += float(pit->second.first * pit->second.second * lvl * cut); }
                        if (b < nb) { if (te.padRaw.empty()) te.padRaw.assign(8, std::vector<float>(nb, 0.f)); te.padRaw[size_t(pad)][b] += float(pit->second.first * padPre[pad] * lvl * cut); }
                        if (b < nb) { padSpec[pad].second += pit->second.first * lvl * cut; onsets.push_back(st); }
                        noteSecs += B;
                        continue;
                    }
                    if (tr.mode != MODE_POLY && src < 0 && i + 1 < ns.size()) len = std::min(len, std::max(stepSec * 0.25, std::get<0>(ns[i + 1]) - st)); // (a layer is polyphonic)
                    noteSecs += len;
                    // measured (SmartMeter.h): such a note alone, rendered, against the model's own figure for it; the
                    // model keeps how its energy falls in time, the meter says how much there is
                    double heard = 1;
                    if (Meter* M = meter()) {
                        const int nbk = Meter::noteBucket(note), vbk = Meter::velBucket(vel), lbk = Meter::lenBucket(len), cbk = Meter::laneBucket(cl);
                        const long rk = (((long(src + 1) * 128 + nbk) * 128 + vbk) * 64 + lbk) * 130 + (cbk + 1);
                        auto ri = heardRatio.find(rk);
                        if (ri == heardRatio.end()) {
                            const Voice& vb = voiceAt(nbk, vbk, cbk);
                            const double lb = Meter::lenOf(lbk), endB = vb.tail(lb);
                            double em = 0;
                            for (double q = 0; q < endB; q += DT) em += vb.power(q, lb) * DT;
                            em *= fromDb10(trackGainDb(tr, comp)); // (the meter hears the track's trim and compensation too: the strip applies them below)
                            const double meas = M->noteEnergy(s, t, src, nbk, vbk, lb, cbk);
                            ri = heardRatio.emplace(rk, em > 1e-15 && meas > 0 ? std::clamp(meas / em, 1e-4, 1e4) : 1.0).first;
                        }
                        heard = ri->second;
                    }
                    const Voice& v = voiceAt(note, vel, cl);
                    const double end = v.tail(len);
                    double etot = 0;
                    for (double q = 0; q < end; q += DT) {
                        const size_t b = size_t((st + q) / B);
                        if (b >= nb) break;
                        const double e = v.power(q, len) * DT * lvl * heard;
                        te.bins[b] += float(e);
                        etot += e;
                        if (!toned.empty()) toned[b] += float(e * v.tone);
                    }
                    v.used += etot;
                    if (st < double(nb) * B) { onsets.push_back(st); if (etot > 0 && (te.lowNote < 0 || note < te.lowNote)) te.lowNote = note; }
                }
            }
        }
        if (tr.mode != MODE_AUDIO) trackShape(tr, te, voices, padSpec, onsets);
        // the strip: level, pan, the EQ's broadband gain; energy per beat to mean power
        const double p = std::clamp(tr.pan / 100.0, -1.0, 1.0), lv = std::clamp(tr.level, 0.f, 200.f) / 100.0;
        const double panPow = (s88m::pow(std::min(1.0, 1 - p), 2) + s88m::pow(std::min(1.0, 1 + p), 2)) / 2;
        const double eqDb = eqLoudDb(tr.eq, te.spec.k); // (the strip EQ on the track's spectrum, as the meter weighs it)
        // the tone's share of each beat
        for (size_t b = 0; b < toned.size(); ++b) toned[b] = te.bins[b] > 0 ? std::clamp(toned[b] / te.bins[b], 0.f, 1.f) : 1.f;
        // in a song: by the kind of its loudest carrier (fitted over the corpus: what holding a note alone does not show)
        double ctxDb = tr.mode == MODE_AUDIO ? 0 : drums ? c.drums : c.track; // (an AUDIO track's beats are measured)
        if (!drums && tr.mode != MODE_AUDIO) {
            const Patch& P = tr.patch;
            const Algo A = algoOf(P);
            int best = -1, bestType = OP_OFF;
            for (int k = 0; k < numOps; ++k) if (P.ops[size_t(k)].type != OP_OFF && A.out[k] && (best < 0 || P.ops[size_t(k)].level > P.ops[size_t(best)].level)) { best = k; bestType = P.ops[size_t(k)].type; }
            for (const OpLayer& L : tr.layers) // (a layer's operator is a carrier too)
                if (best < 0 || P.ops[size_t(L.op)].level > P.ops[size_t(best)].level) { best = L.op; bestType = L.type; }
            if (best >= 0) {
                ctxDb += c.ctx[std::clamp(bestType, 0, OP_TYPE_COUNT - 1)];
                if (bestType == OP_VOICE && !tr.words.empty()) ctxDb += c.sung;
            }
        }
        for (float& x : te.bins) x = float(x * fromDb10(ctxDb) / B);
        for (auto& pr : te.padRaw) for (float& x : pr) x = float(x * fromDb10(ctxDb) / B);
        te.raw = te.bins; // (section 35: what a KEY on this track hears, before its inserts and its fader)
        // the inserts, in order, beat by beat, on the track as the voices leave it (Process.cpp: the inserts, then the
        // trim and compensation, then the strip). A beat's power here is loudness (K-weighted), the clippers'
        // ceilings are in a channel's mean square: + 0.691 dB, half of it a channel (L = R)
        const double crestDb = drums ? c.crestK : c.crestP;
        const double toMs = fromDb10(0.691) / 2;
        bool toneUsed = false;
        for (int q = 0; q < tr.nInserts; ++q) {
            const InsertSlot& in = tr.inserts[size_t(q)];
            insertInput(te);
            if (!in.on) continue;
            const double mix = std::clamp(in.mix, 0.f, 100.f) / 100;
            auto wetDry = [&](double r2) { const double a = (1 - mix) + mix * std::sqrt(std::max(0.0, r2)); return a * a; }; // (correlated: amplitudes add)
            if (in.type == INS_GATE) {
                const double duty = double(__builtin_popcount(unsigned(in.steps) & 0xFFFFu)) / 16, depth = std::clamp(in.p[1], 0.f, 100.f) / 100;
                const double closed = (1 - mix) + mix * (1 - depth);
                const double g = duty + (1 - duty) * closed * closed;
                for (float& x : te.bins) x = float(x * g);
            } else if (in.type == INS_DRIVE) {
                // Insert.cpp: x drive into a soft clip, x 1/sqrt(drive) x 1.6 x level after, through its tone
                const double drive = 1 + std::clamp(in.p[0], 0.f, 100.f) / 100 * 24, lev = std::clamp(in.p[3], 0.f, 100.f) / 100 * 1.6;
                const double post = 1.6 * 1.6 * lev * lev / drive;
                const bool tone = !toned.empty() && !toneUsed;
                toneUsed |= tone;
                for (size_t b = 0; b < nb; ++b) { float& x = te.bins[b]; if (x <= 0) continue; const double ms = x * toMs; x = float(x * wetDry(saturate(ms, drive * drive, 1, fromDb10(crestDb), c.knee) * post / ms * (tone ? toned[b] : 1.f))); }
            } else if (in.type == INS_CRUSHER) {
                // x drive (1..7) into the soft clip, quantised to its steps (their noise: a step squared over 12), its tone
                const double drive = 1 + std::clamp(in.p[2], 0.f, 100.f) / 100 * 6;
                const double steps = s88m::pow(2.0, 1 + (1 - std::clamp(in.p[0], 0.f, 100.f) / 100) * 14), qn = 1 / (steps * steps) / 12;
                const bool tone = !toned.empty() && !toneUsed;
                toneUsed |= tone;
                for (size_t b = 0; b < nb; ++b) { float& x = te.bins[b]; if (x <= 0) continue; const double ms = x * toMs; x = float(x * wetDry((saturate(ms, drive * drive, 1, fromDb10(crestDb), c.knee) * (tone ? toned[b] : 1.f) + qn) / ms)); }
            } else if (in.type == INS_COMPRESSOR && in.key >= 0) {
                // (keyed by another part, section 35: it ducks with the key, worked out once every track is: deskPass)
            } else if (in.type == INS_COMPRESSOR) {
                // its detector (half peak, half mean square) at a beat's level and crest; the curve and the makeup
                const double thr = dyn::thresholdDb(in.p[0]), rat = dyn::ratio(in.p[1]), mk = dyn::makeupDb(float(thr), float(rat));
                for (float& x : te.bins) { if (x <= 0) continue; const double lvl = db10(x * toMs) + 0.5 * crestDb + (drums ? c.compDetK : c.compDet); x = float(x * wetDry(fromDb10(dyn::compGainDb(float(lvl), float(thr), float(rat)) + mk))); }
            } else if (in.type == INS_TRANSIENT) {
                const double db = (dyn::transientAmount(in.p[0]) * c.trA + dyn::transientAmount(in.p[1]) * c.trS) * (drums ? 1.0 : 0.5) + dyn::outputDb(in.p[3]);
                for (float& x : te.bins) x = float(x * wetDry(fromDb10(db)));
            } else if (in.type == INS_FUZZ) {
                // (17.4) two clipped stages of 2..60 times: what comes out is LEVEL's, not the input's (x 0.5 after the tone
                // stack); a beat under its expander's -70 dBFS stays quiet
                const double lev = std::clamp(in.p[3], 0.f, 100.f) / 100 * 0.5, top = fromDb10(c.fuzzDb) * lev * lev;
                for (float& x : te.bins) { if (x <= 0) continue; const double ms = x * toMs; if (db10(ms) < -70) { x = float(x * (1 - mix) * (1 - mix)); continue; } x = float(x * wetDry(top / ms)); }
            } else if (in.type == INS_DOUBLER) {
                // (17.4) the part a second time, uncorrelated with itself (late, its speed wandering): on a mono part about
                // +1.9 dB at MIX 100 (the 0.72 of each side against the two of them)
                const double g = 1 + mix * (fromDb10(c.doublerDb) - 1);
                for (float& x : te.bins) x = float(x * g);
            } else if (in.type == INS_WAH && !meter()) {
                // (FxPack.cpp wah) a resonant band-pass (x 2.2) and a quarter of its low-pass, centred at 250 x 12^POS Hz: what
                // it passes is where the pedal sits against the part's spectrum (heel on a low part: louder; toe: quieter).
                // ENV UP/DOWN move POS by RANGE with the part's level (its peak, -45 to -5 dBFS). The model alone only: with the
                // meter the excerpt hears the WAH, and a correction from 20 s carries only for a level that does not move with them
                const int mode = std::clamp(int(in.p[0] / 100 * 3), 0, 2);
                const double pos0 = std::clamp(in.p[1], 0.f, 100.f) / 100, range = std::clamp(in.p[2], 0.f, 100.f) / 100, wq = 1.5 + 9 * std::clamp(in.p[3], 0.f, 100.f) / 100;
                auto gainAt = [&](double e01) {
                    const double pos = std::clamp(mode == 1 ? pos0 + range * e01 : mode == 2 ? pos0 - range * e01 : pos0, 0.0, 1.0), fc = 250 * s88m::pow(12.0, pos);
                    double a2 = 0, w = 0;
                    for (int b = 0; b < NB; ++b) {
                        if (te.spec.k[b] <= 0) continue;
                        double m = 0;
                        for (int i = 0; i < 4; ++i) {
                            const double x = bandLo(b) * s88m::pow(2.0, (i + 0.5) / 4) / fc, d = (1 - x * x) * (1 - x * x) + x * x / (wq * wq);
                            m += (2.2 * 2.2 * (x * x / (wq * wq)) + 0.25 * 0.25) / d / 4; // (the band-pass normalised to 1 at its peak, the low-pass beside it)
                        }
                        a2 += te.spec.k[b] * m; w += te.spec.k[b];
                    }
                    return w > 0 ? a2 / w : fromDb10(-4);
                };
                double gq[11];
                for (int i = 0; i <= 10; ++i) gq[i] = mode ? gainAt(i / 10.0) : (i ? gq[0] : gainAt(0));
                for (float& x : te.bins) {
                    if (x <= 0) continue;
                    const double e01 = std::clamp((db10(x * toMs) + 0.5 * crestDb + 45) / 40, 0.0, 1.0), xi = e01 * 10;
                    const int i0 = std::min(9, int(xi));
                    x = float(x * wetDry(gq[i0] + (gq[i0 + 1] - gq[i0]) * (xi - i0)));
                }
            } else if (in.type >= INS_HARMONIZER) { // ---- the effects pack (section 37): its level at its MIX (packLevel)
                const double g = fromDb10(insertLevelDb(in));
                for (float& x : te.bins) x = float(x * g);
            }
        }
        insertInput(te); // (after the last)
        insertShape(tr, te.spec);
        if (tr.width != 100) { // (17.4) WIDTH: the side's power times (width/100)^2, the mono sum as it was
            const double sd = sideShare(tr, c), w = std::clamp(double(tr.width), 0.0, 200.0) / 100, g = (1 - sd) + sd * w * w;
            for (float& x : te.bins) x = float(x * g);
        }
        // the trim and compensation, the LEVEL lanes (time-weighted), the strip
        const double k = fromDb10(trackGainDb(tr, comp)) * lv * lv * panPow * fromDb10(eqDb) * groupPow(s, tr, te.spec.k); // (section 35: and its GROUP's strip)
        double before = 0, after = 0;
        for (size_t b = 0; b < nb; ++b) {
            const double x = te.bins[b] * k;
            before += x;
            te.bins[b] = float(x * std::max(0.0, 1 + laneW[b]));
            after += te.bins[b];
            te.laned |= laneW[b] != 0;
        }
        te.laneDb = te.laned && before > 0 && after > 0 ? db10(after / before) : 0;
        double act = 0;
        te.activeDb = gated(te.bins, 0, &act);
        te.activity = act;
        te.poly = noteSecs / std::max(B, act * double(nb) * B);
        te.sounds = te.activeDb > -70;
        double sum = 0;
        for (float x : te.bins) sum += x;
        te.meanDb = db10(sum / double(nb));
        std::vector<double> active;
        for (float x : te.bins) if (db10(x) > te.activeDb - 20) active.push_back(db10(x));
        te.drDb = active.size() > 2 ? pct(active, 95) - pct(active, 10) : 0;
        te.velLo = pct(vels, 10); te.velHi = pct(vels, 90);
        // (loudness to a channel's mean square in dBFS, L = R: + 0.691 - 3.01; then the crest)
        te.peakDb = te.sounds ? (active.empty() ? te.activeDb : pct(active, 99)) + 0.691 - 3.01 + c.crest[te.role] : -100;
        te.refDb = drums || tr.mode == MODE_AUDIO ? -100 : patchLoudness(tr.patch, bank, 48, c);
    }
    deskPass(s, c, out, nb, B); // (section 35: the keyed dynamics and the GROUPs' compressors)
    // the master: the tracks and their sends' returns, the master level and the song's trim
    std::vector<float> bus(nb, 0.f), pk(nb, 0.f);
    for (int t = 0; t < s.nTracks; ++t) {
        const Track& tr = s.tracks[size_t(t)];
        const double fx = chainReturnPower(s, tr.sends, false); // (17.4: the chain, each slot's own gain)
        const double f = 1 + fx * fromDb10(c.fx), cr = fromDb10(c.crest[out.tracks[size_t(t)].role]);
        for (size_t b = 0; b < nb; ++b) { bus[b] += float(out.tracks[size_t(t)].bins[b] * f); pk[b] += float(out.tracks[size_t(t)].bins[b] * cr); }
    }
    out.levelDb = 20 * s88m::log10(std::max(1e-3, double(s.master) / 100 * MASTER_GAIN));
    out.ceiling = s.mix.limiter ? double(s.mix.ceiling) : 100.0;
    // the peaks, as dBFS: a beat's power summed with each track's crest, loudness to a channel's mean square
    for (float& x : pk) x = float(x * fromDb10(0.691 - 3.01));
    out.bus = std::move(bus);
    out.pk = std::move(pk);
    out.masterDb = masterAt(out, s.mix.gain, c);
    std::vector<double> pks;
    for (size_t b = 0; b < nb; ++b) if (out.bus[b] > 0) pks.push_back(db10(out.pk[b]) + out.levelDb + s.mix.gain);
    out.peakP99 = pks.empty() ? -100 : pct(pks, 99);
    return out;
}

double masterAt(const SongEst& e, double gainDb, const Calib& c) {
    const double mg = e.levelDb + gainDb;
    std::vector<float> lim(e.bus.size(), 0.f);
    for (size_t b = 0; b < e.bus.size(); ++b) { const double over = e.bus[b] > 0 ? std::max(0.0, db10(e.pk[b]) + mg - e.ceiling) : 0.0; lim[b] = float(e.bus[b] * fromDb10(-over)); }
    return gated(lim, 0) + mg + c.master;
}

// a reverb's energy against a mid-size hall's, dB: its impulse response's energy by type and its first parameter (SIZE,
// DECAY or GATE TIME), measured offline through the DSP (build/s88genreeval --fxgrid, docs/STELLATE88.md 25). A ROOM gives
// back 5 dB less than a HALL; a GATED room 6 dB more: SMART MIX's space had them alike and missed by as much
double reverbEnergyDb(const FxSlot& x, int rev);

// ---- the effects pack (section 37): what each does to a level. The constants are measured (tests/s88fxpack.cpp prints
// each against what the DSP does to a chord at -18 dBFS); the parameters' parts are the programs' own arithmetic.
PackLevel packLevel(int type, const float* p) {
    auto u = [&](int q) { return std::clamp(double(p[q]), 0.0, 100.0) / 100; };
    auto pk = [&](int q, int n) { return std::clamp(int(std::lround(p[q])), 0, n - 1); };
    auto db = [](double d) { return s88m::pow(10.0, d / 10); };
    PackLevel r;
    r.known = true;
    switch (type) {
    case INS_HARMONIZER: {
        const double sp = u(3);
        if (pk(1, 3) == 2) r.wet = 0.62 * 0.62 * (1 + (1 - sp) * (1 - sp)); // (two voices, nearly alike)
        else r.wet = 0.8 * (1 + (1 - sp) * (1 - sp)) / 2; // (the windows' crossfades lose a little)
        r.correlated = false;
        break;
    }
    case INS_VOCODER: r.wet = db(0); r.correlated = false; break;
    case INS_SPRING: r.wet = db(-3 + 6 * (u(1) - 0.5)); r.correlated = false; break;
    case INS_ROTARY: r.wet = db(0.5); r.correlated = false; break;
    case INS_WAH: r.wet = db(-4); break;
    case INS_TREMOLO: {
        const double d = u(2);
        r.wet = pk(0, 3) == 2 ? 1 : (1 - d / 2) * (1 - d / 2) + d * d / 8 * 1.25; // (the mean of the gain's square: an optical cell's squared sine)
        break;
    }
    case INS_EXCITER: r.wet = db(0.4 * u(2) * (1 + u(1))); break;
    case INS_FORMANT: r.wet = db(-7.5); break;
    case INS_DEESSER: r.wet = pk(3, 2) ? db(-30) : 1; r.correlated = !pk(3, 2); break;
    case INS_RINGMOD: r.wet = 0.5 + 0.45 * u(3); r.correlated = false; break;
    case INS_DIMENSION: r.wet = db(0.7 * u(1)); break;
    case INS_TAPE: r.wet = 1; break;
    case INS_RESONATOR: r.wet = db(8); r.correlated = false; break; // (a part in tune with it rings: more than noise would)
    case INS_VINYL: r.wet = 1; break;
    case INS_LOFI: { static const double M[3] = { 2, 0.5, -2 }; r.wet = db(M[pk(0, 3)]); r.correlated = false; break; }
    // the doomed workstation's (section 37.1): the dry is in them, the repeats add their power (each repeat's gain
    // squared, a side's share), the rest what they do to a held part
    case INS_PINGPONG2: {
        const double d = 0.55 + 0.4 * u(2), side = (1 + (1 - u(3)) * (1 - u(3))) / 2;
        double e = 0;
        if (pk(0, 3) == 0) for (int k = 0; k < 16; ++k) e += s88m::pow(d, k);
        else for (int k = 0; k < 12; ++k) e += s88m::pow(d, 2 * (k + 1));
        r.wet = 1 + e * side * (pk(0, 3) == 2 ? 0.85 : 1);
        break;
    }
    case INS_MAILECHO: {
        const double fb = 0.3 + 0.6 * u(1);
        double e = 0;
        for (int g = 1; g <= 6; ++g) e += s88m::pow(fb, 2 * g);
        r.wet = 1 + e * 0.8;
        break;
    }
    case INS_WIDER: r.wet = pk(2, 2) ? 1 - 0.95 * u(0) : 1 - 0.95 * u(0) * 0.15; break;
    case INS_SPONSOR: {
        static const double EVERY[4] = { 16, 32, 64, 128 }, LEN[3] = { 4, 8, 16 };
        const double f = std::min(1.0, LEN[pk(2, 3)] / EVERY[pk(0, 4)]);
        r.wet = 1 - f + f * s88m::pow(10.0, -3 * u(1));
        break;
    }
    case INS_LAUGH: r.wet = 1; break; // (the audience now and then: not the part's level)
    case INS_VHS: r.wet = db(-0.5); break;
    case INS_AUTOTALENT: r.wet = 0.8; r.correlated = false; break;
    case INS_SHOEBOX: { // the hall as Insert.cpp sets it, swelled after each note (Doomed::swell): the swell holds it at the
        // note's peak times RISE times the swell's shape. Fitted in s88doomed, on a part with a note every 0.75 s: the shape's
        // mean square over 0.75 s, RISE's dB once (not twice: the gain's glide and its limits take the rest), +12.3 dB
        const float h[4] = { 60 + 0.4f * float(std::clamp(double(p[0]), 0.0, 100.0)), 0, p[3], 80 };
        r = packLevel(INS_HALL, h);
        const double secs = 0.2 + 2.8 * u(1), T = 0.75;
        double ms = 0;
        for (int i = 0; i < 64; ++i) {
            const double x = (i + 0.5) / 64 * T / secs, sh = x < 1 ? x * x * (3 - 2 * x) : s88m::exp(-(x - 1) * 1.5);
            ms += sh * sh / 64;
        }
        r.wet = std::max(r.wet, db(1.2 * u(2) * 10 + 12.3) * ms);
        break;
    }
    default: {
        const int fx = insertSendFx(type);
        if (fx == FX_OFF) { r.known = false; r.wet = 1; break; }
        FxSlot x; x.type = fx;
        for (int q = 0; q < 4; ++q) x.p[q] = p[q];
        r.correlated = false;
        if (isReverbFx(fx)) r.wet = RETURN_GAIN * RETURN_GAIN * db(fitted().fx) * db(reverbEnergyDb(x, DSP_REV_B) - 9);
        else if (fx == FX_ECHO || fx == FX_PINGPONG || fx == FX_TAPE) { const double fb = u(1) * (fx == FX_TAPE ? TAPE_FB_SCALE : ECHO_FB_SCALE); r.wet = RETURN_GAIN * RETURN_GAIN * 2.0 / (1 - fb * fb); } // (a held part's repeats add to it)
        else if (fx == FX_ENSEMBLE) r.wet = db(0);
        else { r.wet = db(0); r.correlated = true; } // FLANGER, PHASER: the dry and the swept copy, at half
        break;
    }
    }
    return r;
}
double insertLevelDb(const InsertSlot& in) {
    const PackLevel r = packLevel(in.type, in.p);
    if (!r.known) return 0;
    const double m = std::clamp(double(in.mix), 0.0, 100.0) / 100;
    const double pw = r.correlated ? s88m::pow((1 - m) + m * std::sqrt(r.wet), 2) : (1 - m) * (1 - m) + m * m * r.wet;
    return 10 * s88m::log10(std::max(1e-12, pw));
}
double packSendDb(const FxSlot& x) {
    float p[4] = { x.p[0], x.p[1], x.p[2], x.p[3] };
    switch (x.type) {
    case FX_SPRING: return 10 * s88m::log10(packLevel(INS_SPRING, p).wet);
    case FX_HARMONIZER: return 10 * s88m::log10(packLevel(INS_HARMONIZER, p).wet);
    case FX_ROTARY: return 10 * s88m::log10(packLevel(INS_ROTARY, p).wet);
    case FX_DIMENSION: return 3; // (it carries the dry)
    case FX_RESONATOR: return 0;
    default: return 0;
    }
}

// A reverb's energy from its program (docs/ENGINE-REVIEW.md change 6): a unit impulse into both sides of the send
// slot's own processor (FxSlotProc, at 48 kHz, the revision's program), its output's power summed until the tail has
// died (60 dB under what has come out, or 12 s); dB of the sides' mean. Remembered by (type, revision, the four
// parameters to a step): a setting's first call renders 5 to 40 ms, later ones nothing. On the message thread (SMART
// MIX's), never the audio thread. REVERB_ESTIMATE_DB (SmartMix.h) is the one correction kept: the table this replaced
// added 9 dB to its energies, fitted against the corpus (without it the estimate had a hall's wet 4 dB under the
// engine's). Measured, the table was this impulse's energy at DAMPING 50 to 0.05 dB, every type it had, every size; so
// the 9 dB stays, and the answers move only where the table was wrong: DAMPING away from 50 (a dark hall up to 2.9 dB
// under it), a SPRING (the table took it as a HALL of its LENGTH: about 2 dB more), REVERSE (the table had 0 dB: now
// about 3.7) and rev C's SHIMMER.
double reverbEnergyDb(const FxSlot& x, int rev) {
    if (!isReverbFx(x.type)) return 0;
    static std::mutex mu;
    static std::unordered_map<uint64_t, double> memo;
    uint64_t key = uint64_t(x.type) * 4 + uint64_t(rev & 3);
    for (int q = 0; q < 4; ++q) key = key * 1009 + uint64_t(std::lround(std::clamp(double(x.p[q]), 0.0, 100.0) * 10));
    std::lock_guard<std::mutex> lock(mu);
    if (auto it = memo.find(key); it != memo.end()) return it->second;
    static std::unique_ptr<FxSlotProc> proc;
    constexpr double SR = 48000;
    constexpr int B = 512;
    if (!proc) { proc = std::make_unique<FxSlotProc>(); proc->prepare(SR); }
    FxSlot sl = x;
    sl.ret = 100; sl.feed = 0;
    proc->reset();
    proc->set(sl, 120, rev);
    proc->reset();
    std::vector<float> inL(B, 0.f), inR(B, 0.f), oL(B), oR(B);
    double e = 0;
    for (int b = 0; b < int(12 * SR / B); ++b) {
        if (b == 0) inL[0] = inR[0] = 1.f;
        else if (b == 1) inL[0] = inR[0] = 0.f;
        proc->process(inL.data(), inR.data(), oL.data(), oR.data(), B);
        double eb = 0;
        for (int i = 0; i < B; ++i) eb += 0.5 * (double(oL[size_t(i)]) * oL[size_t(i)] + double(oR[size_t(i)]) * oR[size_t(i)]);
        e += eb;
        if (b * B > SR / 2 && eb < e * 1e-6 / 100) break; // (a block's power 60 dB under the energy so far, past the pre-delay)
    }
    const double d = 10 * s88m::log10(std::max(e, 1e-12)) + REVERB_ESTIMATE_DB;
    memo[key] = d;
    return d;
}

// ---- the DSP-88's chain and the strip's width (17.4)
double slotGainDb(const Song& s, int k) {
    const FxSlot& x = s.fx[size_t(k)];
    switch (x.type) {
    case FX_ECHO: case FX_PINGPONG: case FX_TAPE: { // (Reverb.cpp: FEEDBACK x 0.85, a TAPE ECHO's x 0.95; its repeats' power)
        const double fb = std::clamp(double(x.p[1]), 0.0, 100.0) / 100 * (x.type == FX_TAPE ? TAPE_FB_SCALE : ECHO_FB_SCALE);
        return db10(1 / std::max(0.05, 1 - fb * fb));
    }
    case FX_ENSEMBLE: return s.machine.dsp == DSP_REV_C ? -0.8 : 0;
    default: return isReverbFx(x.type) ? reverbEnergyDb(x, s.machine.dsp) : 0;
    }
}
void chainOut(const Song& s, const float* sends, double* out) {
    double in[numFx];
    for (int k = 0; k < numFx; ++k) { in[k] = s88m::pow(double(sends[k]) / 100, 2); out[k] = 0; }
    int from = -1;
    for (int i = 0; i < numFx; ++i) {
        const int k = std::clamp(s.fxOrder[i], 0, numFx - 1);
        if (s.fx[size_t(k)].type == FX_OFF) continue;
        if (from >= 0) in[k] += out[from] * s88m::pow(double(s.fx[size_t(from)].feed) / 100, 2); // (the slot before it that is on, by its FEED)
        out[k] = in[k] * fromDb10(slotGainDb(s, k));
        from = k;
    }
}
double chainReturnPower(const Song& s, const float* sends, bool onlyReverbs) {
    double out[numFx], fx = 0;
    chainOut(s, sends, out);
    for (int k = 0; k < numFx; ++k) if (s.fx[size_t(k)].type != FX_OFF && (!onlyReverbs || isReverbFx(s.fx[size_t(k)].type))) fx += out[k] * s88m::pow(s.fx[size_t(k)].ret / 100 * RETURN_GAIN, 2);
    return fx;
}
double sideShare(const Track& tr, const Calib& c) {
    double sd = 0;
    if (tr.mode == MODE_DRUMS) { // a kit: its pads' pans (each pad's carriers', squared: how far from the middle)
        double a = 0; int n = 0;
        for (const Patch& P : tr.kit) for (const Op& o : P.ops) if (o.type != OP_OFF) { a += s88m::pow(std::clamp(double(o.pan), -100.0, 100.0) / 100, 2); ++n; }
        sd = n ? c.side * a / n : 0;
    } else { // a patch: its unison spread (patch.width) where a carrier has voices to spread, its carriers' own pans
        bool uni = false; double pan = 0; int n = 0;
        for (const Op& o : tr.patch.ops) if (o.type != OP_OFF) { uni |= o.unison > 1; pan += s88m::pow(std::clamp(double(o.pan), -100.0, 100.0) / 100, 2); ++n; }
        sd = c.side * ((uni ? std::clamp(double(tr.patch.width), 0.0, 100.0) / 100 : 0) + (n ? pan / n : 0));
    }
    for (int q = 0; q < tr.nInserts; ++q) { const InsertSlot& in = tr.inserts[size_t(q)]; if (in.on && in.type == INS_DOUBLER) sd += 0.5 * std::clamp(double(in.p[2]), 0.0, 100.0) / 100 * std::clamp(double(in.mix), 0.0, 100.0) / 100; }
    return std::clamp(sd, 0.0, 0.8);
}

namespace {
Json mixLevels(const Song& s, const Json& doc, const Bank& bank, const Json& opts, const SongEst& e, const SongEst& e0, const Song& pre, Json ops,
               const std::vector<Json>& perTrack, const Json& eqNotes, bool levels, const double* tgt, double perc, const Json& prof);
}
Json smartMix(const Song& s, const Json& doc, const Bank& bank, const Json& opts) {
    const double secs = opts["seconds"].num(0);
    std::map<std::tuple<int, long, long>, Shape> cache; // (the spectra, worked out once for the call's estimates)
    struct Use { std::map<std::tuple<int, long, long>, Shape>* was; explicit Use(std::map<std::tuple<int, long, long>, Shape>* c) : was(spectrumCache) { spectrumCache = c; } ~Use() { spectrumCache = was; } } use(&cache);
    const SongEst e0 = estimate(s, bank, fitted(), secs);
    const SongEst& e = e0; // (the places below are worked out on the song as it came; the EQ and inserts change it after)
    // where each role sits in the mix (LU, relative): the leveller's (tools/level_presets.cpp), or a genre's profile
    // (opts.profile = {roleTargets: {DRUMS, BASS, LEAD, PAD, KEYS, VOX, PERC, FX: dB}, drums: dB more for the drums and
    // the percussion, space: dB of the reverbs' returns against the dry mix}; a role it leaves out keeps the leveller's)
    double tgt[ROLE_COUNT];
    for (int r = 0; r < ROLE_COUNT; ++r) tgt[r] = ROLE_TARGET_DB[r];
    double perc = 0;
    const Json& prof = opts["profile"];
    if (prof.isObject()) {
        // roleTargets: the places themselves; roleTargetsDb (or roleDb, the band's genre profiles: ui/stellate.js
        // B.MIX_PROFILES): offsets on the leveller's places. Names either case: DRUMS BASS LEAD PAD KEYS VOX|VOICE PERC FX|OTHER
        const Json& rt = prof["roleTargets"];
        const Json& ro = prof["roleTargetsDb"].isObject() ? prof["roleTargetsDb"] : prof["roleDb"];
        double percOff = 0;
        bool percSet = false;
        auto take = [&](std::initializer_list<const char*> names, double& to, bool* set = nullptr) {
            for (const char* k : names) {
                std::string lo = k;
                for (char& ch : lo) ch = char(std::tolower(static_cast<unsigned char>(ch)));
                if (rt[k].isNumber()) { to = rt[k].num(); if (set) *set = true; }
                else if (rt[lo].isNumber()) { to = rt[lo].num(); if (set) *set = true; }
                if (ro[k].isNumber()) to += ro[k].num(); else if (ro[lo].isNumber()) to += ro[lo].num();
            }
        };
        take({ "DRUMS" }, tgt[ROLE_DRUMS]); take({ "BASS" }, tgt[ROLE_BASS]); take({ "LEAD" }, tgt[ROLE_LEAD]); take({ "PAD" }, tgt[ROLE_PAD]);
        take({ "KEYS" }, tgt[ROLE_KEYS]); take({ "VOX", "VOICE" }, tgt[ROLE_VOICE]); take({ "FX", "OTHER" }, tgt[ROLE_OTHER]);
        perc = tgt[ROLE_DRUMS];
        take({ "PERC" }, percOff, &percSet);
        if (percSet) perc = percOff;
        const double dr = prof["drums"].isNumber() ? prof["drums"].num() : 0; // (a number: the drums up; the band's object: its drums' production)
        tgt[ROLE_DRUMS] += dr; perc += dr;
    } else perc = tgt[ROLE_DRUMS];
    // the arrangement (a 1988 engineer's card, Paul 2026-12-09: "the old one could have gotten smarter"): with fewer parts
    // nothing masks the supporting ones, so the keys, the pads and the rest come forward, half a dB a part under six, at most
    // 1.5 (a trio's piano, a quartet's guitar); a full arrangement keeps the table's places. opts.arrangement 0: off
    int parts = 0;
    for (int t = 0; t < s.nTracks; ++t) parts += e.tracks[size_t(t)].sounds && !s.tracks[size_t(t)].mute;
    const double sparse = opts["arrangement"].isNumber() && opts["arrangement"].num() == 0 ? 0 : std::clamp(0.5 * (6 - parts), 0.0, 1.5);
    for (int r : { ROLE_PAD, ROLE_KEYS, ROLE_OTHER }) tgt[r] += sparse;
    // a drum track named PERC (or a second drum track) takes the PERC target
    int firstDrums = -1;
    for (int t = 0; t < s.nTracks; ++t) if (e.tracks[size_t(t)].role == ROLE_DRUMS && e.tracks[size_t(t)].sounds && s.tracks[size_t(t)].name.find("PERC") == std::string::npos) { firstDrums = t; break; }
    auto offsetOf = [&](int t) {
        const int role = e.tracks[size_t(t)].role;
        if (role == ROLE_DRUMS && (s.tracks[size_t(t)].name.find("PERC") != std::string::npos || (firstDrums >= 0 && t != firstDrums))) return perc;
        return tgt[std::clamp(role, 0, ROLE_COUNT - 1)];
    };
    // (SmartEq.h) the inserts, then the EQ, on the song as it came; the levels then on the song as they leave it (their
    // loudness changes in the estimate). opts.eq / opts.inserts / opts.levels false: that part left alone
    const auto on = [&](const char* k) { return !(opts[k].isNumber() && opts[k].num() == 0); };
    Json ops = Json::array();
    std::vector<Json> perTrack(size_t(s.nTracks), Json::object());
    Json eqNotes = Json::object();
    Song pre = s;
    {
        PlanIn in { s, doc, e0, prof, {} };
        for (int t = 0; t < s.nTracks; ++t) in.offsetDb.push_back(offsetOf(t));
        if (on("inserts")) dynPlan(in, pre, ops, perTrack);
        if (on("eq")) eqPlan(in, pre, ops, perTrack, eqNotes);
    }
    // (again only the tracks whose inserts changed; a new EQ alone is its gain on the track's spectrum, as estimate has it)
    std::vector<double> keep(size_t(s.nTracks), 1.0);
    for (int t = 0; t < s.nTracks; ++t) keep[size_t(t)] = fromDb10(eqLoudDb(pre.tracks[size_t(t)].eq, e0.tracks[size_t(t)].spec.k) - eqLoudDb(s.tracks[size_t(t)].eq, e0.tracks[size_t(t)].spec.k));
    for (const auto& op : ops.items()) if (op["path"][size_t(0)].str("") == "tracks" && op["path"][size_t(2)].str("") == "inserts") keep[size_t(op["path"][size_t(1)].integer())] = -1;
    SongEst e1 = ops.size() ? estimate(pre, bank, fitted(), secs, &e0, &keep) : e0;
    // the excerpt (Paul, 2026-12-08; spec 17.5): an insert is reckoned, and the reckoning cannot know what an insert that
    // hangs on its input's level does, or the state a lane leaves it in from the pattern before. So, with the meter on,
    // the song as SMART MIX leaves its inserts and EQ is played from its start for up to EXCERPT seconds, on an engine of
    // its own, and each track with an insert is heard: what it measures against what the model says for the same seconds
    // moves that track's estimate before the levels are worked out. Remembered by the song and the ops (a second call: nothing)
    Meter* mtr = meter();
    if (mtr != nullptr && on("excerpt")) {
        constexpr double EXCERPT = 20;
        const double xs = std::min(EXCERPT, e0.seconds);
        auto active = [](const InsertSlot& in) { return in.on && in.type != INS_OFF; };
        std::vector<int> which;
        for (int t = 0; t < pre.nTracks; ++t) {
            const Track& tr = pre.tracks[size_t(t)];
            bool any = false;
            for (int q = 0; q < tr.nInserts; ++q) any = any || active(tr.inserts[size_t(q)]);
            if (tr.mode == MODE_DRUMS) for (const Patch& P : tr.kit) any = any || active(P.strip.insert);
            if (any && !tr.mute && e1.tracks[size_t(t)].sounds) which.push_back(t);
        }
        if (xs >= 4 && !which.empty()) {
            uint64_t h = 1469598103934665603ull;
            for (const std::string& part : { doc.dump(), ops.dump(), std::to_string(xs) }) { for (unsigned char ch : part) h = (h ^ ch) * 1099511628211ull; h = (h ^ 0xFF) * 1099511628211ull; }
            auto found = mtr->excerptCorr.find(h);
            if (found == mtr->excerptCorr.end()) {
                // (only what those tracks need is played: they, and the tracks that key their inserts; a silent track keys as a
                // muted one does, spec 35, so the others are emptied of notes rather than taken out, and keep their places)
                std::vector<bool> need(size_t(pre.nTracks), false);
                auto keyOf = [&](const InsertSlot& in) { if (active(in) && in.key >= 0 && in.key < pre.nTracks) need[size_t(in.key)] = true; };
                for (int t : which) {
                    need[size_t(t)] = true;
                    const Track& tr = pre.tracks[size_t(t)];
                    for (int q = 0; q < tr.nInserts; ++q) keyOf(tr.inserts[size_t(q)]);
                    if (tr.mode == MODE_DRUMS) for (const Patch& P : tr.kit) keyOf(P.strip.insert);
                }
                Song play = pre;
                for (int t = 0; t < play.nTracks; ++t) {
                    if (need[size_t(t)]) continue;
                    Track& tr = play.tracks[size_t(t)];
                    tr.mute = 1;
                    for (Pattern& pt : tr.patterns) { pt.notes.clear(); pt.mangles.clear(); pt.subs.clear(); }
                }
                const std::vector<double> heard = mtr->excerpt(play, xs, h);
                const SongEst ex = estimate(pre, bank, fitted(), xs);
                std::vector<double> corr(size_t(pre.nTracks), 0.0);
                for (int t : which) {
                    const TrackEst& x = ex.tracks[size_t(t)];
                    if (size_t(t) >= heard.size() || heard[size_t(t)] < -60 || !x.sounds) continue; // (not in the excerpt: as reckoned)
                    corr[size_t(t)] = std::clamp(heard[size_t(t)] - x.activeDb, -12.0, 12.0);
                }
                found = mtr->excerptCorr.insert_or_assign(h, std::move(corr)).first;
            }
            for (int t : which) {
                const double corr = found->second[size_t(t)];
                if (corr == 0) continue;
                TrackEst& y = e1.tracks[size_t(t)];
                const float f = float(fromDb10(corr));
                for (float& b : y.bins) b *= f;
                y.activeDb += corr; y.meanDb += corr; y.peakDb += corr;
                perTrack[size_t(t)].set("excerpt", std::round(corr * 10) / 10);
            }
        }
    }
    return mixLevels(s, doc, bank, opts, e1, e0, pre, std::move(ops), perTrack, eqNotes, on("levels"), tgt, perc, prof);
}

namespace {
// the levels and the master (SMART MIX as it was before the EQ): e the song's estimate with its new EQ and inserts (pre)
Json mixLevels(const Song& s, const Json& doc, const Bank& bank, const Json& opts, const SongEst& e, const SongEst& e0, const Song& pre, Json ops,
               const std::vector<Json>& perTrack, const Json& eqNotes, bool levels, const double* tgt, double perc, const Json& prof) {
    const double target = opts["target"].num(-14), limit = opts["limit"].num(3), headroom = opts["headroom"].num(-3), secs = opts["seconds"].num(0);
    int firstDrums = -1;
    for (int t = 0; t < s.nTracks; ++t) if (e.tracks[size_t(t)].role == ROLE_DRUMS && e.tracks[size_t(t)].sounds && s.tracks[size_t(t)].name.find("PERC") == std::string::npos) { firstDrums = t; break; }
    auto offsetOf = [&](int t) {
        const int role = e.tracks[size_t(t)].role;
        if (role == ROLE_DRUMS && (s.tracks[size_t(t)].name.find("PERC") != std::string::npos || (firstDrums >= 0 && t != firstDrums))) return perc;
        return tgt[std::clamp(role, 0, ROLE_COUNT - 1)];
    };
    std::vector<double> anchors;
    for (int t = 0; t < s.nTracks; ++t) if (e.tracks[size_t(t)].sounds) anchors.push_back(e.tracks[size_t(t)].activeDb - offsetOf(t));
    double A = pct(anchors, 50);
    // a track that should come up but is at the top of its fader brings the others down instead
    double shortfall = 0;
    for (int t = 0; t < s.nTracks; ++t) {
        const TrackEst& x = e.tracks[size_t(t)];
        if (!x.sounds) continue;
        int top = 0;
        if (x.laned) for (const Pattern& pt : s.tracks[size_t(t)].patterns) for (const LaneDef& l : pt.lanes) if (l.on && l.dst == LD_LEVEL) for (int v : l.vals) top = std::max(top, v);
        const double up = (A + offsetOf(t)) - x.activeDb - 1.0, room = top > 0 ? 20 * s88m::log10(127.0 / top) : 20 * s88m::log10(100 / std::max(1.0, double(s.tracks[size_t(t)].level)));
        if (up > 0.5) shortfall = std::max(shortfall, up - room);
    }
    A -= std::min(24.0, shortfall); // (the others come down and the master's trim brings the song back up: a fader never past 100)
    Json tracks = Json::array();
    Song after = pre;
    for (int t = 0; t < s.nTracks; ++t) {
        const Track& tr = s.tracks[size_t(t)];
        const TrackEst& x = e.tracks[size_t(t)];
        double delta = 0;
        std::string why = tr.mute ? "muted" : !x.sounds ? "silent" : "within";
        if (x.sounds && levels) {
            const double off = x.activeDb - (A + offsetOf(t));
            if (std::fabs(off) > 1.5) { delta = -deadBandMove(off); why = off > 0 ? "down" : "up"; } // toward the dead band (Mix.h deadBandMove)
            // peaky: headroom at the strip
            if (x.peakDb + delta > headroom) { delta = headroom - x.peakDb; why = "headroom"; }
        }
        // a track with LEVEL lanes plays at their values where they hold (Process.cpp): they move with the fader, by as
        // much (at most to 127, the fader's 100); what it plays at, before and after, is reported (levelNow, levelWant:
        // its fader's equal over the window)
        int laneTop = 0;
        if (x.laned) for (const Pattern& pt : tr.patterns) for (const LaneDef& l : pt.lanes) if (l.on && l.dst == LD_LEVEL) for (int v : l.vals) laneTop = std::max(laneTop, v);
        double g = s88m::pow(10.0, delta / 20);
        if (laneTop > 0 && laneTop * g > 127) { g = std::max(1.0, 127.0 / laneTop); if (why == "up") why = "at the top"; }
        double lv = double(tr.level) * (x.laned ? g : s88m::pow(10.0, delta / 20));
        if (lv > 100) { lv = std::max(double(tr.level), 100.0); if (why == "up") why = "at the top"; }
        lv = std::round(std::clamp(lv, 0.0, 200.0) * 10) / 10;
        if (std::fabs(lv - double(tr.level)) >= 0.05) {
            Json path = Json::array(); path.push("tracks"); path.push(t); path.push("level");
            Json op = Json::object(); op.set("op", "set"); op.set("path", path); op.set("value", lv);
            ops.push(op);
            after.tracks[size_t(t)].level = float(lv);
        }
        if (!x.laned) g = lv / std::max(1e-3, double(tr.level));
        if (x.laned && std::fabs(20 * s88m::log10(g)) >= 0.05) {
            const Json& pats = doc["tracks"][size_t(t)]["patterns"];
            for (size_t pi = 0; pi < pats.size(); ++pi) {
                const Json& lanes = pats[pi]["lanes"];
                for (size_t li = 0; li < lanes.size(); ++li) {
                    const Json& ln = lanes[li];
                    if (!(ln["dst"].str("") == "LEVEL" || (ln["dst"].isNumber() && ln["dst"].integer(0) == LD_LEVEL)) || !ln["vals"].isArray()) continue;
                    Json vals = Json::array();
                    for (const auto& v : ln["vals"].items()) { const long q = v.integer(-1); vals.push(q < 0 ? Json(int(q)) : Json(int(std::clamp(std::lround(double(q) * g), 0L, 127L)))); }
                    Json path = Json::array(); path.push("tracks"); path.push(t); path.push("patterns"); path.push(int(pi)); path.push("lanes"); path.push(int(li)); path.push("vals");
                    Json op = Json::object(); op.set("op", "set"); op.set("path", path); op.set("value", vals);
                    ops.push(op);
                }
            }
            for (Pattern& pt : after.tracks[size_t(t)].patterns) for (LaneDef& l : pt.lanes) if (l.on && l.dst == LD_LEVEL) for (int& v : l.vals) if (v >= 0) v = int(std::clamp(std::lround(double(v) * g), 0L, 127L));
        }
        const double moved = 20 * s88m::log10(std::max(1e-3, g));
        const double now = double(tr.level) * s88m::pow(10.0, x.laneDb / 20);
        Json r = Json::object();
        r.set("t", t); r.set("name", tr.name); r.set("role", ROLE_NAMES[x.role]);
        r.set("levelBefore", double(tr.level)); r.set("levelAfter", lv); r.set("moved", std::round(moved * 10) / 10);
        r.set("levelNow", std::round(now * 10) / 10); r.set("levelWant", std::round(now * g * 10) / 10);
        if (x.laned) r.set("lanes", true);
        r.set("loudness", std::round(x.activeDb * 10) / 10); r.set("loudnessAfter", std::round((x.activeDb + moved) * 10) / 10);
        r.set("target", std::round((A + offsetOf(t)) * 10) / 10);
        r.set("activity", std::round(x.activity * 100) / 100); r.set("dr", std::round(x.drDb * 10) / 10);
        r.set("velLo", x.velLo); r.set("velHi", x.velHi); r.set("peak", std::round((x.peakDb + moved) * 10) / 10);
        r.set("why", why);
        for (const auto& kv : perTrack[size_t(t)].members()) r.set(kv.first, kv.second); // (the EQ's and the inserts')
        tracks.push(r);
    }
    // the song's trim: the master at the target, within the limiter's cap
    // (the tracks as e has them, each by its new fader; one whose LEVEL lanes moved worked out again)
    std::vector<double> lvScale(size_t(s.nTracks), 1.0);
    for (int t = 0; t < s.nTracks; ++t) {
        const double a = std::max(1e-3, double(pre.tracks[size_t(t)].level)), b = double(after.tracks[size_t(t)].level);
        lvScale[size_t(t)] = e.tracks[size_t(t)].laned ? -1 : (b / a) * (b / a);
    }
    const SongEst e2 = estimate(after, bank, fitted(), secs, &e, &lvScale);
    const double g0 = s.mix.gain;
    double g = g0;
    if (std::fabs(target - e2.masterDb) >= 0.3) // the trim for the target (the limiter's squeeze in it: a few steps)
        for (int i = 0; i < 12; ++i) { const double d = target - masterAt(e2, g); g += d; if (std::fabs(d) < 0.01) break; }
    // the cap: the limiter takes at most `limit` dB off the bus's peaks (their 99th percentile)
    const double cap = g0 + (e2.ceiling + limit - e2.peakP99);
    const bool limited = g > cap && g > g0;
    if (g > cap) g = std::max(g0, cap);
    g = std::round(std::clamp(g, -24.0, 24.0) * 100) / 100;
    if (!levels) g = g0;
    if (std::fabs(g - g0) >= 0.01) {
        Json op = Json::object();
        Json path = Json::array();
        path.push("mix");
        if (doc["mix"].isObject()) { path.push("gain"); op.set("value", g); }
        else { Json m = Json::object(); m.set("gain", g); op.set("value", m); }
        op.set("op", "set"); op.set("path", path);
        ops.push(op);
    }
    // space: the reverbs' returns (HALL, PLATE, ROOM, GATED, SHIMMER) against the dry mix, to the profile's (dB)
    Json space = Json::object();
    if (levels && prof.isObject() && prof["space"].isNumber()) { // (a number: the band's profiles' space is an object of their own, BUILD's)
        auto reverb = [](int type) { return isReverbFx(type); }; // (REVERSE too)
        // (each return's wet apart: a return at its top stays there while the others go on, so the answer is the one gain
        // that gets there, and a second run finds nothing to do)
        std::vector<float> dry(e2.bus.size(), 0.f), wet(e2.bus.size(), 0.f);
        std::vector<std::vector<float>> wetK(size_t(numFx), std::vector<float>(e2.bus.size(), 0.f));
        for (int t = 0; t < s.nTracks; ++t) {
            double out[numFx];
            chainOut(s, after.tracks[size_t(t)].sends, out); // (17.4: what reaches each reverb through the chain, echoes' feeds and all)
            for (size_t b = 0; b < dry.size(); ++b) dry[b] += e2.tracks[size_t(t)].bins[b];
            for (int k = 0; k < numFx; ++k) {
                if (!reverb(s.fx[size_t(k)].type)) continue;
                const double f = out[k] * s88m::pow(s.fx[size_t(k)].ret / 100 * RETURN_GAIN, 2) * fromDb10(fitted().fx);
                for (size_t b = 0; b < dry.size(); ++b) wetK[size_t(k)][b] += float(e2.tracks[size_t(t)].bins[b] * f);
            }
        }
        auto wetAt = [&](double gDb) {
            std::fill(wet.begin(), wet.end(), 0.f);
            for (int k = 0; k < numFx; ++k) {
                const double r0 = std::max(0.1, double(s.fx[size_t(k)].ret)), r = std::min(100.0, r0 * s88m::pow(10.0, gDb / 20)), f = (r / r0) * (r / r0);
                for (size_t b = 0; b < wet.size(); ++b) wet[b] += float(wetK[size_t(k)][b] * f);
            }
            return gated(wet, 0) - gated(dry, 0);
        };
        const double now = wetAt(0), want = prof["space"].num();
        double lo = -40, hi = 40;
        for (int i = 0; i < 40; ++i) { const double m = (lo + hi) / 2; if (wetAt(m) < want) lo = m; else hi = m; }
        const double d = (lo + hi) / 2;
        space.set("before", std::round(now * 10) / 10); space.set("target", want);
        double moved = 0;
        if (std::fabs(want - now) > 1 && now > -60) {
            for (int k = 0; k < numFx; ++k) {
                if (!reverb(s.fx[size_t(k)].type)) continue;
                const double r = std::round(std::clamp(double(s.fx[size_t(k)].ret) * s88m::pow(10.0, d / 20), 0.0, 100.0) * 10) / 10;
                if (std::fabs(r - s.fx[size_t(k)].ret) < 0.05) continue;
                Json path = Json::array(); path.push("fx"); path.push(k); path.push("ret");
                Json op = Json::object(); op.set("op", "set"); op.set("path", path); op.set("value", r);
                ops.push(op);
                moved = 1;
            }
        }
        space.set("after", std::round((moved > 0 ? wetAt(d) : now) * 10) / 10);
    }
    Json master = Json::object();
    master.set("before", std::round(e0.masterDb * 10) / 10);
    master.set("after", std::round(masterAt(e2, g) * 10) / 10);
    master.set("gainBefore", g0); master.set("gainAfter", g);
    master.set("peak", std::round((e2.peakP99 + g - g0) * 10) / 10);
    master.set("limited", limited);
    master.set("target", target);
    Json report = Json::object();
    report.set("tracks", tracks);
    report.set("master", master);
    if (space.size() > 0) report.set("space", space);
    report.set("seconds", std::round(e.seconds));
    if (eqNotes.size() > 0) report.set("eq", eqNotes);
    Json res = Json::object();
    res.set("ops", ops);
    res.set("report", report);
    return res;
}
} // namespace

} // namespace smart
} // namespace s88
