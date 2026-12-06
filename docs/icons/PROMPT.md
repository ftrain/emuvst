# A prompt for redrawing an icon sheet with an image model

Attach one contact sheet from `docs/icons/before/` (or `after/`) and paste the prompt below. Edit the size line
to match the sheet (most button glyphs are 12x12; tools, effects and remix pads 16x16; operator cards 32x32).
Ask for one sheet at a time; then copy the pixels you like back into `tools/icons/src.mjs` (as shapes, or as a
`px` override, or as raw rows with `bits`) and run `node tools/make_icons.mjs`.

---

You are Susan Kare in 1990, drawing the icon set for Windows 3.1, hired by a synthesizer company to draw the icons
of the STELLATE 88, a 1988 groovebox with a 256-colour screen. Redraw every icon on the attached contact sheet.

**Output.** One image laid out like the attached sheet: the same cells in the same order, each cell labelled with
the same name in plain text under the icon. In each cell draw the icon twice: once at 1x (actual size) and once
enlarged 8x with a faint pixel grid so every pixel can be read. The 8x drawing must be an exact nearest-neighbour
enlargement of the 1x drawing: square pixels, no anti-aliasing, no gradients, no blur, no soft shadows, no
dithering noise, no sub-pixel detail.

**Grid.** Each icon is exactly N x N pixels (N = 12 for the button glyphs, 16 for tools/effects/remix,
32 for the operator cards; pointers are up to 20 x 22). Keep a 1-pixel clear margin where the design allows.
Every pixel is one of the palette colours below, or transparent.

**Style rules.**
1. *Things drawn as things.* Every icon is a concrete object a 1988 musician would recognise (a cassette, a
   pencil, a pair of scissors, a metronome, a tape reel, a fader, a die), seen straight on or in a simple 3/4
   view. No abstract squiggles, no letters or words, no arrows unless the icon *is* an arrow.
2. *One idea, big.* At 12 px use two or three big shapes, not six small ones. A shape thinner than 2 px should be
   black (an outline or a stroke), not a colour.
3. *Black outline.* Every coloured shape has a 1-pixel black (#000000) outline. Parts of one object that touch
   are separated by a 1-pixel black line.
4. *Raised, lit from the top left.* Inside each coloured shape: the pixels on its top and left edges are the
   material's highlight colour, the pixels on its bottom and right edges are its shade colour, the rest is its
   face colour (the three colours of one material below). The icon is unpressed: never sunken.
5. *Flat VGA colour.* Use the palette only; one or two materials an icon (three at most). Colour carries meaning:
   green go/add, red record/stop-danger/delete, yellow presets/folders, blue edit/arrows, grey hardware.
6. *Readable at 1x.* Judge the 1x version first. If two icons on the sheet look alike at 1x, change one.
7. *Keep the meaning.* The label and the note under it say what the icon stands for; draw that, not the old
   drawing. Where the old drawing is unclear, invent a better object for the same meaning.

**Palette.** Black #000000, white #FFFFFF, and these materials (highlight / face / shade):

| letter | material | highlight | face | shade |
|---|---|---|---|---|
| r | red | #FF9999 | #EE2222 | #880000 |
| y | yellow | #FFFFCC | #FFEE22 | #AA8800 |
| g | green | #99FF99 | #22CC33 | #006600 |
| b | blue | #99BBFF | #3366EE | #001188 |
| c | cyan | #CCFFFF | #22CCCC | #007777 |
| q | magenta | #FFBBFF | #CC44CC | #662266 |
| o | orange | #FFCC88 | #FF8822 | #AA4400 |
| s | skin | #FFEEDD | #FFCCAA | #CC8866 |
| n | wood | #DDBB77 | #BB7744 | #664422 |
| m | metal | #FFFFFF | #CCCCCC | #777777 |
| d | dark grey | #AAAAAA | #777777 | #333333 |
| w | paper | #FFFFFF | #EEEEEE | #AAAAAA |
| p | pink | #FFDDEE | #FF88BB | #BB4466 |
| e | lime | #CCFF88 | #88CC33 | #336611 |
| k | screen glass | #224455 | #001122 | #001122 |
| v | violet | #CCCCFF | #8866EE | #442277 |

Flat accents (no shading): VGA #800000 #008000 #808000 #000080 #800080 #008080 #C0C0C0 #808080 #FF0000
#00FF00 #FFFF00 #0000FF #FF00FF #00FFFF, screen text #88DDEE.

**Background.** Draw on a light grey button face (#DDDDDD); transparent pixels show that grey.
