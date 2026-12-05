// The sung voice (VOICE, the formant choir), measured as a singer would be: as loud as a saw at the same level (one
// singer and four), a legato phrase without holes or clicks at the joins, the vowel landing on the beat, and a
// detached phrase on a POLY track. Writes s88_voice_*.wav; with S88_WHISPER set to a command, they are transcribed.
#include "../src/stellate88/Studio.h"
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>

using namespace s88;

namespace {
int failures = 0;
void check(bool ok, const std::string& what) {
    std::printf("%s %s\n", ok ? "ok  " : "FAIL", what.c_str());
    if (!ok) ++failures;
}
constexpr double SR = 48000;
constexpr int BLOCK = 256;

void writeWav(const std::string& path, const std::vector<float>& mono) {
    std::ofstream f(path, std::ios::binary);
    auto u32 = [&](uint32_t v) { f.write(reinterpret_cast<const char*>(&v), 4); };
    auto u16 = [&](uint16_t v) { f.write(reinterpret_cast<const char*>(&v), 2); };
    const uint32_t bytes = uint32_t(mono.size() * 2);
    f.write("RIFF", 4); u32(36 + bytes); f.write("WAVEfmt ", 8); u32(16); u16(1); u16(1); u32(uint32_t(SR)); u32(uint32_t(SR) * 2); u16(2); u16(16);
    f.write("data", 4); u32(bytes);
    for (float x : mono) u16(uint16_t(int16_t(std::lround(std::clamp(x, -1.f, 1.f) * 32767))));
}
double rms(const std::vector<float>& x, size_t a, size_t b) {
    b = std::min(b, x.size());
    double s = 0;
    for (size_t i = a; i < b; ++i) s += double(x[i]) * x[i];
    return b > a ? std::sqrt(s / double(b - a)) : 0;
}
double db(double x) { return 20 * std::log10(std::max(1e-12, x)); }

struct Rig {
    Studio studio;
    std::vector<float> L = std::vector<float>(BLOCK), R = std::vector<float>(BLOCK);
    Rig() { studio.prepare(SR, BLOCK); }
    Engine& e() { return studio.engine(); }
    // a one-track song: the patch, the mode, the lyric, a pattern's notes (JSON), the tempo
    void song(const std::string& patch, int mode, const std::string& lyric, const std::string& notes = "[]", int len = 16, double bpm = 120) {
        const std::string s = "{\"v\":2,\"name\":\"V\",\"bpm\":" + std::to_string(bpm) + ",\"key\":0,\"scale\":\"MAJOR\",\"master\":80,\"tracks\":[{\"name\":\"V\",\"mode\":" +
                              std::to_string(mode) + ",\"level\":100,\"pan\":0,\"lyric\":\"" + lyric + "\",\"patch\":" + patch +
                              ",\"patterns\":[{\"name\":\"A\",\"len\":" + std::to_string(len) + ",\"notes\":" + notes + "}]}],\"fx\":[{\"type\":\"OFF\"},{\"type\":\"OFF\"},{\"type\":\"OFF\"}]}";
        if (!studio.setSong(s)) std::printf("bad song: %s\n", s.c_str());
        studio.command({ Command::Stop });
        studio.command({ Command::AllOff });
        block();
    }
    void block() { e().process(L.data(), R.data(), nullptr, BLOCK); studio.idle(); }
    std::vector<char> kinds; // per block run: the kind of the sound the first singer is on (V vowel, S semivowel, N nasal ...)
    std::vector<float> run(double secs) {
        std::vector<float> out;
        for (int b = 0; b < int(secs * SR / BLOCK); ++b) {
            block();
            for (int i = 0; i < BLOCK; ++i) out.push_back((L[size_t(i)] + R[size_t(i)]) * 0.5f);
            const Status st = e().status();
            Seg g;
            kinds.push_back(st.speechK[0] && phoneme(std::string(st.speechK, strnlen(st.speechK, sizeof st.speechK)), g) ? g.kind : 'P');
        }
        return out;
    }
    std::vector<float> hold(int note, double secs) { // a note held, by hand
        e().noteOn(0, note, 100);
        auto x = run(secs);
        e().noteOff(0, note);
        auto y = run(0.6);
        x.insert(x.end(), y.begin(), y.end());
        return x;
    }
};
std::string patchOf(const std::string& op, const std::string& more = "") {
    return "{\"name\":\"P\",\"algo\":11,\"filter\":0,\"level\":90,\"glide\":40,\"speech\":{\"rate\":100,\"size\":100,\"vib\":20,\"glide\":35}" + more + ",\"ops\":[" + op + "]}";
}
const char* ENV = "\"env\":{\"a\":5,\"d\":400,\"s\":100,\"r\":120}";
std::string voiceOp(int choir) { return "{\"type\":\"VOICE\",\"level\":100,\"choir\":" + std::to_string(choir) + ",\"harmony\":0,\"voiceType\":1," + ENV + "}"; }
} // namespace

