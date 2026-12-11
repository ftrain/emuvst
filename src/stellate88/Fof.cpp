// FORMANT: FOF, the formant wave function (Kinds.h). No filter: at the start of each period of the note, each of the
// vowel's five formants starts a grain, a sine at the formant's own frequency that swells quickly and dies away at
// the rate its bandwidth sets. The grains overlap and add. The formants stay where the vowel puts them on any key (a
// wavetable's would move with the pitch). EDGE is how quickly a grain swells: slow, the formant's skirts fall away.
#include "Kinds.h"
#include "Model.h"

namespace s88 {
namespace kind {
namespace {

constexpr int FORMANTS = 5, EACH = 8; // a formant's grains sounding at once, at most
struct Grain { float re, im, c, s, amp; int age, rise, len; };
struct Fofs {
    Grain g[FORMANTS * EACH];
    double ph, inc;
    float c[FORMANTS], s[FORMANTS], w[FORMANTS], dec[FORMANTS], amp[FORMANTS];
    int next[FORMANTS], rise, len[FORMANTS];
};
static_assert(sizeof(Fofs) <= size_t(stateBytes), "the grains fit the operator's state");

void set(Mem m, const Ctl& c) {
    Fofs& f = state<Fofs>(m);
    f.inc = c.hz / c.sr;
    if (f.inc > 0.25) f.inc = 0.25;
    float hz[FORMANTS], a[FORMANTS], bw[FORMANTS];
    vowelAt(c.pos, c.posY, hz, a, bw);
    f.rise = 2 + int(float(c.sr) * (0.0003f + 0.006f * (1 - c.posZ) * (1 - c.posZ)));
    const int span = int(EACH / f.inc) - 2; // a grain is over before its formant needs its ninth
    for (int q = 0; q < FORMANTS; ++q) {
        const double w = 2 * PI * double(hz[q] < 0.45f * float(c.sr) ? hz[q] : 0.45f * float(c.sr)) / c.sr, d = s88m::exp(-PI * double(bw[q]) / c.sr);
        f.w[q] = float(w);
        f.dec[q] = float(d);
        f.c[q] = float(d * s88m::cos(w));
        f.s[q] = float(d * s88m::sin(w));
        f.amp[q] = a[q];
        const int t60 = int(6.9 / (PI * double(bw[q])) * c.sr);
        f.len[q] = t60 < span ? t60 : span;
        if (f.len[q] < 8) f.len[q] = 8;
    }
}
void start(Mem m, const Ctl& c) {
    Fofs& f = state<Fofs>(m);
    f.ph = 1 - double(c.phase); // (the first grains on the first sample; a unison's other copies a part of a period on)
    set(m, c);
}
float tick(Mem m, float pm) {
    Fofs& f = state<Fofs>(m);
    const double inc = f.inc * (1 + double(pm) > 0.05 ? 1 + double(pm) : 0.05);
    f.ph += inc;
    if (f.ph >= 1) { // a period starts: a grain a formant, begun where in this sample the period truly began
        f.ph -= 1;
        const float late = float(f.ph / inc);
        for (int q = 0; q < FORMANTS; ++q) {
            Grain& g = f.g[q * EACH + f.next[q]];
            f.next[q] = (f.next[q] + 1) % EACH;
            const float k = s88m::exp(late * s88m::log(f.dec[q]));
            g.re = k * s88m::cos(late * f.w[q]);
            g.im = k * s88m::sin(late * f.w[q]);
            g.c = f.c[q]; g.s = f.s[q];
            g.amp = f.amp[q];
            g.age = 0;
            g.rise = f.rise < f.len[q] / 2 ? f.rise : f.len[q] / 2;
            g.len = f.len[q];
        }
    }
    float out = 0;
    for (Grain& g : f.g) {
        if (g.age >= g.len) continue;
        float e = 1;
        if (g.age < g.rise) { const float t = float(g.age) / float(g.rise); e = t * t * (3 - 2 * t); }
        const int left = g.len - g.age;
        if (left < 32) e *= float(left) / 32;
        out += g.im * g.amp * e;
        const float x = g.re * g.c - g.im * g.s;
        g.im = g.re * g.s + g.im * g.c;
        g.re = x;
        ++g.age;
    }
    return out * 0.6f;
}

} // namespace
const Model FOF = { "FOF", start, set, tick, true };
} // namespace kind
} // namespace s88
