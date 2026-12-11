// PHYS: a bowed string (Kinds.h). Two delay lines, the string either side of the bow; where they meet, the bow's
// friction: it grips the string while their speeds are close and lets it slip when they part (the stick and slip
// that makes the tone). The bow moves while the operator's envelope holds, so the note sustains.
#include "Kinds.h"
#include "Model.h"

namespace s88 {
namespace kind {
namespace {

struct String {
    double neck, bridge; // the two parts' delays, in samples
    int w;
    float vel, envT, envS, slope, pole, gain, lp, dcX, dcY;
};
constexpr int HALF = memLen / 2;

inline float tap(const float* b, int w, double d) {
    const int i = int(d);
    const float f = float(d - i);
    const float a = b[(w - i) & (HALF - 1)], c = b[(w - i - 1) & (HALF - 1)];
    return a + (c - a) * f;
}
void set(Mem m, const Ctl& c) {
    String& s = state<String>(m);
    double base = c.sr / (c.hz > 1 ? c.hz : 1) - 3.0;
    base = base < 8 ? 8 : base > HALF - 8 ? HALF - 8 : base;
    const double beta = 0.03 + 0.22 * double(c.posY); // the bow's place, from the bridge
    s.bridge = base * beta;
    s.neck = base * (1 - beta);
    if (s.bridge < 1) { s.neck -= 1 - s.bridge; s.bridge = 1; }
    s.vel = (0.03f + 0.2f * (0.3f + 0.7f * c.vel));
    s.envT = c.held ? (c.env > 0.02f ? 1.f : c.env * 50) : c.env * 0.5f;
    s.slope = 5 - 4 * c.pos;
    s.pole = 0.75f - 0.2f * float(22050 / c.sr);
    s.gain = 0.995f - 0.08f * clip(c.op->damp / 100, 0, 1);
}
void start(Mem m, const Ctl& c) { set(m, c); }

float tick(Mem m, float pm) {
    String& s = state<String>(m);
    float* neck = m.buf;
    float* bridge = m.buf + HALF;
    s.envS += (s.envT - s.envS) * 0.001f;
    const float bow = s.envS * s.vel;
    const float br = tap(bridge, s.w - 1, s.bridge);
    s.lp = (1 - s.pole) * br + s.pole * s.lp;       // the bridge: the top of the string lost
    const float bridgeRefl = -s.gain * s.lp;
    const float nutRefl = -tap(neck, s.w - 1, s.neck);
    const float d = bow - (bridgeRefl + nutRefl);    // the bow's speed against the string's
    float x = (d + 0.001f) * s.slope;
    x = (x < 0 ? -x : x) + 0.75f;
    x = x * x;
    const float grip = clip(1 / (x * x), 0.01f, 0.98f);
    const float v = d * grip + pm * 0.05f;
    neck[s.w & (HALF - 1)] = snap0(bridgeRefl + v);
    bridge[s.w & (HALF - 1)] = snap0(nutRefl + v);
    s.w = (s.w + 1) & (HALF - 1);
    const float dc = br - s.dcX + 0.995f * s.dcY;
    s.dcX = br;
    s.dcY = snap0(dc);
    return dc * 4.f;
}

} // namespace
const Model BOWED = { "BOWED", start, set, tick };
} // namespace kind
} // namespace s88
