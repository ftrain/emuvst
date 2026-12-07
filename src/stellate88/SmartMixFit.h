// SMART MIX's constants (SmartMix.h). Written by tools/smartmix_cal.cpp (build/s88smartcal DIR --write, over the corpus of
// tools/smartcal_corpus.js): do not edit by hand. Fitted on half the corpus; 1093 of 1159 tracks within 2 LU.
#pragma once
#include "SmartMix.h"

namespace s88 {
namespace smart {
namespace fit {
inline Calib make() {
    Calib c;
    const float osc[W_COUNT] = { -12.35f, -4.35f, -12.00f, -8.85f, -10.00f, -9.00f, -12.10f, -9.00f, -9.00f, -9.00f, -9.00f, -13.60f, -15.00f, -11.00f, -11.00f, -11.00f, -11.50f, -10.50f, -10.50f, -11.00f, -11.00f, -11.00f, -10.50f, -10.00f, -9.50f, -9.50f, -10.50f, -11.00f, -11.50f, -12.00f, -12.00f, -12.00f, -12.00f, -12.00f, -14.00f, -15.00f, -9.00f, -9.00f, -12.00f };
    for (int i = 0; i < W_COUNT; ++i) c.osc[i] = osc[i];
    c.fm = -8.55f; c.fmBright = -1.10f;
    c.table = -13.55f; c.pd = -10.10f; c.pluck = -20.95f; c.voice = -11.50f; c.sample = -6.25f;
    const float drum[DR_COUNT] = { -11.55f, -10.40f, -17.45f, -14.05f, -9.15f, -13.65f, -19.20f, -15.20f, -31.50f, -22.05f, -9.80f, -12.10f };
    for (int i = 0; i < DR_COUNT; ++i) c.drum[i] = drum[i];
    c.drumDecay = -0.65f;
    c.track = 0.10f; c.drums = 0.70f; c.fx = -0.85f; c.master = -0.70f;
    const float ctx[OP_TYPE_COUNT] = { 0.00f, -0.15f, 0.50f, -0.75f, 0.00f, -0.65f, -0.90f, -0.35f, 0.00f, 0.00f };
    for (int i = 0; i < OP_TYPE_COUNT; ++i) c.ctx[i] = ctx[i];
    c.sung = 0.00f;
    c.crestK = -2.55f; c.crestP = 0.10f; c.knee = 0.80f; c.trA = 9.00f; c.trS = 3.00f; c.compDet = 6.05f; c.compDetK = 10.75f;
    const float crest[ROLE_COUNT] = { 12.00f, 15.00f, 9.00f, 10.00f, 12.00f, 8.00f, 12.00f, 12.00f };
    for (int i = 0; i < ROLE_COUNT; ++i) c.crest[i] = crest[i];
    c.fuzzDb = -6.00f; c.doublerDb = 1.90f; c.side = 0.30f;
    return c;
}
} // namespace fit
} // namespace smart
} // namespace s88
