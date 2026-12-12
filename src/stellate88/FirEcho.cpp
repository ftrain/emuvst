// FIR ECHO (docs/STELLATE88.md section 62): see FirEcho.h.
#include "FirEcho.h"
#include <algorithm>
#include <cmath>
#include "Maths.h"

namespace s88 {

// the presets, by their sound: CLEAR (the line as it is), DARK (a low-pass: the murky echo of a cave), WARM (a gentle
// roll-off, each tap half the last), THIN (a high-pass: a tinny slapback), HOLLOW (a band-pass: a pipe's ring)
const int8_t FirEcho::PRESETS[FIR_PRESETS][8] = {
    { 127, 0, 0, 0, 0, 0, 0, 0 },
    { 12, 33, 43, 43, 19, -2, -13, -7 },
    { 64, 32, 16, 8, 4, 2, 1, 1 },
    { 88, -65, -37, -16, -2, 7, 12, 12 },
    { 52, 51, 0, -39, -27, 1, -4, -21 },
};

void FirEcho::taps(const InsertSlot& s, float out[8]) {
    const int m = std::clamp(s.mode, 0, FIR_PRESETS);
    for (int k = 0; k < 8; ++k) out[k] = float(m < FIR_PRESETS ? PRESETS[m][k] : s.fir[size_t(k)]) / 128;
}

void FirEcho::prepare(double rate) {
    sr = rate;
    spacing = sr / CHIP_HZ;
    const size_t len = size_t(std::ceil(sr * (15 * STEP_MS / 1000) + 8 * spacing)) + 4;
    for (auto& l : line) l.assign(len, 0.f);
    reset();
}

void FirEcho::reset() {
    for (auto& l : line) std::fill(l.begin(), l.end(), 0.f);
    w = 0;
    fb = lv = -1;
}

void FirEcho::process(const InsertSlot& s, float* L, float* R, int n, float target, float& wet) {
    const size_t len = line[0].size();
    if (len == 0) return;
    float c[8];
    taps(s, c);
    const double D = delayMs(s.p[0]) * sr / 1000;
    const float fbT = clampf(s.p[1], 0, 100) / 100 * 0.99f, lvT = clampf(s.p[2], 0, 100) / 100, inv = s.p[3] >= 0.5f ? -1.f : 1.f;
    if (fb < 0) { fb = fbT; lv = lvT; }
    const float g = float(1 - s88m::exp(-1 / (0.01 * sr))), wk = g;
    auto at = [&](const std::vector<float>& l, double d) {
        double r = double(w) - d;
        if (r < 0) r += double(len);
        const size_t i = size_t(r) % len;
        const float f = float(r - std::floor(r)), a = l[i];
        return f > 0 ? a + (l[(i + 1) % len] - a) * f : a;
    };
    for (int i = 0; i < n; ++i) {
        fb += (fbT - fb) * g;
        lv += (lvT - lv) * g;
        float* io[2] = { &L[i], &R[i] };
        float y[2] = { 0, 0 };
        for (int ch = 0; ch < 2; ++ch) {
            float acc = 0;
            for (int k = 0; k < 8; ++k) acc += c[k] * at(line[ch], D + k * spacing);
            acc = clampf(acc, -4, 4);
            const float x = *io[ch];
            line[ch][w] = clampf(std::isfinite(x) ? x + fb * acc : 0.f, -2, 2);
            y[ch] = x + lv * acc * (ch == 1 ? inv : 1.f);
        }
        w = (w + 1) % len;
        wet += (target - wet) * wk;
        L[i] += (y[0] - L[i]) * wet;
        R[i] += (y[1] - R[i]) * wet;
    }
}

} // namespace s88
