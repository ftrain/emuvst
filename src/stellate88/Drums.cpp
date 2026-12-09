#include "Drums.h"
#include "Model.h"
#include <algorithm>
#include <cmath>
#include "Maths.h"

namespace s88 {

namespace {
inline float noise(uint32_t& s) { s = s * 1664525u + 1013904223u; return float(int32_t(s)) / 2147483648.f; }
inline float sin1(double ph) { return float(s88m::sin(2 * PI * ph)); }
inline float blep(double t, double dt) {
    if (t < dt) { const double x = t / dt; return float(x + x - x * x - 1); }
    if (t > 1 - dt) { const double x = (t - 1) / dt; return float(x * x + x + x + 1); }
    return 0;
}
// a band-limited square from a phase in cycles
inline float square(double& ph, double inc) {
    ph += inc;
    if (ph >= 1) ph -= 1;
    double t2 = ph + 0.5;
    if (t2 >= 1) t2 -= 1;
    return (ph < 0.5 ? 1.f : -1.f) + blep(ph, inc) - blep(t2, inc);
}
// a TPT state-variable filter on two states; returns the band-pass (or low-/high-pass by mode)
struct Svf {
    float g, k;
    Svf(double f, double q, double sr) : g(float(s88m::tan(PI * std::min(f, sr * 0.45) / sr))), k(float(1 / q)) {}
    float run(float x, float* z, int mode) const { // 0 band, 1 low, 2 high
        const float a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2;
        const float v3 = x - z[1], v1 = a1 * z[0] + a2 * v3, v2 = z[1] + a2 * z[0] + a3 * v3;
        z[0] = 2 * v1 - z[0];
        z[1] = 2 * v2 - z[1];
        return mode == 0 ? v1 : mode == 1 ? v2 : x - k * v1 - v2;
    }
};
inline float ex(double t, double tau) { return float(s88m::exp(-t / std::max(1e-5, tau))); }
const double METAL[6] = { 205.3, 304.4, 369.6, 522.7, 540.0, 800.0 };
} // namespace

void DrumState::start(uint32_t seed) {
    *this = DrumState();
    rng = seed | 1;
    done = false;
    // analog oscillators free-run: the metal starts anywhere
    for (int i = 0; i < 6; ++i) ph[i] = double(noise(rng) * 0.5f + 0.5f);
}

float drumSample(DrumState& s, const DrumParams& p, float pm) {
    if (s.done) return 0;
    const double sr = p.sr, dt = 1 / sr, t = s.t;
    const float tone = p.tone, snap = p.snap, D = std::max(0.05f, p.decay), acc = p.accent;
    float y = 0, amp = 0;
    switch (p.model) {
    case DR_KICK808: {
        const double f0 = 52 * p.tune;
        const double f = f0 * (1 + 0.45 * snap * ex(t, 0.006) + 0.12 * ex(t, 0.05) + 0.3 * acc * ex(t, 0.01));
        s.ph[0] += f * dt;
        const float e = ex(t, 0.16 * D);
        const float body = sin1(s.ph[0] + pm) * e;
        // the trigger's click, through the TONE low-pass
        const float clickRaw = (t < 0.0012 ? 1.f : 0.f) * (0.5f + snap) + noise(s.rng) * ex(t, 0.002) * snap * 0.3f;
        const float lpK = 0.05f + tone * 0.6f;
        s.z[0] += (clickRaw - s.z[0]) * lpK;
        y = s88m::tanh(body * 1.25f) * 0.95f + s.z[0] * 0.35f;
        amp = e;
        break;
    }
    case DR_KICK909: {
        const double f0 = 55 * p.tune;
        const double f = f0 * (1 + (2.5 + 2 * snap) * ex(t, 0.011) + 0.2 * ex(t, 0.06));
        s.ph[0] += f * dt;
        const float e = ex(t, 0.11 * D);
        const float drive = 1.4f + tone * 3.f + acc;
        const float body = s88m::tanh(sin1(s.ph[0] + pm) * drive) / s88m::tanh(drive) * e;
        // the attack: a filtered noise click and a short pulse
        float n = noise(s.rng);
        const Svf hp(1500, 0.7, sr);
        n = hp.run(n, s.z, 2);
        const float click = n * ex(t, 0.0025) * (0.2f + snap) * 0.8f + (t < 0.0008 ? 0.6f * snap : 0.f);
        y = body * 0.95f + click;
        amp = e;
        break;
    }
    case DR_SNARE808: {
        s.ph[0] += 180 * p.tune * dt;
        s.ph[1] += 330 * p.tune * dt;
        const float e1 = ex(t, 0.05 * D), e2 = ex(t, 0.028 * D);
        const float lowBal = 1.1f - tone * 0.6f;
        const float drum = (sin1(s.ph[0] + pm) * e1 * lowBal + sin1(s.ph[1] + pm) * e2 * 0.7f) * 0.6f;
        float n = noise(s.rng);
        const Svf hp(1800 + tone * 2500, 0.7, sr), lp(7000 + tone * 6000, 0.6, sr);
        n = lp.run(hp.run(n, s.z, 2), s.z + 2, 1);
        const float en = ex(t, 0.075 * D);
        y = drum + n * en * (0.25f + snap * 0.9f) * (1 + acc * 0.4f);
        amp = std::max(e1, en);
        break;
    }
    case DR_SNARE909: {
        const double bend = 1 + 0.35 * ex(t, 0.012);
        s.ph[0] += 190 * p.tune * bend * dt;
        s.ph[1] += 345 * p.tune * bend * dt;
        const float e1 = ex(t, 0.045 * D);
        auto tri = [](double ph) { ph -= std::floor(ph); return float(ph < 0.5 ? 4 * ph - 1 : 3 - 4 * ph); };
        const float drum = (tri(s.ph[0] + pm) * 0.6f + sin1(s.ph[1] + pm) * 0.5f) * e1 * (1.1f - tone * 0.4f);
        float n = noise(s.rng);
        const Svf lp(3500 + tone * 7000, 0.7, sr), hp(600, 0.7, sr);
        n = hp.run(lp.run(n, s.z, 1), s.z + 2, 2);
        const float en = ex(t, 0.11 * D) * (t < 0.0015 ? float(t / 0.0015) : 1.f);
        y = drum * 0.7f + n * en * (0.3f + snap * 1.0f);
        amp = std::max(e1, en);
        break;
    }
    case DR_TOM: case DR_CONGA: {
        const bool tom = p.model == DR_TOM;
        const double f0 = (tom ? 120 : 330) * p.tune;
        const double f = f0 * (1 + (tom ? 0.25 + tone * 0.4 : 0.08 + tone * 0.2) * ex(t, tom ? 0.07 : 0.025));
        s.ph[0] += f * dt;
        const float e = ex(t, (tom ? 0.17 : 0.07) * D);
        float n = noise(s.rng);
        const Svf lp(tom ? 2500 : 5000, 0.7, sr);
        n = lp.run(n, s.z, 1) * ex(t, tom ? 0.03 : 0.004) * snap * (tom ? 0.35f : 0.5f);
        y = s88m::tanh(sin1(s.ph[0] + pm) * e * 1.2f) + n + (t < 0.0006 ? 0.3f * snap : 0.f);
        amp = e;
        break;
    }
    case DR_RIM: {
        s.ph[0] += 455 * p.tune * dt;
        s.ph[1] += 1667 * p.tune * dt;
        const float e = ex(t, 0.0075 * D * (0.7f + tone * 0.6f));
        float x = (sin1(s.ph[0] + pm) + sin1(s.ph[1] + pm) * 0.8f) * e + (t < 0.0004 ? snap : 0.f);
        const float hpK = 0.04f;
        s.z[0] += (x - s.z[0]) * hpK;
        x -= s.z[0];
        y = s88m::tanh(x * 3) * 0.7f;
        amp = e;
        break;
    }
    case DR_CLAP: {
        float n = noise(s.rng);
        const Svf bp(1000 * (0.7 + tone * 0.7) * p.tune, 1.6, sr);
        n = bp.run(n, s.z, 0);
        // four quick bursts with sawtooth envelopes, then the room's tail
        float e = 0;
        for (int k = 0; k < 4; ++k) {
            const double tk = k * 0.0105;
            if (t >= tk) e = std::max(e, ex(t - tk, 0.0035));
        }
        const float tail = t >= 0.03 ? ex(t - 0.03, 0.09 * D) : 0.f;
        const float burst = 0.6f + snap * 0.8f;
        y = n * (e * burst + tail * 0.8f) * 2.4f;
        amp = std::max(e * (t < 0.04 ? 1.f : 0.f), tail);
        break;
    }
    case DR_CLOSEDHAT: case DR_OPENHAT: case DR_CYMBAL: {
        float metal = 0;
        for (int i = 0; i < 6; ++i) metal += square(s.ph[i], METAL[i] * p.tune * dt + double(pm) * 0.002);
        metal = metal / 6 + noise(s.rng) * snap * 0.35f;
        if (p.model != DR_CYMBAL) {
            const Svf b1(7100, 1.4, sr), b2(3440, 1.8, sr), hp(6000 + tone * 4000, 0.7, sr);
            float x = b1.run(metal, s.z, 0) + b2.run(metal, s.z + 2, 0) * 0.45f;
            x = hp.run(x, s.z + 4, 2);
            const float e = ex(t, (p.model == DR_CLOSEDHAT ? 0.022 : 0.19) * D) * (t < 0.0005 ? float(t / 0.0005) : 1.f);
            y = x * e * 3.2f;
            amp = e;
        } else {
            const Svf lo(3440, 2.0, sr), mid(7100, 1.5, sr), hi(9500 + tone * 3000, 0.7, sr);
            const float el = ex(t, 0.5 * D), em = ex(t, 0.33 * D), eh = ex(t, 0.2 * D);
            y = (lo.run(metal, s.z, 0) * el * 0.6f + mid.run(metal, s.z + 2, 0) * em + hi.run(metal, s.z + 4, 2) * eh * 1.2f) * 2.2f;
            amp = el;
        }
        break;
    }
    case DR_COWBELL: {
        const float sq = square(s.ph[0], 540 * p.tune * dt + double(pm) * 0.002) * 0.5f + square(s.ph[1], 800 * p.tune * dt + double(pm) * 0.002) * 0.5f;
        const Svf bp(2640 * (0.6 + tone * 0.8), 1.2, sr);
        const float x = bp.run(sq, s.z, 0);
        const float e = ex(t, 0.011) * 0.6f + ex(t, 0.13 * D) * 0.4f;
        y = x * e * 2.5f;
        amp = e;
        break;
    }
    default: break;
    }
    y *= 1 + acc * 0.5f;
    s.amp = amp;
    s.t += dt;
    if (amp < 2e-4f && t > 0.02) s.done = true;
    if (!std::isfinite(y)) { s.done = true; y = 0; }
    return y;
}

} // namespace s88
