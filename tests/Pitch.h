// Measurement helpers for the tests and tools (not the engine): a pitch tracker (YIN, de Cheveigne and Kawahara 2002)
// and what the ear notices in a line: how far it sits from the notes, how much a held note wobbles, how long a note
// takes to arrive. Header-only, offline, mono.
#pragma once
#include <algorithm>
#include <cmath>
#include <vector>

namespace pitch {

struct Frame {
    double t = 0;     // seconds (the frame's middle)
    double hz = 0;    // 0: unvoiced
    double ap = 1;    // aperiodicity (YIN's d' at the period): 0 a pure tone, 1 noise
    double db = -200; // the frame's level (dBFS)
};

inline double cents(double hz, double refHz) { return 1200 * std::log2(hz / refHz); }
inline double midiOf(double hz) { return 69 + 12 * std::log2(hz / 440); }

// YIN over a mono signal: a coarse search at a quarter of the rate (fast), refined at the full rate around the period.
// hop and win in seconds; frames below floorDb or above maxAp are unvoiced (hz 0). dip: the first dip under it is the
// period (0.1 is YIN's own; 0.2 takes a breathy voice's period, and sometimes a strong formant's harmonic)
inline std::vector<Frame> track(const std::vector<float>& x, double sr, double hop = 0.01, double win = 0.043,
                                double minHz = 50, double maxHz = 1800, double maxAp = 0.25, double floorDb = -60, double dip = 0.2) {
    std::vector<Frame> out;
    const int D = 4;
    std::vector<float> y(x.size() / D);
    for (size_t i = 0; i < y.size(); ++i) { double s = 0; for (int k = 0; k < D; ++k) s += x[i * D + size_t(k)]; y[i] = float(s / D); }
    const double sr4 = sr / D;
    const int W4 = int(win * sr4), tmax4 = std::min(W4, int(sr4 / minHz) + 2), tmin4 = std::max(2, int(sr4 / maxHz) - 1);
    const int W = W4 * D, H = std::max(1, int(hop * sr));
    std::vector<double> d(size_t(tmax4 + 2)), dn(size_t(tmax4 + 2));
    for (size_t s0 = 0; s0 + size_t(W + tmax4 * D + 8) < x.size(); s0 += size_t(H)) {
        Frame f;
        f.t = (double(s0) + W / 2.0) / sr;
        double e = 0;
        for (int i = 0; i < W; ++i) e += double(x[s0 + size_t(i)]) * x[s0 + size_t(i)];
        f.db = 10 * std::log10(e / W + 1e-20);
        if (f.db < floorDb) { out.push_back(f); continue; }
        const size_t a = s0 / D;
        double run = 0;
        dn[0] = 1;
        for (int tau = 1; tau <= tmax4; ++tau) {
            double s = 0;
            for (int i = 0; i < W4; ++i) { const double q = double(y[a + size_t(i)]) - y[a + size_t(i + tau)]; s += q * q; }
            d[size_t(tau)] = s;
            run += s;
            dn[size_t(tau)] = run > 0 ? s * tau / run : 1;
        }
        int best = -1;
        for (int tau = tmin4; tau < tmax4; ++tau)
            if (dn[size_t(tau)] < dip && dn[size_t(tau)] <= dn[size_t(tau + 1)]) { best = tau; break; }
        if (best < 0) { // no dip under the threshold: the global minimum
            double m = 1e9;
            for (int tau = tmin4; tau < tmax4; ++tau) if (dn[size_t(tau)] < m) { m = dn[size_t(tau)]; best = tau; }
        }
        f.ap = dn[size_t(best)];
        if (f.ap > maxAp) { out.push_back(f); continue; }
        // refine at the full rate: the difference function around D*best, a parabola through the least three
        auto dfull = [&](int tau) { double s = 0; for (int i = 0; i < W; ++i) { const double q = double(x[s0 + size_t(i)]) - x[s0 + size_t(i + tau)]; s += q * q; } return s; };
        int lo = std::max(2, best * D - D - 1), hi = best * D + D + 1, bt = lo;
        double bv = 1e300;
        std::vector<double> v(size_t(hi - lo + 3));
        for (int tau = lo - 1; tau <= hi + 1; ++tau) { v[size_t(tau - lo + 1)] = dfull(tau); }
        for (int tau = lo; tau <= hi; ++tau) if (v[size_t(tau - lo + 1)] < bv) { bv = v[size_t(tau - lo + 1)]; bt = tau; }
        const double ym = v[size_t(bt - lo)], y0 = v[size_t(bt - lo + 1)], yp = v[size_t(bt - lo + 2)];
        const double den = ym - 2 * y0 + yp, off = den > 0 ? 0.5 * (ym - yp) / den : 0;
        f.hz = sr / (bt + std::clamp(off, -1.0, 1.0));
        out.push_back(f);
    }
    return out;
}

inline double pct(std::vector<double> v, double p) {
    if (v.empty()) return 0;
    std::sort(v.begin(), v.end());
    return v[std::min(v.size() - 1, size_t(p / 100 * double(v.size() - 1) + 0.5))];
}

// A line, as the ear hears its tuning. Voiced frames (within 30 dB of the loudest) are cut into notes where the pitch
// jumps more than `jump` cents from one frame to the next; within a note:
//   bias     the median signed distance from the nearest note (cents): a line sung sharp or flat
//   off      the share of voiced frames more than 20 cents from the nearest equal-tempered note (A = 440)
//   devP95   the 95th percentile of the distance from the nearest note (cents)
//   wobble   per note of 150 ms or more, after its first 50 ms: half its 5-95% pitch range (cents); median and the
//            90th percentile over the notes (a vibrato's depth; a steady note is a cent or two)
//   arrive   per note: from its first frame until it is within 15 cents of where it settles (its median), ms; median
//            and 90th percentile (a glide or a scoop; a plain attack is one or two frames)
struct LineStats { int frames = 0, notes = 0; double bias = 0, off = 0, devP50 = 0, devP95 = 0, wobble = 0, wobbleP90 = 0, arrive = 0, arriveP90 = 0; };
inline LineStats line(const std::vector<Frame>& fr, double jump = 80) {
    LineStats r;
    double top = -200;
    for (const auto& f : fr) if (f.hz > 0) top = std::max(top, f.db);
    std::vector<double> dev, sdev, wob, arr;
    std::vector<const Frame*> note;
    auto close = [&]() {
        if (note.size() >= 15) {
            std::vector<double> c;
            for (size_t i = 5; i < note.size(); ++i) c.push_back(1200 * std::log2(note[i]->hz / 440));
            wob.push_back((pct(c, 95) - pct(c, 5)) / 2);
            const double med = pct(c, 50);
            size_t k = 0;
            while (k < note.size() && std::fabs(1200 * std::log2(note[k]->hz / 440) - med) > 15) ++k;
            arr.push_back(double(k) * (note.size() > 1 ? note[1]->t - note[0]->t : 0.01) * 1000);
        }
        r.notes += note.size() >= 15;
        note.clear();
    };
    for (const auto& f : fr) {
        if (f.hz <= 0 || f.db < top - 30) { close(); continue; }
        const double m = midiOf(f.hz), dv = std::fabs(m - std::round(m)) * 100;
        dev.push_back(dv);
        sdev.push_back((m - std::round(m)) * 100);
        r.off += dv > 20;
        ++r.frames;
        if (!note.empty() && std::fabs(cents(f.hz, note.back()->hz)) > jump) close();
        note.push_back(&f);
    }
    close();
    if (r.frames) r.off = 100 * r.off / r.frames;
    r.bias = pct(sdev, 50);
    r.devP50 = pct(dev, 50); r.devP95 = pct(dev, 95);
    r.wobble = pct(wob, 50); r.wobbleP90 = pct(wob, 90);
    r.arrive = pct(arr, 50); r.arriveP90 = pct(arr, 90);
    return r;
}

} // namespace pitch
