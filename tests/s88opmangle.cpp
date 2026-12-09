// An operator's MANGLE chain (docs/STELLATE88.md 30, its MANGLE tab): a chain of mangles that rewrite the notes the
// operator plays. It is lifted out of the algorithm and plays as a carrier on its own voices (a layer); the rest of the
// patch plays the track's notes as written. Most songs here are version 3, with MANGLE operators (a chain acting on the
// operator to its left): migrated, they must play as before; the version 4 section checks they do, sample for sample.
// Checks: one layer arpeggiates while the others hold; two MANGLE operators each act on their own neighbour; the FM rule
// (a modulator lifted out sounds as a carrier, and stops modulating); live keys go through the layer's chain (an ARP on a
// held chord, the transport stopped); the SIMD voice engine equals the scalar reference on layers; the pool counts the
// layers' voices and steals them; a VOICE to the left of a MANGLE sings the syllables (a ratchet's repeats carry the vowel
// on); a MANGLE in A, or with nothing to its left, does nothing (sample for sample as OFF); SMART MIX hears the layers.
#include "../src/stellate88/Studio.h"
#include "../src/stellate88/SmartMix.h"
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <set>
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

struct Rig {
    Studio studio;
    std::vector<float> L = std::vector<float>(BLOCK), R = std::vector<float>(BLOCK);
    Rig() { studio.prepare(SR, BLOCK); }
    Engine& e() { return studio.engine(); }
    void run(int blocks) { for (int b = 0; b < blocks; ++b) { e().process(L.data(), R.data(), nullptr, BLOCK); studio.idle(); } }
};

const std::string OFF = "{\"type\":\"OFF\"}";
std::string osc(int wave, int level = 100, const std::string& extra = "") {
    return "{\"type\":\"OSC\",\"wave\":" + std::to_string(wave) + ",\"level\":" + std::to_string(level) + ",\"env\":{\"a\":2,\"d\":300,\"s\":80,\"r\":120}" + extra + "}";
}
std::string fm(int ratio, int level = 100) {
    return "{\"type\":\"FM\",\"ratio\":" + std::to_string(ratio) + ",\"level\":" + std::to_string(level) + ",\"env\":{\"a\":2,\"d\":300,\"s\":70,\"r\":150}}";
}
// version 3's MANGLE operator (a song of version 3 is migrated: its chain onto the operator to its left, the socket OFF)
std::string mangle(const std::string& chain) { return "{\"type\":\"MANGLE\",\"mangles\":[" + chain + "]}"; }
// version 4: an operator with its own MANGLE chain (its MANGLE tab)
std::string with(std::string op, const std::string& chain) { op.insert(op.size() - 1, ",\"mangles\":[" + chain + "]"); return op; }
std::string v4(std::string s) { s.replace(s.find("\"v\":3"), 5, "\"v\":4"); return s; }
const std::string ARP = "{\"type\":\"ARP\",\"on\":1,\"p\":{\"mode\":0,\"rate\":1,\"oct\":1,\"gate\":60}}";       // UP, 1/16
const std::string ECHO = "{\"type\":\"ECHO\",\"on\":1,\"p\":{\"time\":2,\"repeats\":3,\"decay\":30,\"pitch\":0}}";
const std::string ROLL = "{\"type\":\"ROLL\",\"on\":1,\"p\":{\"chance\":100,\"count\":2,\"decay\":20}}";
const std::string STRUM = "{\"type\":\"STRUM\",\"on\":1,\"p\":{\"time\":40,\"dir\":0}}";
std::string patch(const std::string& a, const std::string& b, const std::string& c, const std::string& d, int algo = 11) {
    return "{\"name\":\"P\",\"algo\":" + std::to_string(algo) + ",\"filter\":1,\"cut\":110,\"level\":90,\"ops\":[" + a + "," + b + "," + c + "," + d + "]}";
}
std::string note(int s, int n, int l, int v = 100) { return "{\"s\":" + std::to_string(s) + ",\"n\":" + std::to_string(n) + ",\"l\":" + std::to_string(l) + ",\"v\":" + std::to_string(v) + "}"; }
const std::string CHORD = note(0, 60, 16) + "," + note(0, 64, 16) + "," + note(0, 67, 16);
std::string song(const std::string& p, const std::string& notes = CHORD, int mode = 0, const std::string& extra = "") {
    return "{\"v\":3,\"name\":\"T\",\"bpm\":120,\"swing\":50,\"key\":0,\"scale\":\"MAJOR\",\"master\":80,\"tracks\":[{\"name\":\"T\",\"mode\":" + std::to_string(mode) +
           ",\"level\":90,\"pan\":0,\"human\":0,\"follow\":\"OFF\",\"patch\":" + p + extra + ",\"patterns\":[{\"name\":\"A\",\"len\":16,\"notes\":[" + notes +
           "]}]}],\"scenes\":[{\"id\":\"s1\",\"name\":\"A\",\"pats\":[0]}],\"sections\":[{\"scene\":\"s1\",\"bars\":4}],\"fx\":[{\"type\":\"OFF\"},{\"type\":\"OFF\"},{\"type\":\"OFF\"}]}";
}

