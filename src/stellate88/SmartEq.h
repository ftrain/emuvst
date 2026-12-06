// SMART MIX's EQ and dynamics (docs/STELLATE88.md 17.3). Like the levels, never a render: the math of each track.
//   the spectrum   each track's power in nine octave bands (31 Hz .. 16 kHz), from what SMART MIX already knows of it:
//                  the notes it plays (their fundamentals and where their harmonics fall), each carrier's harmonics by
//                  its kind (a saw's n^-2, a square's odd ones, a pulse by its width, FM by its index, a PD by its amount,
//                  a wavetable frame's own harmonics by its DFT, a singer's buzz through the formants of its voice
//                  type, a sample's partials sloped to its measured RMS frequency, a drum model's circuit), the filter's
//                  response at its cut with its resonance (the SVF's and the ladder's own curves), and the inserts' tone.
//                  Each sound kind's and drum model's bands are corrected by constants fitted against renders
//                  (tools/smartmix_cal.cpp, SmartEqFit.h); each band's accuracy is reported there.
//   the EQ         decisions from the spectra of the tracks as SMART MIX will place them (their roles' places): one or
//                  two parts own the low end (the kick and the bass; the genre says which wins below 60 Hz), the rest
//                  cut under their lowest notes; a lesser part dipped where it crowds the lead or the voice; presence
//                  and air by role and genre; the 200-500 Hz build-up of the whole mix dipped where it shows. Small
//                  moves (6 dB at most), none where a track is fine, relative to what is there: run twice, the second
//                  run changes nothing.
//   the dynamics   the COMPRESSOR's threshold from the level it will see, its ratio by role, its attack and release
//                  from the notes' attack and spacing and the tempo; TRANSIENT's attack and sustain by role and genre;
//                  a COMPRESSOR added where a part is uneven (its level swings or its velocities spread) and the genre
//                  allows it. Never a character effect (DRIVE, CRUSHER, a gate).
// Separate from SmartMix.cpp's loudness (which calls these) so the two can change apart.
#pragma once
#include "Json.h"
#include "Model.h"
#include "Samples.h"
#include <vector>

namespace s88 {
namespace smart {

struct SongEst;

// octave bands: 32-64 Hz .. 8-16 kHz (the first takes what is under it, the last what is over), their edges a quarter
// tone between B and C, so no note's fundamental sits on one (31.25 Hz's would split every C between two bands)
constexpr int NB = 9;
constexpr double BAND0 = 31.772; // (B0 30.87 Hz and C1 32.70 Hz, between)
inline double bandLo(int b) { return BAND0 * double(1 << b); }
inline double bandMid(int b) { return bandLo(b) * 1.4142135623730951; }
int bandOf(double hz);
extern const char* const BAND_NAMES[NB]; // "31", "63", "125", "250", "500", "1K", "2K", "4K", "8K"
// the critical bands (ERB-rate, Glasberg and Moore) an octave band spans: its power per ERB is how dense it sounds
double erbsIn(int b);

// a spectrum: power per band (u), and the same K-weighted (k, as BS.1770 hears it); lowHz: the lowest partial that
// counts (within 20 dB of the loudest), 0 when none
struct Shape {
    double u[NB] = {}, k[NB] = {};
    double lowHz = 0;
    double sumK() const { double s = 0; for (double x : k) s += x; return s; }
    double sumU() const { double s = 0; for (double x : u) s += x; return s; }
    void add(const Shape& o, double w) { for (int b = 0; b < NB; ++b) { u[b] += o.u[b] * w; k[b] += o.k[b] * w; } }
};

// the fitted constants (SmartEqFit.h): each sound kind's and drum model's correction per band (dB), the resonance's Q
// scale, the drive's brightening, the median mix's shape (dB per band against its 125 Hz..8 kHz mean) and each role's
// median brightness (4-16 kHz against 1-4 kHz) and presence (2-4 kHz against 500 Hz-2 kHz)
struct EqCalib {
    float kind[OP_TYPE_COUNT][NB] = {};
    float drum[DR_COUNT][NB] = {};
    float kit[NB] = {};        // a kit's whole spectrum as songs play it (its pads together: chokes, accents, rolls)
    float resQ = 1, drive = 0;
    float mixRef[NB] = {};
    float bright[8] = {}, presence[8] = {};
};
const EqCalib& eqFitted();
void useEqCalib(const EqCalib* c); // (a tool's, while it fits; none: SmartEqFit.h's)

// one carrier (operator k of P) at a note: its spectrum through the patch's filter (cut fc Hz; 0: no filter), scaled so
// its K-weighted power is w (the carrier's as the loudness model has it). Added into out; out.lowHz kept the lowest.
void carrierShape(const Patch& P, int k, int note, const Bank& bank, double fc, double w, Shape& out);
// the inserts' colour on a track's spectrum (a DRIVE's and a CRUSHER's tone low-pass and harmonics, a FILTER's sweep)
void insertShape(const Track& tr, Shape& s);
// the strip EQ as a power gain in a band (the mean over the band), and its loudness change on a K-weighted spectrum (dB)
double eqBandPower(const EqSettings& e, int b);
double eqLoudDb(const EqSettings& e, const double* k);

// the plans: on `after` (a copy of the song, changed in place) with their ops (on the song's JSON, doc), and a report
// per track ({t, eq: [{what, from, to, why}], inserts: [...]}); offsetDb: each track's place (its role's, dB)
struct PlanIn {
    const Song& s;
    const Json& doc;
    const SongEst& e;
    const Json& profile;           // opts.profile ({eq: {...}, dyn: {...}} from the band's genre; absent: the defaults)
    std::vector<double> offsetDb;  // each track's place in the mix (dB, relative)
};
// the inserts first (the EQ is after them), then the EQ. notes: the song's (the low end's owners, the mud)
void dynPlan(const PlanIn& in, Song& after, Json& ops, std::vector<Json>& perTrack);
void eqPlan(const PlanIn& in, Song& after, Json& ops, std::vector<Json>& perTrack, Json& notes);

} // namespace smart
} // namespace s88
