// DSP-88 reverbs and echoes (docs/STELLATE88.md section 12), for the send slots (FxSlotProc in Fx.cpp hands them
// their types). The reverbs are feedback delay networks in the manner of the early-80s digital reverbs: a pre-delay,
// a stereo input diffuser (four allpasses a side), eight modulated delay lines through a Hadamard matrix, each with
// an absorption filter so the highs die first (Jot's design: RT60 at DC and at Nyquist), early reflections for ROOM,
// a gate for GATED and an octave-up pitch shifter in the loop for SHIMMER. The echoes run tape in their feedback:
// wow, flutter, saturation and the tape's band. The parameter names and ranges are the old ones (ui/model.js
// FX_PARAMS), tuned so a song's settings sound as they did, smoother. Memory is allocated in prepare().
#pragma once
#include "Fx.h"
#include "Model.h"

namespace s88 {

class Reverb {
public:
    void prepare(double sr);
    void set(int type, const float p[4]); // p: the slot's parameters, 0..1
    void process(const float* inL, const float* inR, float* outL, float* outR, int n);
    void reset();

private:
    static constexpr int N = 8;
    double sr = 48000;
    int type = FX_HALL;
    DelayLine pre[2], dif[2][4], line[N], er[2], lap[N]; // lap: an allpass in each line, so the echoes multiply fast
    double preLen = 1, difLen[2][4] = {}, difG = 0.6;
    double len[N] = {}, lapLen[N] = {}, modDepth = 0;
    float lapG = 0.6f;
    float gDc[N] = {}, pole[N] = {}, lpz[N] = {};
    float lfoC[N] = {}, lfoS[N] = {}, rotC[N] = {}, rotS[N] = {}; // quadrature oscillators, one per line
    float inHp[2] = {}, inHpK = 0;
    double wet = 0.3, width = 1;
    // ROOM: early reflections
    double erTap[8] = {}, erGain[8] = {}, early = 0;
    // GATED
    bool gated = false;
    double gate = 0, gateEnv = 0, gateTimer = 0, gateLen = 0;
    // SHIMMER: two read heads at twice speed, crossfaded, an octave up of the tail back into the tank
    DelayLine shim;
    Biquad shimHp;
    double shimPh = 0, shimAmt = 0;
    float shimFb = 0;
};

// ECHO, PING-PONG and TAPE ECHO: tempo-synced times (as before) through a tape path in the feedback
class Echo {
public:
    void prepare(double sr);
    void set(int type, const float p[4], int sync, int div, double bpm);
    void process(const float* inL, const float* inR, float* outL, float* outR, int n);
    void reset();

private:
    float tape(float x, int c); // the feedback's tape: band, head bump, saturation
    double sr = 48000;
    int type = FX_ECHO;
    float p[4] = {};
    double target = 1, now = -1;
    DelayLine dl[2];
    Biquad lp, hp, bump;
    double wowPh[2] = {}, flPh[2] = {}, wowD = 0, flD = 0, drift = 0, driftT = 0;
    uint32_t rs = 0x9E3779B9u;
    float fb = 0, satDrive = 1, bias = 0, bumpG = 0;
};

} // namespace s88
