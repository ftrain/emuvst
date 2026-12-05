// Pitch: vibrato and glide only where they are asked for, at the size asked for. Paul: "The viola in taqsim is just
// endless pitch wobble. Everything sounds drunk." "The saxophone on Jazz Head also sounds completely bananas and full
// of glissandos." The factory vibratos were 70 to 240 cents each way at 1 to 2 Hz (the LFO's rate and the PITCH
// route's amount read as if they were Hz and cents); the band stacked a second vibrato on top; a POLY track with a
// glide slid every chord tone from its neighbour and, under LEGATO, every note while anything else was held.
//   1. every factory patch's vibrato (an LFO routed to PITCH): 4 to 8 Hz, at most 30 cents each way (the FX are
//      exempt: a siren is meant to wail); measured on the instruments Paul named and the leads: a held note's wobble
//   2. every factory patch: detached notes never glide, a chord's notes never glide into each other, legato notes
//      glide only when the patch has a glide time (and SLIDE mode only into a slide), and the glide takes the time set
//   3. every demo song: a track whose patch has no glide and whose notes have no slides never glides
#include "../src/stellate88/Studio.h"
#include "Pitch.h"
#include <cstdio>
#include <dirent.h>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>

using namespace s88;

namespace {
int failures = 0;
void check(bool ok, const std::string& what) {
    if (!ok || std::getenv("S88_VERBOSE")) std::printf("%s %s\n", ok ? "ok  " : "FAIL", what.c_str());
    if (!ok) ++failures;
}
std::string readFile(const std::string& p) { std::ifstream f(p, std::ios::binary); std::stringstream s; s << f.rdbuf(); return s.str(); }
constexpr double SR = 48000;
constexpr int BLOCK = 256;
const std::string UI = S88_UI_DIR;
std::string lib, wav, tj, tw;

std::unique_ptr<Studio> fresh() {
    auto st = std::make_unique<Studio>();
    st->loadLibrary(lib, reinterpret_cast<const uint8_t*>(wav.data()), wav.size());
    st->loadTables(tj, reinterpret_cast<const uint8_t*>(tw.data()), tw.size());
    st->prepare(SR, BLOCK);
    return st;
}
struct Ev { double t; int note; bool on; int flags; };
struct Out { std::vector<float> mono; uint32_t glides = 0; };
// a patch alone on a track of the mode, the events played, secs rendered
Out play(const Json& patch, int mode, const std::vector<Ev>& ev, double secs) {
    auto st = fresh();
    bool ok = false;
    Json song = Json::parse("{\"v\":2,\"name\":\"P\",\"bpm\":120,\"tracks\":[{\"name\":\"T\",\"level\":100,\"sends\":[0,0,0]}],"
                            "\"mix\":{\"arbiter\":0,\"glue\":0,\"tape\":0,\"limiter\":0,\"monoBass\":0,\"comp\":1}}", &ok);
    Json& tr = song.find("tracks")->at(0);
    tr.set("mode", Json(mode));
    tr.set("patch", patch);
    st->setSong(song);
    Engine& e = st->engine();
    std::vector<float> L(BLOCK), R(BLOCK);
    Out o;
    e.process(L.data(), R.data(), nullptr, BLOCK);
    size_t k = 0;
    for (int b = 0; b < int(secs * SR / BLOCK); ++b) {
        const double t = double(b) * BLOCK / SR;
        while (k < ev.size() && ev[k].t <= t) { if (ev[k].on) e.noteOn(0, ev[k].note, 100, ev[k].flags); else e.noteOff(0, ev[k].note); ++k; }
        e.process(L.data(), R.data(), nullptr, BLOCK);
        for (int i = 0; i < BLOCK; ++i) o.mono.push_back(0.5f * (L[size_t(i)] + R[size_t(i)]));
    }
    o.glides = e.glides(0);
    return o;
}
// ms after t0 until the pitch is within tol cents of the note (three frames in a row); -1 never
double arrival(const std::vector<pitch::Frame>& fr, double t0, int note, double tol) {
    const double ref = 440 * std::pow(2.0, (note - 69) / 12.0);
    int run = 0;
    for (const auto& f : fr) {
        if (f.t < t0) continue;
        run = f.hz > 0 && std::fabs(pitch::cents(f.hz, ref)) <= tol ? run + 1 : 0;
        if (run == 3) return std::max(0.0, (f.t - 0.02 - t0) * 1000);
    }
    return -1;
}
double lfoHz(const Json& l) { return 0.02 * std::pow(2.0, std::clamp(l["rate"].num(50), 0.0, 127.0) / 127 * 12); }
} // namespace

