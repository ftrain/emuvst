// SMART MIX's constants (SmartMix.h). Written by tools/smartmix_fit.cpp (build/s88smartfit --write): do not edit by hand.
// Fitted: the patches and pads within 3.3886 LU rms (225 of 336 within 2 LU); the songs' tracks and masters within 1.73173 LU rms.
#pragma once
#include "SmartMix.h"

namespace s88 {
namespace smart {
namespace fit {
inline Calib make() {
    Calib c;
    const float osc[W_COUNT] = { -12.25f, -6.10f, -12.75f, -9.75f, -10.00f, -9.00f, -12.15f, -9.00f };
    for (int i = 0; i < W_COUNT; ++i) c.osc[i] = osc[i];
    c.fm = -8.55f; c.fmBright = -0.75f;
    c.table = -14.10f; c.pd = -10.10f; c.pluck = -26.60f; c.voice = -13.40f; c.sample = -7.50f;
    const float drum[DR_COUNT] = { -16.00f, -15.25f, -11.00f, -11.10f, -16.90f, -20.35f, -15.85f, -19.00f, -16.05f, -11.40f, -14.65f, -33.50f };
    for (int i = 0; i < DR_COUNT; ++i) c.drum[i] = drum[i];
    c.drumDecay = -2.10f;
    c.track = -0.50f; c.drums = 0.10f; c.fx = -3.00f; c.master = -0.60f; c.crush = 10.30f;
    const float crest[ROLE_COUNT] = { 12.00f, 15.00f, 9.00f, 10.00f, 12.00f, 8.00f, 12.00f, 12.00f };
    for (int i = 0; i < ROLE_COUNT; ++i) c.crest[i] = crest[i];
    return c;
}
} // namespace fit
} // namespace smart
} // namespace s88
