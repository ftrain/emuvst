// Formants measured from a sung vowel (tests only): the harmonics' amplitudes (a Hann-windowed FFT, each harmonic the
// largest bin within a fifth of f0 of where it should be), their local maxima in dB (at least both neighbours, 1.5 dB over the lower), each
// peak placed by a parabola through it and its neighbours. Unlike LPC it does not mistake a strong fundamental for a
// formant, and it measures what the ear hears of the envelope: the harmonics. At high f0 the harmonics sample the
// envelope sparsely and a formant sits on the nearest one (half an f0 is the resolution).
#pragma once
#include <algorithm>
#include <cmath>
#include <complex>
#include <vector>

namespace fmeas {

inline void fft(std::vector<std::complex<double>>& a) {
    const size_t n = a.size();
    for (size_t i = 1, j = 0; i < n; ++i) { size_t bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) std::swap(a[i], a[j]); }
    for (size_t len = 2; len <= n; len <<= 1) {
        const double ang = -2 * 3.14159265358979323846 / double(len);
        const std::complex<double> wl(std::cos(ang), std::sin(ang));
        for (size_t i = 0; i < n; i += len) {
            std::complex<double> w(1);
            for (size_t j = 0; j < len / 2; ++j) { const auto u = a[i + j], v = a[i + j + len / 2] * w; a[i + j] = u + v; a[i + j + len / 2] = u - v; w *= wl; }
        }
    }
}

// the harmonics' levels (dB) of x from sample a, N points (a power of two), f0 known
inline std::vector<double> harmonics(const std::vector<float>& x, size_t a, size_t N, double f0, double sr, double fmax = 5000) {
    std::vector<std::complex<double>> X(N);
    for (size_t i = 0; i < N && a + i < x.size(); ++i) X[i] = x[a + i] * (0.5 - 0.5 * std::cos(2 * 3.14159265358979323846 * double(i) / double(N)));
    fft(X);
    std::vector<double> h;
    for (int k = 1; k * f0 < fmax; ++k) {
        const double c = k * f0 / sr * double(N), w = std::max(2.0, 0.2 * f0 / sr * double(N));
        double m = 0;
        for (long b = long(c - w); b <= long(c + w); ++b) if (b > 0 && b < long(N / 2)) m = std::max(m, std::abs(X[size_t(b)]));
        h.push_back(20 * std::log10(m + 1e-12));
    }
    return h;
}

// the formants: the harmonic envelope's peaks (Hz), lowest first. tilt: dB an octave added (a formant on the skirt of
// a stronger one below it, F2 of AO over its F1, shows as a peak once the skirt's fall is levelled)
inline std::vector<double> formants(const std::vector<float>& x, size_t a, size_t N, double f0, double sr, double fmax = 5000, double tilt = 0) {
    auto h = harmonics(x, a, N, f0, sr, fmax);
    for (size_t k = 0; k < h.size(); ++k) h[k] += tilt * std::log2(double(k + 1));
    std::vector<double> out;
    for (size_t k = 1; k + 1 < h.size(); ++k) {
        if (!(h[k] >= h[k - 1] && h[k] >= h[k + 1] && h[k] - std::min(h[k - 1], h[k + 1]) >= 1.5)) continue;
        const double y0 = h[k - 1], y1 = h[k], y2 = h[k + 1], den = y0 - 2 * y1 + y2;
        const double d = den < 0 ? std::clamp(0.5 * (y0 - y2) / den, -0.5, 0.5) : 0;
        out.push_back((double(k) + 1 + d) * f0);
    }
    return out;
}

} // namespace fmeas