int main() {
    lib = readFile(UI + "/samples.json"); wav = readFile(UI + "/samples.wav"); tj = readFile(UI + "/tables.json"); tw = readFile(UI + "/tables.wav");
    bool ok = false;
    const Json list = Json::parse(readFile(UI + "/presets/patches.json"), &ok);
    check(ok && list.size() > 100, "the factory patches");

    // ---- 1. vibratos: their rate and depth from the patch; measured on the instruments Paul named and the leads
    int vibs = 0;
    for (const auto& item : list.items()) {
        const Json& p = item["patch"];
        const std::string name = item["name"].str("?"), cat = item["cat"].str("");
        if (cat == "FX") continue;
        for (const auto& r : p["mod"].items()) {
            const int src = int(r["src"].integer(0)), dst = int(r["dst"].integer(0));
            const double amt = r["amt"].num(0);
            if (dst != 1 || amt == 0 || (src != 2 && src != 3)) continue;
            const Json& l = p["lfo"][size_t(src - 2)];
            const double cents = std::fabs(amt) * 24, hz = lfoHz(l);
            ++vibs;
            if (l["sync"].integer(0) == 0 && l["shape"].integer(0) <= 1) check(hz >= 4 && hz <= 8, name + ": a vibrato at 4 to 8 Hz (" + std::to_string(hz) + " Hz)");
            check(cents <= 30, name + ": a vibrato of at most 30 cents each way (" + std::to_string(cents) + ")");
        }
    }
    check(vibs >= 20, "the factory vibratos were looked at (" + std::to_string(vibs) + ")");
    for (const char* nm : { "TENOR SAX", "ALTO SAX", "FM SAX", "SOLO VIOLIN", "CELLO", "OUD", "FLUTE", "SAW LEAD", "LEAD GUITAR", "TRUMPET", "OBOE", "SQUARE LEAD" }) {
        for (const auto& item : list.items()) {
            if (item["name"].str("") != nm) continue;
            const auto o = play(item["patch"], 0, { { 0, 60, true, 0 }, { 2.0, 60, false, 0 } }, 2.1);
            const auto fr = pitch::track(o.mono, SR);
            std::vector<double> c;
            double top = -200;
            for (const auto& f : fr) if (f.hz > 0) top = std::max(top, f.db);
            for (const auto& f : fr) if (f.t > 0.15 && f.t < 1.95 && f.hz > 0 && f.db > top - 35) { double x = pitch::cents(f.hz, 261.6256); x -= 1200 * std::round(x / 1200); c.push_back(x); } // (an octave slip of the tracker folded back)
            const double wob = c.size() > 10 ? (pitch::pct(c, 95) - pitch::pct(c, 5)) / 2 : 0, med = pitch::pct(c, 50);
            check(c.size() > 10 && wob <= 30, std::string(nm) + ": a held C4 wobbles at most 30 cents each way (" + std::to_string(wob) + ")");
            check(c.size() > 10 && std::fabs(med) <= 15, std::string(nm) + ": a held C4 is in tune within 15 cents (" + std::to_string(med) + ")");
        }
    }

    // ---- 2. glides: never on detached notes or within a chord; on legato notes only when asked, for the time asked
    int glided = 0, timed = 0;
    for (const auto& item : list.items()) {
        const Json& p = item["patch"];
        const std::string name = item["name"].str("?"), cat = item["cat"].str("");
        const double g = p["glide"].num(0);
        const int gm = int(p["glideMode"].integer(0));
        const int n = cat == "BASS" ? 36 : 60;
        // detached, a gap between: no glide (ALWAYS may glide from a note still ringing out: it says so)
        for (int mode : { 0, 1 }) {
            const auto d = play(p, mode, { { 0, n, true, 0 }, { 0.3, n, false, 0 }, { 0.8, n + 4, true, 0 }, { 1.0, n + 4, false, 0 } }, 1.0);
            if (!(gm == 0 && g > 0)) check(d.glides == 0, name + (mode ? " MONO" : " POLY") + ": detached notes don't glide (" + std::to_string(d.glides) + ")");
        }
        // a chord on a POLY track: its notes never slide into each other
        const auto ch = play(p, 0, { { 0, n, true, 0 }, { 0, n + 4, true, 0 }, { 0.005, n + 7, true, 0 }, { 0.5, n, false, 0 }, { 0.5, n + 4, false, 0 }, { 0.5, n + 7, false, 0 } }, 0.6);
        check(ch.glides == 0, name + ": a chord's notes don't glide into each other (" + std::to_string(ch.glides) + ")");
        // chords held under a line on a POLY track, LEGATO: the line doesn't glide (it isn't a line played legato), and
        // one chord into the next doesn't either
        if (gm == 1) {
            const auto pad = play(p, 0, { { 0, n - 12, true, 0 }, { 0, n - 5, true, 0 }, { 0.1, n, true, 0 }, { 0.3, n, false, 0 }, { 0.5, n + 4, true, 0 }, { 0.7, n + 4, false, 0 },
                                          { 0.9, n - 10, true, 0 }, { 0.9, n - 3, true, 0 }, { 0.95, n - 12, false, 0 }, { 0.95, n - 5, false, 0 }, { 1.2, n - 10, false, 0 }, { 1.2, n - 3, false, 0 } }, 1.3);
            check(pad.glides == 0, name + ": LEGATO on POLY: a held chord doesn't make the line glide, nor the next chord (" + std::to_string(pad.glides) + ")");
            // a line alone on a POLY track, legato: it glides, as on MONO
            const auto ln = play(p, 0, { { 0, n, true, 0 }, { 0.5, n + 4, true, 0 }, { 0.55, n, false, 0 }, { 1.0, n + 4, false, 0 } }, 1.1);
            check(ln.glides == 1, name + ": LEGATO on POLY: a line played legato glides (" + std::to_string(ln.glides) + ")");
        }
        // legato on a MONO track: a glide when the patch has a glide time (SLIDE: only into a slide)
        const auto lg = play(p, 1, { { 0, n, true, 0 }, { 0.5, n + 4, true, 0 }, { 0.55, n, false, 0 }, { 1.2, n + 4, false, 0 } }, 1.3);
        const bool want = g > 0 && gm != 2;
        check(want ? lg.glides == 1 : lg.glides == 0, name + ": a legato note glides only when the patch asks (" + std::to_string(lg.glides) + ")");
        if (gm == 2) {
            const auto sl = play(p, 1, { { 0, n, true, 0 }, { 0.5, n + 4, true, Engine::NOTE_SLIDE }, { 0.55, n, false, 0 }, { 1.2, n + 4, false, 0 } }, 1.3);
            check(sl.glides == 1, name + ": SLIDE glides into a slide");
        }
        glided += lg.glides > 0;
        // the time: an exponential approach whose 5% point (20 cents of a major third) is the glide time
        if (want && cat != "VOX" && cat != "FX") {
            const double ms = arrival(pitch::track(lg.mono, SR), 0.5, n + 4, 20);
            if (ms >= 0) {
                ++timed;
                check(std::fabs(ms - g) <= std::max(30.0, 0.4 * g), name + ": the glide takes its time (" + std::to_string(int(ms)) + " ms for " + std::to_string(int(g)) + ")");
            }
        }
    }
    check(glided >= 10 && timed >= 8, "glides were heard and timed (" + std::to_string(glided) + ", " + std::to_string(timed) + ")");

    // ---- 3. the demo songs: a track that asks for no glide never glides
    std::vector<std::string> files;
    DIR* dir = opendir((UI + "/songs").c_str());
    for (dirent* en; dir && (en = readdir(dir));) { std::string f = en->d_name; if (f.size() > 5 && f.substr(f.size() - 5) == ".json" && f != "index.json" && f != "init.json") files.push_back(f); }
    if (dir) closedir(dir);
    std::sort(files.begin(), files.end());
    for (const auto& f : files) {
        Json song = Json::parse(readFile(UI + "/songs/" + f), &ok);
        if (!ok) { check(false, f + ": reads"); continue; }
        auto st = fresh();
        st->setSong(song);
        Engine& e = st->engine();
        std::vector<float> L(BLOCK), R(BLOCK);
        e.process(L.data(), R.data(), nullptr, BLOCK);
        st->setTransport(1, 0, 0, -1);
        st->command({ Command::Play });
        for (int b = 0; b < int(40 * SR / BLOCK); ++b) e.process(L.data(), R.data(), nullptr, BLOCK);
        for (size_t t = 0; t < song["tracks"].size(); ++t) {
            const Json& tr = song["tracks"][t];
            if (tr["mode"].integer(0) == 3) continue;
            bool slides = false;
            for (const auto& pt : tr["patterns"].items()) {
                for (const auto& nt : pt["notes"].items()) slides = slides || nt["g"].num(0) != 0;
                for (const auto& mg : pt["mangles"].items()) slides = slides || mg["type"].str("") == "ACID"; // (it writes slides)
            }
            const bool asks = tr["patch"]["glide"].num(0) > 0 || slides;
            if (!asks) check(e.glides(int(t)) == 0, f + " " + tr["name"].str("?") + ": no glide asked for, none heard (" + std::to_string(e.glides(int(t))) + ")");
        }
    }
    std::printf("%s: %d failure(s)\n", failures ? "FAIL" : "ok", failures);
    return failures ? 1 : 0;
}
