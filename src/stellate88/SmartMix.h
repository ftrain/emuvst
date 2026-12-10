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
//               by tools/smartmix_cal.cpp (the factory sounds held alone, then a corpus of songs: SmartMixFit.h), and
//               each factory sound has its own measured trim (SmartMixPresets.h, by name and structure).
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
#include "SmartEq.h"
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
    float crestK = 0, crestP = 0; // the saturating inserts (DRIVE, CRUSHER): a kit's and a patch's peak over its mean
                                  // power (dB) as a beat's signal meets the clipper
    float knee = 1;               // how hard the clipper's ceiling is reached (the saturation curve's exponent)
    float trA = 0, trS = 0;       // TRANSIENT: dB at ATTACK 100 (SUSTAIN 100) on a kit; a patch takes half
    // ---- the DSP-88's chain and its new inserts (17.4): FUZZ's output at LEVEL 100 (dB of a channel's mean square: its
    // own, whatever goes in); DOUBLER's gain on a mono part (dB at MIX 100); the side's share of a part's power, a
    // unison spread or a kit's pans at full (what WIDTH scales: the mono sum it never touches)
    float fuzzDb = -6, doublerDb = 1.9f, side = 0.3f;
    float compDet = 0, compDetK = 0; // COMPRESSOR (a patch's; a kit's): what its detector hears over a beat's mean power and half the crest (dB:
                                  // the notes' level while they sound, their peaks), fitted (17.3)
    float ctx[OP_TYPE_COUNT] = {}; // a pitched track in a song against its sound held alone, by its loudest carrier's kind
                                  // (a keyboard's chords and decays, a singer's words, as they play): dB
    float sung = 0;               // a VOICE singing words (a lyric) against one holding a vowel: dB
    float master = 0;           // the master's integrated loudness against the sum
    float crest[ROLE_COUNT] = {}; // peak over short-term power, by role
    bool presets = true;        // the factory sounds' own trims (SmartMixPresets.h); off, the model alone (as the tool fits it)
};
// a sound's structure: its algorithm, filter mode and operators' kinds, waves, samples, tables, ratios and choirs (not
// its levels, envelopes or cut): a factory sound, levelled or panned by a song, keeps it; an edited one may not
uint32_t soundPrint(const Patch& P);
// a factory sound's measured loudness against the model's (dB, at a note: between C1 and C5), 0 for any other sound
double presetTrimDb(const Patch& P, int note);
// the leveller's dead band (SMART MIX and tools/level_presets.cpp): a track within 1.5 LU of its place is left; past
// 2 it is brought to 1.0 of it; between, the move ramps up from nothing (so a hair past the edge moves a hair, and a
// second run, its estimate a hair different, moves nothing to speak of). off: LU above its place; the move, LU up
inline double deadBandMove(double off) {
    const double a = off < 0 ? -off : off, m = a <= 1.5 ? 0.0 : a < 2.0 ? (a - 1.5) * 2 : a - 1.0;
    return off < 0 ? -m : m;
}
// (a tool's: trims of its own in place of SmartMixPresets.h's, as it fits them; none: back to those)
struct PresetTrim { std::string name; uint32_t print = 0; float db[4] = {}; };
void usePresetTrims(const std::vector<PresetTrim>* trims);
const Calib& fitted();

