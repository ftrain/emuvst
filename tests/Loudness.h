// Measurement helpers for the tests and tools (not the engine): ITU-R BS.1770-4 loudness (K-weighting,
// gated integrated, short-term), true peak (4x oversampled), band energies and a small FFT. Header-only, offline.
#pragma once
#include <algorithm>
#include <cmath>
#include <complex>
#include <vector>

namespace meas {

struct Bq {
    double b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0, z1 = 0, z2 = 0;
    double run(double x) { const double y = b0 * x + z1; z1 = b1 * x - a1 * y + z2; z2 = b2 * x - a2 * y; return y; }
    static Bq lp(double hz, double q, double sr) {
        Bq f; const double w = 2 * M_PI * hz / sr, al = std::sin(w) / (2 * q), c = std::cos(w), a0 = 1 + al;
        f.b0 = (1 - c) / 2 / a0; f.b1 = (1 - c) / a0; f.b2 = f.b0; f.a1 = -2 * c / a0; f.a2 = (1 - al) / a0; return f;
    }
    static Bq hp(double hz, double q, double sr) {
        Bq f; const double w = 2 * M_PI * hz / sr, al = std::sin(w) / (2 * q), c = std::cos(w), a0 = 1 + al;
        f.b0 = (1 + c) / 2 / a0; f.b1 = -(1 + c) / a0; f.b2 = f.b0; f.a1 = -2 * c / a0; f.a2 = (1 - al) / a0; return f;
    }
};

// the two K-weighting stages for any sample rate (libebur128's analog prototypes)
inline void kweight(double sr, Bq& shelf, Bq& hp) {
    double f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
    double K = std::tan(M_PI * f0 / sr), Vh = std::pow(10.0, G / 20), Vb = std::pow(Vh, 0.4996667741545416);
    double a0 = 1 + K / Q + K * K;
    shelf.b0 = (Vh + Vb * K / Q + K * K) / a0; shelf.b1 = 2 * (K * K - Vh) / a0; shelf.b2 = (Vh - Vb * K / Q + K * K) / a0;
    shelf.a1 = 2 * (K * K - 1) / a0; shelf.a2 = (1 - K / Q + K * K) / a0;
    f0 = 38.13547087602444; Q = 0.5003270373238773; K = std::tan(M_PI * f0 / sr);
    a0 = 1 + K / Q + K * K;
    hp.b0 = 1; hp.b1 = -2; hp.b2 = 1; hp.a1 = 2 * (K * K - 1) / a0; hp.a2 = (1 - K / Q + K * K) / a0;
}

struct Loudness { double integrated = -70, shortMax = -70, momentaryMax = -70; };

// BS.1770 loudness, streamed: samples go in as they are rendered and only the K-weighted energy of each 100 ms block
// is kept (gating needs nothing else), so a song's length costs 80 bytes a second, not its samples. mono: R ignored, the
// one channel counted once, as BS.1770 does for a mono file
struct LoudnessMeter {
    Bq s[2], h[2];
    size_t hop = 1, at = 0;
    double acc = 0;
    bool mono = false;
    std::vector<double> e; // K-weighted energy per whole 100 ms block
    LoudnessMeter(double sr, bool isMono = false) : hop(size_t(sr * 0.1)), mono(isMono) { kweight(sr, s[0], h[0]); kweight(sr, s[1], h[1]); }
    void push(const float* L, const float* R, size_t n) {
        for (size_t i = 0; i < n; ++i) {
            const double l = h[0].run(s[0].run(L[i]));
            double v = l * l;
            if (!mono) { const double r = h[1].run(s[1].run(R[i])); v += r * r; }
            acc += v;
            if (++at == hop) { e.push_back(acc); acc = 0; at = 0; }
        }
    }
    Loudness result() const {
        const size_t nh = e.size();
        auto lk = [](double ms) { return ms > 0 ? -0.691 + 10 * std::log10(ms) : -200.0; };
        std::vector<double> blocks; // 400 ms, 75% overlap
        Loudness out;
        for (size_t k = 3; k < nh; ++k) {
            const double ms = (e[k] + e[k - 1] + e[k - 2] + e[k - 3]) / double(4 * hop);
            blocks.push_back(ms);
            out.momentaryMax = std::max(out.momentaryMax, lk(ms));
            if (k >= 29) {
                double s3 = 0;
                for (size_t j = k - 29; j <= k; ++j) s3 += e[j];
                out.shortMax = std::max(out.shortMax, lk(s3 / double(30 * hop)));
            }
        }
        double sum = 0; int cnt = 0;
        for (double b : blocks) if (lk(b) > -70) { sum += b; ++cnt; }
        if (cnt == 0) return out;
        const double rel = lk(sum / cnt) - 10;
        sum = 0; cnt = 0;
        for (double b : blocks) if (lk(b) > -70 && lk(b) > rel) { sum += b; ++cnt; }
        out.integrated = cnt ? lk(sum / cnt) : -70;
        return out;
    }
};

// stereo (R may equal L for mono: then it counts once, as BS.1770 does for a mono file)
inline Loudness loudness(const std::vector<float>& L, const std::vector<float>& R, double sr) {
    LoudnessMeter m(sr, &L == &R);
    m.push(L.data(), R.data(), L.size());
    return m.result();
}

// true peak: the largest of the samples and 3 points between each pair (a 4x windowed-sinc interpolation), in dBTP
inline double truePeakDb(const std::vector<float>& x) {
    constexpr int H = 16;
    double taps[3][2 * H];
    for (int p = 1; p <= 3; ++p)
        for (int j = 0; j < 2 * H; ++j) {
            const double t = (j - H + 1) - p / 4.0; // the sample's distance from the point
            const double w = 0.42 + 0.5 * std::cos(M_PI * t / H) + 0.08 * std::cos(2 * M_PI * t / H);
            taps[p - 1][j] = (std::fabs(t) < 1e-9 ? 1 : std::sin(M_PI * t) / (M_PI * t)) * w;
        }
    double pk = 0;
    const long n = long(x.size());
    for (long i = 0; i < n; ++i) {
        pk = std::max(pk, double(std::fabs(x[size_t(i)])));
        for (int p = 0; p < 3; ++p) {
            double y = 0;
            for (int j = 0; j < 2 * H; ++j) { const long k = i + j - H + 1; if (k >= 0 && k < n) y += x[size_t(k)] * taps[p][j]; }
            pk = std::max(pk, std::fabs(y));
        }
    }
    return pk > 0 ? 20 * std::log10(pk) : -200;
}

inline void fft(std::vector<std::complex<double>>& a) {
    const size_t n = a.size();
    for (size_t i = 1, j = 0; i < n; ++i) {
        size_t bit = n >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) std::swap(a[i], a[j]);
    }
    for (size_t len = 2; len <= n; len <<= 1) {
        const double ang = -2 * M_PI / double(len);
        const std::complex<double> wl(std::cos(ang), std::sin(ang));
        for (size_t i = 0; i < n; i += len) {
            std::complex<double> w(1);
            for (size_t j = 0; j < len / 2; ++j) { const auto u = a[i + j], v = a[i + j + len / 2] * w; a[i + j] = u + v; a[i + j + len / 2] = u - v; w *= wl; }
        }
    }
}

