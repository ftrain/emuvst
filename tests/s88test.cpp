// Headless check of the STELLATE 88 engine: load the demo song and the sample library, play it in
// PATTERN and SONG modes, and check the sound, the speech, chop, capture, MIDI and host sync.
#include "../src/stellate88/Studio.h"
#include <chrono>
#include <cmath>
#include <cstdio>
#include <fstream>
#include <sstream>

using namespace s88;

namespace {
int failures = 0;
void check(bool ok, const char* what) {
    std::printf("%s %s\n", ok ? "ok  " : "FAIL", what);
    if (!ok) ++failures;
}

std::string readFile(const std::string& path) {
    std::ifstream f(path, std::ios::binary);
    std::stringstream s;
    s << f.rdbuf();
    return s.str();
}

constexpr double SR = 48000;
constexpr int BLOCK = 512;

struct Render {
    std::vector<float> L = std::vector<float>(BLOCK), R = std::vector<float>(BLOCK);
    std::vector<std::vector<float>> tr = std::vector<std::vector<float>>(32, std::vector<float>(BLOCK));
    float* outs[32];
    double trackPeak[8] = {}, trackMeter[8] = {}, mainPeak = 0; // meter: |L| + |R|, as engine.js's meters
    long nonFinite = 0;
    std::vector<float> wav;
    Render() { for (int c = 0; c < 32; ++c) outs[c] = tr[size_t(c)].data(); }
    void block(Engine& e, const MidiEvent* m = nullptr, int nm = 0, bool keep = false) {
        e.process(L.data(), R.data(), outs, BLOCK, m, nm);
        for (int i = 0; i < BLOCK; ++i) {
            if (!std::isfinite(L[size_t(i)]) || !std::isfinite(R[size_t(i)])) ++nonFinite;
            mainPeak = std::max(mainPeak, double(std::fabs(L[size_t(i)])));
            if (keep) { wav.push_back(L[size_t(i)]); wav.push_back(R[size_t(i)]); }
            for (int c = 0; c < 16; ++c) {
                const float x = tr[size_t(c)][size_t(i)];
                if (!std::isfinite(x)) ++nonFinite;
                trackPeak[c / 2] = std::max(trackPeak[c / 2], double(std::fabs(x)));
            }
            for (int t = 0; t < 8; ++t)
                trackMeter[t] = std::max(trackMeter[t], double(std::fabs(tr[size_t(t * 2)][size_t(i)]) + std::fabs(tr[size_t(t * 2 + 1)][size_t(i)])));
        }
    }
    void reset() { for (auto& p : trackPeak) p = 0; for (auto& p : trackMeter) p = 0; mainPeak = 0; nonFinite = 0; }
};

void writeWav(const std::string& path, const std::vector<float>& s) {
    std::ofstream f(path, std::ios::binary);
    auto u32 = [&](uint32_t v) { f.write(reinterpret_cast<const char*>(&v), 4); };
    auto u16 = [&](uint16_t v) { f.write(reinterpret_cast<const char*>(&v), 2); };
    const uint32_t bytes = uint32_t(s.size() * 2);
    f.write("RIFF", 4); u32(36 + bytes); f.write("WAVEfmt ", 8); u32(16); u16(1); u16(2); u32(uint32_t(SR)); u32(uint32_t(SR) * 4); u16(4); u16(16);
    f.write("data", 4); u32(bytes);
    for (float x : s) u16(uint16_t(int16_t(std::lround(std::clamp(x, -1.f, 1.f) * 32767))));
}
} // namespace

