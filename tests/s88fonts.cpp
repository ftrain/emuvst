// The VDP-88's character ROM (src/machine/Fonts88.h): Departure Mono 44, which LO-RES's titles ask for at two dots a
// pixel, is not baked but made from the 22 with every pixel doubled. That is exact because the face is drawn on an
// 11-pixel grid: here the baked 22 is held to be the baked 11 doubled, glyph for glyph and bit for bit, so the 44 is
// what a bake at 44 would give. Also: a CSS size picks the face of that pixel size, and the 44 measures twice the 22.
#include "../src/machine/Fonts88.h"
#include <cstdio>
#include <cstring>
#include <string>

using namespace s88m;

namespace {
int failures = 0;
void check(bool ok, const std::string& what) { std::printf("%s %s\n", ok ? "ok  " : "FAIL", what.c_str()); if (!ok) ++failures; }

// the glyphs of a and b alike: the same codepoints, metrics and rows
int differing(const BakedFont88& a, const BakedFont88& b) {
    if (a.count != b.count) return a.count > b.count ? a.count : b.count;
    int n = 0;
    for (int k = 0; k < a.count; ++k) {
        const Glyph88 &g = a.glyphs[k], &h = b.glyphs[k];
        const size_t bytes = static_cast<size_t>((g.w + 7) / 8) * static_cast<size_t>(g.h);
        if (g.cp != h.cp || g.adv64 != h.adv64 || g.left != h.left || g.top != h.top || g.w != h.w || g.h != h.h || std::memcmp(a.bits + g.off, b.bits + h.off, bytes) != 0) ++n;
    }
    return n;
}
} // namespace

int main() {
    const BakedFont88 &d11 = font88(F_DEP11), &d22 = font88(F_DEP22), &d44 = font88(F_DEP44);
    DoubledFont88 twice;
    double88(d11, "Departure Mono 11, doubled", twice);
    const int n = differing(twice.font, d22);
    check(n == 0, "Departure Mono 22 as baked is the 11 with every pixel doubled (" + std::to_string(d11.count) + " glyphs, " + std::to_string(n) + " differ)");
    check(twice.font.px == d22.px && twice.font.ascent == d22.ascent && twice.font.descent == d22.descent, "and its size, ascent and descent are the 11's doubled");
    check(d44.px == 44 && d44.count == d22.count && d44.ascent == 2 * d22.ascent, "Departure Mono 44: " + std::to_string(d44.count) + " glyphs at 44");
    const BakedFont88* from = nullptr;
    const Glyph88* a22 = glyph88(F_DEP22, 'A', &from);
    const Glyph88* a44 = glyph88(F_DEP44, 'A', &from);
    check(a22 && a44 && a44->w == 2 * a22->w && a44->h == 2 * a22->h && a44->adv64 == 2 * a22->adv64 && from == &d44, "its A is the 22's, twice as wide and as tall");
    check(measure88(F_DEP44, "STELLATE 88") == 2 * measure88(F_DEP22, "STELLATE 88"), "a line in it measures twice the 22's");
    check(fontForCss("11px \"Departure Mono\", monospace") == F_DEP11 && fontForCss("22px \"Departure Mono\", monospace") == F_DEP22 && fontForCss("44px \"Departure Mono\", monospace") == F_DEP44, "11px, 22px and 44px pick the faces of those sizes");
    check(fontForCss("700 16px \"Pixelify Sans\", sans-serif") == F_PIX16B && fontForCss("8px \"Silkscreen\", monospace") == F_SILK8, "the other faces as they were");
    std::printf(failures ? "%d FAILED\n" : "all passed\n", failures);
    return failures ? 1 : 0;
}