// the notes the engine starts over `bars` bars, the scene looping
std::vector<NoteLogEntry> playback(Rig& rig, const std::string& s, int bars) {
    rig.studio.setSong(s);
    rig.studio.setTransport(0, 0, 0, 100);
    rig.studio.command({ Command::Stop });
    rig.studio.command({ Command::AllOff });
    rig.run(2);
    std::vector<NoteLogEntry> log;
    log.reserve(8192);
    rig.e().noteLog = &log;
    rig.studio.command({ Command::Play });
    rig.run(int(bars * 2 * SR / BLOCK) + 4);
    rig.e().noteLog = nullptr;
    rig.studio.command({ Command::Stop });
    rig.run(2);
    std::vector<NoteLogEntry> out;
    for (const auto& x : log) if (x.pos16 >= 0 && x.pos16 < bars * 16 - 0.005) out.push_back(x);
    return out;
}
int count(const std::vector<NoteLogEntry>& a, int layer) { int n = 0; for (const auto& x : a) n += x.layer == layer; return n; }

// the audio from the start, on a machine of its own
std::vector<float> audio(const std::string& s, int blocks, bool simd = true) {
    Rig rig;
    rig.e().setSimd(simd);
    rig.studio.setSong(s);
    rig.studio.setTransport(0, 0, 0, 100);
    rig.studio.command({ Command::Stop });
    rig.studio.command({ Command::AllOff });
    rig.run(64);
    rig.studio.command({ Command::Play });
    std::vector<float> out;
    for (int b = 0; b < blocks; ++b) {
        rig.e().process(rig.L.data(), rig.R.data(), nullptr, BLOCK);
        rig.studio.idle();
        out.insert(out.end(), rig.L.begin(), rig.L.end());
        out.insert(out.end(), rig.R.begin(), rig.R.end());
    }
    return out;
}
double rms(const std::vector<float>& a) { double e = 0; for (float x : a) e += double(x) * x; return std::sqrt(e / std::max<size_t>(1, a.size())); }
} // namespace

