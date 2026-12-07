// Text to speech for the formant choir: words to phonemes (a dictionary, then letter-to-sound rules),
// and phonemes to Klatt targets (Seg) with the stops split into closure, burst and aspiration.
// The targets follow Klatt (1980) and Peterson & Barney's male averages; the choir scales the tract.
#include "Model.h"
#include "Words.h"
#include <algorithm>
#include <cctype>
#include <cstdio>
#include <cstring>
#include <map>

namespace s88 {

namespace {
struct PhRow {
    const char* k;
    char kind;
    float dur, f1, f2, f3, b1, b2, b3, av, ah, af, ab, fp1, bp1, ap1, fp2, bp2, ap2, nasal;
};
// name kind dur | F1 F2 F3 | B1 B2 B3 | AV AH AF AB | FP1 BP1 AP1 | FP2 BP2 AP2 | nasal
const PhRow TABLE[] = {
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

Seg fromPh(const PhRow& p) {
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
    std::vector<std::string> out;
    for (const Ph& p : pronounce(word, LANG_EN).ph) out.push_back(phoneName(p.ph));
    return out;
}

std::vector<Seg> wordSegments(const std::string& word) {
    const auto line = singLine({ SungIn { word, "" } }, LANG_EN);
    return line.empty() ? std::vector<Seg> {} : eventSegs(line[0].ev);
}

std::vector<std::string> lyricWords(const std::string& s) { return lyricTokens(s); }

// the Klatt targets an event is sung with (today's synthesis): its code in the table above
static std::string segCode(const SungEvent& e) {
    switch (e.ph) {
    case PH_AH: return e.stress == 0 ? "AX" : "AH";
    case PH_OW: return "OH"; // (a diphthong, to UW)
    case PH_O: return "OW";  // (the pure O: the table's OW holds)
    case PH_E: return "EH";
    case PH_RR: return "DX";
    case PH_Q: return "_";
    case PH_HH: return "H";
    case PH_JH: return "J";
    case PH_NONE: return "_";
    default: return phoneName(e.ph);
    }
}

std::vector<Seg> eventSegs(const std::vector<SungEvent>& ev) {
    std::vector<Seg> out;
    for (const SungEvent& e : ev) {
        const size_t a = out.size();
        expand(segCode(e), out);
        const bool cons = !phoneVowel(e.ph) && e.ph != PH_NONE;
        // a stressed syllable's consonants come stronger and a little longer; an unstressed one's softer and shorter
        float kd = 1, ka = 1;
        if (cons && (e.flags & PF_ONSET)) { if (e.stress == 1) { kd = 1.15f; ka = 1.25f; } else if (e.stress == 0) { kd = 0.85f; ka = 0.8f; } }
        if (e.flags & PF_LONG) kd *= 1.6f;
        for (size_t k = a; k < out.size(); ++k) {
            Seg& g = out[k];
            g.dur *= kd;
            if (ka != 1) { g.af = std::min(1.f, g.af * ka); g.ab = std::min(1.f, g.ab * ka); g.ah = std::min(1.f, g.ah * ka); g.ap1 = std::min(1.f, g.ap1 * ka); g.ap2 = std::min(1.f, g.ap2 * ka); }
        }
    }
    finish(out);
    return out;
}

float phoneMs(int ph, int stress) {
    SungEvent e;
    e.ph = uint8_t(ph); e.stress = uint8_t(stress); e.flags = phoneVowel(ph) ? PF_NUCLEUS : PF_ONSET;
    std::vector<Seg> s;
    expand(segCode(e), s);
    float ms = 0;
    for (const Seg& g : s) ms += g.dur;
    if (!phoneVowel(ph) && ph != PH_NONE) ms *= stress == 1 ? 1.15f : stress == 0 ? 0.85f : 1.f;
    return ms;
}

} // namespace s88
