// The ISD-88's formant choir (spec section 2): a Klatt-style synthesiser, one to four singers per voice.
//
// Each singer has a glottal source (a KLGLOTT88 pulse with jitter, shimmer, spectral tilt and aspiration
// noise), a cascade tract (a nasal zero and pole, then F5..F1) and a parallel branch of two noise
// resonators and a bypass for fricatives and bursts. Its parameters move on a 10 ms frame clock: at each
// frame the singer's place in the phoneme sequence advances and a new target is computed, with
// coarticulation (each parameter moves from the boundary between two segments to the segment's
// target and on to the next boundary); between frames the targets are interpolated.
#pragma once
#include "Model.h"
#include <cstdint>

namespace s88 {

struct Reso { // a Klatt resonator (unity gain at DC), or with anti = true its inverse (an antiresonator)
    float a = 1, b = 0, c = 0, z1 = 0, z2 = 0;
    void set(double f, double bw, double sr, bool anti = false);
    float run(float x) { const float y = a * x + b * z1 + c * z2; z2 = z1; z1 = y; return y; }
    float runAnti(float x) { const float y = a * x + b * z1 + c * z2; z2 = z1; z1 = x; return y; }
};
struct Bp { // a two-pole band-pass with unity gain at its centre
    float g = 0, b = 0, c = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    void set(double f, double bw, double sr);
    float run(float x) { const float y = g * (x - x2) + b * y1 + c * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; }
};

struct ChoirFrame {
    float f[5] = { 500, 1500, 2500, 3300, 3850 }, bw[5] = { 70, 100, 150, 250, 200 };
    float av = 0, ah = 0, af = 0, ab = 0, nasal = 0;
    float fp1 = 5000, bp1 = 800, ap1 = 0, fp2 = 0, bp2 = 0, ap2 = 0;
};

struct Singer {
    // where it is in the word: segment, ms into it, and ms still to wait before it starts
    int idx = 0;
    double t = 0, wait = 0;
    bool done = false;
    ChoirFrame from, to;
    // the voice
    float semis = 0, cents = 0, scale = 1, vibRate = 5.3f, vibPh = 0;
    double ph = 0;
    float jit = 1, shim = 1, tilt = 0, asp = 0, burst = 0, burstK = 0, click = 0;
    float fp1 = 5000, bp1 = 800, fp2 = 0, bp2 = 0; // the parallel filters' settings now
    uint32_t rng = 1;
    Reso r[5], npole, nzero;
    Bp p1, p2;
    float f1 = 500, f2 = 1500; // for the screen
    float xPrev = 0;
    bool steady = false; // a held sound: the filters are already where they should be
    // legato: the frame the last word was at when this one took over; its first segment glides from there
    bool carryOn = false;
    float pw = 2.66f, agc = 1; // the voiced power followed, and the gain evening the vowels out
    bool voiced = false;       // voiced in the last block
    ChoirFrame carry;
};

struct ChoirSetup {
    int singers = 1, harmony = HM_UNISON, voiceType = VT_TENOR;
    int note = 60, key = 0;
    const std::vector<int>* scale = nullptr;
    float detune = 12;  // cents of spread between singers
    float vib = 30;     // patch.speech.vib
    float rate = 100;   // patch.speech.rate (percent)
    float size = 100;   // patch.speech.size (percent: the tract)
    float glide = 35;   // patch.speech.glide: how slow the transitions are (35 = as Klatt)
    float cons = 100, breath = 0;
    uint32_t seed = 1;
};

class Choir {
public:
    static constexpr int maxSingers = 4;
    void start(const Seg* segs, int n, int hold, bool released, const ChoirSetup& s, double sr);
    void release() { released = true; }
    // every control block: the frame clock, then the filters for this block; hz the voice's pitch now
    void control(int n, float vowelShift, double hz = 220);
    // one sample; hz is the voice's pitch now, in the talking-box input (an operator's modulators)
    float run(double hz, float in);
    bool finished() const { return fin; }
    bool active() const { return on; }
    const Singer& singer(int i) const { return sg[i]; }
    int segIndex() const { return sg[0].idx; }

private:
    ChoirFrame eval(const Singer& s, int idx, double t, float shift) const;
    void advance(Singer& s, double ms);
    void coeffs(Singer& s, float k);
    const Seg* segs = nullptr;
    int nsegs = 0, hold = -1;
    bool released = false, fin = true, on = false;
    int n = 1, type = VT_TENOR;
    double sr = 48000, frameLen = 480, frameAt = 0, ageMs = 0;
    float stepMs = 10, transK = 1, cons = 1, breath = 0, vib = 0.3f, oq = 0.6f, tiltK = 0.6f, jitter = 0.01f, shimmer = 0.06f, gain = 1;
    float shift = 0;
    float atkMs = 25, relMs = 30; // the syllable's envelope: in at a word's start, out at its end
    double hzNow = 220;
    float agcPw = 0, agcK = 0;
    Singer sg[maxSingers];
};

} // namespace s88
