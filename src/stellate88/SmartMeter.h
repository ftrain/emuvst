// SMART MIX's meter (roadmap 7, docs/ENGINE-REVIEW.md 4.4): one note of a track's sound, played alone on an engine of
// its own and measured, so SMART MIX hears how loud a sound really is where its model would only guess (a FILTER table
// that sweeps, a slow attack, a singer's effort, any voice added later). Never the song: a note at a time, short, and
// each remembered (by the sound's JSON, the note, the velocity and a CUTOFF lane, in buckets), so a second SMART MIX on
// the same song renders nothing.
#pragma once
#include "Json.h"
#include "SmartEq.h"
#include "Model.h"
#include "Samples.h"
#include <algorithm>
#include <cstdint>
#include <memory>
#include <unordered_map>
#include <vector>

namespace s88 {
class Engine;
namespace smart {

class Meter {
public:
    explicit Meter(const Bank& bank);
    ~Meter();
    // the song's sounds by their JSON (doc: the song's document): a track's patch, and its MANGLE layers' (src >= 0)
    void bind(const Json& doc);
    // a note of track t's sound (src -1, or its MANGLE layer src) at note and vel, held for held s, then let go: its
    // energy as BS.1770 hears it (K-weighted, both sides, -0.691 dB: LUFS power times seconds), at the strip's input
    // with the track's trim (no inserts, a flat strip at unity). lane >= 0: a CUTOFF lane's value.
    // One render serves every length: the note held until it settles, dies away or reaches 4.5 s (longer: at the power
    // it ends on), its energy kept as it grows, and its release's energy against the power it let go at, at any length.
    double noteEnergy(const Song& s, int t, int src, int note, int vel, double held, int lane = -1);
    // a hit of track t's kit pad (a DRUMS track) at vel: its energy over its first 250 ms, as noteEnergy measures it
    // (the pad's strip flat; a hit is one-shot)
    double padEnergy(const Song& s, int t, int pad, int vel);
    // the spectrum a note of track t's sound has from 50 to 400 ms, as noteEnergy's render heard it (velocity 100, its
    // octave's bucket, the CUTOFF lane's if any), moved to note by the fraction of an octave between them: power per
    // band and K-weighted, the K-weighted summing to 1 (SmartEq.h Shape; lowHz left 0: the model's). false: silent
    bool noteShape(const Song& s, int t, int src, int note, int lane, Shape& out);
    // the song played from its start for secs, as it is (its inserts, EQ, faders, lanes, the arrangement in order): each
    // track's loudness at its strip's output, BS.1770 gated (LUFS; -100: under the gate). What a model of an insert that
    // hangs on its input's level, or on a lane's state left from the pattern before, cannot know (spec 17.5). Remembered
    // by key (the caller's: what decides the song)
    std::vector<double> excerpt(const Song& s, double secs, uint64_t key);
    double excerptMs = 0; // (the time the excerpts took)
    std::unordered_map<uint64_t, std::vector<double>> excerptCorr; // (SmartMix's corrections from an excerpt, by its key: a second call works nothing out)
    // the buckets a measurement stands for (a note's measured ratio is used for its neighbours)
    static int noteBucket(int note) { return std::clamp((note + 6) / 12 * 12, 12, 120); }
    static int velBucket(int vel) { return vel < 80 ? 48 : 112; }
    static int laneBucket(int lane) { return lane < 0 ? -1 : std::clamp((lane + 8) / 16 * 16, 0, 127); }
    static int lenBucket(double held);           // (SmartMix's ratio cache) 0.04 s times 1.25^k
    static double lenOf(int bucket);
    bool shapes = true;   // SMART MIX takes a note's spectrum over 1 kHz from noteShape (SmartMix.cpp); false: the model's alone
    int rendered = 0;     // notes rendered (for the tests and the timing)
    double renderMs = 0;  // and the time they took
    double audioSecs = 0; // and the audio they made
private:
    // a note held for secs: its energy at the end of each block, and its release's energy over the power it let go at
    struct Curve { std::vector<double> cum, pow; double tail = 0, sustain = 0, rate = 0; double su[NB] = {}, sk[NB] = {}; }; // (settled: its power then, and its fall, per s in nepers of power, for longer notes)
    Curve render(const Song& s, int t, int src, int note, int vel, double secs, int lane, bool whole); // (whole: settling, and its release)
    static double at(const Curve& c, double held);
    Bank bank;
    std::vector<uint64_t> keys; // by track and source: (t * 9 + src + 1)
    std::unordered_map<uint64_t, Curve> cache;
    std::unordered_map<uint64_t, std::vector<double>> excerpts;
    std::unordered_map<uint64_t, Curve> laneShapes; // (a CUTOFF lane's note's spectrum)
    std::unordered_map<uint64_t, double> lanes; // (a CUTOFF lane's note over the lane-less one's)
};

// SMART MIX uses this meter while it is set (Commands.cpp sets it around a call; nullptr: the model alone, with the
// factory sounds' fitted trims, as the calibration tool fits it)
void useMeter(Meter* m);
Meter* meter();

} // namespace smart
} // namespace s88
