#include "Eq.h"
#include <algorithm>
#include <complex>
#include "Maths.h"

namespace s88 {

namespace eq {
constexpr double PI_ = 3.14159265358979323846;

Band design(int kind, double hz, double q, double db, double sr) {
    Band b;
    const double A = s88m::pow(10.0, db / 40), w = s88m::tan(PI_ * std::min(hz, sr * 0.49) / sr);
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
    case HIGH_PASS: // the SVF's high-pass, x - k band - low (Butterworth); hz 0: off, the input as it is
        b.k = 1.4142135623730951;
        b.g = s88m::tan(PI_ * std::min(hz > 0 ? hz : 20.0, sr * 0.49) / sr);
        b.m0 = 1; b.m1 = hz > 0 ? -b.k : 0; b.m2 = hz > 0 ? -1 : 0;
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
    const std::complex<double> s(0, s88m::tan(PI_ * f / sr) / b.g);
    const std::complex<double> D = s * s + b.k * s + 1.0;
    return std::abs(b.m0 + (b.m1 * s + b.m2) / D);
}
double stripPower(const EqSettings& s, double f, double sr) {
    if (s.flat()) return 1;
    double g = 1;
    if (s.cut > 0) { const double r = response(design(HIGH_PASS, cutHz(s.cut), 0.7071, 0, sr), f, sr); g *= r * r; }
    const Band b[3] = { design(LOW_SHELF, lowHz(s.lowF), 0.7071, gainDb(s.low), sr), design(BELL, midHz(s.midF), midQ(s.midQ), gainDb(s.mid), sr),
                        design(HIGH_SHELF, highHz(s.highF), 0.7071, gainDb(s.high), sr) };
    for (const Band& x : b) { const double r = response(x, f, sr); g *= r * r; }
    return g;
}
} // namespace eq

void StripEq::prepare(double rate) { sr = rate; reset(); }

void StripEq::reset() {
    for (auto& a : ic1) a[0] = a[1] = 0;
    for (auto& a : ic2) a[0] = a[1] = 0;
    live = false;
}

void StripEq::designAll(const EqSettings& s, eq::Band* out) const {
    out[3] = eq::design(eq::HIGH_PASS, s.on ? eq::cutHz(s.cut) : 0, 0.7071, 0, sr);
    out[0] = eq::design(eq::LOW_SHELF, eq::lowHz(s.lowF), 0.7071, s.on ? eq::gainDb(s.low) : 0, sr);
    out[1] = eq::design(eq::BELL, eq::midHz(s.midF), eq::midQ(s.midQ), s.on ? eq::gainDb(s.mid) : 0, sr);
    out[2] = eq::design(eq::HIGH_SHELF, eq::highHz(s.highF), 0.7071, s.on ? eq::gainDb(s.high) : 0, sr);
}

void StripEq::process(const EqSettings& s, float* L, float* R, int n) {
    if (s.flat() && !live) return; // bypassed: not a sample touched (the golden renders hold)
    designAll(s, next);
    if (!live) { std::copy(next, next + 4, prev); reset(); live = true; } // from flat: no glide from where it never was
    // the LOW CUT first (off at both ends of the block: not run, so the shelves alone are what they always were)
    static const int ORDER[4] = { 3, 0, 1, 2 };
    const bool cutRuns = prev[3].m1 != 0 || next[3].m1 != 0;
    if (!cutRuns) { ic1[3][0] = ic1[3][1] = ic2[3][0] = ic2[3][1] = 0; }
    const double inv = 1.0 / std::max(1, n);
    // a band that does not move in this block: its interpolation is its own value at every sample (p + (p - p) * f is
    // p), so its coefficients are worked out once here, the same numbers bit for bit (most blocks: an EQ held still)
    bool still[4];
    double ca1[4], ca2[4], ca3[4];
    for (int b = 0; b < 4; ++b) {
        const eq::Band& p = prev[b];
        const eq::Band& q = next[b];
        still[b] = p.g == q.g && p.k == q.k && p.m0 == q.m0 && p.m1 == q.m1 && p.m2 == q.m2;
        if (still[b]) { const double g = p.g, k = p.k; ca1[b] = 1 / (1 + g * (g + k)); ca2[b] = g * ca1[b]; ca3[b] = g * ca2[b]; }
    }
    for (int i = 0; i < n; ++i) {
        const double f = double(i + 1) * inv;
        double x[2] = { L[i], R[i] };
        for (int bi = cutRuns ? 0 : 1; bi < 4; ++bi) {
            const int b = ORDER[bi];
            const eq::Band& p = prev[b];
            const eq::Band& q = next[b];
            double m0, m1, m2, a1, a2, a3;
            if (still[b]) { m0 = p.m0; m1 = p.m1; m2 = p.m2; a1 = ca1[b]; a2 = ca2[b]; a3 = ca3[b]; }
            else {
                const double g = p.g + (q.g - p.g) * f, k = p.k + (q.k - p.k) * f;
                m0 = p.m0 + (q.m0 - p.m0) * f; m1 = p.m1 + (q.m1 - p.m1) * f; m2 = p.m2 + (q.m2 - p.m2) * f;
                a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2;
            }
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
    std::copy(next, next + 4, prev);
    if (s.flat()) live = false; // it has glided to flat: bypassed from the next block (the state starts clean then)
}

} // namespace s88
