// Text to speech for the formant choir: words to phonemes (a dictionary, then letter-to-sound rules),
// and phonemes to Klatt targets (Seg) with the stops split into closure, burst and aspiration.
// The targets follow Klatt (1980) and Peterson & Barney's male averages; the choir scales the tract.
#include "Model.h"
#include <algorithm>
#include <cctype>
#include <cstdio>
#include <cstring>
#include <map>

namespace s88 {

namespace {
struct Ph {
    const char* k;
    char kind;
    float dur, f1, f2, f3, b1, b2, b3, av, ah, af, ab, fp1, bp1, ap1, fp2, bp2, ap2, nasal;
};
// name kind dur | F1 F2 F3 | B1 B2 B3 | AV AH AF AB | FP1 BP1 AP1 | FP2 BP2 AP2 | nasal
const Ph TABLE[] = {
    { "IY", 'V', 140, 280, 2250, 2890, 50, 100, 170, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 },
    { "IH", 'V', 100, 400, 1920, 2560, 60, 100, 150, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 },
    { "EH", 'V', 110, 550, 1770, 2490, 60, 100, 150, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 },
    { "AE", 'V', 150, 690, 1660, 2490, 70, 110, 160, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 },
    { "AA", 'V', 150, 710, 1100, 2540, 80, 90, 160, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 },
    { "AO", 'V', 150, 590, 880, 2540, 70, 80, 160, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 },
    { "UH", 'V', 100, 450, 1030, 2380, 60, 90, 150, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 },
    { "UW", 'V', 140, 310, 870, 2250, 50, 80, 150, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 },
    { "AH", 'V', 100, 620, 1220, 2550, 70, 90, 160, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 },
    { "ER", 'V', 140, 470, 1380, 1690, 60, 90, 110, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 },
    { "AX", 'V', 60, 500, 1400, 2450, 70, 100, 160, 0.9f, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 },
    { "OW", 'V', 140, 540, 960, 2400, 70, 90, 150, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 },
    // semivowels and liquids
    { "W", 'S', 60, 290, 610, 2150, 50, 80, 120, 0.85f, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 },
    { "Y", 'S', 55, 260, 2070, 3020, 40, 150, 250, 0.85f, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 },
    { "R", 'S', 60, 310, 1060, 1380, 70, 100, 120, 0.85f, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 },
    { "L", 'S', 60, 310, 1050, 2880, 50, 100, 280, 0.8f, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 },
    { "DX", 'S', 22, 300, 1700, 2600, 60, 100, 200, 0.6f, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 }, // a tapped R, as Latin and Italian have it
    // nasals: the murmur (the nasal pole and zero apart), the higher formants damped
    { "M", 'N', 85, 480, 1270, 2130, 40, 200, 200, 0.45f, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1 },
    { "N", 'N', 85, 480, 1340, 2470, 40, 300, 300, 0.45f, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1 },
    { "NG", 'N', 85, 480, 2000, 2900, 40, 300, 300, 0.45f, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1 },
    // fricatives: formants are where the tract is (for the transitions); the noise is in the parallel branch
    { "F", 'F', 100, 340, 1100, 2080, 200, 120, 150, 0, 0, 0.5f, 0.45f, 7500, 3000, 0.3f, 0, 0, 0, 0 },
    { "V", 'F', 70, 220, 1100, 2080, 60, 120, 150, 0.55f, 0, 0.35f, 0.35f, 7500, 3000, 0.25f, 0, 0, 0, 0 },
    { "TH", 'F', 90, 320, 1290, 2540, 200, 90, 200, 0, 0, 0.45f, 0.25f, 6500, 2000, 0.35f, 0, 0, 0, 0 },
    { "DH", 'F', 50, 270, 1290, 2540, 60, 80, 170, 0.55f, 0, 0.3f, 0.2f, 6500, 2000, 0.2f, 0, 0, 0, 0 },
    { "S", 'F', 110, 320, 1390, 2530, 200, 80, 200, 0, 0, 1, 0.03f, 5500, 900, 1, 8000, 1800, 0.35f, 0 },
    { "Z", 'F', 80, 240, 1390, 2530, 70, 60, 180, 0.55f, 0, 0.65f, 0.03f, 5500, 900, 1, 8000, 1800, 0.3f, 0 },
    { "SH", 'F', 110, 300, 1840, 2750, 200, 100, 300, 0, 0, 1, 0, 2700, 450, 0.9f, 4200, 900, 0.55f, 0 },
    { "ZH", 'F', 80, 300, 1840, 2750, 70, 100, 300, 0.55f, 0, 0.65f, 0, 2700, 450, 0.9f, 4200, 900, 0.55f, 0 },
    { "H", 'A', 60, 500, 1500, 2500, 300, 150, 200, 0, 0.75f, 0, 0, 0, 0, 0, 0, 0, 0, 0 },
    { "_", 'P', 90, 500, 1500, 2500, 70, 100, 150, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 },
};

Seg fromPh(const Ph& p) {
    Seg s;
    std::snprintf(s.k, sizeof s.k, "%s", p.k);
    s.kind = p.kind; s.dur = p.dur;
    s.f1 = p.f1; s.f2 = p.f2; s.f3 = p.f3; s.b1 = p.b1; s.b2 = p.b2; s.b3 = p.b3;
    s.av = p.av; s.ah = p.ah; s.af = p.af; s.ab = p.ab;
    s.fp1 = p.fp1; s.bp1 = p.bp1; s.ap1 = p.ap1; s.fp2 = p.fp2; s.bp2 = p.bp2; s.ap2 = p.ap2;
    s.nasal = p.nasal;
    return s;
}

const std::map<std::string, Seg>& PH() {
    static const std::map<std::string, Seg> m = [] {
        std::map<std::string, Seg> p;
        for (const auto& e : TABLE) p[e.k] = fromPh(e);
        return p;
    }();
    return m;
}

const std::map<std::string, std::string>& DICT() {
    static const std::map<std::string, std::string> d = {
        { "the", "DH AX" }, { "a", "AX" }, { "i", "AY" }, { "you", "Y UW" }, { "to", "T UW" }, { "do", "D UW" }, { "of", "AX V" }, { "is", "IH Z" }, { "was", "W AA Z" },
        { "one", "W AH N" }, { "two", "T UW" }, { "hello", "H EH L OH" }, { "world", "W ER L D" }, { "love", "L AH V" }, { "my", "M AY" },
        { "computer", "K AX M P Y UW T ER" }, { "sound", "S AW N D" }, { "music", "M Y UW Z IH K" }, { "multi", "M AH L T IY" }, { "eighty", "EY T IY" },
        { "six", "S IH K S" }, { "we", "W IY" }, { "are", "AA R" }, { "what", "W AH T" }, { "your", "Y AO R" }, { "heart", "H AA R T" }, { "machine", "M AX SH IY N" },
        { "says", "S EH Z" }, { "said", "S EH D" }, { "nineteen", "N AY N T IY N" }, { "water", "W AO T ER" }, { "there", "DH EH R" }, { "their", "DH EH R" },
        { "here", "H IY R" }, { "come", "K AH M" }, { "some", "S AH M" }, { "voice", "V OY S" }, { "night", "N AY T" }, { "light", "L AY T" }, { "eye", "AY" },
        { "eyes", "AY Z" }, { "fire", "F AY ER" }, { "rain", "R EY N" }, { "and", "AE N D" }, { "be", "B IY" }, { "me", "M IY" }, { "he", "H IY" }, { "she", "SH IY" },
        { "no", "N OH" }, { "go", "G OH" }, { "so", "S OH" }, { "oh", "OH" }, { "ah", "AA" }, { "ooh", "UW" }, { "la", "L AA" }, { "dream", "D R IY M" },
        { "home", "H OH M" }, { "shadow", "SH AE D OH" }, { "drum", "D R AH M" }, { "drums", "D R AH M Z" }, { "rhythm", "R IH DH AX M" }, { "from", "F R AH M" },
        { "river", "R IH V ER" }, { "listen", "L IH S AX N" },
        // more of the words songs use
        { "in", "IH N" }, { "on", "AA N" }, { "it", "IH T" }, { "all", "AO L" }, { "for", "F AO R" }, { "with", "W IH TH" }, { "this", "DH IH S" },
        { "that", "DH AE T" }, { "have", "H AE V" }, { "give", "G IH V" }, { "live", "L IH V" }, { "know", "N OH" }, { "now", "N AW" }, { "how", "H AW" },
        { "out", "AW T" }, { "down", "D AW N" }, { "again", "AX G EH N" }, { "away", "AX W EY" }, { "baby", "B EY B IY" }, { "body", "B AA D IY" },
        { "only", "OH N L IY" }, { "every", "EH V R IY" }, { "time", "T AY M" }, { "life", "L AY F" }, { "sky", "S K AY" }, { "blue", "B L UW" },
        { "true", "T R UW" }, { "through", "TH R UW" }, { "though", "DH OH" }, { "thought", "TH AO T" }, { "should", "SH UH D" }, { "would", "W UH D" },
        { "could", "K UH D" }, { "were", "W ER" }, { "where", "W EH R" }, { "who", "H UW" }, { "why", "W AY" }, { "when", "W EH N" }, { "they", "DH EY" },
        { "them", "DH EH M" }, { "then", "DH EH N" }, { "than", "DH AE N" }, { "our", "AW ER" }, { "hour", "AW ER" }, { "feel", "F IY L" },
        { "heaven", "H EH V AX N" }, { "never", "N EH V ER" }, { "ever", "EH V ER" }, { "forever", "F AO R EH V ER" }, { "dance", "D AE N S" },
        { "move", "M UW V" }, { "space", "S P EY S" }, { "star", "S T AA R" }, { "stars", "S T AA R Z" }, { "electric", "IH L EH K T R IH K" },
        { "robot", "R OH B AA T" }, { "future", "F Y UW CH ER" }, { "radio", "R EY D IY OH" }, { "video", "V IH D IY OH" }, { "synthesizer", "S IH N TH AX S AY Z ER" },
        { "stellate", "S T EH L EY T" }, { "eight", "EY T" }, { "people", "P IY P AX L" }, { "little", "L IH T AX L" },
        { "world's", "W ER L D Z" }, { "don't", "D OH N T" }, { "can't", "K AE N T" }, { "i'm", "AY M" }, { "you're", "Y AO R" }, { "it's", "IH T S" },
        { "over", "OH V ER" }, { "under", "AH N D ER" }, { "into", "IH N T UW" }, { "want", "W AA N T" }, { "said", "S EH D" }, { "head", "H EH D" },
        { "goodbye", "G UH D B AY" }, { "good", "G UH D" }, { "sun", "S AH N" }, { "moon", "M UW N" }, { "sea", "S IY" }, { "see", "S IY" },
        { "free", "F R IY" }, { "tonight", "T AX N AY T" }, { "today", "T AX D EY" }, { "tomorrow", "T AX M AA R OH" }, { "words", "W ER D Z" },
        { "word", "W ER D" }, { "sing", "S IH NG" }, { "song", "S AO NG" }, { "long", "L AO NG" }, { "young", "Y AH NG" },
        // church Latin, for chant (DX is a tapped R)
        { "kyrie", "K IY DX IY EH" }, { "eleison", "EH L EY IY S AO N" }, { "christe", "K R IY S T EH" }, { "gloria", "G L AO DX IY AA" },
        { "excelsis", "EH K S CH EH L S IY S" }, { "deo", "D EH OH" }, { "agnus", "AA N Y UW S" }, { "dei", "D EH IY" }, { "qui", "K W IY" },
        { "tollis", "T OW L IY S" }, { "peccata", "P EH K AA T AA" }, { "mundi", "M UW N D IY" }, { "miserere", "M IY Z EH DX EH DX EH" },
        { "nobis", "N OW B IY S" }, { "dona", "D OW N AA" }, { "pacem", "P AA CH EH M" }, { "sanctus", "S AA NG K T UW S" },
        { "dominus", "D AO M IY N UW S" }, { "domine", "D AO M IY N EH" }, { "dominum", "D AO M IY N UW M" }, { "alleluia", "AA L EH L UW Y AA" },
        { "ave", "AA V EH" }, { "maria", "M AA DX IY AA" }, { "gratia", "G R AA T S IY AA" }, { "plena", "P L EH N AA" },
        { "benedictus", "B EH N EH D IY K T UW S" }, { "pater", "P AA T EH R" }, { "noster", "N AO S T EH R" }, { "requiem", "R EH K W IY EH M" },
        { "aeternam", "EH T EH R N AA M" }, { "amen", "AA M EH N" }, { "et", "EH T" }, { "spiritu", "S P IY DX IY T UW" }, { "sancto", "S AA NG K T OW" },
        { "patri", "P AA T R IY" }, { "filio", "F IY L IY OW" }, { "deus", "D EH UW S" }, { "lux", "L UW K S" }, { "te", "T EH" },
        { "pax", "P AA K S" }, { "vobis", "V OW B IY S" }, { "cum", "K UW M" }, { "laudamus", "L AW D AA M UW S" }, { "credo", "K R EH D OW" },
        { "unum", "UW N UW M" }, { "terra", "T EH DX AA" }, { "caeli", "CH EH L IY" }, { "hosanna", "OW S AA N AA" }, { "salve", "S AA L V EH" },
        { "regina", "R EH J IY N AA" }, { "sanctum", "S AA NG K T UW M" }, { "ora", "OW DX AA" }, { "pro", "P R OW" }, { "veni", "V EH N IY" },
    };
    return d;
}

void splitInto(std::vector<std::string>& out, const std::string& s) {
    size_t i = 0;
    while (i < s.size()) {
        while (i < s.size() && std::isspace((unsigned char)s[i])) ++i;
        size_t j = i;
        while (j < s.size() && !std::isspace((unsigned char)s[j])) ++j;
        if (j > i) out.push_back(s.substr(i, j - i));
        i = j;
    }
}

bool isVowel(char c) { return c == 'a' || c == 'e' || c == 'i' || c == 'o' || c == 'u'; }

const char* consonant(char c) {
    switch (c) {
    case 'a': return "AE"; case 'e': return "EH"; case 'i': return "IH"; case 'o': return "AA"; case 'u': return "AH";
    case 'b': return "B"; case 'd': return "D"; case 'f': return "F"; case 'g': return "G"; case 'h': return "H"; case 'j': return "J";
    case 'k': return "K"; case 'l': return "L"; case 'm': return "M"; case 'n': return "N"; case 'p': return "P"; case 'q': return "K";
    case 'r': return "R"; case 's': return "S"; case 't': return "T"; case 'v': return "V"; case 'w': return "W"; case 'z': return "Z";
    default: return nullptr;
    }
}

// letter-to-sound rules, as engine.js's letters()
std::vector<std::string> letters(const std::string& w, bool beforeE = false) {
    static const std::pair<const char*, const char*> rules[] = {
        { "tion", "SH AX N" }, { "igh", "AY" }, { "ch", "CH" }, { "sh", "SH" }, { "th", "TH" }, { "ph", "F" }, { "ng", "NG" }, { "ck", "K" }, { "qu", "K W" },
        { "wh", "W" }, { "ee", "IY" }, { "ea", "IY" }, { "oo", "UW" }, { "ou", "AW" }, { "ow", "OH" }, { "oi", "OY" }, { "oy", "OY" }, { "ai", "EY" }, { "ay", "EY" },
        { "er", "ER" }, { "ir", "ER" }, { "ur", "ER" }, { "ar", "AA R" }, { "or", "AO R" },
    };
    std::vector<std::string> out;
    size_t i = 0;
    const size_t L = w.size();
    while (i < L) {
        const char c = w[i], n = i + 1 < L ? w[i + 1] : 0;
        const bool magic = isVowel(c) && n != 0 && !isVowel(n) && i + 2 < L && w[i + 2] == 'e' && i + 3 == L;
        bool matched = false;
        for (const auto& r : rules) {
            const size_t rl = std::strlen(r.first);
            if (w.compare(i, rl, r.first) == 0) {
                splitInto(out, r.second);
                i += rl;
                matched = true;
                break;
            }
        }
        if (matched) continue;
        if (magic) {
            static const std::map<char, const char*> longV = { { 'a', "EY" }, { 'e', "IY" }, { 'i', "AY" }, { 'o', "OH" }, { 'u', "UW" } };
            out.push_back(longV.at(c));
            for (auto& p : letters(std::string(1, n), true)) out.push_back(p);
            i += 3;
            continue;
        }
        if (c == 'e' && i == L - 1 && i > 1) { ++i; continue; }
        if (c == 'y') { out.push_back(i == 0 ? "Y" : (L <= 3 ? "AY" : "IY")); ++i; continue; }
        if (c == 'c') {
            // engine.js reads a final c as S (''.includes quirk); a c before a magic e is soft, otherwise hard
            const bool soft = n == 'e' || n == 'i' || n == 'y' || (n == 0 && beforeE);
            out.push_back(soft ? "S" : "K");
            ++i;
            continue;
        }
        if (c == 'x') { out.push_back("K"); out.push_back("S"); ++i; continue; }
        const char* m = consonant(c);
        if (m != nullptr && !(!out.empty() && out.back() == m && !isVowel(c))) out.push_back(m);
        ++i;
    }
    return out;
}


// a stop: closure (silent, or a voice bar if voiced) at the place's locus, the burst, and for the
// unvoiced ones the aspiration (the following vowel's formants, filled in by finish())
void stop(const char* k, std::vector<Seg>& out) {
    struct Stop { const char* k; bool voiced; float f2, f3, close, burst, asp, fp1, bp1, ap1, fp2, bp2, ap2, ab; };
    static const Stop stops[] = {
        { "P", false, 1100, 2150, 60, 10, 45, 1200, 1500, 0.35f, 0, 0, 0, 0.6f },
        { "B", true, 1100, 2150, 50, 8, 0, 1200, 1500, 0.3f, 0, 0, 0, 0.45f },
        { "T", false, 1700, 2600, 55, 12, 50, 4500, 1200, 0.9f, 3000, 800, 0.3f, 0.15f },
        { "D", true, 1700, 2600, 45, 10, 0, 4500, 1200, 0.7f, 3000, 800, 0.25f, 0.1f },
        { "K", false, 1990, 2850, 60, 15, 55, 2300, 500, 1, 3300, 900, 0.4f, 0.05f },
        { "G", true, 1990, 2850, 50, 12, 0, 2300, 500, 0.75f, 3300, 900, 0.3f, 0.05f },
    };
    for (const auto& s : stops) {
        if (std::strcmp(s.k, k) != 0) continue;
        Seg c = PH().at("_");
        std::snprintf(c.k, sizeof c.k, "%s", k);
        c.kind = 'C';
        c.dur = s.close;
        c.f1 = s.voiced ? 200 : 300; c.f2 = s.f2; c.f3 = s.f3; c.b1 = 80; c.b2 = 120; c.b3 = 180;
        c.av = s.voiced ? 0.3f : 0; // the voice bar
        out.push_back(c);
        Seg b = c;
        b.kind = 'B';
        b.dur = s.burst;
        b.av = s.voiced ? 0.35f : 0;
        b.af = s.voiced ? 0.6f : 1;
        b.ab = s.ab; b.fp1 = s.fp1; b.bp1 = s.bp1; b.ap1 = s.ap1; b.fp2 = s.fp2; b.bp2 = s.bp2; b.ap2 = s.ap2;
        out.push_back(b);
        if (s.asp > 0) {
            Seg a = PH().at("H");
            std::snprintf(a.k, sizeof a.k, "%s", k);
            a.dur = s.asp;
            a.ah = 0.6f;
            out.push_back(a);
        }
        return;
    }
}

void expand(const std::string& code, std::vector<Seg>& out) {
    const auto& ph = PH();
    static const char* const stops[] = { "P", "B", "T", "D", "K", "G" };
    for (const char* s : stops) if (code == s) { stop(s, out); return; }
    if (code == "CH" || code == "J") {
        std::vector<Seg> st;
        stop(code == "CH" ? "T" : "D", st);
        out.push_back(st[0]);
        out.push_back(st[1]);
        Seg f = ph.at(code == "CH" ? "SH" : "ZH");
        std::snprintf(f.k, sizeof f.k, "%s", code.c_str());
        f.dur = code == "CH" ? 80.f : 60.f;
        out.push_back(f);
        return;
    }
    // diphthongs: a vowel and the glide to a second target
    struct Di { const char* k; const char* a; const char* b; float f1, f2; };
    static const Di di[] = {
        { "AY", "AA", "IY", 400, 1900 }, { "EY", "EH", "IY", 330, 2100 }, { "AW", "AA", "UW", 420, 940 },
        { "OY", "AO", "IY", 380, 1850 }, { "OH", "OW", "UW", 400, 880 },
    };
    for (const auto& d : di) {
        if (code != d.k) continue;
        Seg a = ph.at(d.a), b = ph.at(d.b);
        std::snprintf(a.k, sizeof a.k, "%s", d.k);
        std::snprintf(b.k, sizeof b.k, "%s", d.k);
        if (code == "EY") { a.f1 = 480; a.f2 = 1720; }
        if (code == "AW" || code == "AY") { a.f1 = 680; a.f2 = 1200; }
        b.f1 = d.f1; b.f2 = d.f2;
        b.kind = 'G';
        b.dur = 90;
        out.push_back(a);
        out.push_back(b);
        return;
    }
    auto p = ph.find(code);
    if (p != ph.end()) out.push_back(p->second);
}

// aspiration and H take the formants of what follows; pauses take their neighbours' (they are silent,
// and the transitions out of them should not sweep)
void finish(std::vector<Seg>& s) {
    // velars take their place from the vowel: the locus and the burst near its F2 (the velar pinch)
    for (size_t i = 0; i < s.size(); ++i) {
        Seg& g = s[i];
        if ((g.kind != 'C' && g.kind != 'B') || (g.k[0] != 'K' && g.k[0] != 'G') || g.k[1] != 0) continue;
        const Seg* v = nullptr;
        for (size_t j = i + 1; j < s.size() && v == nullptr; ++j) if (s[j].kind == 'V' || s[j].kind == 'S') v = &s[j];
        for (size_t j = i; j-- > 0 && v == nullptr;) if (s[j].kind == 'V' || s[j].kind == 'G') v = &s[j];
        if (v == nullptr) continue;
        const float f2 = std::clamp(v->f2 * 1.1f, 1200.f, 2600.f);
        g.f2 = f2;
        g.f3 = std::max(g.f3, f2 + 450);
        if (g.kind == 'B') { g.fp1 = f2; g.bp1 = 400; g.fp2 = f2 + 800; }
    }
    for (size_t i = s.size(); i-- > 0;) {
        Seg& g = s[i];
        if (g.kind != 'A' && g.kind != 'P') continue;
        const Seg* src = nullptr;
        if (i + 1 < s.size() && s[i + 1].kind != 'P') src = &s[i + 1];
        else if (g.kind == 'P' && i > 0) src = &s[i - 1];
        if (src == nullptr) continue;
        g.f1 = src->f1; g.f2 = src->f2; g.f3 = src->f3;
        if (g.kind == 'P') { g.b1 = src->b1; g.b2 = src->b2; g.b3 = src->b3; }
    }
}
} // namespace

const char* const VOWEL_ARC[5] = { "IY", "EH", "AA", "AO", "UW" };

bool phoneme(const std::string& k, Seg& out) {
    auto p = PH().find(k);
    if (p == PH().end()) return false;
    out = p->second;
    return true;
}

std::vector<std::string> wordPhonemes(const std::string& word) {
    std::string w;
    for (char c : word) {
        const char l = char(std::tolower((unsigned char)c));
        if ((l >= 'a' && l <= 'z') || l == '\'') w += l;
    }
    if (w.empty()) return {};
    auto d = DICT().find(w);
    if (d != DICT().end()) { std::vector<std::string> out; splitInto(out, d->second); return out; }
    std::string bare;
    for (char c : w) if (c != '\'') bare += c;
    return letters(bare);
}

std::vector<Seg> wordSegments(const std::string& word) {
    std::vector<Seg> out;
    for (const auto& p : wordPhonemes(word)) expand(p, out);
    finish(out);
    return out;
}

std::vector<std::string> lyricWords(const std::string& s) {
    std::vector<std::string> out;
    splitInto(out, s);
    return out;
}

} // namespace s88
