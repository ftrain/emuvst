// MXA-88 strip EQ (docs/STELLATE88.md 14.1): a low shelf, a bell and a high shelf per track, after the inserts and
// before the level, pan and the arbiter. Each band is a TPT (zero-delay-feedback) state-variable filter with Andrew
// Simper's shelf and bell mixes, so its response is the bilinear transform of the analog prototype, warped at its own
// frequency. Every value is 0..127 as the perform controls: gains 64 = 0 dB, 0 = -15 dB, 127 = +15 dB; lowF 20..500 Hz,
// midF 200 Hz..8 kHz, highF 1.5..16 kHz (log); midQ 0.3..6 (log). The coefficients glide in a line across each block
// (a ramp or a lane is heard a sample at a time). Flat (every gain 64, or off) is bypassed: the samples pass untouched.
#pragma once
#include <cmath>

namespace s88 {

struct EqSettings {
    int on = 1;
    float low = 64, lowF = 63.5f, mid = 64, midF = 55.5f, midQ = 51.0f, high = 64, highF = 89.75f; // 100 Hz, 1 kHz, Q 1, 8 kHz (as near as a binary fraction lands: 1003 Hz, 7997 Hz)
    bool flat() const { return !on || (low == 64 && mid == 64 && high == 64); }
};

namespace eq {
inline double gainDb(double v) { return v >= 64 ? (v - 64) / 63 * 15 : (v - 64) / 64 * 15; }
inline double lowHz(double v) { return 20 * std::pow(25.0, v / 127); }
inline double midHz(double v) { return 200 * std::pow(40.0, v / 127); }
inline double midQ(double v) { return 0.3 * std::pow(20.0, v / 127); }
inline double highHz(double v) { return 1500 * std::pow(16000.0 / 1500.0, v / 127); }
// one band's coefficients: g, k and the output mix m0 (input), m1 (band), m2 (low)
struct Band { double g = 0, k = 1.4142135623730951, m0 = 1, m1 = 0, m2 = 0; };
enum Kind { LOW_SHELF, BELL, HIGH_SHELF };
Band design(int kind, double hz, double q, double db, double sr);
// the analog prototype's response at f (what the band does, bilinear: exact for the TPT filter), as a magnitude
double response(const Band& b, double f, double sr);
} // namespace eq

class StripEq {
public:
    void prepare(double sr);
    void reset();
    // L, R in place; s the settings for the block's end (the last block's are where it glides from)
    void process(const EqSettings& s, float* L, float* R, int n);

private:
    void designAll(const EqSettings& s, eq::Band* out) const;
    double sr = 48000;
    eq::Band prev[3], next[3];
    double ic1[3][2] = {}, ic2[3][2] = {};
    bool live = false; // processing (not bypassed) since the last flat block
};

} // namespace s88
