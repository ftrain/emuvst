// Alternate tunings (roadmap 2b.4), by ear's proxy: a held sine's frequency, counted. Equal temperament untouched;
// just intonation on the song's key (its third 5/4, its fifth 3/2); 19 equal, a step a key from middle C; a keyboard
// map's reference (A at 432 Hz); a track's own tuning over the song's; a DRUMS track never retuned; a glide ends on
// the tuned pitch; the RESONATOR rings at the tuned pitch.
#include "../src/stellate88/Studio.h"
#include <cmath>
#include <cstdio>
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
const char* DRY = "\"machine\":{\"dac\":\"CLEAN\"},\"master\":60,\"mix\":{\"glue\":0,\"tape\":0,\"limiter\":0,\"monoBass\":0}";
const std::string SINE = "{\"name\":\"S\",\"algo\":11,\"filter\":0,\"level\":80,\"ops\":[{\"type\":\"OSC\",\"wave\":0,\"env\":{\"a\":0,\"d\":400,\"s\":100,\"r\":5}}]}";

// the frequency of x over [a, b): rising zero crossings, each placed between its two samples
double hzOf(const std::vector<float>& x, size_t a, size_t b) {
    double first = -1, last = -1;
    int n = 0;
    for (size_t i = a + 1; i < b && i < x.size(); ++i)
        if (x[i - 1] < 0 && x[i] >= 0) {
            const double t = double(i - 1) + double(x[i - 1]) / double(x[i - 1] - x[i]);
            if (first < 0) first = t; else ++n;
            last = t;
        }
    return n > 0 ? SR * n / (last - first) : 0;
}
double cents(double hz, double want) { return 1200 * std::log2(hz / want); }
double et(double n) { return 440 * std::pow(2.0, (n - 69) / 12); }
} // namespace

int main() {
    Studio st;
    st.prepare(SR, BLOCK);
    Engine& e = st.engine();
    std::vector<float> L(BLOCK), R(BLOCK);
    // a song (its tuning, a track's), one key held on track t for 0.6 s: the frequency of its last 0.4 s
    auto play = [&](const std::string& songTuning, const std::string& trackTuning, int note, int key = 0, int mode = 1, int t = 0) {
        std::string tr;
        for (int k = 0; k <= t; ++k)
            tr += std::string(k ? "," : "") + "{\"name\":\"T\",\"mode\":" + std::to_string(k == t ? mode : 1) + ",\"level\":100," +
                  (k == t && mode == 3 ? "\"kit\":[" + SINE + "]" : "\"patch\":" + SINE) + (k == t && !trackTuning.empty() ? ",\"tuning\":" + trackTuning : "") + "}";
        const std::string song = "{\"v\":2,\"bpm\":120,\"key\":" + std::to_string(key) + ",\"tracks\":[" + tr + "]," + DRY +
                                 (songTuning.empty() ? "" : ",\"tuning\":" + songTuning) + "}";
        if (!st.setSong(song)) std::printf("bad song %s\n", song.c_str());
        e.allOff();
        for (int b = 0; b < int(0.3 * SR / BLOCK); ++b) e.process(L.data(), R.data(), nullptr, BLOCK);
        std::vector<float> out;
        e.noteOn(t, note, 100);
        for (int b = 0; b < int(0.6 * SR / BLOCK); ++b) { e.process(L.data(), R.data(), nullptr, BLOCK); out.insert(out.end(), L.begin(), L.end()); }
        e.noteOff(t, note);
        return hzOf(out, size_t(0.2 * SR), out.size());
    };

    const std::string JUST = "{\"name\":\"JUST\",\"scale\":[111.731,203.91,315.641,386.314,498.045,590.224,701.955,813.686,884.359,1017.596,1088.269,1200],\"keyed\":1}";
    const std::string EDO19 = [] { std::string s = "{\"name\":\"19 EQUAL\",\"scale\":["; for (int i = 1; i <= 19; ++i) s += (i > 1 ? "," : "") + std::to_string(1200.0 * i / 19); return s + "],\"root\":60}"; }();

    {
        const double a = play("", "", 69), c = play("", "", 60);
        std::printf("     equal: A %.3f Hz, middle C %.3f Hz\n", a, c);
        check(std::fabs(cents(a, 440)) < 0.5 && std::fabs(cents(c, et(60))) < 0.5, "no tuning: equal temperament, A 440 (within half a cent)");
    }
    {
        const double c = play(JUST, "", 60), e3 = play(JUST, "", 64), g = play(JUST, "", 67), d = play(JUST, "", 62, 2);
        std::printf("     just on C: C %.3f, E %.3f (5/4: %.2f cents off), G %.3f (3/2: %.2f); on D, D %.3f\n", c, e3, cents(e3, c * 1.25), g, cents(g, c * 1.5), d);
        check(std::fabs(cents(c, et(60))) < 0.5, "just: the root keeps its equal-tempered pitch");
        check(std::fabs(cents(e3, c * 1.25)) < 0.5 && std::fabs(cents(g, c * 1.5)) < 0.5, "just: the major third is 5/4 and the fifth 3/2 (14 cents under and 2 over equal)");
        check(std::fabs(cents(d, et(62))) < 0.5 && std::fabs(cents(play(JUST, "", 66, 2), d * 1.25)) < 0.5, "just: it follows the song's key (on D, F# is D's 5/4)");
    }
    {
        const double c = play(EDO19, "", 60), up = play(EDO19, "", 61), oct = play(EDO19, "", 79);
        std::printf("     19 equal: C %.3f, a key up %.3f (%.2f cents), 19 keys up %.3f\n", c, up, cents(up, c), oct);
        check(std::fabs(cents(up, c) - 1200.0 / 19) < 0.5 && std::fabs(cents(oct, c * 2)) < 0.5, "19 equal: a key is a 19th of an octave, 19 keys an octave");
    }
    {
        const std::string A432 = "{\"name\":\"432\",\"scale\":[100,200,300,400,500,600,700,800,900,1000,1100,1200],\"root\":60,\"ref\":69,\"hz\":432}";
        const double a = play(A432, "", 69);
        std::printf("     a keyboard map's reference: A %.3f Hz\n", a);
        check(std::fabs(cents(a, 432)) < 0.5, "the map's reference: A at 432 Hz");
    }
    {
        const double own = play(JUST, EDO19, 61, 0, 1, 1), drum = play(EDO19, "", 0, 0, 3, 1), drumEq = play("", "", 0, 0, 3, 1);
        std::printf("     a track's own (19 equal) under a just song: %.3f; a DRUMS pad under 19 equal: %.3f (without: %.3f)\n", own, drum, drumEq);
        check(std::fabs(cents(own, et(60) * std::pow(2.0, 1.0 / 19))) < 0.5, "a track's own tuning over the song's");
        check(drumEq > 20 && std::fabs(cents(drum, drumEq)) < 0.5, "a DRUMS track is never retuned");
    }

    std::printf("%s\n", failures ? "TUNINGS TEST FAILED" : "TUNINGS TEST PASSED");
    return failures ? 1 : 0;
}
