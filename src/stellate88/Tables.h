// ISD-88 wavetables: sets of 1 to 64 single-cycle frames (256 points as stored), kept band-limited
// as mip levels so a TABLE operator does not alias at any pitch. A set is a lattice of dims [nx, ny, nz]
// (nx * ny * nz = frames; a plain set is [frames, 1, 1]): frame (x, y, z) is frames[x + nx * (y + ny * z)], and a
// TABLE operator reads it at a point inside the lattice by trilinear interpolation of the eight frames around it.
#pragma once
#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <memory>
#include <string>
#include <vector>

namespace s88 {

class Json;

struct WaveSet {
    static constexpr int maxFrames = 64, points = 256, levels = 8;
    // level l keeps harmonics 1..(128 >> l) and has size(l) points (8x oversampled, at least 64)
    static int size(int l) { return std::max(64, 1024 >> l); }
    static int offset(int l) { int o = 0; for (int k = 0; k < l; ++k) o += size(k); return o; }
    static constexpr int perFrame = 1024 + 512 + 256 + 128 + 64 * 4;

    std::string name, cat;
    int frames = 0;
    int dims[3] = { 0, 1, 1 }; // nx, ny, nz
    std::shared_ptr<const std::vector<float>> mips; // frames * perFrame
    std::shared_ptr<const std::vector<float>> raw;  // frames * 256, as drawn or stored (for the screen and tests)

    // the mip level to use for a phase increment (cycles per sample)
    static int levelFor(double inc) {
        const double h = 0.6 / (inc > 1e-9 ? inc : 1e-9); // harmonics that stay under ~1.2x Nyquist
        int l = 0;
        while (l < levels - 1 && (128 >> l) > h) ++l;
        return l;
    }
    const float* level(int frame, int l) const { return mips->data() + size_t(frame) * perFrame + offset(l); }
    // one frame at a level, linear interpolation; phase in [0, 1)
    float at(int frame, int l, double phase) const {
        const int n = size(l);
        const float* t = level(frame, l);
        const double x = phase * n;
        int i = int(x);
        const float f = float(x - i);
        i &= n - 1;
        return t[i] + (t[(i + 1) & (n - 1)] - t[i]) * f;
    }
    int frameAt(int x, int y, int z) const { return x + dims[0] * (y + dims[1] * z); }
    // a frame's lattice point (x, y, z), each in 0..dims-1
    void latticeOf(int frame, float* p) const {
        frame = std::clamp(frame, 0, std::max(0, frames - 1));
        p[0] = float(frame % dims[0]);
        p[1] = float((frame / dims[0]) % dims[1]);
        p[2] = float(frame / (dims[0] * dims[1]));
    }
};

// The eight frames around a point of a set's lattice (p in lattice units, clamped) and their weights; weights that are
// zero are left out (a plain set needs two frames, a square one four). Returns how many.
struct Corners { int frame[8]; float w[8]; int n = 0; };
void cornersOf(const WaveSet& s, const float* p, Corners& out);

// Builds a set from raw frames (each 256 points, any scale: normalised here).
WaveSet makeWaveSet(const std::string& name, const std::string& cat, const std::vector<std::vector<float>>& frames, const int* dims = nullptr);
// dims from JSON ([nx, ny, nz]) for a set of `frames`: used when their product is frames, else [frames, 1, 1]
void dimsFor(const Json& j, int frames, int* dims);

// The ROM: ui/tables.json + ui/tables.wav, or the built-in SAW, SQUARE and DRAWN sets if they are missing.
struct TableRom {
    std::vector<WaveSet> sets;
    const WaveSet* find(const std::string& name) const;
};
std::shared_ptr<const TableRom> loadTableRom(const std::string& json, const uint8_t* wav, size_t size);
std::shared_ptr<const TableRom> builtinTableRom();

// A drawn set from the song: frames are base64 strings of 256 signed bytes (or arrays of numbers), dims as above.
WaveSet waveSetFromJson(const Json& j);

// The old 24 raw tables (8 saw, 8 square, 8 drawn), for the LFO's DRAWN shape.
const float* table(int i);

// Reads the data chunk of a 16-bit (or 8-bit) mono PCM WAV. Returns false if it is not one.
bool wavData(const uint8_t* bytes, size_t size, const uint8_t*& data, size_t& len, int& bits, int& channels, int& rate);

} // namespace s88
