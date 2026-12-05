// Perform: ramps on the host parameters (and the mutes) in musical time. JUMP sets it now; STEP lands it on the
// next sixteenth; 1/4, 1 BAR, 2 BARS and 4 BARS glide over that much of the transport (or of the free clock when
// stopped), at the host's tempo. The values the ramps set go back to the song and the host (takeParam).
#include "EngineRt.h"
#include <algorithm>
#include <cmath>

namespace s88 {

void Engine::ramp(int target, float value, int smooth) {
    if (cur == nullptr || target < 0 || target >= numPerformTargets) return;
    Song& S = cur->song;
    if (smooth < 0 || smooth >= numSmooth) smooth = S.smooth;
    char id[32], nm[32];
    const ParamInfo info = paramInfo(target, id, nm);
    value = clampf(value, info.min, info.max);
    Ramp& r = ramps[target];
    const float from = r.on ? paramOut[target].load(std::memory_order_relaxed) : paramFromSong(S, target);
    const double now = clock16();
    r.from = from;
    r.to = value;
    r.stepped = smooth == 1;
    r.t0 = now;
    r.t1 = smooth == 0 ? now : smooth == 1 ? std::floor(now + 1e-6) + 1 : now + SMOOTH_STEPS[smooth];
    r.on = true;
    if (smooth == 0) runRamps(0);
}

void Engine::runRamps(int n) {
    (void)n;
    if (cur == nullptr) return;
    Song& S = cur->song;
    const double now = clock16();
    for (int i = 0; i < numPerformTargets; ++i) {
        Ramp& r = ramps[i];
        if (!r.on) continue;
        const bool done = now >= r.t1 - 1e-9;
        const float v = done ? r.to : r.stepped ? r.from : r.from + (r.to - r.from) * float((now - r.t0) / std::max(1e-9, r.t1 - r.t0));
        if (std::fabs(paramFromSong(S, i) - v) > 1e-6f || done) {
            paramToSong(S, i, v);
            paramOut[i].store(v, std::memory_order_relaxed);
            paramDirty[i].store(true, std::memory_order_release);
        }
        if (done) {
            r.on = false;
            if (i < numParams && paramSet[i]) params[i] = v; // the host overlay follows (the host is told by the message thread)
        }
    }
}

bool Engine::takeParam(int i, float& v) {
    if (i < 0 || i >= numPerformTargets || !paramDirty[i].exchange(false, std::memory_order_acq_rel)) return false;
    v = paramOut[i].load(std::memory_order_relaxed);
    return true;
}

} // namespace s88