int main() {
    Rig rig;
    std::vector<std::string> wavs;

    // ---------------------------------------------------------------- loudness: a voice is as loud as a saw
    {
        rig.song(patchOf(std::string("{\"type\":\"OSC\",\"wave\":2,\"level\":100,") + ENV + "}"), 0, "");
        const auto saw = rig.hold(57, 1.5);
        const double rs = rms(saw, size_t(0.3 * SR), size_t(1.4 * SR));
        if (std::getenv("S88_VOWELS")) for (const char* vw : { "ah", "ee", "oo", "eh", "oh", "mm", "la" }) {
            rig.song(patchOf(voiceOp(1)), 0, vw);
            const auto v = rig.hold(57, 1.5);
            std::printf("     %s: %+.1f dB\n", vw, db(rms(v, size_t(0.3 * SR), size_t(1.4 * SR)) / rs));
        }
        for (int n : { 1, 4 }) {
            rig.song(patchOf(voiceOp(n)), 0, "ah");
            const auto v = rig.hold(57, 1.5);
            const double rv = rms(v, size_t(0.3 * SR), size_t(1.4 * SR));
            double pk = 0;
            for (float x : v) pk = std::max(pk, double(std::fabs(x)));
            char b[200];
            std::snprintf(b, sizeof b, "loudness: VOICE (%d singer%s) at level 100 is %+.1f dB against an OSC saw at level 100 (within 2 dB; peak %.2f)", n, n > 1 ? "s" : "", db(rv / rs), pk);
            check(std::fabs(db(rv / rs)) < 2 && pk < 1, b);
        }
    }

    // ---------------------------------------------------------------- a phrase, legato on MONO and detached on POLY
    const std::string lyric = "listen to the rhythm of the river in the night";
    const int nw = 10;
    const int melody[nw] = { 60, 62, 64, 65, 67, 65, 64, 62, 64, 60 };
    for (int pass = 0; pass < 4; ++pass) {
        const bool legato = pass % 2 == 0;
        const int singers = pass < 2 ? 1 : 4;
        // two steps a word at 100 bpm (300 ms); legato: the notes join; detached: one step on, one off
        std::string notes = "[";
        for (int w = 0; w < nw; ++w) {
            char b[96];
            std::snprintf(b, sizeof b, "%s{\"s\":%d,\"n\":%d,\"l\":%d,\"v\":100}", w ? "," : "", 2 + w * 2, melody[w], legato ? 2 : 1);
            notes += b;
        }
        notes += "]";
        rig.song(patchOf(voiceOp(singers)), legato ? 1 : 0, lyric, notes, 32, 100);
        rig.studio.command({ Command::Play });
        rig.kinds.clear();
        const double s16 = 60.0 / 100 / 4;
        auto x = rig.run(s16 * 25);
        rig.studio.command({ Command::Stop });
        auto tail = rig.run(0.5);
        x.insert(x.end(), tail.begin(), tail.end());
        const std::string name = std::string("s88_voice_") + (legato ? "legato" : "detached") + "_" + std::to_string(singers) + ".wav";
        writeWav(name, x);
        wavs.push_back(name);
        // 10 ms frames over the phrase, from the first beat to the last note's end
        const size_t a = size_t(2 * s16 * SR), b = size_t((2 + nw * 2) * s16 * SR);
        std::vector<double> fr;
        for (size_t i = a; i + 480 <= b; i += 480) fr.push_back(rms(x, i, i + 480));
        double mean = 0;
        for (double v : fr) mean += v * v;
        mean = std::sqrt(mean / double(fr.size()));
        // a dip counts where the singer is on a voiced sound (a vowel, a glide, a semivowel); a consonant that closes or
        // narrows the tract (a stop, a fricative, a nasal) may be quiet
        int run = 0, longest = 0, dips = 0, consonant = 0;
        auto kindAt = [&](size_t i) { const size_t blk = (a + i * 480 + 240) / BLOCK; return blk < rig.kinds.size() ? rig.kinds[blk] : 'P'; };
        for (size_t i = 0; i < fr.size(); ++i) {
            const char k = kindAt(i);
            bool voiced = true; // (and not within 20 ms of a consonant: the tract on its way there, the other singers a little behind)
            for (size_t j = i >= 2 ? i - 2 : 0; j <= i + 2 && j < fr.size(); ++j) { const char q = kindAt(j); voiced = voiced && (q == 'V' || q == 'G' || q == 'S'); }
            if (db(fr[i] / mean) < -12) { if (!voiced) { ++consonant; run = 0; continue; } ++dips; ++run; longest = std::max(longest, run); } else run = 0;
            if (std::getenv("S88_DIPS") && db(fr[i] / mean) < -12) std::printf("     dip %zu ms (word %d) on %c\n", i * 10, int(i * 10 / 300), k);
        }
        // clicks: the largest second difference near each join, against the phrase's own 99th percentile
        std::vector<double> d2;
        for (size_t i = a + 2; i < b; ++i) d2.push_back(std::fabs(double(x[i]) - 2 * x[i - 1] + x[i - 2]));
        std::vector<double> sorted = d2;
        std::nth_element(sorted.begin(), sorted.begin() + long(sorted.size() * 99 / 100), sorted.end());
        const double p99 = sorted[sorted.size() * 99 / 100];
        double worst = 0;
        for (int w = 1; w < nw; ++w) {
            const size_t j = size_t((2 + w * 2) * s16 * SR) - a;
            for (size_t i = j > 300 ? j - 300 : 0; i < j + 300 && i < d2.size(); ++i) worst = std::max(worst, d2[i] / p99);
        }
        std::printf("     %s, %d singer(s): %d of %zu frames on voiced sounds under -12 dB of the phrase (longest %d ms), %d on consonants; worst join %.2fx the 99th percentile of the 2nd difference\n",
                    legato ? "legato MONO" : "detached POLY", singers, dips, fr.size(), longest * 10, consonant, worst);
        // (after rev B, the voice card's slop leaves the 4-singer choir a 20 ms dip at most at a join: a hole is longer than that)
        if (legato) check(longest <= 2, "legato phrase (" + std::to_string(singers) + "): no hole under -12 dB of the phrase's mean longer than 20 ms but on a consonant");
        check(worst < 3, std::string(legato ? "legato" : "detached") + " phrase (" + std::to_string(singers) + "): no click at the word joins");
        double pk = 0;
        bool finite = true;
        for (float v : x) { pk = std::max(pk, double(std::fabs(v))); finite = finite && std::isfinite(v); }
        check(finite && pk < 1 && pk > 0.05, "the phrase sounds, finite, under full scale");
    }

    // ---------------------------------------------------------------- the vowel lands on the beat
    {
        // "sing" sung on a beat: the S before it, the vowel's onset within 25 ms of the beat
        rig.song(patchOf(voiceOp(1)), 1, "sing", "[{\"s\":4,\"n\":60,\"l\":4,\"v\":100}]", 16, 120);
        rig.studio.command({ Command::Play });
        auto x = rig.run(1.2);
        rig.studio.command({ Command::Stop });
        const double beat = 4 * 0.125;
        // voicing: energy below 1 kHz (a one-pole low-pass), 5 ms frames
        std::vector<float> lp(x.size());
        float z = 0;
        for (size_t i = 0; i < x.size(); ++i) { z += (x[i] - z) * 0.12f; lp[i] = z; }
        double peak = 0;
        for (size_t i = 0; i + 240 < lp.size(); i += 240) peak = std::max(peak, rms(lp, i, i + 240));
        double onset = -1;
        for (size_t i = 0; i + 240 < lp.size(); i += 240) if (rms(lp, i, i + 240) > peak * 0.3) { onset = double(i) / SR; break; }
        double sStart = -1; // the S: high-passed energy before the vowel
        for (size_t i = 1; i + 240 < x.size(); i += 240) { double e = 0; for (size_t k = i; k < i + 240; ++k) e += std::fabs(x[k] - x[k - 1]); if (e / 240 > 0.004) { sStart = double(i) / SR; break; } }
        std::printf("     \"sing\" on the beat at %.3f s: the S from %.3f s, the vowel from %.3f s\n", beat, sStart, onset);
        check(onset > 0 && std::fabs(onset - beat) < 0.03 && sStart >= 0 && sStart < beat - 0.02, "a leading consonant comes before the beat, the vowel on it");
    }

    // ---------------------------------------------------------------- the demo choirs, rendered (for the ear, and whisper)
#ifdef S88_UI_DIR
    {
        auto readFile = [](const std::string& path) { std::ifstream f(path, std::ios::binary); std::stringstream s; s << f.rdbuf(); return s.str(); };
        const std::string ui = S88_UI_DIR;
        const std::string lj = readFile(ui + "/samples.json"), lw = readFile(ui + "/samples.wav");
        Studio st;
        st.loadLibrary(lj, reinterpret_cast<const uint8_t*>(lw.data()), lw.size());
        st.prepare(SR, BLOCK);
        for (const char* name : { "choir", "chant-beat" }) {
            if (!st.setSong(readFile(ui + "/songs/" + name + ".json"))) continue;
            st.setTransport(1, 0, 0, 100);
            st.command({ Command::Play });
            std::vector<float> out, L(BLOCK), R(BLOCK);
            double pk = 0;
            for (int b = 0; b < int(20 * SR / BLOCK); ++b) {
                st.engine().process(L.data(), R.data(), nullptr, BLOCK);
                st.idle();
                for (int i = 0; i < BLOCK; ++i) { out.push_back((L[size_t(i)] + R[size_t(i)]) * 0.5f); pk = std::max(pk, double(std::max(std::fabs(L[size_t(i)]), std::fabs(R[size_t(i)])))); }
            }
            st.command({ Command::Stop });
            const std::string f = std::string("s88_voice_demo_") + name + ".wav";
            writeWav(f, out);
            wavs.push_back(f);
            std::printf("     demo %s: 20 s, rms %.3f, peak %.3f\n", name, rms(out, 0, out.size()), pk);
            check(pk < 1.0, std::string("the demo ") + name + " does not clip");
        }
    }
#endif

    if (const char* w = std::getenv("S88_WHISPER"); w != nullptr && *w) {
        std::string cmd = w;
        for (const auto& f : wavs) cmd += " " + f;
        std::fflush(stdout);
        const int rc = std::system(cmd.c_str());
        (void)rc;
    }
    std::printf("%s\n", failures ? "STELLATE 88 VOICE TEST FAILED" : "STELLATE 88 VOICE TEST PASSED");
    return failures ? 1 : 0;
}
