// Golden renders: every preset (a short phrase) and every demo song (8 bars) through the whole engine, the output
// quantised to 16 bits and hashed, against tests/golden/*.txt. No change to the sound is ever silent: when one is
// meant, run with S88_UPDATE_GOLDEN=1 to write the new hashes and commit them with the change (README: "Golden
// renders"). The hashes are of this platform's floating point (they are made and checked on the same machine type).
#include "../src/stellate88/Studio.h"
#include <cstdio>
#include <cstdlib>
#include <dirent.h>
#include <fstream>
#include <map>
#include <sstream>
#include <string>
#include <vector>

using namespace s88;

namespace {
constexpr double SR = 48000;
constexpr int BLOCK = 256;
std::string readFile(const std::string& p) { std::ifstream f(p, std::ios::binary); std::stringstream s; s << f.rdbuf(); return s.str(); }

struct Hash { // FNV-1a, 64 bits, over the 16-bit samples
    uint64_t h = 1469598103934665603ull;
    void add(float x) {
        const auto q = uint16_t(int16_t(std::lround(std::clamp(x, -1.f, 1.f) * 32767)));
        h = (h ^ (q & 0xFF)) * 1099511628211ull;
        h = (h ^ (q >> 8)) * 1099511628211ull;
    }
    std::string hex() const { char b[20]; std::snprintf(b, sizeof b, "%016llx", (unsigned long long)h); return b; }
};

std::map<std::string, std::string> readGolden(const std::string& path) {
    std::map<std::string, std::string> m;
    std::ifstream f(path);
    std::string line;
    while (std::getline(f, line)) {
        const auto tab = line.rfind('\t');
        if (line.empty() || line[0] == '#' || tab == std::string::npos) continue;
        m[line.substr(0, tab)] = line.substr(tab + 1);
    }
    return m;
}
void writeGolden(const std::string& path, const std::map<std::string, std::string>& m, const char* about) {
    std::ofstream f(path);
    f << "# " << about << "\n# name<TAB>FNV-1a 64 of the 16-bit output (tests/s88golden.cpp; S88_UPDATE_GOLDEN=1 rewrites)\n";
    for (const auto& kv : m) f << kv.first << '\t' << kv.second << '\n';
}

struct Out { std::vector<float> L = std::vector<float>(BLOCK), R = std::vector<float>(BLOCK); Hash h; };
void run(Engine& e, Out& o, int blocks) {
    for (int b = 0; b < blocks; ++b) {
        e.process(o.L.data(), o.R.data(), nullptr, BLOCK);
        for (int i = 0; i < BLOCK; ++i) { o.h.add(o.L[size_t(i)]); o.h.add(o.R[size_t(i)]); }
    }
}
} // namespace

