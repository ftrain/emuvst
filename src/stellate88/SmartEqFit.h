// SMART MIX's spectral constants (SmartEq.h). Written by tools/smartmix_cal.cpp (build/s88smartcal DIR --write-eq): do
// not edit by hand. Fitted on the factory sounds held alone; the corpus's tracks: 74.4% of their bands within 3 dB of the renders (rms 5.09 dB).
#pragma once
#include "SmartEq.h"

namespace s88 {
namespace smart {
namespace eqfit {
inline EqCalib make() {
    EqCalib c;
    c.resQ = 0.60f; c.drive = 0.50f;
    { const float v[NB] = { 11.15f, 8.93f, 7.32f, 5.50f, 6.49f, 8.67f, 10.73f, 10.60f, 3.20f }; for (int b = 0; b < NB; ++b) c.kind[1][b] = v[b]; } // OSC
    { const float v[NB] = { 10.00f, 4.33f, 7.05f, 4.11f, 7.67f, 12.00f, 12.00f, 12.00f, 10.00f }; for (int b = 0; b < NB; ++b) c.kind[2][b] = v[b]; } // FM
    { const float v[NB] = { 10.00f, 10.00f, 12.00f, 10.65f, 6.67f, 11.93f, 10.40f, 9.07f, 10.00f }; for (int b = 0; b < NB; ++b) c.kind[3][b] = v[b]; } // TABLE
    { const float v[NB] = { 0.00f, 0.00f, -0.03f, -0.03f, -0.00f, -0.02f, -0.03f, 0.00f, 0.00f }; for (int b = 0; b < NB; ++b) c.kind[4][b] = v[b]; } // PD
    { const float v[NB] = { 10.00f, -10.00f, -5.77f, 1.27f, 4.11f, 10.00f, 10.00f, 10.00f, 10.00f }; for (int b = 0; b < NB; ++b) c.kind[5][b] = v[b]; } // PLUCK
    { const float v[NB] = { 4.90f, 4.00f, 3.56f, 2.85f, 2.36f, 2.25f, 2.07f, 2.27f, 1.95f }; for (int b = 0; b < NB; ++b) c.kind[6][b] = v[b]; } // SAMPLE
    { const float v[NB] = { 0.06f, 2.98f, 3.49f, 6.72f, -0.77f, -6.26f, -6.11f, 12.00f, 12.00f }; for (int b = 0; b < NB; ++b) c.kind[7][b] = v[b]; } // VOICE
    { const float v[NB] = { 9.31f, 0.00f, 0.00f, 0.00f, 0.00f, 0.00f, 0.00f, 0.00f, 0.00f }; for (int b = 0; b < NB; ++b) c.drum[0][b] = v[b]; } // KICK808
    { const float v[NB] = { 0.00f, 0.00f, -1.74f, -10.00f, 0.00f, -4.92f, -0.20f, 2.40f, 2.31f }; for (int b = 0; b < NB; ++b) c.drum[2][b] = v[b]; } // SNARE808
    { const float v[NB] = { 0.00f, 10.00f, -10.00f, 0.00f, 0.00f, 0.00f, 0.00f, 0.00f, 0.00f }; for (int b = 0; b < NB; ++b) c.drum[4][b] = v[b]; } // TOM
    { const float v[NB] = { 0.00f, 0.00f, 0.00f, 6.90f, -7.14f, 5.38f, -6.33f, 0.00f, 0.00f }; for (int b = 0; b < NB; ++b) c.drum[6][b] = v[b]; } // RIM
    { const float v[NB] = { 0.00f, 0.00f, 3.02f, -8.65f, -7.03f, -6.69f, -1.99f, 10.00f, 10.00f }; for (int b = 0; b < NB; ++b) c.drum[7][b] = v[b]; } // CLAP
    { const float v[NB] = { 0.00f, 0.00f, 0.00f, 0.00f, 0.00f, 0.00f, -0.05f, 5.41f, 6.21f }; for (int b = 0; b < NB; ++b) c.drum[8][b] = v[b]; } // CLOSEDHAT
    { const float v[NB] = { 0.00f, 0.00f, 0.00f, 0.00f, 0.00f, 1.37f, -2.73f, 1.29f, -0.25f }; for (int b = 0; b < NB; ++b) c.drum[9][b] = v[b]; } // OPENHAT
    { const float v[NB] = { 0.00f, 0.00f, 0.00f, 0.00f, 1.32f, 4.51f, 9.57f, 6.18f, 0.00f }; for (int b = 0; b < NB; ++b) c.drum[11][b] = v[b]; } // COWBELL
    { const float v[NB] = { 1.30f, 5.49f, 7.12f, 5.43f, 6.39f, 6.98f, 8.40f, 5.84f, 1.64f }; for (int b = 0; b < NB; ++b) c.kit[b] = v[b]; } // a kit as songs play it
    { const float v[NB] = { 2.84f, 7.56f, 6.18f, 5.33f, 4.21f, 0.77f, -2.21f, -2.97f, -8.48f }; for (int b = 0; b < NB; ++b) c.mixRef[b] = v[b]; } // the median mix
    { const float v[8] = { 0.00f, 2.58f, -15.50f, -17.30f, -21.41f, -19.66f, -14.83f, -4.48f }; for (int r = 0; r < 8; ++r) c.bright[r] = v[r]; } // by role: 4-16 kHz against 1-4 kHz
    { const float v[8] = { 0.00f, 4.04f, -14.78f, -4.33f, -16.56f, -8.23f, -4.69f, -2.57f }; for (int r = 0; r < 8; ++r) c.presence[r] = v[r]; } // by role: 2-4 kHz against 0.5-2 kHz
    return c;
}
} // namespace eqfit
} // namespace smart
} // namespace s88
