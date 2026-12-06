#include "Eq.h"
#include <algorithm>
#include <complex>

namespace s88 {

namespace eq {
constexpr double PI_ = 3.14159265358979323846;

Band design(int kind, double hz, double q, double db, double sr) {
    Band b;
    const double A = std::pow(10.0, db / 40), w = std::tan(PI_ * std::min(hz, sr * 0.49) / sr);
    switch (kind) {
    case LOW_SHELF: // Simper: g = tan / sqrt(A), m1 = k (A - 1), m2 = A^2 - 1
        b.k = 1.4142135623730951;
        b.g = w / std::sqrt(A);
        b.m0 = 1; b.m1 = b.k * (A - 1); b.m2 = A * A - 1;
        break;
    case HIGH_SHELF: // g = tan * sqrt(A), m0 = A^2, m1 = k (1 - A) A, m2 = 1 - A^2
        b.k = 1.4142135623730951;
        b.g = w * std::sqrt(A);
        b.m0 = A * A; b.m1 = b.k * (1 - A) * A; b.m2 = 1 - A * A;
        break;
    default: // the bell: k = 1 / (Q A), m1 = k (A^2 - 1)
        b.k = 1 / (q * A);
        b.g = w;
        b.m0 = 1; b.m1 = b.k * (A * A - 1); b.m2 = 0;
    }
    return b;
}

double response(const Band& b, double f, double sr) {
    // the SVF's low and band outputs, 1/D and s/D, D = s^2 + k s + 1, at s = j tan(pi f / sr) / g
    const std::complex<double> s(0, std::tan(PI_ * f / sr) / b.g);
    const std::complex<double> D = s * s + b.k * s + 1.0;
    return std::abs(b.m0 + (b.m1 * s + b.m2) / D);
}
} // namespace eq

void StripEq::prepare(double rate) { sr = rate; reset(); }

void StripEq::reset() {
    for (auto& a : ic1) a[0] = a[1] = 0;
    for (auto& a : ic2) a[0] = a[1] = 0;
    live = false;
}

void StripEq::designAll(const EqSettings& s, eq::Band* out) const {
    out[0] = eq::design(eq::LOW_SHELF, eq::lowHz(s.lowF), 0.7071, s.on ? eq::gainDb(s.low) : 0, sr);
    out[1] = eq::design(eq::BELL, eq::midHz(s.midF), eq::midQ(s.midQ), s.on ? eq::gainDb(s.mid) : 0, sr);
    out[2] = eq::design(eq::HIGH_SHELF, eq::highHz(s.highF), 0.7071, s.on ? eq::gainDb(s.high) : 0, sr);
}

void StripEq::process(const EqSettings& s, float* L, float* R, int n) {
    if (s.flat() && !live) return; // bypassed: not a sample touched (the golden renders hold)
    designAll(s, next);
    if (!live) { std::copy(next, next + 3, prev); reset(); live = true; } // from flat: no glide from where it never was
    const double inv = 1.0 / std::max(1, n);
    for (int i = 0; i < n; ++i) {
        const double f = double(i + 1) * inv;
        double x[2] = { L[i], R[i] };
        for (int b = 0; b < 3; ++b) {
            const eq::Band& p = prev[b];
            const eq::Band& q = next[b];
            const double g = p.g + (q.g - p.g) * f, k = p.k + (q.k - p.k) * f;
            const double m0 = p.m0 + (q.m0 - p.m0) * f, m1 = p.m1 + (q.m1 - p.m1) * f, m2 = p.m2 + (q.m2 - p.m2) * f;
            const double a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2;
            for (int c = 0; c < 2; ++c) {
                const double v0 = x[c], v3 = v0 - ic2[b][c];
                const double v1 = a1 * ic1[b][c] + a2 * v3, v2 = ic2[b][c] + a2 * ic1[b][c] + a3 * v3;
                ic1[b][c] = 2 * v1 - ic1[b][c];
                ic2[b][c] = 2 * v2 - ic2[b][c];
                x[c] = m0 * v0 + m1 * v1 + m2 * v2;
            }
        }
        L[i] = float(x[0]);
        R[i] = float(x[1]);
    }
    std::copy(next, next + 3, prev);
    if (s.flat()) live = false; // it has glided to flat: bypassed from the next block (the state starts clean then)
}

} // namespace s88
