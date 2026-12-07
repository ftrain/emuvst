// The ISD-88's voice, shared by the reference (Synth.cpp, a voice at a time) and the SIMD engine (VoiceSimd.cpp,
// four voices at a time): a control block's constants, and the waveform helpers both use. Internal to the engine.
#pragma once
#include "EngineImpl.h"
#include "Tables.h"
#include "OscLib.h"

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
    // the waves the operators play this block (their own, or the driver's), and the chip tricks: hard sync and STELLATE 84 ring
    // from operator syncSrc/ringSrc (-1 none), the test bit (held at zero, silent)
    int wave[4];
    int syncSrc[4], ringSrc[4];
    bool test[4];
    bool tricks = false; // any of them on (else the samples run as ever)
    // section 31: an OSC's SHAPE (0..1 along a library wave's frames), SUB (0..1), a noise's DENSITY (0..100); ADDITIVE's
    // partials (their amplitudes, scaled; nPart the last that sounds) or SUPERSAW's side gain, its level and its spread
    float shp[4] = {}, sub[4] = {}, dens[4] = {};
    double sr = 48000;
    float part[4][numPartials] = {};
    int nPart[4] = {};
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

// ---- section 31: the library's waves, the noises and SUB, one sample (the reference and the lanes run this same code)
inline uint32_t xs32(uint32_t& x) { x ^= x << 13; x ^= x >> 17; x ^= x << 5; return x; }
inline float nwhite(uint32_t& x) { return float(int32_t(xs32(x))) * (1.f / 2147483648.f); }
inline float npink(float* b, float x) { // Paul Kellet's refined pink filter
    b[0] = 0.99886f * b[0] + x * 0.0555179f; b[1] = 0.99332f * b[1] + x * 0.0750759f; b[2] = 0.96900f * b[2] + x * 0.1538520f;
    b[3] = 0.86650f * b[3] + x * 0.3104856f; b[4] = 0.55000f * b[4] + x * 0.5329522f; b[5] = -0.7616f * b[5] - x * 0.0168980f;
    const float y = (b[0] + b[1] + b[2] + b[3] + b[4] + b[5] + b[6] + x * 0.5362f) * 0.11f;
    b[6] = x * 0.115926f;
    return y;
}
// a noise kind, its TONE (nk: the one-pole's coefficient, 1 open) and DENSITY; inc is the operator's pitch (the chip noises
// and S&H are clocked by it)
inline float noiseWave(OpState& s, int wv, double inc, float nk, float dens, double sr) {
    float w = 0;
    switch (wv) {
    case W_PINK: w = npink(s.pk, nwhite(s.nrng)) * 1.6f; break;
    case W_BROWN: s.nbr = (s.nbr + 0.02f * nwhite(s.nrng)) / 1.02f; w = s.nbr * 6.f; break;
    case W_BLUE: { const float pk = npink(s.pk, nwhite(s.nrng)); w = (pk - s.nprev) * 2.2f; s.nprev = pk; break; }
    case W_VIOLET: { const float x = nwhite(s.nrng); w = (x - s.nprev) * 0.6f; s.nprev = x; break; }
    case W_GREY: { // flat to the ear: the lows and the highs up, the middle down (an inverted equal-loudness curve, roughly)
        const float x = nwhite(s.nrng);
        s.nbr = (s.nbr + 0.02f * x) / 1.02f;
        w = s.nbr * 4.f + (x - s.nprev) * 0.3f;
        s.nprev = x;
        break;
    }
    case W_VELVET: // one impulse a grid period, at a random place in it, a random sign
        if (s.vpos >= s.vlen) {
            s.vpos = 0;
            s.vlen = std::max(1, int(sr / (100 * std::exp2(double(dens) / 100 * 7.6))));
            s.vat = int(xs32(s.nrng) % uint32_t(s.vlen));
            s.vsign = (xs32(s.nrng) & 0x100) ? 1.f : -1.f;
        }
        w = s.vpos == s.vat ? s.vsign : 0.f;
        ++s.vpos;
        break;
    case W_CRACKLE: { // sparse clicks of random size, DENSITY from one in two seconds to 2000 a second
        const double rate = 0.5 * std::exp2(double(dens) / 100 * 12);
        if (double(xs32(s.nrng) >> 8) * (1.0 / 16777216.0) < rate / sr) {
            const uint32_t r = xs32(s.nrng);
            s.ncr = (0.2f + 0.8f * float(r >> 9) * (1.f / 8388608.f)) * ((r & 1) ? 1.f : -1.f);
        }
        w = s.ncr;
        s.ncr *= 0.6f;
        break;
    }
    case W_DIGITAL: case W_LOOPNOISE: { // the NES's 15-bit LFSR: long, or the short 93-step loop (a pitch: the note's)
        const bool loop = wv == W_LOOPNOISE;
        s.nph += inc * (loop ? 93 : 32);
        while (s.nph >= 1) {
            s.nph -= 1;
            const uint32_t fb = (s.nlf ^ (s.nlf >> (loop ? 6 : 1))) & 1u;
            s.nlf = (s.nlf >> 1) | (fb << 14);
        }
        w = (s.nlf & 1u) ? 0.6f : -0.6f;
        break;
    }
    case W_SHNOISE: // a new random level each cycle of the operator's pitch, held
        s.nph += inc;
        if (s.nph >= 1) { s.nph -= std::floor(s.nph); s.nhold = nwhite(s.nrng); }
        w = s.nhold;
        break;
    default: break;
    }
    if (nk < 0.999f) { s.nlp += (w - s.nlp) * nk; w = s.nlp * (1 + (1 - nk) * 2); }
    return w;
}
// a library wave, SUPERSAW or ADDITIVE at phase p (dtp: its band-limiting step; inc: the operator's increment)
inline float libWave(OpState& s, int u, int wv, double p, double dtp, double inc, const VoiceBlock& b, int k) {
    switch (wv) {
    case W_SUPERSAW: { // the saw, and six more around it (their own phases), the spread and the side level by SHAPE
        float side = 0;
        for (int j = 0; j < 6; ++j) {
            const double r = 1 + SUPERSAW_OFF[j < 3 ? j : j + 1] * double(b.part[k][2]);
            double& q = s.sph[u][j];
            q += inc * r;
            if (q >= 1) q -= std::floor(q);
            side += float(2 * q - 1) - 2 * blep4(q, std::min(inc * r, 0.25));
        }
        return (float(2 * p - 1) - 2 * blep4(p, dtp) + side * b.part[k][0]) * b.part[k][1];
    }
    case W_ADDITIVE: { // the drawn partials, each only under Nyquist
        float y = 0;
        const int n = std::min(b.nPart[k], inc > 0 ? int(0.5 / inc) : numPartials);
        for (int h = 0; h < n; ++h) if (b.part[k][h] != 0) y += b.part[k][h] * fsin(p * (h + 1));
        return y;
    }
    case W_ORGAN: return oscLib().wave(wv, b.mip[k], (p + s.sflip[u]) * 0.5, b.shp[k]); // (a cycle of the 16')
    default: return wv >= W_LIB0 && wv <= W_LIB1 ? oscLib().wave(wv, b.mip[k], p, b.shp[k]) : 0.f;
    }
}
// SUB: a square an octave under, from the operator's own phase and its half-rate flip (band-limited at both edges)
inline float subWave(const OpState& s, int u, double inc) {
    const double q = (s.ph[u] + s.sflip[u]) * 0.5, dt = std::min(inc * 0.5, 0.25);
    double t2 = q - 0.5;
    if (t2 < 0) t2 += 1;
    return (q < 0.5 ? 1.f : -1.f) + 2 * blep4(q, dt) - 2 * blep4(t2, dt);
}
// a note's start: the noise seeded from the note (never the voice's dice), SUPERSAW's phases spread
inline void oscStart(OpState& s, const Op& o, uint64_t seed) {
    uint64_t z = seed * 0x9E3779B97F4A7C15ull + 0x632BE59BD9B4E019ull;
    z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ull;
    z = (z ^ (z >> 27)) * 0x94D049BB133111EBull;
    s.nrng = uint32_t(z ^ (z >> 31)) | 1u;
    s.nlf = 1;
    s.nph = 0;
    s.nbr = s.nprev = s.ncr = 0;
    for (float& b : s.pk) b = 0;
    s.vpos = s.vlen = 1;
    s.vat = 0;
    s.nhold = nwhite(s.nrng);
    for (int u = 0; u < 8; ++u) {
        s.sflip[u] = 0;
        for (int j = 0; j < 6; ++j) s.sph[u][j] = o.wave == W_SUPERSAW ? double(xs32(s.nrng) >> 8) * (1.0 / 16777216.0) : 0.0;
    }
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