int main() {
    Rig rig;
    // ---------------------------------------------------------------- a pad holds while its glass layer arpeggiates
    {
        const std::string s = song(patch(fm(14, 60), mangle(ARP), osc(2), OFF));
        const auto log = playback(rig, s, 2);
        const Song& S = rig.e().current()->song;
        check(S.tracks[0].layers.size() == 1 && S.tracks[0].layers[0].op == 0, "a MANGLE in B (version 3) makes one layer, of operator A");
        check(S.tracks[0].patch.ops[0].type == OP_OFF && S.tracks[0].patch.ops[1].type == OP_OFF && S.tracks[0].patch.ops[2].type == OP_OSC,
              "the track's own patch plays without A (lifted) and the MANGLE");
        check(S.tracks[0].layers[0].patch.algo == ALGO_LAYER && S.tracks[0].layers[0].patch.ops[0].type == OP_FM && S.tracks[0].layers[0].patch.ops[2].type == OP_OFF,
              "the layer's patch: A alone, as a carrier");
        check(count(log, -1) == 6, "the pad holds the chord: 3 notes a bar, 2 bars (" + std::to_string(count(log, -1)) + ")");
        std::vector<int> arp;
        for (const auto& x : log) if (x.layer == 0) arp.push_back(x.n);
        check(arp.size() == 32, "the glass layer arpeggiates: 16 notes a bar (" + std::to_string(arp.size()) + ")");
        bool up = arp.size() >= 6;
        for (size_t i = 0; i + 3 < arp.size() && up; i += 3) up = arp[i] == 60 && arp[i + 1] == 64 && arp[i + 2] == 67;
        check(up, "... up the held chord, one at a time (60 64 67 ...)");
        check(S.tracks[0].patch.cost == 1 + voiceCost(S.tracks[0].patch) && S.tracks[0].layers[0].patch.cost == 1 + voiceCost(S.tracks[0].layers[0].patch), "a MANGLE costs no slots; the track's note and the layer's note each cost their operator (and the voice its own parts)");
    }
    // ---------------------------------------------------------------- two MANGLE operators, each on its own left neighbour
    {
        const std::string s = song(patch(osc(1), mangle(ECHO), fm(2), mangle(ROLL)));
        const auto log = playback(rig, s, 1);
        const Song& S = rig.e().current()->song;
        check(S.tracks[0].layers.size() == 2 && S.tracks[0].layers[0].op == 0 && S.tracks[0].layers[1].op == 2, "MANGLEs in B and D: layers of A and C");
        check(count(log, -1) == 0, "nothing is left on the track's own sound (every operator is a layer's)");
        check(count(log, 0) == 12, "A echoes: each chord note and 3 repeats (" + std::to_string(count(log, 0)) + ")");
        check(count(log, 1) == 6, "C ratchets: each chord note twice (" + std::to_string(count(log, 1)) + ")");
        bool apart = false;
        for (const auto& x : log) if (x.layer == 0 && x.pos16 > 1) apart = true;
        check(apart, "the echoes come after the chord, on A only");
    }
    // ---------------------------------------------------------------- the FM rule: a modulator lifted out is a carrier
    {
        // THREE AND ONE: A > B > C heard, D heard. A MANGLE in C acts on B: B is lifted out (a carrier of its own) and
        // no longer modulated by A nor modulating; D (level 0 here) is all the track's own sound has left
        const std::string lifted = song(patch(fm(1), fm(2), mangle(ARP), fm(1, 0), 3));
        const std::string plain = song(patch(fm(1), fm(2), OFF, fm(1, 0), 3));
        rig.studio.setSong(lifted);
        rig.run(2);
        const Song& S = rig.e().current()->song;
        check(S.tracks[0].layers.size() == 1 && S.tracks[0].layers[0].op == 1 && S.tracks[0].layers[0].patch.algo == ALGO_LAYER && S.tracks[0].patch.algo == 3,
              "the lifted modulator's layer plays as LAYER; the track keeps its algorithm without it");
        const double a = rms(audio(lifted, 300)), b = rms(audio(plain, 300));
        check(a > 1e-3 && b < 1e-5, "B, a modulator, sounds once a MANGLE lifts it out (rms " + std::to_string(a) + " vs " + std::to_string(b) + ")");
        // a MANGLE in A (nothing to its left) or beside an OFF does nothing: the same, sample for sample, as OFF there
        const auto m1 = audio(song(patch(mangle(ARP), osc(2), OFF, OFF)), 300), m0 = audio(song(patch(OFF, osc(2), OFF, OFF)), 300);
        const auto m2 = audio(song(patch(OFF, mangle(ARP), osc(2), OFF)), 300);
        check(m1 == m0 && m2 == m0, "a MANGLE in A, or with OFF to its left, does nothing (sample for sample)");
        const auto d1 = audio(song(patch(osc(2), mangle(ARP), OFF, OFF), CHORD, 3), 100), d0 = audio(song(patch(osc(2), OFF, OFF, OFF), CHORD, 3), 100);
        check(d1 == d0, "a drum track's MANGLE does nothing");
    }
    // ---------------------------------------------------------------- version 4: the chain a tab on the operator itself
    {
        // every version 3 song above sounds, sample for sample, as its version 4 form (the chain on the operator it acted
        // on, the socket OFF): the migration changes nothing that is heard
        const std::pair<std::string, std::string> pairs[] = {
            { song(patch(fm(14, 60), mangle(ARP), osc(2), OFF)), v4(song(patch(with(fm(14, 60), ARP), OFF, osc(2), OFF))) },
            { song(patch(osc(1), mangle(ECHO), fm(2), mangle(ROLL))), v4(song(patch(with(osc(1), ECHO), OFF, with(fm(2), ROLL), OFF))) },
            { song(patch(fm(1), fm(2), mangle(ARP), fm(1, 0), 3)), v4(song(patch(fm(1), with(fm(2), ARP), OFF, fm(1, 0), 3))) },
            { song(patch(osc(2), mangle(ECHO), fm(3, 80), mangle(STRUM))), v4(song(patch(with(osc(2), ECHO), OFF, with(fm(3, 80), STRUM), OFF))) },
            { song(patch(mangle(ARP), osc(2), OFF, OFF)), v4(song(patch(OFF, osc(2), OFF, OFF))) },
        };
        int same = 0;
        for (const auto& [a, b] : pairs) same += audio(a, 400) == audio(b, 400);
        check(same == 5, "version 3's MANGLE operators sound as version 4's chains, sample for sample (" + std::to_string(same) + " of 5)");
        // A has one too, and its neighbour another: nothing depends on a neighbour, no socket spent
        const auto log = playback(rig, v4(song(patch(with(osc(1), ECHO), with(fm(2), ROLL), osc(2), OFF))), 1);
        const Song& S = rig.e().current()->song;
        check(S.tracks[0].layers.size() == 2 && S.tracks[0].layers[0].op == 0 && S.tracks[0].layers[1].op == 1, "chains on A and B: two layers, side by side");
        check(count(log, -1) == 3 && count(log, 0) == 12 && count(log, 1) == 6, "C plays the chord, A echoes it, B ratchets it (" + std::to_string(count(log, -1)) + " " +
              std::to_string(count(log, 0)) + " " + std::to_string(count(log, 1)) + ")");
        // all four
        playback(rig, v4(song(patch(with(osc(1), ECHO), with(osc(2), ROLL), with(fm(2), ARP), with(osc(3), STRUM)))), 1);
        check(rig.e().current()->song.tracks[0].layers.size() == 4 && rig.e().current()->song.tracks[0].patch.cost == 0, "a chain on each of the four: four layers, nothing left on the track's own sound");
        // an empty chain is no layer; an OFF operator's chain plays nothing
        const auto e0 = audio(v4(song(patch(with(osc(1), ""), osc(2), OFF, OFF))), 300), e1 = audio(v4(song(patch(osc(1), osc(2), OFF, OFF))), 300);
        const auto o0 = audio(v4(song(patch(with(OFF, ARP), osc(2), OFF, OFF))), 300), o1 = audio(v4(song(patch(OFF, osc(2), OFF, OFF))), 300);
        check(e0 == e1 && o0 == o1, "an empty chain, or a chain on an OFF operator, does nothing (sample for sample)");
        const auto d1 = audio(v4(song(patch(with(osc(2), ARP), OFF, OFF, OFF), CHORD, 3)), 100), d0 = audio(v4(song(patch(osc(2), OFF, OFF, OFF), CHORD, 3)), 100);
        check(d1 == d0, "a drum track's chains do nothing");
    }
    // ---------------------------------------------------------------- live: an ARP on a layer while a chord is held
    {
        rig.studio.setSong(song(patch(fm(14, 60), mangle(ARP), osc(2), OFF), note(0, 60, 1)));
        rig.studio.setTransport(0, 0, 0, 100);
        rig.studio.command({ Command::Stop });
        rig.studio.command({ Command::AllOff });
        rig.run(4);
        std::vector<NoteLogEntry> log;
        log.reserve(4096);
        rig.e().noteLog = &log;
        for (int n : { 60, 64, 67 }) { Command c; c.type = Command::LiveNoteOn; c.a = 0; c.b = n; c.c = 100; rig.studio.command(c); }
        rig.run(int(SR / BLOCK)); // a second: two beats, 8 sixteenths
        for (int n : { 60, 64, 67 }) { Command c; c.type = Command::LiveNoteOff; c.a = 0; c.b = n; rig.studio.command(c); }
        rig.run(int(SR / BLOCK));
        rig.e().noteLog = nullptr;
        std::vector<int> arp;
        for (const auto& x : log) if (x.layer == 0) arp.push_back(x.n);
        check(count(log, -1) == 3, "live: the pad plays the 3 keys held");
        check(arp.size() >= 7 && arp.size() <= 10, "live: the glass layer arpeggiates them on its clock while held (" + std::to_string(arp.size()) + " notes)");
        std::set<int> distinct(arp.begin(), arp.end());
        check(distinct == std::set<int> { 60, 64, 67 }, "... the held notes, in turn");
        // playing: the same ARP takes the keys in with the pattern's
        rig.studio.command({ Command::Play });
        rig.run(4);
        log.clear();
        rig.e().noteLog = &log;
        for (int n : { 62, 65 }) { Command c; c.type = Command::LiveNoteOn; c.a = 0; c.b = n; c.c = 100; rig.studio.command(c); }
        rig.run(int(SR / BLOCK));
        rig.e().noteLog = nullptr;
        std::set<int> got;
        for (const auto& x : log) if (x.layer == 0) got.insert(x.n);
        check(got.count(62) && got.count(65), "live, the transport running: the layer's ARP plays the held keys");
        rig.studio.command({ Command::Stop });
        rig.studio.command({ Command::ClearLive });
        rig.run(4);
    }
    // ---------------------------------------------------------------- the driver's hard restart (section 24) on a layer
    {
        // a held chord on the track's own sound, an ARP layer, a driver with HARD RESTART: each arpeggio note restarts
        // the layer's voices, never the held chord
        std::string p = patch(fm(14, 60), mangle(ARP), osc(2), OFF);
        p.insert(p.size() - 1, ",\"drv\":{\"hr\":2}");
        rig.studio.setSong(song(p));
        rig.studio.setTransport(0, 0, 0, 100);
        rig.studio.command({ Command::AllOff });
        rig.run(2);
        rig.studio.command({ Command::Play });
        float held = 1;
        for (int b = 0; b < int(SR / BLOCK); ++b) { // a second, the chord held all of it
            rig.run(1);
            if (b > int(0.25 * SR / BLOCK)) { const Status st = rig.e().status(); for (int v = 0; v < 3; ++v) held = std::min(held, st.activity[0][v]); }
        }
        rig.studio.command({ Command::Stop });
        rig.run(4);
        check(held > 0.5f, "a layer note's hard restart lets go of the layer's voices, not the held chord (" + std::to_string(held) + ")");
    }
    // ---------------------------------------------------------------- SIMD equals scalar on the layers
    {
        const std::string s = song(patch(osc(2), mangle(ECHO), fm(3, 80), mangle(STRUM)));
        const auto a = audio(s, 700, true), b = audio(s, 700, false);
        check(rms(a) > 1e-3 && a == b, "the layers' voices, four at a time, match the scalar reference bit for bit");
    }
    // ---------------------------------------------------------------- the budget: the layer's voices are in the pool
    {
        const std::string s = song(patch(osc(1), mangle(ECHO), osc(2, 100, ",\"unison\":4"), OFF));
        rig.studio.setSong(s);
        rig.studio.setTransport(0, 0, 0, 100);
        rig.studio.command({ Command::AllOff });
        rig.run(2);
        rig.studio.command({ Command::Play });
        int peak = 0, peakLayer = 0;
        for (int b = 0; b < 300; ++b) {
            rig.run(1);
            const Status st = rig.e().status();
            peak = std::max(peak, st.slots);
            peakLayer = std::max(peakLayer, st.pool[0]);
        }
        rig.studio.command({ Command::Stop });
        rig.run(4);
        check(peak > 12, "the gauge counts the layer: the chord's 12 slots and the echoes' (" + std::to_string(peak) + ")");
        rig.e().poolOverride = 14;
        const uint32_t before = rig.e().status().stolen[0];
        rig.studio.command({ Command::AllOff });
        rig.studio.command({ Command::Play });
        int over = 0;
        for (int b = 0; b < 300; ++b) { rig.run(1); over = std::max(over, rig.e().status().slots); }
        rig.studio.command({ Command::Stop });
        rig.run(4);
        check(over <= 14 && rig.e().status().stolen[0] > before, "a pool of 14: the echoes steal and are stolen, never past it (" + std::to_string(over) + ")");
        rig.e().poolOverride = 0;
    }
    // ---------------------------------------------------------------- words: a VOICE to the left of a MANGLE sings them
    {
        const std::string voice = "{\"type\":\"VOICE\",\"level\":100,\"choir\":1,\"env\":{\"a\":10,\"d\":300,\"s\":90,\"r\":150}}";
        const std::string notes = note(0, 60, 4) + "," + note(4, 62, 4) + "," + note(8, 64, 4);
        auto sing = [&](const std::string& s) {
            rig.studio.setSong(s);
            rig.studio.setTransport(0, 0, 0, 100);
            rig.studio.command({ Command::AllOff });
            rig.run(4);
            uint32_t seen = rig.e().status().speechNt[0];
            rig.studio.command({ Command::Play });
            std::string got;
            for (int b = 0; b < int(2 * SR / BLOCK); ++b) {
                rig.run(1);
                const Status st = rig.e().status();
                if (st.speechNt[0] != seen) { seen = st.speechNt[0]; got += std::string(st.speechWordT[0]) + " "; }
            }
            rig.studio.command({ Command::Stop });
            rig.studio.command({ Command::AllOff });
            rig.run(4);
            return got;
        };
        // the same ROLL as the pattern's own mangle on a plain singer: the syllables the words rules give (a mangle's
        // repeats sing their note's syllable again)
        const std::string layered = sing(song(patch(voice, mangle(ROLL), OFF, OFF), notes, 0, ",\"lyric\":\"sing to me\""));
        std::string own = song(patch(voice, OFF, OFF, OFF), notes, 0, ",\"lyric\":\"sing to me\"");
        own.replace(own.find("\"notes\":["), 0, "\"mangles\":[" + ROLL + "],");
        const std::string plain = sing(own);
        check(!layered.empty() && layered == plain && layered.find("to to me me") != std::string::npos,
              "a VOICE to the left of a MANGLE keeps the words rules: as the pattern's own ROLL sings them (" + layered + "| " + plain + ")");
    }
    // ---------------------------------------------------------------- SMART MIX hears each layer's own notes
    {
        Rig r2;
        const std::string withArp = song(patch(fm(14, 100), mangle(ARP), OFF, OFF), note(0, 60, 16));
        const std::string held = song(patch(fm(14, 100), OFF, OFF, OFF), note(0, 60, 16));
        r2.studio.setSong(withArp);
        r2.run(2);
        const Song a = r2.e().current()->song;
        r2.studio.setSong(held);
        r2.run(2);
        const Song b = r2.e().current()->song;
        const auto ea = smart::estimate(a, r2.studio.bank()), eb = smart::estimate(b, r2.studio.bank());
        check(ea.tracks[0].sounds && std::fabs(ea.tracks[0].meanDb - eb.tracks[0].meanDb) > 0.5,
              "SMART MIX: an arpeggiated layer is estimated from its own notes, not the held one (" + std::to_string(ea.tracks[0].meanDb) + " vs " + std::to_string(eb.tracks[0].meanDb) + " dB)");
        const std::string nothing = song(patch(fm(14, 100), mangle(ARP), OFF, OFF), "");
        r2.studio.setSong(nothing);
        r2.run(2);
        const auto en = smart::estimate(r2.e().current()->song, r2.studio.bank());
        check(!en.tracks[0].sounds, "SMART MIX: no notes, no layer");
    }
    std::printf(failures ? "OPMANGLE TEST FAILED (%d)\n" : "OPMANGLE TEST PASSED\n", failures);
    return failures ? 1 : 0;
}
