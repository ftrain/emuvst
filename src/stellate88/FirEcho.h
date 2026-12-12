// FIR ECHO (docs/STELLATE88.md section 62): the echo of the early-90s console's sound chip as a track insert. One
// line; what comes back out of it goes through an 8-tap FIR (taps a 32 kHz frame apart, as the chip ran, each
// -128..127 over 128), and that is both the echo heard and what is fed back in:
//   fir(t)  = sum_k c_k / 128 * line(t - D - k / 32000 s)
//   line(t) = in(t) + FEEDBACK * fir(t)
//   out(t)  = in(t) + LEVEL * fir(t)            (the right side's echo turned over with INVERT)
// P1 DELAY (a list, 0..14: 1..15 steps of 16 ms, 16..240 ms), P2 FEEDBACK (0..0.99), P3 LEVEL (0..1), P4 INVERT (OFF, RIGHT). Its
// mode is a preset of taps (CLEAR, DARK, WARM, THIN, HOLLOW) or OWN, the slot's own (InsertSlot::fir).
// Memory is allocated in prepare(); process() does not allocate.
#pragma once
#include "Model.h"
#include <cstdint>
#include <vector>

namespace s88 {

class FirEcho {
public:
    static const int8_t PRESETS[FIR_PRESETS][8];
    static constexpr double STEP_MS = 16, CHIP_HZ = 32000;
    static int steps(float p0) { return 1 + std::clamp(int(std::lround(double(clampf(p0, 0, 14)))), 0, 14); } // (DELAY's list: 16 MS .. 240 MS)
    static double delayMs(float p0) { return STEP_MS * steps(p0); }
    // the taps a slot plays: its preset's, or OWN its own
    static void taps(const InsertSlot& s, float out[8]);
    void prepare(double sr);
    void reset();
    // the track through it, against the track by MIX (target, gliding wet as the other inserts do)
    void process(const InsertSlot& s, float* L, float* R, int n, float target, float& wet);

private:
    double sr = 48000, spacing = 1.5;
    std::vector<float> line[2];
    size_t w = 0;
    float fb = 0, lv = 0; // (FEEDBACK and LEVEL, glided)
};

} // namespace s88
