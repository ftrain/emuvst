// SMART MIX's constants (SmartMix.h). Written by tools/smartmix_cal.cpp (build/s88smartcal DIR --write, over the corpus of
// tools/smartcal_corpus.js): do not edit by hand. Fitted on half the corpus; 1165 of 1271 tracks within 2 LU.
#pragma once
#include "SmartMix.h"

namespace s88 {
namespace smart {
namespace fit {
inline Calib make() {
    Calib c;
    const float osc[W_COUNT] = { -11.85f, -8.20f, -12.40f, -9.60f, -10.00f, -9.00f, -11.90f, -9.00f };
    for (int i = 0; i < W_COUNT; ++i) c.osc[i] = osc[i];
    c.fm = -8.45f; c.fmBright = -0.85f;
    c.table = -14.10f; c.pd = -10.10f; c.pluck = -24.45f; c.voice = -12.90f; c.sample = -7.25f;
    const float drum[DR_COUNT] = { -11.55f, -10.40f, -17.30f, -13.80f, -9.15f, -13.65f, -19.20f, -15.10f, -30.75f, -21.30f, -9.55f, -12.10f };
    for (int i = 0; i < DR_COUNT; ++i) c.drum[i] = drum[i];
    c.drumDecay = -0.65f;
    c.track = 0.00f; c.drums = 0.90f; c.fx = -0.55f; c.master = -0.80f;
    const float ctx[OP_TYPE_COUNT] = { 0.00f, 0.05f, 0.15f, 0.00f, 0.00f, -0.55f, -0.90f, -1.00f, 0.00f };
    for (int i = 0; i < OP_TYPE_COUNT; ++i) c.ctx[i] = ctx[i];
    c.sung = 0.00f;
    c.crestK = 2.15f; c.crestP = 0.10f; c.knee = 0.80f; c.trA = 6.30f; c.trS = 3.00f; c.compDet = 6.35f; c.compDetK = 7.15f;
    const float crest[ROLE_COUNT] = { 12.00f, 15.00f, 9.00f, 10.00f, 12.00f, 8.00f, 12.00f, 12.00f };
    for (int i = 0; i < ROLE_COUNT; ++i) c.crest[i] = crest[i];
    return c;
}
} // namespace fit
} // namespace smart
} // namespace s88
