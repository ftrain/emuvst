#include "Stellate88.h"
#include "Host.h"
#include <filesystem>

#ifndef S88_UI_DIR
#define S88_UI_DIR "ui"
#endif
#ifndef S88_HOSTJS_DIR
#define S88_HOSTJS_DIR "src/machine/js"
#endif

namespace s88m {

std::string host::resourcePath(const std::string& rel) {
    const std::string res = resourcesDir();
    if (!res.empty() && std::filesystem::exists(res + "/" + rel)) return res + "/" + rel;
    // a build run from the tree: ui/ and src/machine/js/
    if (rel == "ui" || rel.rfind("ui/", 0) == 0) return std::string(S88_UI_DIR) + rel.substr(2);
    if (rel == "js" || rel.rfind("js/", 0) == 0) return std::string(S88_HOSTJS_DIR) + rel.substr(2);
    return rel;
}

Stellate88::Stellate88(const Paths& p, bool headless) : paths(p), fdc(studio), snd(studio, io.midi), seq(studio, fdc) {
    fdc.headless = headless;
    cpuA = std::make_unique<CpuA>(vdp, seq, io, p.ui, p.js, p.store);
    // the wiring: vblank and the status page are CPU A's interrupts; input reaches it through the IO-88
    vdp.onVblank = [this](Time t) { cpuA->vblank(t); };
    seq.onStatus = [this](const std::string& s) { cpuA->status(s); };
    io.toCpu = [this](const InputEvent& e) { cpuA->input(e); };
    // on the scheduler: the inputs first, then the processors, the video, the sound
    sched.add(&io);
    sched.add(&seq);
    sched.add(cpuA.get());
    sched.add(&vdp);
    sched.add(&snd);
    sched.add(&fdc);
}

bool Stellate88::powerOn() {
    // the sound chips' ROMs: the sample library and the wavetables (as the plugin's loadLibrary)
    std::vector<uint8_t> wav, tables, json, tjson, river;
    Fdc88::readFile(paths.ui + "/samples.wav", wav);
    Fdc88::readFile(paths.ui + "/samples.json", json);
    studio.loadLibrary(json.empty() ? "[]" : std::string(json.begin(), json.end()), wav.data(), wav.size());
    Fdc88::readFile(paths.ui + "/tables.wav", tables);
    Fdc88::readFile(paths.ui + "/tables.json", tjson);
    studio.loadTables(tjson.empty() ? "{}" : std::string(tjson.begin(), tjson.end()), tables.data(), tables.size());
    studio.prepare(Snd88::kRate, Snd88::kBlock);
    seq.sampleRate = Snd88::kRate;
    // the song it starts with: RIVER, as the plugin and the browser do
    if (Fdc88::readFile(paths.ui + "/songs/river.json", river)) studio.setSong(std::string(river.begin(), river.end()));
    return cpuA->boot();
}

bool Stellate88::openFloppy(const std::string& path) {
    std::vector<uint8_t> b;
    if (!Fdc88::readFile(path, b)) return false;
    cpuA->openFloppy(std::filesystem::path(path).filename().string(), b);
    return true;
}

} // namespace s88m
