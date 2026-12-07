// The ISD-88's voice, shared by the reference (Synth.cpp, a voice at a time) and the SIMD engine (VoiceSimd.cpp,
// four voices at a time): a control block's constants, and the waveform helpers both use. Internal to the engine.
#pragma once
#include "EngineImpl.h"
#include "Tables.h"

namespace s88 {

// what a voice's control block (16 samples) works out for its samples
struct VoiceBlock {
    int n = 0;
    int filt = 0, ramp = 0, crush = 0, law = 0;
    bool grit = false;
    double fc = 0, rr = 0, baseHz = 0, dacInc = 0;
    float drive = 1, vlev = 0, bits = 0, fm = 1;
    float opLv[4] = {}, opPan[4] = {};
    // per operator
    double inc[4][8], srate[4][8];
    int nus[4], mip[4];
    float wp[4], pwv[4], pdAmt[4], nk[4], fbScale[4];
    Corners tc[4];
    // a TABLE operator that moved in this block: the frames (and mip levels) read from the last block's point to this
    // one's, each its weight sample by sample (both blocks' corners: a weight comes in from 0 or goes out to 0, so a frame
    // boundary, the trilinear corners changing and a mip level changing are all continuous). still: tc and mip as ever
    struct TableMix { bool still = true; int n = 0; int frame[16]; int lvl[16]; float w[16][eng::CTL]; };
    TableMix tmx[4];
    const Sample* smp[4];
    int plD[4]; // PLUCK: integer delay, allpass coefficient, loop gain and loop filter
    float plC[4], plG[4], plS[4], plBow[4];
    DrumParams dp[4];
    // the waves the operators play this block (their own, or the driver's), and the chip tricks: hard sync and SID ring
    // from operator syncSrc/ringSrc (-1 none), the test bit (held at zero, silent)
    int wave[4];
    int syncSrc[4], ringSrc[4];
    bool test[4];
    bool tricks = false; // any of them on (else the samples run as ever)
    // what the reference's zeroed locals give a read before a write: nothing an operator of its type reads (each
    // type writes what it reads), so only the counts and the pointers
    void clear() {
        for (int k = 0; k < 4; ++k) {
            nus[k] = 0;
            tc[k].n = 0;
            tmx[k].still = true;
            smp[k] = nullptr;
            wave[k] = 0;
            syncSrc[k] = ringSrc[k] = -1;
            test[k] = false;
        }
        tricks = false;
    }
};

// can a patch's voices run four at a time (VoiceSimd.cpp)
bool groupable(const Patch& P);

namespace eng {
inline double wrap(double p) { return p - std::floor(p); }
// a four-sample BLEP: the residual of a unit step band-limited by a cubic B-spline (the integral of the
// kernel, less the step), x samples after the step. Cleaner than the two-sample polyBLEP at high notes.
inline float blepR(double x) {
    const double a = std::fabs(x);
    double c; // the integral from -2 to -a
    if (a >= 2) return 0;
    if (a >= 1) { const double u = 2 - a; c = u * u * u * u / 24; }
    else { const double y = -a; c = (4 * y - 2 * y * y * y - 0.75 * y * y * y * y + 2.75) / 6; }
    return float(x < 0 ? c : -c);
}
inline float blep4(double p, double dt) { // p: the phase since the step, in cycles
    if (p < 2 * dt) return blepR(p / dt);
    if (p > 1 - 2 * dt) return blepR((p - 1) / dt);
    return 0;
}

// cubic (Hermite) interpolation of a sample at p, reading the loop's start after its end
inline float hermite(const float* d, double p, size_t end, int loop) {
    const size_t i = size_t(p);
    const float f = float(p - double(i));
    auto at = [&](long k) -> float {
        if (k < 0) return d[0];
        if (size_t(k) >= end) { if (loop >= 0 && size_t(loop) < end) k = loop + long((size_t(k) - end) % (end - size_t(loop))); else return 0.f; }
        return d[size_t(k)];
    };
    const long ii = long(i);
    const float xm = at(ii - 1), x0 = at(ii), x1 = at(ii + 1), x2 = at(ii + 2);
    const float c1 = 0.5f * (x1 - xm), c2 = xm - 2.5f * x0 + 2 * x1 - 0.5f * x2, c3 = 0.5f * (x2 - xm) + 1.5f * (x0 - x1);
    return ((c3 * f + c2) * f + c1) * f + x0;
}

// CZ phase distortion: the shape's waveform at phase p with the DCW amount a (0..1)
inline float pdWave(int shape, double p, float a) {
    switch (shape) {
    case PD_SAW: {
        const double d = 0.5 - 0.495 * a;
        const double q = p < d ? 0.5 * p / d : 0.5 + 0.5 * (p - d) / (1 - d);
        return -fsin(q + 0.25);
    }
    case PD_SQUARE: {
        const double h = p < 0.5 ? p * 2 : p * 2 - 1;
        const double w = std::min(1.0, h / (1 - 0.97 * a));
        return -fsin((p < 0.5 ? 0 : 0.5) + 0.5 * w + 0.25);
    }
    case PD_PULSE: {
        const double q = std::min(1.0, p / (1 - 0.97 * a));
        return -fsin(q + 0.25);
    }
    case PD_DOUBLESINE: return -(1 - a) * fsin(p + 0.25) - a * (0.55f * fsin(2 * p + 0.25) + 0.45f * fsin(p + 0.25));
    case PD_SAWPULSE: {
        double q;
        if (p < 0.5) { const double d = 0.25 - 0.245 * a; q = p < d ? 0.25 * p / d : 0.25 + 0.25 * (p - d) / (0.5 - d); }
        else q = 0.5 + 0.5 * std::min(1.0, (p * 2 - 1) / (1 - 0.97 * a));
        return -fsin(q + 0.25);
    }
    default: { // RESO 1 (saw window), 2 (triangle), 3 (trapezoid): a resonance at 1..16x, windowed
        const double r = 1 + a * 15;
        const float win = shape == PD_RESO1 ? float(1 - p) : shape == PD_RESO2 ? float(p < 0.5 ? 2 * p : 2 - 2 * p) : float(p < 0.5 ? 1 : 2 - 2 * p);
        const float mean = shape == PD_RESO3 ? 0.75f : 0.5f;
        return (win * (1 - fsin(p * r + 0.25)) - mean) * 1.2f;
    }
    }
}

} // namespace eng
} // namespace s88