int main() {
    const std::string ui = S88_UI_DIR;
    const std::string meta = readFile(ui + "/samples.json"), bin = readFile(ui + "/samples.bin"), song = readFile(ui + "/demo_song.json");
    Studio studio;
    check(studio.loadLibrary(meta, reinterpret_cast<const uint8_t*>(bin.data()), bin.size()), "sample library loads");
    std::printf("     %zu samples\n", studio.bank().samples.size());
    studio.prepare(SR, BLOCK);
    check(studio.setSong(song), "demo song parses");
    Engine& e = studio.engine();
    Render r;
    r.block(e); // picks up the song

    const double secs = 12;
    const int blocks = int(secs * SR / BLOCK);
    for (int m = 0; m < 2; ++m) {
        studio.setTransport(m, -1, -1, -1);
        studio.command({ Command::Play });
        r.reset();
        const auto t0 = std::chrono::steady_clock::now();
        for (int b = 0; b < blocks; ++b) r.block(e, nullptr, 0, true);
        const double cpu = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
        const Status st = e.status();
        std::printf("     %s: %.1f s rendered in %.3f s = %.1f ms of CPU per second of audio (%.2f%% of a core); peak %.3f; pool",
                    m ? "SONG" : "PATTERN", secs, cpu, cpu / secs * 1000, cpu / secs * 100, r.mainPeak);
        for (int t = 0; t < 8; ++t) std::printf(" %d", st.pool[t]);
        std::printf("\n     track meters (|L|+|R|):");
        for (int t = 0; t < 8; ++t) std::printf(" %.2f", r.trackMeter[t]);
        std::printf("\n");
        check(r.nonFinite == 0, m ? "SONG mode: no NaN or inf" : "PATTERN mode: no NaN or inf");
        check(r.mainPeak > 0.05 && r.mainPeak < 2, m ? "SONG mode: the master sounds" : "PATTERN mode: the master sounds");
        if (m == 0) {
            bool all = true;
            for (int t = 0; t < 8; ++t) all = all && r.trackPeak[t] > 1e-3;
            check(all, "PATTERN mode: every track sounds");
            check(st.posSteps > 40 && st.posSteps < 90, "PATTERN mode: the transport moved (~83 steps at 104 bpm)");
        } else {
            check(st.bar >= 4 && st.bar <= 6, "SONG mode: at bar 5 after 12 s");
        }
        writeWav(m ? "s88_song.wav" : "s88_pattern.wav", r.wav);
        r.wav.clear();
        studio.command({ Command::Stop });
        for (int b = 0; b < 200; ++b) r.block(e);
    }

    // speech: each note sings the next word of the lyric
    {
        std::vector<std::string> words;
        for (int k = 0; k < 3; ++k) {
            studio.command({ Command::NoteOn, 6, 62, 100 });
            for (int b = 0; b < 30; ++b) r.block(e);
            const Status st = e.status();
            words.push_back(st.speechWord);
            studio.command({ Command::NoteOff, 6, 62 });
            for (int b = 0; b < 30; ++b) r.block(e);
        }
        std::printf("     sang: %s %s %s\n", words[0].c_str(), words[1].c_str(), words[2].c_str());
        const auto lyric = lyricWords(studio.song()["tracks"][6]["lyric"].str());
        size_t at = 0;
        while (at < lyric.size() && lyric[at] != words[0]) ++at;
        check(at < lyric.size() && words[1] == lyric[(at + 1) % lyric.size()] && words[2] == lyric[(at + 2) % lyric.size()],
              "speech steps through the lyric's words");
        std::printf("     phonemes of 'machine': ");
        for (const auto& p : wordPhonemes("machine")) std::printf("%s ", p.c_str());
        std::printf("/ 'groovebox': ");
        for (const auto& p : wordPhonemes("groovebox")) std::printf("%s ", p.c_str());
        std::printf("/ 'make': ");
        for (const auto& p : wordPhonemes("make")) std::printf("%s ", p.c_str());
        std::printf("\n");
    }

    // capture: resample the master from the next bar, and grab the tape
    {
        const size_t before = studio.bank().samples.size();
        studio.startResample(-1, 1);
        for (int b = 0; b < int(5 * SR / BLOCK) && studio.bank().samples.size() == before; ++b) { r.block(e); studio.idle(); }
        check(studio.bank().samples.size() == before + 1, "resample makes a sample");
        if (studio.bank().samples.size() > before) {
            const Sample& s = studio.bank().samples.back();
            std::printf("     %s: %.2f s\n", s.name.c_str(), double(s.length()) / 32000);
        }
        const int tape = studio.grabTape(2, 1);
        check(tape >= 0 && studio.bank().samples[size_t(tape)].length() == 32000, "the tape gives a 1 s sample");
    }

    // chop, and the slices as a kit
    {
        const int si = int(studio.bank().samples.size()) - 2; // the resampled mix
        const auto autoSl = studio.chop(si, 0);
        const auto even = studio.chop(si, 8);
        std::printf("     %s: %zu onset slices, %zu even slices\n", studio.bank().samples[size_t(si)].name.c_str(), autoSl.size(), even.size());
        check(autoSl.size() > 1 && even.size() == 8, "chop makes slices");
        check(studio.slicesToKit(7, si), "slices become a kit");
        studio.setTransport(0, -1, -1, -1);
        studio.command({ Command::Play });
        r.reset();
        for (int b = 0; b < 200; ++b) r.block(e);
        check(r.trackPeak[7] > 1e-3 && r.nonFinite == 0, "the chop kit plays");
        studio.command({ Command::Stop });
        for (int b = 0; b < 50; ++b) r.block(e);
    }

    // MIDI: by channel, and FOLLOW to the selected track
    {
        e.follow = true;
        e.selected = 5;
        for (int b = 0; b < 400; ++b) r.block(e);
        MidiEvent on[2] = { { 10, 0x92, 60, 100 }, { 20, 0x9F, 72, 100 } }; // channel 3 (KEYS), channel 16 (nobody: the selected LEAD)
        r.block(e, on, 2);
        const Status st = e.status();
        check(st.pool[2] > 0, "MIDI channel 3 plays track 3");
        check(st.pool[5] > 0, "FOLLOW: an unclaimed channel plays the selected track");
        MidiEvent off[3] = { { 0, 0x82, 60, 0 }, { 0, 0x8F, 72, 0 }, { 1, 0xBF, 123, 0 } };
        r.block(e, off, 3);
    }

    // recording: notes played while recording go into the pattern
    {
        Json before = studio.song();
        const size_t n0 = before["tracks"][2]["patterns"][0]["notes"].size();
        studio.setTransport(0, 1, -1, 100);
        studio.command({ Command::Play });
        for (int b = 0; b < 40; ++b) r.block(e);
        MidiEvent on { 0, 0x92, 61, 90 }, off { 0, 0x82, 61, 0 };
        r.block(e, &on, 1);
        for (int b = 0; b < 30; ++b) r.block(e);
        r.block(e, &off, 1);
        studio.idle();
        const size_t n1 = studio.song()["tracks"][2]["patterns"][0]["notes"].size();
        check(n1 == n0 + 1, "a note played while recording lands in the pattern");
        studio.setTransport(-1, 0, -1, -1);
        studio.command({ Command::Stop });
        for (int b = 0; b < 50; ++b) r.block(e);
    }

    // host sync: follow the host's tempo and position, stop when it stops
    {
        double pos = 64; // bar 5
        for (int b = 0; b < 100; ++b) {
            e.setHostClock(true, 90, pos);
            r.block(e);
            pos += BLOCK / (SR * 60 / 90 / 4);
        }
        Status st = e.status();
        check(st.playing && std::fabs(st.bpm - 90) < 1e-6 && st.posSteps > 64, "follows the host's transport");
        e.setHostClock(false, 90, pos);
        r.block(e);
        st = e.status();
        check(!st.playing, "stops when the host stops");
        e.clearHostClock();
    }

    // scenes: launching each demo scene while playing keeps the music going (Paul: "Clicking 'Intro' stopped all
    // music"). The bridge's sequence: the mutes written into the song and committed, then a queue per track; and
    // the engine's own LAUNCH SCENE command. PATTERN and SONG mode; no host, the host stopped, the host playing.
    {
        const std::string demo = song;
        const char* hostNames[3] = { "no host", "host stopped", "host playing" };
        for (int m = 0; m < 2; ++m)
            for (int h = 0; h < 3; ++h)
                for (int how = 0; how < 2; ++how) {
                    studio.setSong(demo);
                    studio.setTransport(m, 0, 0, -1);
                    e.clearHostClock();
                    double hpos = 16 * 8, hbpm = 104;
                    auto blk = [&]() {
                        if (h == 1) e.setHostClock(false, hbpm, hpos);
                        if (h == 2) { e.setHostClock(true, hbpm, hpos); hpos += BLOCK / (SR * 60 / hbpm / 4); }
                        r.block(e);
                        studio.idle();
                    };
                    if (h != 2) studio.command({ Command::Play });
                    const int barBlocks = int(SR * 60 / 104 * 4 / BLOCK) + 1;
                    for (int b = 0; b < barBlocks * 2; ++b) blk();
                    bool ok = true;
                    double worst = 1;
                    const Json scenes = studio.song()["scenes"];
                    for (size_t sc = 0; sc < scenes.size(); ++sc) {
                        if (how == 0) { // as bridge.js: commit the mutes, then queue each track
                            Json j = studio.song();
                            Json* tracks = j.find("tracks");
                            for (size_t t = 0; t < 8; ++t) tracks->at(t).set("mute", scenes[sc]["on"][t].integer(1) ? 0 : 1);
                            j.set("curScene", int(sc));
                            for (int t = 0; t < 8; ++t) studio.command({ Command::Queue, t, scenes[sc]["pats"][size_t(t)].integer(0) });
                            studio.setSong(std::move(j));
                        } else studio.launchScene(int(sc));
                        for (int bar = 0; bar < 4; ++bar) {
                            r.reset();
                            for (int b = 0; b < barBlocks; ++b) blk();
                            worst = std::min(worst, r.mainPeak);
                            if (r.mainPeak < 0.02 || !e.status().playing) ok = false;
                        }
                    }
                    char what[160];
                    std::snprintf(what, sizeof what, "scenes keep sounding: %s, %s, %s (quietest bar %.3f)", m ? "SONG" : "PATTERN", hostNames[h],
                                  how ? "launchScene" : "bridge commit + queue", worst);
                    check(ok, what);
                    e.clearHostClock();
                    studio.command({ Command::Stop });
                    for (int b = 0; b < 100; ++b) r.block(e);
                }
        studio.setSong(demo);
        studio.setTransport(0, 0, 0, -1);
    }

    // the song document round-trips through JSON
    {
        bool ok = false;
        const Json j = Json::parse(studio.songJson(true), &ok);
        check(ok && j["tracks"].size() == 8 && j["name"].str() == "RIVER", "song JSON round-trips");
    }

    std::printf("%s\n", failures ? "STELLATE 88 TEST FAILED" : "STELLATE 88 TEST PASSED");
    return failures ? 1 : 0;
}
