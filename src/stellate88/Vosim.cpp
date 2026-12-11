// FORMANT: VOSIM, voice simulation (Kinds.h). Each period of the note is a burst of squared-sine pulses, each a
// little smaller than the last, then silence until the next period. The pulses' own rate is the formant (it stays
// put as the key moves); how many there are and how fast they shrink is its shape.
#include "Kinds.h"
#include "Model.h"

namespace s88 {
namespace kind {
namespace {

struct Vos {
    double ph, inc, pp, pinc;
    float decay, amp, dcX, dcY;
    int pulses, at;
};
void set(Mem m, const Ctl& c) {
    Vos& v = state<Vos>(m);
    v.inc = c.hz / c.sr;
    const double f = 200 * s88m::pow(2.0, double(c.pos) * 4.5);
    v.pinc = (f < 0.4 * c.sr ? f : 0.4 * c.sr) / c.sr;
    v.pulses = 1 + int(clip(c.posY, 0, 1) * 7.99f);
    v.decay = 0.95f - 0.75f * clip(c.posZ, 0, 1);
}
void start(Mem m, const Ctl& c) { Vos& v = state<Vos>(m); v.ph = 1 - double(c.phase); v.at = 99; set(m, c); }
float tick(Mem m, float pm) {
    Vos& v = state<Vos>(m);
    const double inc = v.inc * (1 + double(pm) > 0.05 ? 1 + double(pm) : 0.05);
    v.ph += inc;
    if (v.ph >= 1) { v.ph -= 1; v.pp = v.ph / inc * v.pinc; v.at = 0; v.amp = 1; } // the burst starts again
    float y = 0;
    if (v.at < v.pulses) {
        const float s = s88m::sin(float(PI * v.pp));
        y = v.amp * s * s;
        v.pp += v.pinc;
        if (v.pp >= 1) { v.pp -= 1; ++v.at; v.amp *= v.decay; }
    }
    const float dc = y - v.dcX + 0.995f * v.dcY;
    v.dcX = y;
    v.dcY = snap0(dc);
    return dc * 1.4f;
}

} // namespace
const Model VOSIM = { "VOSIM", start, set, tick, true };
} // namespace kind
} // namespace s88
