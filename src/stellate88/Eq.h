// MXA-88 strip EQ (docs/STELLATE88.md 14.1): a low shelf, a bell and a high shelf per track, after the inserts and
// before the level, pan and the arbiter. Each band is a TPT (zero-delay-feedback) state-variable filter with Andrew
// Simper's shelf and bell mixes, so its response is the bilinear transform of the analog prototype, warped at its own
// frequency. Every value is 0..127 as the perform controls: gains 64 = 0 dB, 0 = -15 dB, 127 = +15 dB; lowF 20..500 Hz,
// midF 200 Hz..8 kHz, highF 1.5..16 kHz; midQ 0.3..6 (log, through the defaults: 64 100 Hz, 55 1 kHz, 90 8 kHz, 51 Q 1). The coefficients glide in a line across each block
// (a ramp or a lane is heard a sample at a time). Flat (every gain 64, or off) is bypassed: the samples pass untouched.
#pragma once
#include <cmath>

namespace s88 {

struct EqSettings {
    int on = 1;
    float low = 64, lowF = 64, mid = 64, midF = 55, midQ = 51, high = 64, highF = 90; // 100 Hz, 1 kHz, Q 1, 8 kHz exactly
    bool flat() const { return !on || (low == 64 && mid == 64 && high == 64); }
};

namespace eq {
inline double gainDb(double v) { return v >= 64 ? (v - 64) / 63 * 15 : (v - 64) / 64 * 15; }
// a log scale from lo (0) to hi (127) through mid at the default d: two log segments meeting there, so each default lands
// exactly (ui/model.js M.eqLowHz etc. are the same functions)
inline double logThrough(double v, double lo, double mid, double hi, double d) {
    return v <= d ? lo * std::pow(mid / lo, v / d) : mid * std::pow(hi / mid, (v - d) / (127 - d));
}
inline double lowHz(double v) { return logThrough(v, 20, 100, 500, 64); }
inline double midHz(double v) { return logThrough(v, 200, 1000, 8000, 55); }
inline double midQ(double v) { return logThrough(v, 0.3, 1, 6, 51); }
inline double highHz(double v) { return logThrough(v, 1500, 8000, 16000, 90); }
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
