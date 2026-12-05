#include "Fonts88.h"
#include <algorithm>
#include <cctype>
#include <cstdlib>

#include "Fonts88Data.inc"

namespace s88m {

const BakedFont88& font88(int id) { return *kBakedFonts[(id >= 0 && id < F_COUNT) ? id : 0]; }

static const Glyph88* find(const BakedFont88& f, int cp) {
    const Glyph88* b = f.glyphs;
    const Glyph88* e = f.glyphs + f.count;
    const Glyph88* g = std::lower_bound(b, e, cp, [](const Glyph88& a, int c) { return a.cp < c; });
    return (g != e && g->cp == cp) ? g : nullptr;
}

const Glyph88* glyph88(int id, int cp, const BakedFont88** from) {
    const BakedFont88& f = font88(id);
    if (const Glyph88* g = find(f, cp)) { *from = &f; return g; }
    // the browser's fallback: another of the machine's fonts at a size near this one's
    static const int near[F_COUNT][4] = { { F_SILK8, F_PIX16B, -1, -1 }, { F_SILK16, F_PIX16B, -1, -1 }, { F_DEP11, F_PIX16B, -1, -1 },
                                          { F_DEP22, F_PIX16B, -1, -1 }, { F_DEP22, F_SILK16, -1, -1 } };
    for (int k = 0; k < 4 && near[id][k] >= 0; ++k)
        if (const Glyph88* g = find(font88(near[id][k]), cp)) { *from = &font88(near[id][k]); return g; }
    *from = &f;
    return find(f, '?');
}

int fontForCss(const std::string& css) {
    int px = 11;
    for (size_t i = 0; i + 2 < css.size(); ++i)
        if (css.compare(i, 2, "px") == 0) {
            size_t j = i;
            while (j > 0 && (std::isdigit(static_cast<unsigned char>(css[j - 1])) || css[j - 1] == '.')) --j;
            if (j < i) { px = std::atoi(css.c_str() + j); break; }
        }
    if (css.find("Silkscreen") != std::string::npos) return px >= 12 ? F_SILK16 : F_SILK8;
    if (css.find("Pixelify") != std::string::npos) return F_PIX16B;
    return px >= 16 ? F_DEP22 : F_DEP11;
}

int nextCodepoint(const std::string& s, size_t& i) {
    const unsigned char c = static_cast<unsigned char>(s[i++]);
    if (c < 0x80) return c;
    int n = c >= 0xF0 ? 3 : c >= 0xE0 ? 2 : 1;
    int cp = c & (0x3F >> n);
    while (n-- > 0 && i < s.size()) cp = (cp << 6) | (static_cast<unsigned char>(s[i++]) & 0x3F);
    return cp;
}

double measure88(int id, const std::string& s) {
    int w64 = 0;
    for (size_t i = 0; i < s.size();) {
        const BakedFont88* f;
        if (const Glyph88* g = glyph88(id, nextCodepoint(s, i), &f)) w64 += g->adv64;
    }
    return w64 / 64.0;
}

} // namespace s88m
