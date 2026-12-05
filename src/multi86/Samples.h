// Sample memory: the library (signed 8-bit, 32 kHz) plus samples made on the machine.
// A Bank is copied cheaply (sample data is shared), so the audio thread can be handed a new one.
#pragma once
#include <cstdint>
#include <memory>
#include <string>
#include <vector>

namespace m86 {

struct Sample {
    std::string name, group, cat;
    int vel = 1, rr = 1, rate = 32000, root = 60, loop = -1; // loop: start of the loop, -1 for none
    bool user = false;
    std::shared_ptr<const std::vector<float>> data;
    std::vector<int> slices; // empty until chopped
    int groupIndex = -1;
    size_t length() const { return data ? data->size() : 0; }
};

struct SampleGroup { // velocity layers, then round robin candidates in each
    std::vector<int> layers;
    std::vector<std::vector<int>> cands;
    int size = 0;
};

struct Bank {
    std::vector<Sample> samples;
    std::vector<SampleGroup> groups;

    // Reads samples.json + samples.bin. Returns false (and adds a synthetic BLIP) if they don't parse.
    bool loadLibrary(const std::string& json, const uint8_t* bin, size_t size);
    void index(); // rebuild groups after adding samples
    int find(const std::string& name) const;
    int numUser() const;

    // Even slices (8 or 16) or slices at loud onsets (how == 0). Stores and returns them.
    const std::vector<int>& chop(int si, int how);

    // Adds a sample made from audio at any rate: resampled to 32 kHz, normalised, 12-bit. Returns its index.
    int addSample(const float* data, size_t n, double rate, const std::string& name, size_t maxLen = 0);
    static std::string labelFor(const std::string& base, int n); // "TAPE 3", up to 14 characters
};

} // namespace m86
