#include "Fonts88.h"
#include <algorithm>
#include <cctype>
#include <cstdlib>

#include "Fonts88Data.inc"

namespace s88m {

void double88(const BakedFont88& src, const char* name, DoubledFont88& out) {
    out.glyphs.clear();
    out.bits.clear();
    for (int k = 0; k < src.count; ++k) {
        const Glyph88& g = src.glyphs[k];
        Glyph88 d{ g.cp, g.adv64 * 2, g.left * 2, g.top * 2, g.w * 2, g.h * 2, static_cast<unsigned>(out.bits.size()) };
        const int sb = (g.w + 7) / 8, db = (d.w + 7) / 8;
        for (int y = 0; y < g.h; ++y) {
            std::vector<unsigned char> row(static_cast<size_t>(db), 0);
            const unsigned char* in = src.bits + g.off + static_cast<size_t>(y) * sb;
            for (int x = 0; x < g.w; ++x)
                if (in[x >> 3] & (0x80 >> (x & 7))) {
                    row[static_cast<size_t>((2 * x) >> 3)] |= static_cast<unsigned char>(0x80 >> ((2 * x) & 7));
                    row[static_cast<size_t>((2 * x + 1) >> 3)] |= static_cast<unsigned char>(0x80 >> ((2 * x + 1) & 7));
                }
            out.bits.insert(out.bits.end(), row.begin(), row.end()); // (each row twice)
            out.bits.insert(out.bits.end(), row.begin(), row.end());
        }
        out.glyphs.push_back(d);
    }
    out.font = BakedFont88{ name, src.px * 2, src.ascent * 2, src.descent * 2, out.glyphs.data(), src.count, out.bits.data() };
}

const BakedFont88& font88(int id) {
    if (id == F_DEP44) {
        static const DoubledFont88* d = [] { auto* p = new DoubledFont88; double88(*kBakedFonts[F_DEP22], "Departure Mono 44", *p); return p; }();
        return d->font;
    }
    return *kBakedFonts[(id >= 0 && id < F_DEP44) ? id : 0];
}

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
                                          { F_DEP22, F_PIX16B, -1, -1 }, { F_DEP22, F_SILK16, -1, -1 }, { F_SILK16, F_PIX16B, -1, -1 } };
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
    return px >= 33 ? F_DEP44 : px >= 16 ? F_DEP22 : F_DEP11;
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
