// SMART MIX's spectral constants (SmartEq.h). Written by tools/smartmix_cal.cpp (build/s88smartcal DIR --write-eq): do
// not edit by hand. Fitted on the factory sounds held alone; the corpus's tracks: 72.5% of their bands within 3 dB of the renders (rms 5.13 dB).
#pragma once
#include "SmartEq.h"

namespace s88 {
namespace smart {
namespace eqfit {
inline EqCalib make() {
    EqCalib c;
    c.resQ = 0.80f; c.drive = 0.00f;
    { const float v[NB] = { 11.49f, 9.91f, 8.18f, 5.06f, 7.68f, 10.97f, 11.86f, 12.00f, 4.80f }; for (int b = 0; b < NB; ++b) c.kind[1][b] = v[b]; } // OSC
    { const float v[NB] = { 10.00f, 5.08f, 6.99f, 4.43f, 8.66f, 12.00f, 12.00f, 12.00f, 12.00f }; for (int b = 0; b < NB; ++b) c.kind[2][b] = v[b]; } // FM
    { const float v[NB] = { 10.00f, 10.00f, 12.00f, 10.75f, 7.14f, 11.19f, 10.37f, 9.14f, 10.00f }; for (int b = 0; b < NB; ++b) c.kind[3][b] = v[b]; } // TABLE
    { const float v[NB] = { 0.00f, 0.00f, 0.03f, 0.03f, 0.06f, 0.04f, 0.07f, 0.00f, 0.00f }; for (int b = 0; b < NB; ++b) c.kind[4][b] = v[b]; } // PD
    { const float v[NB] = { 10.00f, 10.00f, 10.00f, 7.79f, 8.98f, 10.00f, 10.00f, 10.00f, 10.00f }; for (int b = 0; b < NB; ++b) c.kind[5][b] = v[b]; } // PLUCK
    { const float v[NB] = { 8.69f, 6.17f, 4.87f, 4.06f, 3.85f, 3.92f, 4.29f, 3.77f, 2.48f }; for (int b = 0; b < NB; ++b) c.kind[6][b] = v[b]; } // SAMPLE
    { const float v[NB] = { -0.12f, -1.01f, 3.73f, 6.80f, -1.17f, -6.61f, -5.53f, 12.00f, 12.00f }; for (int b = 0; b < NB; ++b) c.kind[7][b] = v[b]; } // VOICE
    { const float v[NB] = { 10.00f, 0.00f, 0.00f, 0.00f, 0.00f, 0.00f, 0.00f, 0.00f, 0.00f }; for (int b = 0; b < NB; ++b) c.drum[0][b] = v[b]; } // KICK808
    { const float v[NB] = { 0.00f, 0.00f, -2.53f, -10.00f, 0.00f, -4.82f, -1.00f, 1.53f, 3.63f }; for (int b = 0; b < NB; ++b) c.drum[2][b] = v[b]; } // SNARE808
    { const float v[NB] = { 0.00f, 10.00f, -10.00f, 0.00f, 0.00f, 0.00f, 0.00f, 0.00f, 0.00f }; for (int b = 0; b < NB; ++b) c.drum[4][b] = v[b]; } // TOM
    { const float v[NB] = { 10.00f, 10.00f, 10.00f, 0.78f, 2.51f, 1.16f, 6.85f, 7.78f, 10.00f }; for (int b = 0; b < NB; ++b) c.drum[6][b] = v[b]; } // RIM
    { const float v[NB] = { 0.00f, 0.00f, 2.16f, -9.46f, -7.83f, -7.49f, -2.82f, 10.00f, 10.00f }; for (int b = 0; b < NB; ++b) c.drum[7][b] = v[b]; } // CLAP
    { const float v[NB] = { 10.00f, 10.00f, 10.00f, 10.00f, 10.00f, 10.00f, 0.21f, -3.47f, -3.99f }; for (int b = 0; b < NB; ++b) c.drum[8][b] = v[b]; } // CLOSEDHAT
    { const float v[NB] = { 0.00f, 0.00f, 0.00f, 0.00f, 0.00f, 2.48f, -1.83f, 1.73f, -0.53f }; for (int b = 0; b < NB; ++b) c.drum[9][b] = v[b]; } // OPENHAT
    { const float v[NB] = { 0.00f, 0.00f, 0.00f, 0.00f, 1.89f, 5.04f, 10.00f, 6.48f, 0.00f }; for (int b = 0; b < NB; ++b) c.drum[11][b] = v[b]; } // COWBELL
    { const float v[NB] = { 0.12f, 5.50f, 7.28f, 5.92f, 6.79f, 7.15f, 8.41f, 6.52f, 2.18f }; for (int b = 0; b < NB; ++b) c.kit[b] = v[b]; } // a kit as songs play it
    { const float v[NB] = { 3.84f, 7.56f, 6.14f, 5.44f, 4.34f, 0.64f, -1.96f, -2.90f, -9.80f }; for (int b = 0; b < NB; ++b) c.mixRef[b] = v[b]; } // the median mix
    { const float v[8] = { 0.00f, 1.91f, -16.26f, -17.18f, -21.14f, -19.40f, -15.27f, -0.47f }; for (int r = 0; r < 8; ++r) c.bright[r] = v[r]; } // by role: 4-16 kHz against 1-4 kHz
    { const float v[8] = { 0.00f, 4.30f, -14.69f, -3.77f, -15.59f, -9.63f, -3.79f, 4.59f }; for (int r = 0; r < 8; ++r) c.presence[r] = v[r]; } // by role: 2-4 kHz against 0.5-2 kHz
    return c;
}
} // namespace eqfit
} // namespace smart
} // namespace s88
