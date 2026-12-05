// DSP-88: the three effect slots every track sends to, and the master limiter.
// Native equivalents of the WebAudio graphs in engine.js's buildFx(). All memory is
// allocated in prepare(); process() does not allocate.
#pragma once
#include "Model.h"
#include <algorithm>
#include <vector>

namespace s88 {

struct Biquad {
    double b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0, z1[2] = { 0, 0 }, z2[2] = { 0, 0 };
    void lowpass(double hz, double q, double sr);
    void allpass(double hz, double q, double sr);
    void highpass(double hz, double q, double sr);
    void reset() { z1[0] = z1[1] = z2[0] = z2[1] = 0; }
    float run(float x, int c) {
        const double y = b0 * x + z1[c];
        z1[c] = b1 * x - a1 * y + z2[c];
        z2[c] = b2 * x - a2 * y;
        return float(y);
    }
};

struct DelayLine {
    std::vector<float> buf;
    size_t w = 0;
    void init(size_t n) { buf.assign(n + 4, 0.f); w = 0; }
    void clear() { std::fill(buf.begin(), buf.end(), 0.f); }
    void push(float x) { buf[w] = x; if (++w == buf.size()) w = 0; }
    float tap(double d) const { // d samples ago (fractional), 1 = the last sample pushed
        const size_t n = buf.size();
        d = d < 1 ? 1 : d > double(n - 2) ? double(n - 2) : d;
        const size_t i = size_t(d);
        const float fr = float(d - double(i));
        const float a = buf[(w + n - i) % n], b = buf[(w + n - i - 1) % n];
        return a + (b - a) * fr;
    }
};

class FxSlotProc {
public:
    void prepare(double sr);
    void set(const FxSlot& slot, double bpm); // called every block; cheap when nothing changed
    void setClock(double pos16, double inc16) { clkPos = pos16; clkInc = inc16; } // musical time, for synced rates
    void process(const float* inL, const float* inR, float* outL, float* outR, int n);
    void reset();

private:
    void reverb(const float* inL, const float* inR, float* outL, float* outR, int n);
    double lfoInc(double freeHz, int k); // per sample; synced: locked to the clock (and phase set from it)
    double clkPos = 0, clkInc = 0;
    // shimmer: an octave up, fed back into the reverb
    DelayLine shim[2];
    double shimPh = 0;
    float shimFb[2] = { 0, 0 };
    Biquad shimHp;
    // tape echo
    Biquad tapeHp;

    double sr = 48000;
    int type = FX_OFF;
    float p[4] = { 0.5f, 0.5f, 0.5f, 0.5f };
    double bpm = 120;
    int sync = 0, div = 0;
    bool dirty = true;

    // reverb: pre-delay, 4 input allpasses, an 8-line feedback delay network
    DelayLine pre[2];
    DelayLine ap[4];
    DelayLine fdn[8];
    double fdnLen[8] = {}, fdnGain[8] = {}, fdnLp[8] = {}, damp = 0.3, preLen = 1, apLen[4] = {}, apG = 0.6, wet = 0.3, width = 1;
    double gate = 0, gateEnv = 0, gateTimer = 0, gateLen = 0;
    bool gated = false;
    // echoes, chorus, flanger
    DelayLine dl[2], ens[2];
    Biquad lp, lp2[3], tone;
    double delayNow = -1, lfo[3] = { 0, 0, 0 };
    double fbL = 0, fbR = 0;
    // phaser
    Biquad aps[10];
    float phFb[2] = { 0, 0 };
    // crusher
    float hold[2] = { 0, 0 };
    int holdN = 0;
};

// The master: level, then a gentle limiter (as engine.js's DynamicsCompressor: -4 dB, 3 dB knee, 16:1, 2 ms / 120 ms).
class Limiter {
public:
    void prepare(double sr);
    void process(float* L, float* R, int n);
    float reductionDb() const { return float(gr); }

private:
    double att = 0, rel = 0, gr = 0;
};

} // namespace s88
