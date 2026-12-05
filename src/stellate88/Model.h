// STELLATE 88 song model and constant tables, as in the prototype's engine.js.
// Plain C++17, no JUCE: the same code runs headless, in the plugin and (later) in WebAssembly.
#pragma once
#include "Json.h"
#include "Tables.h"
#include <array>
#include <cmath>
#include <cstdint>
#include <string>
#include <vector>

namespace s88 {
constexpr double PI = 3.14159265358979323846;

constexpr int numTracks = 8, numVoices = 8, numOps = 4, opPool = 128;
constexpr int numFx = 3;

// the ISD-88's operator types (spec section 1), by their names in the song
enum OpType { OP_OFF, OP_OSC, OP_FM, OP_TABLE, OP_PD, OP_PLUCK, OP_SAMPLE, OP_VOICE, OP_DRUM, OP_TYPE_COUNT };
enum Wave { W_SINE, W_TRIANGLE, W_SAW, W_PULSE, W_TRISAW, W_PULSESAW, W_NOISE, W_METAL, W_COUNT };
enum PdShape { PD_SAW, PD_SQUARE, PD_PULSE, PD_DOUBLESINE, PD_SAWPULSE, PD_RESO1, PD_RESO2, PD_RESO3, PD_COUNT };
enum PluckExcite { PL_NOISE, PL_SOFT, PL_PICK, PL_BOWED, PL_COUNT };
enum DrumModel { DR_KICK808, DR_KICK909, DR_SNARE808, DR_SNARE909, DR_TOM, DR_CONGA, DR_RIM, DR_CLAP, DR_CLOSEDHAT, DR_OPENHAT, DR_CYMBAL, DR_COWBELL, DR_COUNT };
enum VoiceType { VT_BASS, VT_TENOR, VT_ALTO, VT_SOPRANO, VT_ROBOT, VT_WHISPER, VT_COUNT };
enum Harmony { HM_UNISON, HM_OCTAVES, HM_FIFTHS, HM_TRIAD, HM_SPREAD, HM_COUNT };
enum GlideMode { GM_ALWAYS, GM_LEGATO, GM_SLIDE };
// MODE_LEGATO is version 1's; it loads as MONO with patch.glideMode LEGATO
enum TrackMode { MODE_POLY, MODE_MONO, MODE_LEGATO, MODE_DRUMS };
enum FxType { FX_OFF, FX_HALL, FX_PLATE, FX_ROOM, FX_GATED, FX_ECHO, FX_PINGPONG, FX_ENSEMBLE, FX_FLANGER, FX_PHASER, FX_CRUSHER, FX_DRIVE, FX_COUNT };

extern const float RATIOS[20];
// ring[i]: operator i multiplies its modulators' sum (ring modulation) instead of following it in phase
struct Algo { const char* name; int mods[4][3]; int numMods[4]; bool out[4]; bool ring[4]; };
constexpr int numAlgos = 12, ALGO_LAYER = 11;
extern const Algo ALGOS[numAlgos];
extern const double SYNC_BEATS[13];
extern const double DIV_STEPS[5];   // per track division, in sixteenths
extern const double ECHO_BEATS[6];
extern const char* const FX_NAMES[FX_COUNT];
extern const char* const OP_TYPE_NAMES[OP_TYPE_COUNT];

struct Env { float a = 2, d = 400, s = 80, r = 300; };

struct Op {
    int type = OP_OFF, wave = 0;
    float pos = 0;
    int ratio = 3;
    float fine = 0;
    int fixed = 0;
    float hz = 440, level = 100, fb = 0;
    int unison = 1;
    float detune = 12, pan = 0, pw = 50, bend = 0;
    int sample = 0, rrMode = 1, slice = -1;
    std::string sampleName; // the library group the song names (version 2); resolved to `sample` by resolveSamples()
    float start = 0;
    int rev = 0, keytrack = 1;
    float vel = 50, vowel = 0, cons = 100, breath = 0;
    Env env;
    // TABLE
    std::string table = "SAW";
    const WaveSet* tab = nullptr; // resolved by resolveTables() against the ROM and the song's sets
    struct Stage { float to = 0, time = 400; int sync = 0; };
    struct Morph { int on = 0; float from = 0; int n = 0; std::array<Stage, 8> st {}; int loop = 0; } morph;
    // PLUCK: damp is the decay (0 rings long .. 100 dead); DRUM: snap is the attack/noise amount
    float damp = 40, snap = 50;
    // VOICE
    int choir = 1, harmony = 0, voiceType = VT_TENOR;
};
// what a new operator of a type starts with, over Op's defaults (pos, wave and so on)
void applyTypeDefaults(Op& o, int type);

struct Lfo { int shape = 0; float rate = 50; int sync = 0; float delay = 0; int retrig = 1, uni = 0; };
struct Route { int src = 0, dst = 0; float amt = 0; };
struct Speech { float rate = 100, size = 100, vib = 30, glide = 35; };

struct Patch {
    std::string name = "INIT";
    int algo = ALGO_LAYER, filter = 1;
    float cut = 110, res = 10, drive = 0;
    int grit = 0;
    float keytrack = 30, fenv = 0;
    Env menv { 5, 300, 0, 300 };
    float glide = 0;    // ms
    int glideMode = GM_ALWAYS;
    float accent = 50;  // what an accented note does, 0..100
    int panMode = 0;
    float width = 30;
    int bits = 16, rate = 0; // the DAC: 8..16 bits, rate 0 FULL | 1 32K | 2 22K | 3 11K
    float crush = 0, age = 0, level = 90;
    int note = 60, choke = 0;
    Speech speech;
    std::array<Op, numOps> ops;
    std::array<Lfo, 2> lfo;
    std::array<Route, 6> mod;
    int cost = 0; // oscillators this patch uses from the chip's pool
};

struct NoteEv { int s = 0, n = 60, l = 1, v = 100, p = 100, c = 0, r = 1; float o = 0; int g = 0, a = 0; }; // g slide, a accent
struct Lane { int dst = 0; std::vector<int> vals; };
struct Pattern { std::string name; int len = 16; std::vector<NoteEv> notes; Lane lane; };

// speech (Phonemes.cpp): a segment is one Klatt target. kind: V vowel, G the glide of a diphthong, S semivowel,
// N nasal, F fricative, C stop closure, B burst, A aspiration, P pause
struct Seg {
    char k[4] = {};
    char kind = 'P';
    float dur = 90;                       // ms
    float f1 = 500, f2 = 1500, f3 = 2500; // cascade formants, Hz (F4, F5 follow the tract)
    float b1 = 70, b2 = 100, b3 = 150;    // their bandwidths
    float av = 0, ah = 0, af = 0, ab = 0; // voicing, aspiration (through the tract), frication (parallel), bypass
    float fp1 = 0, bp1 = 0, ap1 = 0;      // the fricative's parallel resonances: Hz, bandwidth, amplitude
    float fp2 = 0, bp2 = 0, ap2 = 0;
    float nasal = 0;                      // 0..1: the nasal pole and zero apart (a murmur)
};
std::vector<std::string> wordPhonemes(const std::string& word);
std::vector<Seg> wordSegments(const std::string& word);
std::vector<std::string> lyricWords(const std::string& s);
bool phoneme(const std::string& k, Seg& out);
extern const char* const VOWEL_ARC[5];

struct Word { std::string word; std::vector<Seg> segs; };

struct Track {
    std::string name;
    int mode = MODE_POLY;
    Patch patch;
    std::vector<Patch> kit; // 8 pads in DRUMS mode
    std::string lyric;
    std::vector<Word> words;  // the lyric, prepared for the audio thread
    std::vector<Seg> allSegs; // the whole lyric, for SAY
    int word = 0;
    float level = 80, pan = 0;
    float sends[3] = { 0, 0, 0 };
    int mute = 0, solo = 0;
    std::vector<Pattern> patterns;
    int cur = 0, div = 1;
    float groove = 0, human = 0;
    int midiCh = 1;
};

struct Clip { int t = 0, bar = 0, p = 0, len = 1; };
struct FxSlot { int type = FX_OFF; float p[4] = { 50, 50, 50, 50 }; float ret = 0; int sync = 0, div = 0; };

struct Song {
    std::string name;
    double bpm = 120;
    double swing = 50;
    int swingDiv = 16, key = 0;
    std::string scale = "MAJOR";
    std::array<Track, numTracks> tracks;
    std::vector<Clip> clips;
    int loop[2] = { 0, 16 };
    std::array<FxSlot, numFx> fx;
    float master = 85;
    std::vector<WaveSet> tables; // song.tables: drawn wavetable sets
};

// Reads a song in engine.js's JSON shape, filling in engine.js's defaults.
Song songFromJson(const Json& j);
Patch patchFromJson(const Json& j, int version = 2); // version 1 patches are migrated (algo, bits, tables, choir)
// Points every TABLE operator at its set: the song's own by name, then the ROM, then the ROM's first.
void resolveTables(Song& s, const TableRom* rom);
// the song's scale as semitones from the key (MAJOR when unknown), for the choir's TRIAD
const std::vector<int>& scaleSteps(const std::string& name);
int fxTypeIndex(const std::string& name);

// Host parameters that map into the song: per track, then the master and returns.
enum TrackParam { TP_LEVEL, TP_PAN, TP_CUTOFF, TP_RES, TP_AGE, TP_SENDA, TP_SENDB, TP_SENDC, TP_COUNT };
constexpr int numParams = numTracks * TP_COUNT + 1 + numFx;
struct ParamInfo { const char* id; const char* name; float min, max, def; };
ParamInfo paramInfo(int i, char* idBuf, char* nameBuf); // buffers of 32 chars
float paramFromSong(const Song& s, int i);
void paramToSong(Song& s, int i, float v);
void paramToJson(Json& song, int i, float v); // the same, in the song's JSON
float paramFromJson(const Json& song, int i);

// small helpers
inline float clampf(float v, float a, float b) { return v < a ? a : v > b ? b : v; }
inline double noteHz(double n) { return 440.0 * std::pow(2.0, (n - 69) / 12); }

} // namespace s88
