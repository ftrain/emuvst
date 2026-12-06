// SMART MIX (Paul: "a one click smartmix function that evaluates the dynamic range of each track based on its notes
// and adjusts the mix accordingly" ... "It should never render! It should evaluate the math of each track and the range
// of the notes."). No audio is made: each track's loudness and dynamics are estimated from the model, in arithmetic:
//   the patch   its reference loudness (a held C3 at velocity 100, the loudest 400 ms, as the preset leveller measures
//               it): the carriers' levels and kinds (a constant per operator kind and wave, a sample zone's measured
//               loudness, Sample::loudDb), their envelopes' power over the best 400 ms, unison, FM brightness, and the
//               spectrum at the note: each carrier's harmonics (falling as n^-a by its kind: a sine one, a triangle
//               n^-4, a saw n^-2, FM brighter with its modulation) through the filter's response (mode, cut keytracked
//               to the note, opened by its envelope) and BS.1770's K-weighting, so a bass's low notes and a dark filter
//               count as the meter counts them; the drive and resonance compensation (loudnessCompDb), patch.level and
//               patch.gain; a TRANCE GATE insert's duty. The constants are fitted once against measured presets
//               by tools/smartmix_fit.cpp, which writes SmartMixFit.h.
//   the notes   every section of the song as its scene places the patterns (renderPattern: the notes as played,
//               mangles, lanes on velocity and follow included; note data, not audio), each note's energy: the
//               velocity through each carrier's sensitivity, its envelope's power integrated over the note's length and
//               release (MONO: cut at the next note), its register (the filter's keytracking, the sample zone it
//               plays), polyphony as a power sum; drums per pad hit (accents louder). Into one bin a beat.
//   the track   from the bins: its loudness while it plays (gated as BS.1770 gates: what it plays, not its silences),
//               how much of the time it plays, its dynamic range (the bins' 95th less 10th percentile), the spread of
//               its velocities, an estimated peak (the loudest bin and a crest by its kind), through its strip
//               (level, pan, EQ's broadband gain).
//   the master  the tracks' bins summed with their sends' returns, through the master's level and the song's trim:
//               its integrated loudness and its peaks against the limiter.
// smartMix then balances the tracks against their roles (the leveller's targets, tools/level_presets.cpp) with headroom
// for peaky tracks, and sets song.mix.gain for -14 LUFS within the limiter's cap: ops for the screen (one undo step) and
// a report. Deterministic; a few milliseconds.
#pragma once
#include "Json.h"
#include "Model.h"
#include "Samples.h"
#include "Mix.h"
#include <vector>

namespace s88 {
namespace smart {

// the fitted constants (SmartMixFit.h has the values); a tool may pass others
struct Calib {
    float osc[W_COUNT] = {};   // dB of a full-level carrier of each wave, sustained
    float fm = 0, fmBright = 0; // an FM carrier; dB per unit of modulation (its modulators' levels)
    float table = 0, pd = 0, pluck = 0, voice = 0, sample = 0; // SAMPLE: added to the zone's loudDb
    float drum[DR_COUNT] = {};
    float drumDecay = 0;        // dB per octave of env.d against 400 ms
    float track = 0, drums = 0; // a track's loudness from its bins: the offset (pitched, drums)
    float fx = 0;               // the sends' returns: dB of a send at 100 into a return at 100, as power
    float crush = 0;            // a CRUSHER insert at bits 100 and mix 100: dB (its quantising noise is loud to the meter)
    float master = 0;           // the master's integrated loudness against the sum
    float crest[ROLE_COUNT] = {}; // peak over short-term power, by role
};
const Calib& fitted();

struct PatchRef {
    double db = -100;      // the reference loudness (C3, velocity 100, the best 400 ms), before patch.gain
    double env = 0;        // the best 400 ms's mean of the summed carrier power (linear, as in db)
};
// the reference loudness of a patch at note (its loudest 400 ms held 1.2 s, velocity 100), dB, gain included
double patchLoudness(const Patch& P, const Bank& bank, int note, const Calib& c = fitted());

struct TrackEst {
    int role = ROLE_OTHER;
    bool sounds = false;
    double activeDb = -100;  // loudness while it plays (gated), at its strip's output
    double meanDb = -100;    // its mean power over the song, dB
    double activity = 0;     // the share of beats it sounds in
    double drDb = 0;         // P95 - P10 of its beats' loudness
    double velLo = 0, velHi = 0; // its velocities' 10th and 90th percentiles
    double peakDb = -100;    // an estimated peak at its strip's output
    double refDb = -100;     // its patch's reference loudness (pitched) or its loudest pad's (drums)
    std::vector<float> bins; // power per beat at the strip's output (linear)
};
struct SongEst {
    std::vector<TrackEst> tracks;
    double masterDb = -100;  // the master's integrated loudness, estimated
    double peakP99 = -100;   // the master bus's peaks before the limiter (99th percentile of beats), dB
    double beats = 0, seconds = 0;
    std::vector<float> bus, pk; // the master bus per beat before the master level and trim: its power, its peaks' power
    double levelDb = 0;         // the master level (dB), and the ceiling of the limiter (dBTP; 100 when it is off)
    double ceiling = 100;
};
// the master's integrated loudness at a trim (dB): the beats over the limiter's ceiling brought down by as much
double masterAt(const SongEst& e, double gainDb, const Calib& c = fitted());
// maxSecs > 0: only the song's first maxSecs (as a measurement of that much would hear it)
SongEst estimate(const Song& s, const Bank& bank, const Calib& c = fitted(), double maxSecs = 0);

// {ops: [...], report: {...}}: the levels and song.mix.gain for the screen to apply as one step (opts: {target LUFS,
// limit dB of limiting at the 99th percentile, apply: true}). doc: the song's JSON (the ops' paths), s: as parsed
Json smartMix(const Song& s, const Json& doc, const Bank& bank, const Json& opts);

} // namespace smart
} // namespace s88
