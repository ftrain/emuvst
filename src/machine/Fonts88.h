// The VDP-88's character ROM: Departure Mono, Silkscreen and Pixelify Sans (all SIL OFL), baked to 1-bit glyphs at
// the sizes DMAOS draws (tools/bake_fonts.sh, tools/fontbake.cpp -> Fonts88Data.inc). Text is exact pixels.
#pragma once
#include <cstdint>
#include <string>

struct Glyph88 {
    int cp;      // codepoint
    int adv64;   // advance, 1/64 px
    int left;    // from the pen to the bitmap's left edge
    int top;     // from the baseline to the bitmap's top row (negative: above)
    int w, h;    // bitmap size (0: a blank, like the space)
    unsigned off; // its rows in bits[], MSB first, each row padded to bytes
};
struct BakedFont88 {
    const char* name;
    int px, ascent, descent;
    const Glyph88* glyphs;
    int count;
    const unsigned char* bits;
};

namespace s88m {

enum FontId { F_DEP11, F_DEP22, F_SILK8, F_SILK16, F_PIX16B, F_COUNT };

const BakedFont88& font88(int id);
// a glyph of font id, or of the other fonts when it has none (as a browser falls back), or '?'
const Glyph88* glyph88(int id, int cp, const BakedFont88** from);
// the font for a CSS font string ("700 16px "Pixelify Sans", sans-serif"): the family and size DMAOS asks for
int fontForCss(const std::string& css);
// the width of a UTF-8 string, px (as measureText gives it)
double measure88(int id, const std::string& utf8);
// the next codepoint of a UTF-8 string (advances i)
int nextCodepoint(const std::string& s, size_t& i);

} // namespace s88m
