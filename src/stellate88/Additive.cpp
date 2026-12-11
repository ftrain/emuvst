// ADD: additive synthesis in full (Kinds.h). A bank of sine partials, each with its own envelope. DRAWN: sixteen
// partials at the levels drawn; TILT gives each its own envelope (left: the high partials swell in late, a brass
// attack; right: they die first, a struck string) and STRETCH pulls them apart. RESYNTH: the operator's sample is
// analysed into its harmonics as it plays (a windowed transform at each harmonic of the sample's own pitch, a frame
// every 1024 samples), and the bank plays them at the note's pitch: the pitch and the time through the sample are
// apart, and MORPH goes from the drawn partials to the sample's.
// (Not made: partials tracked where they lie rather than at the harmonics, which an inharmonic sample needs, and the
// analysis kept in the song to be edited.)
#include "Kinds.h"
#include "Model.h"
#include "Samples.h"

namespace s88 {
namespace kind {
namespace {

constexpr int NP = numPartials, FRAME = 1024, WIN = 768;
struct Add {
    float re[NP], im[NP], c[NP], s[NP]; // each partial a point going round: its sine is im
    float amp[NP], step[NP], env[NP], found[NP];
    double age, pos;  // samples since the note; RESYNTH: the place in the sample (frames)
    double hzWas;
    int n, wait;
    bool resynth;
};

// the sample's harmonics where it stands: a Hann window of WIN frames, each harmonic's level
void analyse(Add& a, const Sample& sm, double pos) {
    const float* d = sm.data->data();
    const long len = long(sm.length());
    const double w0 = 2 * PI * sampleHz(sm) / double(sm.rate);
    const long at = long(pos) - WIN / 2;
    const float wc = float(s88m::cos(2 * PI / WIN)), ws = float(s88m::sin(2 * PI / WIN));
    for (int h = 0; h < NP; ++h) {
        const double w = w0 * (h + 1);
        if (w >= PI * 0.98) { a.found[h] = 0; continue; }
        const float c = float(s88m::cos(w)), s = float(s88m::sin(w));
        float x = 1, y = 0, hx = 1, hy = 0, sr = 0, si = 0;
        for (int i = 0; i < WIN; ++i) {
            const long j = at + i;
            const float v = j >= 0 && j < len ? d[j] * (0.5f - 0.5f * hx) : 0.f;
            sr += v * x;
            si += v * y;
            const float nx = x * c - y * s; y = x * s + y * c; x = nx;
            const float mx = hx * wc - hy * ws; hy = hx * ws + hy * wc; hx = mx;
        }
        a.found[h] = std::sqrt(sr * sr + si * si) * (4.f / WIN);
    }
}

void set(Mem m, const Ctl& c) {
    Add& a = state<Add>(m);
    const Op& o = *c.op;
    const int n = c.n > 0 ? c.n : 1;
    const float tilt = (c.pos - 0.5f) * 2, stretch = 0.004f * c.posY * c.posY;
    const double ms = a.age * 1000 / c.sr;
    float sum = 0;
    for (int h = 0; h < NP; ++h) sum += o.partials[size_t(h)];
    const float norm = 1 / (sum > 100 ? sum : 100.f);
    if (a.resynth && c.smp != nullptr && c.smp->length() > WIN) {
        const Sample& sm = *c.smp;
        const double len = double(sm.length());
        if (--a.wait <= 0) { analyse(a, sm, a.pos); a.wait = FRAME / n > 1 ? FRAME / n : 1; }
        a.pos += double(n) * sm.rate / c.sr * double(clip(o.dens, 0, 100)) / 50;
        const bool loops = sm.loop >= 0 && sm.loopEnd > sm.loop + 1;
        if (loops && a.pos >= sm.loopEnd) a.pos = sm.loop + std::fmod(a.pos - sm.loopEnd, double(sm.loopEnd - sm.loop));
        if (a.pos > len - WIN / 2) a.pos = len - WIN / 2; // (its end: the last moment held)
    }
    const bool turn = c.hz != a.hzWas;
    a.hzWas = c.hz;
    a.n = 0;
    for (int h = 0; h < NP; ++h) {
        const float k = float(h + 1), x = float(h) / float(NP - 1);
        const double f = c.hz * double(k) * std::sqrt(1.0 + double(stretch) * double(k * k));
        // the partial's own envelope
        if (tilt > 0) {
            const double tau = double(o.env.d) / (1 + 3 * double(tilt * x));
            a.env[h] += ((1 - tilt * std::sqrt(x)) - a.env[h]) * float(1 - s88m::exp(-4.6 * n / (tau * c.sr / 1000 > 1 ? tau * c.sr / 1000 : 1)));
        } else if (tilt < 0) {
            const double rise = double(-tilt * x) * (40 + 4 * double(o.env.a) + 600 * double(-tilt));
            a.env[h] = rise > 0 && ms < rise ? float(ms / rise) : 1.f;
        } else a.env[h] = 1;
        float level = o.partials[size_t(h)] * norm;
        if (a.resynth) level += (a.found[h] * 1.5f - level) * c.posZ;
        if (f > 0.45 * c.sr) level = 0;
        else a.n = h + 1;
        a.step[h] = (level * a.env[h] - a.amp[h]) / float(n);
        if (turn) { const double w = 2 * PI * f / c.sr; a.c[h] = float(s88m::cos(w)); a.s[h] = float(s88m::sin(w)); }
        const float mag = a.re[h] * a.re[h] + a.im[h] * a.im[h]; // (kept on the circle)
        const float fix = (3 - mag) * 0.5f;
        a.re[h] *= fix;
        a.im[h] *= fix;
    }
    a.age += n;
}
void begin(Mem m, const Ctl& c, bool resynth) {
    Add& a = state<Add>(m);
    a.resynth = resynth;
    a.hzWas = -1;
    for (int h = 0; h < NP; ++h) { a.re[h] = 1; a.im[h] = 0; a.env[h] = c.pos > 0.5f ? 1.f : 0.f; }
    if (resynth && c.smp != nullptr) a.pos = double(clip(c.op->start, 0, 100)) / 100 * double(c.smp->length()) * 0.95 + WIN / 2;
    set(m, c);
    for (int h = 0; h < NP; ++h) { a.amp[h] = a.step[h]; a.step[h] = 0; } // (the first block starts where it is, no ramp from nothing)
    a.age = 0;
}
void startDrawn(Mem m, const Ctl& c) { begin(m, c, false); }
void startResynth(Mem m, const Ctl& c) { begin(m, c, true); }

float tick(Mem m, float) {
    Add& a = state<Add>(m);
    float out = 0;
    for (int h = 0; h < a.n; ++h) {
        out += a.amp[h] * a.im[h];
        a.amp[h] += a.step[h];
        const float x = a.re[h] * a.c[h] - a.im[h] * a.s[h];
        a.im[h] = a.re[h] * a.s[h] + a.im[h] * a.c[h];
        a.re[h] = x;
    }
    return out;
}

} // namespace
const Model DRAWN = { "DRAWN", startDrawn, set, tick };
const Model RESYNTH = { "RESYNTH", startResynth, set, tick };
} // namespace kind
} // namespace s88
