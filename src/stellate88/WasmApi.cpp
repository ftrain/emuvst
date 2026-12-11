// The engine as a C API for WebAssembly (wasm/build.sh): the browser runs the same Studio and Engine as the plugin,
// in an AudioWorklet (ui/worklet.js). Commands are Studio::call's, as JSON text: s88_call("setSong", "[\"{...}\"]")
// returns the result as JSON text. No JUCE, no threads: calls and audio run on the worklet's thread in turn.
#include "Studio.h"
#include <cstdlib>
#include <cstring>
#include <memory>
#include <string>
#include <vector>

#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
#define S88_API extern "C" EMSCRIPTEN_KEEPALIVE
#else
#define S88_API extern "C"
#endif

namespace {
std::unique_ptr<s88::Studio> studio;
std::vector<float> outL, outR, inL, inR; // (in: the microphone's, for the AUDIO track's recorder; section 44)
bool inOn = false;
std::vector<s88::MidiEvent> midi;
std::string result;
int maxBlock = 128;
} // namespace

// Make the engine at the audio's rate, for blocks of up to block frames
S88_API void s88_init(double sampleRate, int block) {
    maxBlock = block > 0 ? block : 128;
    if (!studio) studio = std::make_unique<s88::Studio>();
    studio->prepare(sampleRate, maxBlock);
    outL.assign(size_t(maxBlock), 0.f);
    outR.assign(size_t(maxBlock), 0.f);
    inL.assign(size_t(maxBlock), 0.f);
    inR.assign(size_t(maxBlock), 0.f);
    midi.reserve(256);
}

// The sample library: samples.json's text and samples.wav's bytes, both in the heap
S88_API int s88_load_library(const char* json, const uint8_t* bytes, int size) {
    if (!studio) studio = std::make_unique<s88::Studio>();
    return studio->loadLibrary(json != nullptr ? json : "[]", bytes, size_t(size > 0 ? size : 0)) ? 1 : 0;
}

// The wavetable ROM: tables.json's text and tables.wav's bytes
S88_API int s88_load_tables(const char* json, const uint8_t* bytes, int size) {
    if (!studio) studio = std::make_unique<s88::Studio>();
    return studio->loadTables(json != nullptr ? json : "{}", bytes, size_t(size > 0 ? size : 0)) ? 1 : 0;
}

// A card of samples (THE GM CARD, section 58): its name, its list's text and its data's bytes (size 0: taken out).
// Returns how many samples it added (0 out, or nothing read)
S88_API int s88_load_card(const char* name, const char* json, const uint8_t* bytes, int size) {
    if (!studio) studio = std::make_unique<s88::Studio>();
    const std::string nm = name != nullptr ? name : "";
    if (size <= 0 || bytes == nullptr) { studio->dropCard(nm); return 0; }
    return studio->loadCard(nm, json != nullptr ? json : "{}", bytes, size_t(size));
}

// A command: its name and its arguments as a JSON array. The result is JSON text (valid until the next call).
S88_API const char* s88_call(const char* cmd, const char* argsJson) {
    if (!studio) { result = "null"; return result.c_str(); }
    bool ok = false;
    s88::Json args = s88::Json::parse(argsJson != nullptr ? argsJson : "[]", &ok);
    if (!ok || !args.isArray()) args = s88::Json::array();
    bool handled = false;
    const s88::Json r = studio->call(cmd != nullptr ? cmd : "", args, handled);
    result = handled ? r.dump() : "null";
    return result.c_str();
}

// A MIDI message for the next block, at a frame offset in it
S88_API void s88_midi(int offset, int status, int d1, int d2) {
    if (midi.size() < 256) midi.push_back({ offset, uint8_t(status), uint8_t(d1), uint8_t(d2) });
}

// Render n frames (n <= block) into the output buffers
S88_API void s88_process(int n) {
    if (!studio || n <= 0) return;
    n = n > maxBlock ? maxBlock : n;
    studio->engine().setInput(inOn ? inL.data() : nullptr, inOn ? inR.data() : nullptr);
    studio->engine().process(outL.data(), outR.data(), nullptr, n, midi.data(), int(midi.size()));
    midi.clear();
}
// The input for the next block (the browser's microphone, section 44): the worklet writes n frames here and says on
S88_API float* s88_in_left() { return inL.data(); }
S88_API float* s88_in_right() { return inR.data(); }
S88_API void s88_input(int on) { inOn = on != 0; }
S88_API float* s88_out_left() { return outL.data(); }
S88_API float* s88_out_right() { return outR.data(); }

// The message thread's chores (recorded notes, ramps into the song, garbage), then the status as JSON text
S88_API const char* s88_status(int withTape) {
    if (!studio) { result = "null"; return result.c_str(); }
    studio->idle();
    result = studio->statusJson(withTape != 0);
    return result.c_str();
}
