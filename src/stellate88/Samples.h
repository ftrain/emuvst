// Sample memory: the library (16-bit, at each sample's own rate) plus samples made on the machine,
// and the wavetable ROM. A Bank is copied cheaply (sample data is shared), so the audio thread can be
// handed a new one.
#pragma once
#include "Tables.h"
#include <cstdint>
#include <memory>
#include <string>
#include <vector>

namespace s88 {

struct Song;

struct Sample {
    std::string name, group, cat;
    int vel = 1, rr = 1, rate = 32000, root = 60, loop = -1; // loop: start of the loop, -1 for none
    int loopEnd = -1;                                         // its end (exclusive), -1 for the sample's end
    float tune = 0;                                           // cents the recording sits above its root (pitch correction)
    int lo = 0, hi = 127;  // the keys this sample's zone covers (multi-zone instruments)
    std::string zone;      // samples with the same zone (or the same lo..hi) are one zone's layers and round robins
    std::string card;      // a ROM card's (section 41): its own memory, not the 16 MB ROM's
    bool user = false;
    std::shared_ptr<const std::vector<float>> data;
    std::vector<int> slices; // empty until chopped
    int groupIndex = -1;
    float loudDb = -200;     // SMART MIX: its loudest 400 ms, K-weighted mean square, dB (Bank::index, once, at load)
    // SMART MIX: how it dies away by itself (a piano's note, a pluck): its K-weighted power in 50 ms frames from its start,
    // against its loudest 400 ms (loudDb), to 8 s; a looped one's last frame holds (Bank::index)
    static constexpr double DECAY_DT = 0.05;
    std::vector<float> decay;
    float rmsHz = 0;         // SMART MIX: its RMS frequency (from its slope's power against its own: where its energy sits)
    // SMART MIX's EQ (SmartEq.h): its spectrum in third octaves from SPEC3_LO Hz (each one's share of the power, its loudest
    // 400 ms's first 8192 points), as it was recorded: played at another note it moves with the pitch. Empty: not known
    static constexpr int SPEC3 = 32;
    static constexpr double SPEC3_LO = 15.886; // (a quarter tone between B and C, as SMART MIX's octave bands)
    std::vector<float> spec3;
    size_t length() const { return data ? data->size() : 0; }
};

struct SampleZone { // velocity layers, then round robin candidates in each
    int lo = 0, hi = 127;
    std::vector<int> layers;
    std::vector<std::vector<int>> cands;
};

struct SampleGroup {
    std::vector<SampleZone> zones; // in key order; one zone (0..127) for a single-sample instrument
    int size = 0;
    const SampleZone& zoneFor(int note) const; // the zone holding the note, else the nearest
};

struct Bank {
    std::vector<Sample> samples;
    std::vector<SampleGroup> groups;
    std::shared_ptr<const TableRom> tables = builtinTableRom();
    size_t romSampleBytes = 0; // the library's sample data as the ROM holds it (entries may share it)

    // Reads samples.json + samples.wav (16-bit mono PCM; offset and len count samples). Returns false
    // (and adds a synthetic BLIP) if they don't parse.
    bool loadLibrary(const std::string& json, const uint8_t* wav, size_t size);
    // Reads tables.json + tables.wav (256-point frames); keeps the built-in sets if they don't parse.
    bool loadTables(const std::string& json, const uint8_t* wav, size_t size);
    void index(); // rebuild groups after adding samples
    int find(const std::string& name) const;
    int findGroup(const std::string& group) const; // a sample of the group (or of that name), -1 if none
    int numUser() const;
    // the sample to play for a note: zone by key, layer by velocity, then round robin
    // (rrMode 0 ONE SAMPLE, 1 ROUND ROBIN with the counter rr, 2 RANDOM with the number rnd)
    int pick(int sample, int note, int vel, int rrMode, int& rr, uint32_t rnd) const;

    // Slices (section 31): at the transients (how 0), into how many even parts (2..32), or with gridFrames a slice every so
    // many frames (a note length at the song's tempo). At most maxSlices. Stores and returns them (the first is 0).
    static constexpr int maxSlices = 32;
    const std::vector<int>& chop(int si, int how, double gridFrames = 0);

    // Adds a sample made from audio at any rate: resampled to 32 kHz, normalised, 16-bit. Returns its index.
    int addSample(const float* data, size_t n, double rate, const std::string& name, size_t maxLen = 0);
    static std::string labelFor(const std::string& base, int n); // "TAPE 3", up to 14 characters
};

// Points every SAMPLE operator that names a library group at a sample of it.
void resolveSamples(Song& s, const Bank& b);

} // namespace s88