struct PatchRef {
    double db = -100;      // the reference loudness (C3, velocity 100, the best 400 ms), before patch.gain
    double env = 0;        // the best 400 ms's mean of the summed carrier power (linear, as in db)
};
// the reference loudness of a patch at note (its loudest 400 ms held 1.2 s, velocity 100), dB, gain included
double patchLoudness(const Patch& P, const Bank& bank, int note, const Calib& c = fitted());
// (SmartEq.h) the spectrum of a patch held at a note (velocity 100, its filter where its mod envelope mostly is)
Shape patchSpectrum(const Patch& P, const Bank& bank, int note, const Calib& c = fitted());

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
    double poly = 0;         // its notes' mean overlap while it plays (pitched: voices sounding; drums: hits a beat)
    double laneDb = 0;       // its LEVEL lanes against its fader, over what it plays (dB, time-weighted; 0 without)
    bool laned = false;      // a LEVEL lane plays in the window
    std::vector<float> bins; // power per beat at the strip's output (linear)
    // ---- for the EQ and the dynamics (SmartEq.h)
    Shape spec;              // its spectrum over the song after its inserts, before the strip EQ: energy per band
    double lowHz = 0;        // the lowest partial of its notes that counts (Hz; 0: none)
    int lowNote = -1;        // the lowest note played (pitched; -1: none or a kit)
    double ioi = 0;          // the median time between its notes' onsets (s)
    double atkMs = 0;        // its loudest carrier's attack (ms)
    // ---- the MXA-88 desk (section 35): what a KEY on it hears (its beats before its inserts and fader; a kit's each pad's),
    // and whether the desk's pass (keyed dynamics, the GROUPs' compressors) has moved its beats already
    std::vector<float> raw;
    std::vector<std::vector<float>> padRaw;
    bool desked = false, grouped = false;
    std::vector<double> insIn, insInHi, insDr; // the loudness each insert hears (gated; its loud beats', the 90th
                                        // percentile; its swing, as drDb), dB per beat as the bins are; [nInserts]: after the last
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
// ---- the DSP-88's chain (17.4): each slot's output power for a track's sends (out[k], before its return): its send,
// and what the slots before it in the song's order feed it (their outputs by their FEED), times the slot's own gain (an
// echo's feedback 1/(1 - fb^2); a reverb's energy from its program, reverbEnergyDb; rev C's ENSEMBLE -0.8 dB)
void chainOut(const Song& s, const float* sends, double* out);
double slotGainDb(const Song& s, int k);
// what a track's sends bring back to the mix: each slot's output by its return; onlyReverbs: the reverbs' alone (an
// echo that feeds a reverb counts there, as the reverb's; its own repeats do not: "space" is the reverbs')
double chainReturnPower(const Song& s, const float* sends, bool onlyReverbs);
// a reverb's energy (dB): an impulse through the send slot's program, measured and remembered (SmartMix.cpp); rev the
// DSP-88's revision
double reverbEnergyDb(const FxSlot& x, int rev = DSP_REV_B);
constexpr double REVERB_ESTIMATE_DB = 9; // (its one correction: SmartMix.cpp says why)
// the side's share of a track's power before its WIDTH (0 a mono part): a unison's spread, a kit's pans, a DOUBLER's
double sideShare(const Track& tr, const Calib& c = fitted());
// the master's integrated loudness at a trim (dB): the beats over the limiter's ceiling brought down by as much
double masterAt(const SongEst& e, double gainDb, const Calib& c = fitted());
// maxSecs > 0: only the song's first maxSecs (as a measurement of that much would hear it)
SongEst estimate(const Song& s, const Bank& bank, const Calib& c = fitted(), double maxSecs = 0);
// the same, a track at a time only where it changed: reuse's track t kept where scale[t] >= 0 (its power times that: a
// new fader), worked out again where it is < 0 (its EQ, inserts or lanes changed); the master from them all
SongEst estimate(const Song& s, const Bank& bank, const Calib& c, double maxSecs, const SongEst* reuse, const std::vector<double>* scale);

// {ops: [...], report: {...}}: the levels and song.mix.gain for the screen to apply as one step (opts: {target LUFS,
// limit dB of limiting at the 99th percentile, apply: true}). doc: the song's JSON (the ops' paths), s: as parsed
Json smartMix(const Song& s, const Json& doc, const Bank& bank, const Json& opts);
// The effects pack's inserts and the sends' programs as inserts (section 37): what one does to a track's level at its
// MIX, dB of power, over a sound held through it (a chord at -18 dBFS: what goes in decides a little, a resonance more).
// Its wet, as a power against the track's, and whether the wet goes with the dry (a gain, a filter: amplitudes add) or
// not (a shifted voice, a tail: powers add). 0 for any other type.
struct PackLevel { double wet = 1; bool correlated = true; bool known = false; };
PackLevel packLevel(int type, const float* p);
double insertLevelDb(const InsertSlot& in);
// a send slot of the pack (SPRING .. RESONATOR): its output's power against its input's, dB (its RETURN apart)
double packSendDb(const FxSlot& x);

} // namespace smart
} // namespace s88