// the power of a stereo signal in octave bands from lo0 Hz (nb of them; the first takes what is under it from 20 Hz,
// the last what is over): an FFT of 131072 points (0.37 Hz apart at 48 kHz) through a 4-term Blackman-Harris window
// (sidelobes 92 dB down, so a bass note's partial stays in its band), the frames end to end, silent ones left out
inline void octaveBands(const std::vector<float>& L, const std::vector<float>& R, double sr, double lo0, int nb, double* out) {
    const size_t N = 131072;
    for (int b = 0; b < nb; ++b) out[b] = 0;
    std::vector<std::complex<double>> a(N);
    // (a frame shorter than N, the signal's last or only one: windowed over its own length, the rest zeros)
    auto bh = [](size_t i, size_t n) { const double x = 2 * M_PI * double(i) / double(n); return 0.35875 - 0.48829 * std::cos(x) + 0.14128 * std::cos(2 * x) - 0.01168 * std::cos(3 * x); };
    for (const std::vector<float>* ch : { &L, &R })
        for (size_t f = 0; f < ch->size(); f += N) {
            const size_t len = std::min(N, ch->size() - f);
            if (len < N / 4 && f > 0) break;
            double e = 0;
            for (size_t i = 0; i < N; ++i) { const double v = i < len ? (*ch)[f + i] * bh(i, len) : 0.0; a[i] = v; if (i < len) e += double((*ch)[f + i]) * (*ch)[f + i]; }
            if (e < 1e-12) continue;
            fft(a);
            for (size_t k = 1; k < N / 2; ++k) {
                const double hz = double(k) * sr / double(N);
                if (hz < 20) continue;
                const int b = std::clamp(int(std::floor(std::log2(hz / lo0))), 0, nb - 1);
                out[b] += std::norm(a[k]);
            }
        }
}

// energy per frame of x in a band (a 4th-order filter: lo 0 for a low-pass, hi 0 for a high-pass)
inline std::vector<double> bandFrames(const std::vector<float>& x, double sr, double lo, double hi, size_t frame) {
    Bq a = lo > 0 ? Bq::hp(lo, 0.7071, sr) : Bq(), b = lo > 0 ? Bq::hp(lo, 0.7071, sr) : Bq();
    Bq c = hi > 0 ? Bq::lp(hi, 0.7071, sr) : Bq(), d = hi > 0 ? Bq::lp(hi, 0.7071, sr) : Bq();
    std::vector<double> e(x.size() / frame, 0.0);
    for (size_t i = 0; i < e.size() * frame; ++i) { const double y = d.run(c.run(b.run(a.run(x[i])))); e[i / frame] += y * y; }
    return e;
}

// masking, independent of the two tracks' levels: each envelope normalised to unit energy, the energy they share
// (sum of min), 0 (never together) .. 1 (the same envelope)
inline double overlap(const std::vector<double>& a, const std::vector<double>& b) {
    double sa = 0, sb = 0, m = 0;
    const size_t n = std::min(a.size(), b.size());
    for (size_t i = 0; i < n; ++i) { sa += a[i]; sb += b[i]; }
    if (sa <= 0 || sb <= 0) return 0;
    for (size_t i = 0; i < n; ++i) m += std::min(a[i] / sa, b[i] / sb);
    return m;
}
// how b's energy moves when a is loud: b's mean in a's loudest fifth of frames against its mean elsewhere, dB
// (0: b ignores a; negative: b makes room)
inline double dipDb(const std::vector<double>& a, const std::vector<double>& b) {
    const size_t n = std::min(a.size(), b.size());
    if (n < 10) return 0;
    std::vector<double> s(a.begin(), a.begin() + long(n));
    std::nth_element(s.begin(), s.begin() + long(n * 4 / 5), s.end());
    const double thr = s[n * 4 / 5];
    double in = 0, out = 0; long ni = 0, no = 0;
    for (size_t i = 0; i < n; ++i) { if (a[i] >= thr && a[i] > 0) { in += b[i]; ++ni; } else { out += b[i]; ++no; } }
    if (!ni || !no || in <= 0 || out <= 0) return 0;
    return 10 * std::log10((in / ni) / (out / no));
}

} // namespace meas
