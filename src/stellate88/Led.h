// The LED filter (docs/STELLATE88.md section 66): the late-80s 16-bit home computer's fixed low-pass on its output,
// switched with its power light: two poles, Butterworth, at 3.3 kHz. song.machine.led puts it on the master, last.
#pragma once
#include "Maths.h"
#include <cmath>

namespace s88 {

struct LedFilter {
    static constexpr double HZ = 3300;
    float b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0, z[2][2] = {};
    void prepare(double sr) {
        const double K = s88m::tan(3.14159265358979323846 * HZ / sr), K2 = K * K, Q = 0.70710678, nm = 1 / (1 + K / Q + K2);
        b0 = float(K2 * nm); b1 = 2 * b0; b2 = b0; a1 = float(2 * (K2 - 1) * nm); a2 = float((1 - K / Q + K2) * nm);
        reset();
    }
    void reset() { z[0][0] = z[0][1] = z[1][0] = z[1][1] = 0; }
    void process(float* L, float* R, int n) {
        for (int c = 0; c < 2; ++c) {
            float* x = c ? R : L;
            float z1 = z[c][0], z2 = z[c][1];
            for (int i = 0; i < n; ++i) { const float y = b0 * x[i] + z1; z1 = b1 * x[i] - a1 * y + z2; z2 = b2 * x[i] - a2 * y; x[i] = y; }
            z[c][0] = std::fabs(z1) < 1e-15f ? 0.f : z1;
            z[c][1] = std::fabs(z2) < 1e-15f ? 0.f : z2;
        }
    }
};

} // namespace s88
