// SMART MIX's constants (SmartMix.h). Written by tools/smartmix_cal.cpp (build/s88smartcal DIR --write, over the corpus of
// tools/smartcal_corpus.js): do not edit by hand. Fitted on half the corpus; 1188 of 1246 tracks within 2 LU.
#pragma once
#include "SmartMix.h"

namespace s88 {
namespace smart {
namespace fit {
inline Calib make() {
    Calib c;
    const float osc[W_COUNT] = { -11.85f, -8.20f, -12.40f, -9.60f, -10.00f, -9.00f, -12.00f, -9.00f, -9.00f, -9.00f, -9.00f, -9.50f, -9.50f,
        // section 31's library (13..28) and noises (29..38): near their nearest classic wave, until the next fit
        -11.0f, -11.0f, -11.0f, -11.5f, -10.5f, -10.5f, -11.0f, -11.0f, -11.0f, -10.5f, -10.0f, -9.5f, -9.5f, -10.5f, -11.0f, -11.5f,
        -12.0f, -12.0f, -12.0f, -12.0f, -12.0f, -14.0f, -16.0f, -9.0f, -9.0f, -12.0f }; // (8..10 unused; PULSE&TRI, PULSE&TRI&SAW of section 24: as PULSE&SAW, near enough, until the next fit)
    for (int i = 0; i < W_COUNT; ++i) c.osc[i] = osc[i];
    c.fm = -8.45f; c.fmBright = -0.95f;
    c.table = -14.20f; c.pd = -10.10f; c.pluck = -24.55f; c.voice = -12.90f; c.sample = -7.35f;
    const float drum[DR_COUNT] = { -11.55f, -10.40f, -17.45f, -14.05f, -9.15f, -13.65f, -19.20f, -15.20f, -31.50f, -22.05f, -9.80f, -12.10f };
    for (int i = 0; i < DR_COUNT; ++i) c.drum[i] = drum[i];
    c.drumDecay = -0.65f;
    c.track = 0.00f; c.drums = 0.80f; c.fx = -0.80f; c.master = -0.80f;
    const float ctx[OP_TYPE_COUNT] = { 0.00f, 0.05f, 0.50f, -0.15f, 0.00f, -0.55f, -0.90f, -1.00f, 0.00f, 0.00f }; // (... DRUM, MANGLE: never a carrier)
    for (int i = 0; i < OP_TYPE_COUNT; ++i) c.ctx[i] = ctx[i];
    c.sung = 0.00f;
    c.crestK = 0.95f; c.crestP = -0.15f; c.knee = 0.80f; c.trA = 8.40f; c.trS = 3.00f; c.compDet = 6.05f; c.compDetK = 7.05f;
    const float crest[ROLE_COUNT] = { 12.00f, 15.00f, 9.00f, 10.00f, 12.00f, 8.00f, 12.00f, 12.00f };
    for (int i = 0; i < ROLE_COUNT; ++i) c.crest[i] = crest[i];
    c.fuzzDb = -6.00f; c.doublerDb = 1.90f; c.side = 0.30f;
    return c;
}
} // namespace fit
} // namespace smart
} // namespace s88
