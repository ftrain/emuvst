// CHAOS: chaotic oscillators (Kinds.h). BUTTERFLY and SPIRAL: three numbers that chase each other round an attractor,
// stepped at a rate the key sets, one of them read as the wave; CHAOS takes them from a nearly steady orbit (a tone)
// to chaos (a tone that never repeats). LOGISTIC and BOOMERANG: maps, stepped twice a period of the note; at low CHAOS
// they alternate between two values (a square at the note), then four, eight, and then no pattern at all.
#include "Kinds.h"
#include "Model.h"

namespace s88 {
namespace kind {
namespace {

struct Ch {
    double x, y, z, dt, par;
    double ph, inc;
    float was, now, smooth, dcX, dcY;
    int model;
};

void set(Mem m, const Ctl& c) {
    Ch& s = state<Ch>(m);
    const double p = double(clip(c.pos, 0, 1));
    s.inc = 2 * c.hz / c.sr;
    if (s.inc > 1) s.inc = 1;
    s.smooth = clip(c.posY, 0, 1);
    switch (s.model) {
    case 0: s.par = 180 - 152 * p; s.dt = c.hz / c.sr * 0.77 * std::sqrt(28 / s.par); break; // rho: 180 (an orbit) to 28
    case 1: s.par = 2.5 + 3.2 * p; s.dt = 2 * PI * c.hz / c.sr / 1.09; break;                          // c: 2.5 (an orbit) to 5.7
    case 2: s.par = 3.2 + 0.8 * p; break;                                                       // r: 3.2 (two values) to 4
    default: s.par = 0.9 + 0.5 * p; break;                                                      // a: 0.9 to 1.4
    }
}
void begin(Mem m, const Ctl& c, int model) {
    Ch& s = state<Ch>(m);
    s.model = model;
    if (model == 0) { s.x = 1; s.y = 1; s.z = 20; }
    else if (model == 1) { s.x = 1; s.y = 1; s.z = 0; }
    else if (model == 2) s.x = 0.4;
    else { s.x = 0.1; s.y = 0.1; }
    set(m, c);
}
void startButterfly(Mem m, const Ctl& c) { begin(m, c, 0); }
void startSpiral(Mem m, const Ctl& c) { begin(m, c, 1); }
void startLogistic(Mem m, const Ctl& c) { begin(m, c, 2); }
void startBoomerang(Mem m, const Ctl& c) { begin(m, c, 3); }

inline void flow(const Ch& s, double x, double y, double z, double& dx, double& dy, double& dz) {
    if (s.model == 0) { dx = 10 * (y - x); dy = x * (s.par - z) - y; dz = x * y - (8.0 / 3) * z; }
    else { dx = -y - z; dy = x + 0.2 * y; dz = 0.2 + z * (x - s.par); }
}
float tickFlow(Mem m, float pm) {
    Ch& s = state<Ch>(m);
    double dt = s.dt * (1 + double(pm) > 0 ? 1 + double(pm) : 0);
    const double top = s.model == 0 ? 0.008 * std::sqrt(28 / s.par) : 0.04; // the longest step that stays on the attractor
    int steps = int(dt / top) + 1;
    if (steps > 8) { steps = 8; dt = top * 8; }
    const double h = dt / steps;
    for (int i = 0; i < steps; ++i) { // the midpoint rule
        double ax, ay, az, bx, by, bz;
        flow(s, s.x, s.y, s.z, ax, ay, az);
        flow(s, s.x + ax * h / 2, s.y + ay * h / 2, s.z + az * h / 2, bx, by, bz);
        s.x += bx * h; s.y += by * h; s.z += bz * h;
    }
    if (!(std::fabs(s.x) < 1e4 && std::fabs(s.y) < 1e4 && std::fabs(s.z) < 1e4)) { s.x = 1; s.y = 1; s.z = s.model == 0 ? 20 : 0; } // (thrown off: back on)
    const float y = float(s.model == 0 ? s.x / (1.6 * std::sqrt((8.0 / 3) * (s.par - 1))) : s.x / (s.par + 4.5));
    const float dc = y - s.dcX + 0.995f * s.dcY;
    s.dcX = y;
    s.dcY = snap0(dc);
    return dc;
}
float tickMap(Mem m, float pm) {
    Ch& s = state<Ch>(m);
    s.ph += s.inc * (1 + double(pm) > 0.05 ? 1 + double(pm) : 0.05);
    if (s.ph >= 1) {
        s.ph -= 1;
        s.was = s.now;
        if (s.model == 2) {
            s.x = s.par * s.x * (1 - s.x);
            if (!(s.x > 1e-6 && s.x < 1 - 1e-6)) s.x = 0.4;
            s.now = float(s.x * 2 - 1);
        } else {
            const double x = 1 - s.par * s.x * s.x + s.y;
            s.y = 0.3 * s.x;
            s.x = x;
            if (!(std::fabs(s.x) < 4)) { s.x = 0.1; s.y = 0.1; }
            s.now = float(s.x / 1.4);
        }
    }
    const float t = s.smooth > 0 ? clip(float(s.ph) / s.smooth, 0, 1) : 1.f;
    const float y = s.was + (s.now - s.was) * t;
    const float dc = y - s.dcX + 0.995f * s.dcY;
    s.dcX = y;
    s.dcY = snap0(dc);
    return dc * 0.8f;
}

} // namespace
const Model BUTTERFLY = { "BUTTERFLY", startButterfly, set, tickFlow };
const Model SPIRAL = { "SPIRAL", startSpiral, set, tickFlow };
const Model LOGISTIC = { "LOGISTIC", startLogistic, set, tickMap };
const Model BOOMERANG = { "BOOMERANG", startBoomerang, set, tickMap };
} // namespace kind
} // namespace s88