int main() {
    const std::string ui = S88_UI_DIR, dir = S88_GOLDEN_DIR;
    const bool update = std::getenv("S88_UPDATE_GOLDEN") != nullptr && *std::getenv("S88_UPDATE_GOLDEN") == '1';
    const std::string lib = readFile(ui + "/samples.json"), wav = readFile(ui + "/samples.wav");
    const std::string tj = readFile(ui + "/tables.json"), tw = readFile(ui + "/tables.wav");
    std::map<std::string, std::string> presets, songs;

    // ---------------------------------------------------------------- presets: a phrase each (a fresh engine, so nothing carries over)
    for (const char* file : { "patches.json", "kits.json" }) {
        bool ok = false;
        const Json list = Json::parse(readFile(ui + "/presets/" + file), &ok);
        for (const auto& item : list.items()) {
            Studio st;
            st.loadLibrary(lib, reinterpret_cast<const uint8_t*>(wav.data()), wav.size());
            st.loadTables(tj, reinterpret_cast<const uint8_t*>(tw.data()), tw.size());
            st.prepare(SR, BLOCK);
            const bool kit = item["kit"].isArray();
            Json song = Json::parse("{\"v\":2,\"name\":\"G\",\"bpm\":120,\"tracks\":[{\"name\":\"T\",\"level\":80}],\"master\":85}", &ok);
            Json& tr = song.find("tracks")->at(0);
            if (kit) { tr.set("mode", Json(3)); tr.set("kit", item["kit"]); }
            else { tr.set("mode", Json(0)); tr.set("patch", item["patch"]); tr.set("lyric", Json("la la la")); }
            st.setSong(song);
            Engine& e = st.engine();
            Out o;
            run(e, o, 1);
            // the phrase: C3 E3 G3 C4 a quarter second each (a kit: its eight pads, 0.15 s apart), then the tail
            const int step = kit ? int(0.15 * SR / BLOCK) : int(0.25 * SR / BLOCK);
            const int notes = kit ? 8 : 4;
            static const int PITCH[4] = { 48, 52, 55, 60 };
            for (int k = 0; k < notes; ++k) {
                const int n = kit ? k : PITCH[k];
                e.noteOn(0, n, 100);
                run(e, o, step);
                if (!kit) e.noteOff(0, n);
            }
            run(e, o, int(0.4 * SR / BLOCK));
            presets[std::string(kit ? "kit " : "patch ") + item["name"].str("?")] = o.h.hex();
        }
    }
    // ---------------------------------------------------------------- the demo songs: 8 bars from the top
    std::vector<std::string> files;
    DIR* d = opendir((ui + "/songs").c_str());
    for (dirent* en; d && (en = readdir(d));) { std::string n = en->d_name; if (n.size() > 5 && n.substr(n.size() - 5) == ".json" && n != "index.json") files.push_back(n); }
    if (d) closedir(d);
    for (const auto& f : files) {
        Studio st;
        st.loadLibrary(lib, reinterpret_cast<const uint8_t*>(wav.data()), wav.size());
        st.loadTables(tj, reinterpret_cast<const uint8_t*>(tw.data()), tw.size());
        st.prepare(SR, BLOCK);
        bool ok = false;
        const Json song = Json::parse(readFile(ui + "/songs/" + f), &ok);
        st.setSong(song);
        Engine& e = st.engine();
        Out o;
        run(e, o, 1);
        st.setTransport(1, 0, 0, -1);
        st.command({ Command::Play });
        run(e, o, int(8 * 4 * 60 / song["bpm"].num(120) * SR / BLOCK));
        songs[f] = o.h.hex();
    }

    if (update) {
        writeGolden(dir + "/presets.txt", presets, "every preset in ui/presets (patches.json, kits.json): a phrase each");
        writeGolden(dir + "/songs.txt", songs, "every song in ui/songs: 8 bars from the top, SONG mode");
        std::printf("golden renders written: %zu presets, %zu songs\n", presets.size(), songs.size());
        return 0;
    }
    int fails = 0;
    auto compare = [&](const char* what, const std::map<std::string, std::string>& now, const std::string& path) {
        const auto want = readGolden(path);
        int changed = 0, added = 0, gone = 0;
        for (const auto& kv : now) {
            const auto it = want.find(kv.first);
            if (it == want.end()) { ++added; std::printf("     new     %s\n", kv.first.c_str()); }
            else if (it->second != kv.second) { ++changed; std::printf("     changed %s\n", kv.first.c_str()); }
        }
        for (const auto& kv : want) if (!now.count(kv.first)) { ++gone; std::printf("     gone    %s\n", kv.first.c_str()); }
        const bool ok = changed == 0 && added == 0 && gone == 0;
        std::printf("%s %s: %zu rendered, %d changed, %d new, %d gone\n", ok ? "ok  " : "FAIL", what, now.size(), changed, added, gone);
        if (!ok) ++fails;
    };
    compare("golden presets", presets, dir + "/presets.txt");
    compare("golden songs", songs, dir + "/songs.txt");
    if (fails) std::printf("the sound changed: if that was meant, S88_UPDATE_GOLDEN=1 build/s88golden and commit tests/golden\n");
    std::printf("%s\n", fails ? "GOLDEN TEST FAILED" : "GOLDEN TEST PASSED");
    return fails ? 1 : 0;
}
