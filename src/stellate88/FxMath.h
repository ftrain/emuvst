// Two small functions the echoes use, shared with the microcode (Micro.cpp) so that a program written in it gives the
// same samples as the C++ it stands in for.
#pragma once
#include <cmath>

namespace s88 {

inline float padeTanh(float x) {
    if (x > 4.97f) return 1;
    if (x < -4.97f) return -1;
    const float x2 = x * x;
    return x * (135135 + x2 * (17325 + x2 * (378 + x2))) / (135135 + x2 * (62370 + x2 * (3150 + x2 * 28)));
}
// sin(2 pi x) for any x by Bhaskara's approximation, within 0.2% (enough for the echoes' wow and flutter)
inline double sin2pi(double x) {
    x -= std::floor(x);
    double y = x < 0.5 ? x : x - 0.5; // half a cycle, then the sign
    const double sgn = x < 0.5 ? 1 : -1;
    y = y * 2;                         // 0..1 over the half
    const double t = y * (1 - y);
    return sgn * 16 * t / (5 - 4 * t);
}

} // namespace s88
