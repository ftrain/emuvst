// SHAPER: waveshaping (Kinds.h). A sine pushed through a transfer curve; how far it is pushed (DRIVE, and the
// envelope by ENV) is the timbre, so a note brightens as it swells. HARMONIC: the curve is a sum of the harmonic
// polynomials, bar k the weight of the k-th, and at full drive the sine comes out as exactly those harmonics.
// CURVE: the sixteen bars are the curve itself, from the input's bottom to its top (bar 50 is zero), drawn through
// smoothly. BIAS pushes the sine off centre (the even harmonics).
#include "Kinds.h"
#include "Model.h"

namespace s88 {
namespace kind {
namespace {

constexpr int NP = numPartials;
struct Shape {
    double ph, inc;
    float w[NP], pt[NP + 3];
    float drive, step, bias, dcX, dcY;
    int n;
    bool curve;
};

void set(Mem m, const Ctl& c) {
    Shape& s = state<Shape>(m);
    const Op& o = *c.op;
    const int n = c.n > 0 ? c.n : 1;
    s.inc = c.hz / c.sr;
    const float want = clip(c.pos + c.posY * c.env, 0, 1);
    s.step = (want - s.drive) / float(n);
    s.bias = (c.posZ) * 0.7f;
    if (s.curve) {
        for (int i = 0; i < NP; ++i) s.pt[i + 1] = o.partials[size_t(i)] / 50 - 1;
        s.pt[0] = 2 * s.pt[1] - s.pt[2];
        s.pt[NP + 1] = 2 * s.pt[NP] - s.pt[NP - 1];
        s.pt[NP + 2] = s.pt[NP + 1];
        return;
    }
    float sum = 0;
    s.n = 0;
    for (int k = 0; k < NP; ++k) {
        const bool fits = c.hz * (k + 1) < 0.45 * c.sr; // (a harmonic past the top is left out)
        s.w[k] = fits ? o.partials[size_t(k)] : 0.f;
        sum += s.w[k];
        if (s.w[k] > 0) s.n = k + 1;
    }
    if (sum <= 0) { s.w[0] = 1; sum = 1; s.n = 1; }
    for (int k = 0; k < NP; ++k) s.w[k] /= sum;
}
void begin(Mem m, const Ctl& c, bool curve) {
    Shape& s = state<Shape>(m);
    s.curve = curve;
    s.ph = double(c.phase);
    set(m, c);
    s.drive = s.step * float(c.n > 0 ? c.n : 1);
    s.step = 0;
}
void startHarmonic(Mem m, const Ctl& c) { begin(m, c, false); }
void startCurve(Mem m, const Ctl& c) { begin(m, c, true); }

float tick(Mem m, float pm) {
    Shape& s = state<Shape>(m);
    s.ph += s.inc;
    if (s.ph >= 1) s.ph -= 1;
    s.drive += s.step;
    const float x = clip(s88m::sin(float(2 * PI * (s.ph + double(pm)))) * s.drive + s.bias * s.drive, -1, 1);
    float y = 0;
    if (s.curve) { // through the drawn points (a 4-point cubic)
        const float q = (x + 1) * 0.5f * float(NP - 1);
        const int i = q >= float(NP - 1) ? NP - 2 : int(q);
        const float t = q - float(i);
        const float* p = s.pt + i; // p[0] before, p[1] and p[2] either side, p[3] after
        y = p[1] + 0.5f * t * (p[2] - p[0] + t * (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3] + t * (3 * (p[1] - p[2]) + p[3] - p[0])));
    } else {        // T1 = x, T2 = 2x^2 - 1, each from the two before
        float t0 = 1, t1 = x;
        for (int k = 0; k < s.n; ++k) {
            y += s.w[k] * t1;
            const float t2 = 2 * x * t1 - t0;
            t0 = t1;
            t1 = t2;
        }
    }
    const float dc = y - s.dcX + 0.995f * s.dcY;
    s.dcX = y;
    s.dcY = snap0(dc);
    return dc;
}

} // namespace
const Model HARMONIC = { "HARMONIC", startHarmonic, set, tick, true };
const Model CURVE = { "CURVE", startCurve, set, tick, true };
} // namespace kind
} // namespace s88
