// SMART MIX's spectral constants (SmartEq.h). Written by tools/smartmix_cal.cpp (build/s88smartcal DIR --write-eq): do
// not edit by hand. Fitted on the factory sounds held alone; the corpus's tracks: 69.6% of their bands within 3 dB of the renders (rms 5.40 dB).
#pragma once
#include "SmartEq.h"

namespace s88 {
namespace smart {
namespace eqfit {
inline EqCalib make() {
    EqCalib c;
    c.resQ = 1.20f; c.drive = 1.00f;
    { const float v[NB] = { 12.00f, 11.42f, 8.63f, 8.06f, 8.64f, 12.00f, 12.00f, 12.00f, 12.00f }; for (int b = 0; b < NB; ++b) c.kind[1][b] = v[b]; } // OSC
    { const float v[NB] = { 10.00f, 6.18f, 6.15f, 5.46f, 8.92f, 12.00f, 12.00f, 12.00f, 10.00f }; for (int b = 0; b < NB; ++b) c.kind[2][b] = v[b]; } // FM
    { const float v[NB] = { 10.00f, 11.65f, 10.97f, 9.46f, 7.59f, 10.50f, 9.45f, 10.00f, 10.00f }; for (int b = 0; b < NB; ++b) c.kind[3][b] = v[b]; } // TABLE
    { const float v[NB] = { 0.00f, 0.00f, 1.78f, 2.26f, 3.87f, 4.84f, 5.96f, 0.00f, 0.00f }; for (int b = 0; b < NB; ++b) c.kind[4][b] = v[b]; } // PD
    { const float v[NB] = { 10.00f, 7.83f, 8.33f, 10.00f, 10.00f, 10.00f, 10.00f, 10.00f, 10.00f }; for (int b = 0; b < NB; ++b) c.kind[5][b] = v[b]; } // PLUCK
    { const float v[NB] = { 9.99f, 7.49f, 6.49f, 6.07f, 6.40f, 7.67f, 9.93f, 12.00f, 11.50f }; for (int b = 0; b < NB; ++b) c.kind[6][b] = v[b]; } // SAMPLE
    { const float v[NB] = { 12.00f, 12.00f, 5.15f, 6.02f, -2.14f, -7.27f, -3.63f, 12.00f, 12.00f }; for (int b = 0; b < NB; ++b) c.kind[7][b] = v[b]; } // VOICE
    { const float v[NB] = { 10.00f, 0.00f, 0.00f, 0.00f, 0.00f, 0.00f, 0.00f, 0.00f, 0.00f }; for (int b = 0; b < NB; ++b) c.drum[0][b] = v[b]; } // KICK808
    { const float v[NB] = { 0.00f, 0.00f, -2.05f, -10.00f, 0.00f, -5.23f, -0.51f, 2.09f, 2.00f }; for (int b = 0; b < NB; ++b) c.drum[2][b] = v[b]; } // SNARE808
    { const float v[NB] = { 0.00f, 10.00f, -10.00f, 0.00f, 0.00f, 0.00f, 0.00f, 0.00f, 0.00f }; for (int b = 0; b < NB; ++b) c.drum[4][b] = v[b]; } // TOM
    { const float v[NB] = { 10.00f, 10.00f, 10.00f, 8.57f, -5.48f, 7.05f, -4.66f, 7.78f, 10.00f }; for (int b = 0; b < NB; ++b) c.drum[6][b] = v[b]; } // RIM
    { const float v[NB] = { 0.00f, 0.00f, 1.37f, -10.00f, -8.68f, -8.34f, -3.64f, 10.00f, 10.00f }; for (int b = 0; b < NB; ++b) c.drum[7][b] = v[b]; } // CLAP
    { const float v[NB] = { 10.00f, 10.00f, 10.00f, 10.00f, 10.00f, 10.00f, -8.30f, -2.84f, -2.04f }; for (int b = 0; b < NB; ++b) c.drum[8][b] = v[b]; } // CLOSEDHAT
    { const float v[NB] = { 0.00f, 0.00f, 0.00f, 0.00f, 0.00f, 2.11f, -1.90f, 2.08f, 0.49f }; for (int b = 0; b < NB; ++b) c.drum[9][b] = v[b]; } // OPENHAT
    { const float v[NB] = { 0.00f, 0.00f, 0.00f, 0.00f, 1.95f, 5.15f, 10.00f, 6.81f, 0.00f }; for (int b = 0; b < NB; ++b) c.drum[11][b] = v[b]; } // COWBELL
    { const float v[NB] = { -0.86f, 5.04f, 9.43f, 7.51f, 9.88f, 9.02f, 8.92f, 5.08f, 2.92f }; for (int b = 0; b < NB; ++b) c.kit[b] = v[b]; } // a kit as songs play it
    { const float v[NB] = { 1.86f, 7.30f, 6.86f, 5.19f, 4.17f, 0.15f, -2.16f, -3.29f, -9.11f }; for (int b = 0; b < NB; ++b) c.mixRef[b] = v[b]; } // the median mix
    { const float v[8] = { 0.00f, 2.08f, -14.87f, -18.17f, -19.46f, -20.82f, -16.56f, 1.13f }; for (int r = 0; r < 8; ++r) c.bright[r] = v[r]; } // by role: 4-16 kHz against 1-4 kHz
    { const float v[8] = { 0.00f, 3.40f, -16.05f, -4.81f, -13.73f, -17.69f, -6.04f, 3.58f }; for (int r = 0; r < 8; ++r) c.presence[r] = v[r]; } // by role: 2-4 kHz against 0.5-2 kHz
    return c;
}
} // namespace eqfit
} // namespace smart
} // namespace s88
