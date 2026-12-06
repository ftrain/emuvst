// SMART MIX: each track's loudness and dynamics estimated from the model, no audio made (SmartMix.h).
#include "SmartMix.h"
#include "Eq.h"
#include "Mangles.h"
#include "Mix.h"
#include "SmartMixFit.h"
#include <algorithm>
#include <cmath>
#include <map>

namespace s88 {
namespace smart {

const Calib& fitted() { static const Calib c = fit::make(); return c; }

namespace {
constexpr double DT = 0.01; // s: the envelopes' step
inline double db10(double p) { return p > 1e-30 ? 10 * std::log10(p) : -300; }
inline double fromDb10(double d) { return std::pow(10.0, d / 10); }

// an operator's envelope (Synth.cpp envStep): a line up over a ms, then toward s with a time constant of d / 4.6; let go,
// down with r / 4.6
inline double envHeld(const Env& e, double ms) {
    if (ms < e.a) return e.a > 0 ? ms / e.a : 1.0;
    const double s = e.s / 100;
    return e.d > 0 ? s + (1 - s) * std::exp(-4.6 * (ms - e.a) / e.d) : s;
}

// BS.1770's K-weighting at 48 kHz (its two biquads), as a power gain at f
double kw2(double f) {
    const double w = 2 * PI * f / 48000;
    auto mag2 = [&](double b0, double b1, double b2, double a1, double a2) {
        const double c1 = std::cos(w), s1 = std::sin(w), c2 = std::cos(2 * w), s2 = std::sin(2 * w);
        const double nr = b0 + b1 * c1 + b2 * c2, ni = -(b1 * s1 + b2 * s2), dr = 1 + a1 * c1 + a2 * c2, di = -(a1 * s1 + a2 * s2);
        return (nr * nr + ni * ni) / (dr * dr + di * di);
    };
    return mag2(1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585) *
           mag2(1.0, -2.0, 1.0, -1.99004745483398, 0.99007225036621);
}
// the voice's filter as a power gain at f: its mode, two poles (12 dB) or four (24 dB)
double filt2(int mode, double fc, double f) {
    const double x = f / std::max(1.0, fc), x4 = std::pow(x, 4);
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
    for (const Route& r : P.mod) if (r.src == 1 && r.legacy == 2) fenv += r.amt * 1.27; // (legacy: the old destination number, 2 CUTOFF)
    const double cc = std::clamp(base + P.keytrack / 100 * double(note - 60) + fenv * menv, 0.0, 127.0);
    return 20 * std::pow(2.0, cc / 127 * 9.8);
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
        const double a = std::pow(double(n), -alpha);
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
        const Algo& A = ALGOS[std::clamp(P.algo, 0, numAlgos - 1)];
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
        const Algo& A = ALGOS[std::clamp(P.algo, 0, numAlgos - 1)];
        double mod = 0;
        for (int m = 0; m < A.numMods[k]; ++m) { const Op& mo = P.ops[size_t(A.mods[k][m])]; if (mo.type != OP_OFF) mod += mo.level / 100; }
        return c.fm + c.fmBright * std::min(2.0, mod);
    }
    case OP_TABLE: return c.table;
    case OP_PD: return c.pd;
    case OP_PLUCK: return c.pluck;
    case OP_VOICE: return c.voice;
    case OP_SAMPLE: {
        int rr = 0;
        const int z = bank.pick(o.sample, note, vel, 0, rr, 0);
        const float l = z >= 0 && z < int(bank.samples.size()) ? bank.samples[size_t(z)].loudDb : -60.f;
        return c.sample + double(l);
    }
    case OP_DRUM: return c.drum[std::clamp(o.wave, 0, DR_COUNT - 1)] + c.drumDecay * std::log2(std::max(10.f, o.env.d) / 400);
    default: return -300;
    }
}

// a voice of a patch at a note and velocity: its carriers' weights, and how each one's power runs in time
struct Voice {
    static constexpr int NM = 5; // the mod envelope's levels the filter is worked out at: 0, 1/4 .. 1
    struct Car { double w[NM] = {}; Env e; double pluckK = 0; double sampleSecs = 1e9; };
    std::vector<Car> cars;
    Env menv;
    double gainDb = 0; // patch.level, the compensation, patch.gain
    // the summed carrier power t seconds into a note held for held seconds; the filter where the mod envelope has it then
    double power(double t, double held) const {
        const double m = t < held ? envHeld(menv, t * 1000) : envHeld(menv, held * 1000) * std::exp(-4.6 * (t - held) * 1000 / std::max(1.f, menv.r));
        const double x = std::clamp(m, 0.0, 1.0) * (NM - 1);
        const int i = std::min(NM - 2, int(x));
        const double f = x - i;
        double p = 0;
        for (const Car& c : cars) {
            if (t >= c.sampleSecs) continue;
            double a = t < held ? envHeld(c.e, t * 1000) : envHeld(c.e, held * 1000) * std::exp(-4.6 * (t - held) * 1000 / std::max(1.f, c.e.r));
            if (c.pluckK > 0) a *= std::exp(-c.pluckK * t);
            p += (c.w[i] + (c.w[i + 1] - c.w[i]) * f) * a * a;
        }
        return p * fromDb10(gainDb);
    }
    double tail(double held) const { double r = 0; for (const Car& c : cars) r = std::max(r, double(c.e.r)); return held + std::min(4.0, 3 * r / 1000); }
};

Voice voiceOf(const Patch& P, int note, int vel, const Bank& bank, const Calib& c, bool comp, double cutLane = -1) {
    Voice v;
    v.menv = P.menv;
    const Algo& A = ALGOS[std::clamp(P.algo, 0, numAlgos - 1)];
    for (int k = 0; k < numOps; ++k) {
        const Op& o = P.ops[size_t(k)];
        if (o.type == OP_OFF || !A.out[k] || o.level <= 0) continue;
        Voice::Car car;
        const double vf = 1 - o.vel / 100 * (1 - double(vel) / 127);
        const int nu = o.type == OP_VOICE || o.type == OP_PLUCK || o.type == OP_DRUM ? 1 : std::max(1, o.unison);
        const double a = o.level / 100 * vf;
        const double f0 = 440 * std::pow(2.0, (note - 69) / 12.0) * (o.type == OP_DRUM ? 1.0 : RATIOS[std::clamp(o.ratio, 0, 19)] / RATIOS[3]);
        // the spectrum: a sample's is in its zone's (K-weighted) figure, so only the filter's part counts for it
        const double fq = o.fixed ? o.hz : f0;
        const double noiseFc = o.type == OP_OSC && o.wave == W_NOISE ? std::exp(-std::clamp(o.pos, 0.f, 127.f) / 127 * 5) * 48000 / (2 * PI) : 1e9;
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
        if (o.type == OP_PLUCK && o.wave != PL_BOWED) car.pluckK = 6.9 / (10 * std::pow(0.005, o.damp / 100)); // its loop's t60 (Synth.cpp), as amplitude (a bow sustains)
        if (o.type == OP_SAMPLE) {
            int rr = 0;
            const int z = bank.pick(o.sample, note, vel, 0, rr, 0);
            if (z >= 0 && z < int(bank.samples.size())) {
                const Sample& sm = bank.samples[size_t(z)];
                const double hz = 440 * std::pow(2.0, (note - 69) / 12.0), root = 440 * std::pow(2.0, (sm.root - 69) / 12.0);
                if (sm.loop < 0 && sm.rate > 0) car.sampleSecs = double(sm.length()) / sm.rate * root / hz;
            }
        }
        if (o.type == OP_DRUM) { car.e = Env { 0, std::max(20.f, o.env.d), 0, 50 }; }
        v.cars.push_back(car);
    }
    v.gainDb = 20 * std::log10(std::max(1e-3f, P.level / 100)) + (comp ? loudnessCompDb(P.filter, P.drive, P.res) : 0) + P.gain;
    return v;
}

// the best 400 ms of a note held 1.2 s: the mean power
double refPower(const Voice& v) {
    std::vector<double> p;
    for (double t = 0; t < 1.6; t += DT) p.push_back(v.power(t, 1.2));
    const size_t w = size_t(0.4 / DT + 0.5);
    double acc = 0, best = 0;
    for (size_t i = 0; i < p.size(); ++i) { acc += p[i]; if (i >= w) acc -= p[i - w]; if (i + 1 >= w) best = std::max(best, acc); }
    return best / double(w);
}

double pct(std::vector<double> v, double q) {
    if (v.empty()) return 0;
    std::sort(v.begin(), v.end());
    return v[std::min(v.size() - 1, size_t(q / 100 * double(v.size() - 1) + 0.5))];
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

double patchLoudness(const Patch& P, const Bank& bank, int note, const Calib& c) {
    return db10(refPower(voiceOf(P, note, 100, bank, c, true)));
}

SongEst estimate(const Song& s, const Bank& bank, const Calib& c, double maxSecs) {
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
        te.role = inferRole(tr);
        te.bins.assign(nb, 0.f);
        if (tr.mute) continue;
        const bool drums = tr.mode == MODE_DRUMS;
        const double stepSec = DIV_STEPS[std::clamp(tr.div, 0, 4)] * B / 4;
        std::vector<double> vels;
        std::map<long, Voice> voices; // by note, velocity and a cut lane
        std::map<int, double> pads;  // a pad's energy per hit at a velocity
        auto voiceAt = [&](int note, int vel, int lane) -> const Voice& {
            const long key = (long(note) * 128 + vel) * 130 + (lane + 1);
            auto it = voices.find(key);
            if (it == voices.end()) it = voices.emplace(key, voiceOf(tr.patch, note, vel, bank, c, comp, lane)).first;
            return it->second;
        };
        // the cache of the rendered notes: a pattern under a scene for some bars
        std::map<std::tuple<int, int, int>, std::pair<Json, int>> rendered;
        for (const Sec& x : secs) {
            if (x.scene < 0 || x.scene >= int(s.scenes.size())) continue;
            const int p = s.scenes[size_t(x.scene)].pats[t];
            if (p < 0 || p >= int(tr.patterns.size())) continue;
            const int bars = std::min(x.bars, 32);
            auto key = std::make_tuple(x.scene, p, bars);
            auto it = rendered.find(key);
            if (it == rendered.end()) { int len = 16; Json notes = renderPattern(s, t, p, bars, x.scene, len); it = rendered.emplace(key, std::make_pair(std::move(notes), len)).first; }
            const Json& notes = it->second.first;
            const Pattern& pat = tr.patterns[size_t(p)];
            const LaneDef* cutL = nullptr;
            const LaneDef* lvlL = nullptr;
            for (const LaneDef& l : pat.lanes) { if (!l.on) continue; if (l.dst == LD_CUTOFF) cutL = &l; if (l.dst == LD_LEVEL) lvlL = &l; }
            const double span = double(bars) * 4 * B;
            for (int rep = 0; rep * bars < x.bars; ++rep) {
                const double t0 = x.at + double(rep) * span;
                // MONO: a note ends where the next begins
                std::vector<std::tuple<double, int, int, double, int, int, int>> ns; // start, note, vel, length, accent, cut lane, level lane
                for (const auto& n : notes.items()) {
                    if (n["c"].integer(0) == 4) continue; // a FILL step (no fill held)
                    const double st = t0 + (double(n["s"].integer(0)) + double(n["o"].num(0)) / 100) * stepSec;
                    if (st >= x.at + double(x.bars) * 4 * B) continue;
                    const int local = int(n["s"].integer(0)) % std::max(1, pat.len);
                    const int cl = cutL ? laneValue(*cutL, local, rep, pat.len) : -1, ll = lvlL ? laneValue(*lvlL, local, rep, pat.len) : -1;
                    ns.emplace_back(st, int(n["n"].integer(60)), int(std::clamp<long>(n["v"].integer(100), 1, 127)), double(std::max<long>(1, n["l"].integer(1))) * stepSec, int(n["a"].integer(0)), cl, ll);
                }
                std::sort(ns.begin(), ns.end());
                for (size_t i = 0; i < ns.size(); ++i) {
                    auto [st, note, vel, len, acc, cl, ll] = ns[i];
                    const double lvl = ll >= 0 && tr.level > 0 ? std::pow(double(ll) / 127 * 100 / double(tr.level), 2) : 1.0; // a LEVEL lane: the fader, there
                    vels.push_back(vel);
                    if (drums) {
                        const int pad = ((note % 8) + 8) % 8;
                        const Patch& P = tr.kit.size() > size_t(pad) ? tr.kit[size_t(pad)] : tr.patch;
                        const int pkey = pad * 256 + vel * 2 + (acc ? 1 : 0);
                        auto pit = pads.find(pkey);
                        if (pit == pads.end()) {
                            double e = refPower(voiceOf(P, P.note, vel, bank, c, comp)) * 0.4;
                            if (acc) e *= std::pow(1 + 0.6 * P.accent / 100, 2);
                            pit = pads.emplace(pkey, e).first;
                        }
                        const size_t b = size_t(std::max(0.0, st / B));
                        if (b < nb) te.bins[b] += float(pit->second * lvl);
                        continue;
                    }
                    if (tr.mode != MODE_POLY && i + 1 < ns.size()) len = std::min(len, std::max(stepSec * 0.25, std::get<0>(ns[i + 1]) - st));
                    const Voice& v = voiceAt(note, vel, cl);
                    const double end = v.tail(len);
                    for (double q = 0; q < end; q += DT) {
                        const size_t b = size_t((st + q) / B);
                        if (b >= nb) break;
                        te.bins[b] += float(v.power(q, len) * DT * lvl);
                    }
                }
            }
        }
        // the strip: level, pan, the EQ's broadband gain; energy per beat to mean power
        const double p = std::clamp(tr.pan / 100.0, -1.0, 1.0), lv = std::clamp(tr.level, 0.f, 200.f) / 100.0;
        const double panPow = (std::pow(std::min(1.0, 1 - p), 2) + std::pow(std::min(1.0, 1 + p), 2)) / 2;
        const double eqDb = tr.eq.flat() ? 0.0 : 0.25 * (eq::gainDb(tr.eq.low) + eq::gainDb(tr.eq.mid) + eq::gainDb(tr.eq.high));
        // the inserts, in order, on the track's loudness before its strip: a TRANCE GATE (open on its steps, down by its
        // depth between), a DRIVE (Insert.cpp: x drive into a soft clip, x 1/sqrt(drive) x 1.6 x level after: a gain to a
        // quiet track, a ceiling to a loud one), against its mix
        for (float& x : te.bins) x = float(x * fromDb10(drums ? c.drums : c.track) / B);
        double ins = 1;
        for (int q = 0; q < tr.nInserts; ++q) {
            const InsertSlot& in = tr.inserts[size_t(q)];
            if (!in.on) continue;
            const double mix = std::clamp(in.mix, 0.f, 100.f) / 100;
            if (in.type == INS_GATE) {
                const double duty = double(__builtin_popcount(unsigned(in.steps) & 0xFFFFu)) / 16, depth = std::clamp(in.p[1], 0.f, 100.f) / 100;
                const double closed = (1 - mix) + mix * (1 - depth);
                ins *= duty + (1 - duty) * closed * closed;
            } else if (in.type == INS_CRUSHER) {
                ins *= fromDb10(c.crush * std::clamp(in.p[0], 0.f, 100.f) / 100 * mix);
            } else if (in.type == INS_DRIVE) {
                const double pre = gated(te.bins, 10 * std::log10(ins));
                if (pre < -70) continue;
                const double drive = 1 + std::clamp(in.p[0], 0.f, 100.f) / 100 * 24, lev = std::clamp(in.p[3], 0.f, 100.f) / 100 * 1.6;
                const double msIn = fromDb10(pre + 0.691) / 2; // LUFS to a channel's mean square (L = R)
                const double lin = drive * 1.6 * 1.6 * lev * lev * msIn, sat = 1.6 * 1.6 * lev * lev / drive * 0.5;
                const double msY = 1 / (1 / lin + 1 / sat), r = std::sqrt(msY / msIn);
                ins *= std::pow((1 - mix) + mix * r, 2);
            }
        }
        const double k = lv * lv * panPow * ins * fromDb10(eqDb);
        for (float& x : te.bins) x = float(x * k);
        double act = 0;
        te.activeDb = gated(te.bins, 0, &act);
        te.activity = act;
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
        te.refDb = drums ? -100 : patchLoudness(tr.patch, bank, 48, c);
    }
    // the master: the tracks and their sends' returns, the master level and the song's trim
    std::vector<float> bus(nb, 0.f), pk(nb, 0.f);
    for (int t = 0; t < s.nTracks; ++t) {
        const Track& tr = s.tracks[size_t(t)];
        double fx = 0;
        for (int k = 0; k < numFx; ++k) if (s.fx[size_t(k)].type != FX_OFF) fx += std::pow(tr.sends[k] / 100, 2) * std::pow(s.fx[size_t(k)].ret / 100 * 1.4, 2);
        const double f = 1 + fx * fromDb10(c.fx), cr = fromDb10(c.crest[out.tracks[size_t(t)].role]);
        for (size_t b = 0; b < nb; ++b) { bus[b] += float(out.tracks[size_t(t)].bins[b] * f); pk[b] += float(out.tracks[size_t(t)].bins[b] * cr); }
    }
    out.levelDb = 20 * std::log10(std::max(1e-3, double(s.master) / 100 * 1.3));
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

Json smartMix(const Song& s, const Json& doc, const Bank& bank, const Json& opts) {
    const double target = opts["target"].num(-14), limit = opts["limit"].num(3), headroom = opts["headroom"].num(-3), secs = opts["seconds"].num(0);
    const SongEst e = estimate(s, bank, fitted(), secs);
    // where each role sits in the mix (LU, relative): the leveller's (tools/level_presets.cpp), or a genre's profile
    // (opts.profile = {roleTargets: {DRUMS, BASS, LEAD, PAD, KEYS, VOX, PERC, FX: dB}, drums: dB more for the drums and
    // the percussion, space: dB of the reverbs' returns against the dry mix}; a role it leaves out keeps the leveller's)
    double tgt[ROLE_COUNT] = { -7, 0, -2, -2.5, -1, -5.5, -4.5, -7 };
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
    // a drum track named PERC (or a second drum track) takes the PERC target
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
        const double up = (A + offsetOf(t)) - x.activeDb - 1.0, room = 20 * std::log10(100 / std::max(1.0, double(s.tracks[size_t(t)].level)));
        if (up > 0.5) shortfall = std::max(shortfall, up - room);
    }
    A -= std::min(24.0, shortfall); // (the others come down and the master's trim brings the song back up: a fader never past 100)
    Json ops = Json::array(), tracks = Json::array();
    Song after = s;
    for (int t = 0; t < s.nTracks; ++t) {
        const Track& tr = s.tracks[size_t(t)];
        const TrackEst& x = e.tracks[size_t(t)];
        double delta = 0;
        std::string why = tr.mute ? "muted" : !x.sounds ? "silent" : "within";
        if (x.sounds) {
            const double off = x.activeDb - (A + offsetOf(t));
            if (std::fabs(off) > 1.5) { delta = -(off - (off > 0 ? 1.0 : -1.0)); why = off > 0 ? "down" : "up"; } // to the dead band's edge
            // peaky: headroom at the strip
            if (x.peakDb + delta > headroom) { delta = headroom - x.peakDb; why = "headroom"; }
        }
        double lv = double(tr.level) * std::pow(10.0, delta / 20);
        if (lv > 100) { lv = std::max(double(tr.level), 100.0); if (why == "up") why = "at the top"; }
        lv = std::round(std::clamp(lv, 0.0, 200.0) * 10) / 10;
        if (std::fabs(lv - double(tr.level)) >= 0.05) {
            Json path = Json::array(); path.push("tracks"); path.push(t); path.push("level");
            Json op = Json::object(); op.set("op", "set"); op.set("path", path); op.set("value", lv);
            ops.push(op);
            after.tracks[size_t(t)].level = float(lv);
        }
        const double moved = 20 * std::log10(std::max(1e-3, lv) / std::max(1e-3, double(tr.level)));
        Json r = Json::object();
        r.set("t", t); r.set("name", tr.name); r.set("role", ROLE_NAMES[x.role]);
        r.set("levelBefore", double(tr.level)); r.set("levelAfter", lv); r.set("moved", std::round(moved * 10) / 10);
        r.set("loudness", std::round(x.activeDb * 10) / 10); r.set("loudnessAfter", std::round((x.activeDb + moved) * 10) / 10);
        r.set("target", std::round((A + offsetOf(t)) * 10) / 10);
        r.set("activity", std::round(x.activity * 100) / 100); r.set("dr", std::round(x.drDb * 10) / 10);
        r.set("velLo", x.velLo); r.set("velHi", x.velHi); r.set("peak", std::round((x.peakDb + moved) * 10) / 10);
        r.set("why", why);
        tracks.push(r);
    }
    // the song's trim: the master at the target, within the limiter's cap
    const SongEst e2 = estimate(after, bank, fitted(), secs);
    const double g0 = s.mix.gain;
    double g = g0;
    if (std::fabs(target - e2.masterDb) >= 0.3) // the trim for the target (the limiter's squeeze in it: a few steps)
        for (int i = 0; i < 12; ++i) { const double d = target - masterAt(e2, g); g += d; if (std::fabs(d) < 0.01) break; }
    // the cap: the limiter takes at most `limit` dB off the bus's peaks (their 99th percentile)
    const double cap = g0 + (e2.ceiling + limit - e2.peakP99);
    const bool limited = g > cap && g > g0;
    if (g > cap) g = std::max(g0, cap);
    g = std::round(std::clamp(g, -24.0, 24.0) * 100) / 100;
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
    if (prof.isObject() && prof["space"].isNumber()) { // (a number: the band's profiles' space is an object of their own, BUILD's)
        auto reverb = [](int type) { return type == FX_HALL || type == FX_PLATE || type == FX_ROOM || type == FX_GATED || type == FX_SHIMMER; };
        std::vector<float> dry(e2.bus.size(), 0.f), wet(e2.bus.size(), 0.f);
        for (int t = 0; t < s.nTracks; ++t) {
            double f = 0;
            for (int k = 0; k < numFx; ++k) if (reverb(s.fx[size_t(k)].type)) f += std::pow(after.tracks[size_t(t)].sends[k] / 100, 2) * std::pow(s.fx[size_t(k)].ret / 100 * 1.4, 2);
            for (size_t b = 0; b < dry.size(); ++b) { dry[b] += e2.tracks[size_t(t)].bins[b]; wet[b] += float(e2.tracks[size_t(t)].bins[b] * f * fromDb10(fitted().fx)); }
        }
        const double now = gated(wet, 0) - gated(dry, 0), want = prof["space"].num(), d = want - now;
        space.set("before", std::round(now * 10) / 10); space.set("target", want);
        double moved = 0;
        if (std::fabs(d) > 1 && now > -60) {
            for (int k = 0; k < numFx; ++k) {
                if (!reverb(s.fx[size_t(k)].type)) continue;
                const double r = std::round(std::clamp(double(s.fx[size_t(k)].ret) * std::pow(10.0, d / 20), 0.0, 100.0) * 10) / 10;
                if (std::fabs(r - s.fx[size_t(k)].ret) < 0.05) continue;
                Json path = Json::array(); path.push("fx"); path.push(k); path.push("ret");
                Json op = Json::object(); op.set("op", "set"); op.set("path", path); op.set("value", r);
                ops.push(op);
                moved = 20 * std::log10(std::max(0.1, r) / std::max(0.1, double(s.fx[size_t(k)].ret)));
            }
        }
        space.set("after", std::round((now + moved) * 10) / 10);
    }
    Json master = Json::object();
    master.set("before", std::round(e.masterDb * 10) / 10);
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
    Json res = Json::object();
    res.set("ops", ops);
    res.set("report", report);
    return res;
}

} // namespace smart
} // namespace s88
