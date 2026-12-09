#!/bin/sh
# Bakes the STELLATE 88's three OFL pixel fonts into the VDP-88's bitmap fonts: src/machine/Fonts88Data.inc (checked in,
# so a build needs neither Python nor the fonts' outlines). The sizes are DMAOS's (ui/os/toolkit/gfx.js G.FONTS):
# Departure Mono 11 and 22, Silkscreen 8 and 16, Pixelify Sans 16 at weight 700 (an instance of the variable font,
# made with fontTools: pip install fonttools).
#   tools/bake_fonts.sh [build dir, default build]      (needs the s88fontbake target: cmake --build build --target s88fontbake)
set -e
cd "$(dirname "$0")/.."
BUILD=${1:-build}
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
python3 -c "
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
instancer.instantiateVariableFont(TTFont('ui/fonts/PixelifySans.ttf'), {'wght': 700}).save('$TMP/PixelifySans-Bold.ttf')"
"$BUILD/s88fontbake" src/machine/Fonts88Data.inc \
  dep11:tests/ui/fonts/DepartureMono-Regular.otf:11 dep22:tests/ui/fonts/DepartureMono-Regular.otf:22 \
  silk8:ui/fonts/Silkscreen-Regular.ttf:8 silk16:ui/fonts/Silkscreen-Regular.ttf:16 \
  pix16b:"$TMP/PixelifySans-Bold.ttf":16
echo "wrote src/machine/Fonts88Data.inc"
