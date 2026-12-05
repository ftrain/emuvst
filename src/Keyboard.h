#pragma once
// A clickable Commodore 64 keyboard drawn like the original breadbin: dark
// brown keys, tan function keys, and the PETSCII graphics on the key fronts,
// read from the real KERNAL (keyboard tables) and character ROMs.
//
// Hold the mouse on a key to hold it. SHIFT, C= and CTRL latch until the next
// key is released; SHIFT LOCK locks. The top or left half of a CRSR key goes
// up or left, which on a real C64 takes SHIFT. There's also a modern set of
// arrow keys, which isn't on a real C64: each one goes its own way.
#include "Machine.h"
#include <juce_gui_basics/juce_gui_basics.h>
#include <functional>
#include <map>
#include <set>
#include <string_view>

class Keyboard : public juce::Component {
public:
    Keyboard(const void* kernalRom, const void* charRom, std::function<void(int, bool)> sendKey)
        : kernal(static_cast<const uint8_t*>(kernalRom)), chargen(static_cast<const uint8_t*>(charRom)),
          send(std::move(sendKey)) {
        const auto utf8 = [](const char* text) { return juce::String::fromUTF8(text); };
        const juce::String colours[] = { "BLK", "WHT", "RED", "CYN", "PUR", "GRN", "BLU", "YEL", "RVS ON", "RVS OFF" };
        row = 0, x = 0;
        petscii(0x5F, 0x04); // ←
        for (int i = 0; i < 10; ++i) petscii("1234567890"[i], "1234567890"[i], colours[i]);
        petscii('+'); petscii('-'); petscii(0x5C, '~'); // £
        special("CLR\nHOME", 0x0C); special("INST\nDEL", 0x01);
        row = 1, x = 0;
        special("CTRL", 0x0E, 1.5f);
        for (char c : std::string_view("QWERTYUIOP@*")) petscii(c);
        petscii(0x5E, Machine::keyUpArrow);
        special("RESTORE", 0xFF, 1.5f);
        row = 2, x = 0;
        special("RUN\nSTOP", 0x03); special("SHIFT\nLOCK", Machine::keyShiftLock);
        for (char c : std::string_view("ASDFGHJKL:;=")) petscii(c);
        special("RETURN", 0x0D, 2.0f);
        row = 3, x = 0;
        special({}, 0x0F); // C=, the logo is drawn
        special("SHIFT", Machine::keyShift, 1.5f);
        for (char c : std::string_view("ZXCVBNM,./")) petscii(c);
        special("SHIFT", Machine::keyShift, 1.5f);
        special(utf8("\xe2\x86\x91\nCRSR\n\xe2\x86\x93"), 0x0A);
        special(utf8("\xe2\x86\x90 CRSR \xe2\x86\x92"), 0x09);
        row = 4, x = spaceX;
        special({}, 0x20, spaceWidth); // space
        x = arrowsX; // arrow keys: left, up, down, right
        arrow(0x08, 0); arrow(0x0B, 1); arrow(0x0A, 3); arrow(0x09, 2);
        for (row = 0; row < 4; ++row) { // f1/f2 .. f7/f8
            x = fkeysX;
            special("f" + juce::String(2 * row + 1), 0xF1 + 2 * row, 1.5f);
            keys.back().front = "f" + juce::String(2 * row + 2);
            keys.back().fkey = true;
        }
        setMouseClickGrabsKeyboardFocus(false);
    }

    void paint(juce::Graphics& g) override {
        const float u = unit();
        g.setGradientFill({ juce::Colour(0xffc8bca2), 0, 0, juce::Colour(0xffad9f83), 0, float(getHeight()), false });
        g.fillAll();
        g.setColour(juce::Colour(0xff221c17)); // the dark well the keys sit in
        for (auto well : { area(0, 0, 16, 4), area(spaceX, 4, spaceWidth, 1), area(arrowsX, 4, 4, 1), area(fkeysX, 0, 1.5f, 4) })
            g.fillRoundedRectangle(well.expanded(u * 0.06f), u * 0.1f);
        drawBadge(g, area(0.1f, 4, spaceX - 0.35f, 1).reduced(u * 0.06f, u * 0.2f));
        drawPowerLight(g, area(fkeysX, 4, 1.5f, 1));
        g.setImageResamplingQuality(juce::Graphics::lowResamplingQuality);
        for (size_t i = 0; i < keys.size(); ++i) {
            const auto& key = keys[i];
            const bool held = int(i) == pressedKey || latched.count(key.code) > 0
                           || (key.code == Machine::keyShiftLock && shiftLocked);
            drawKey(g, key, held);
        }
    }

    void mouseDown(const juce::MouseEvent& e) override {
        if (auto* parent = getParentComponent()) parent->grabKeyboardFocus();
        for (size_t i = 0; i < keys.size(); ++i) {
            const auto cell = bounds(keys[i]);
            if (!cell.contains(e.position)) continue;
            int code = keys[i].code;
            if (code == Machine::keyShiftLock) {
                shiftLocked = !shiftLocked;
                send(code, shiftLocked);
            } else if (code == Machine::keyShift || code == 0x0F || code == 0x0E) { // SHIFT, C=, CTRL
                const bool on = latched.insert(code).second;
                if (!on) latched.erase(code);
                send(code, on);
            } else {
                if (code == 0x0A && e.position.y < cell.getCentreY()) code = 0x0B; // CRSR up
                if (code == 0x09 && e.position.x < cell.getCentreX()) code = 0x08; // CRSR left
                pressedKey = int(i);
                pressedCode = code;
                send(code, true);
            }
            repaint();
            return;
        }
    }

    void mouseUp(const juce::MouseEvent&) override {
        if (pressedKey < 0) return;
        send(pressedCode, false); // then let go of the latched SHIFT, C= and CTRL
        for (int code : latched) send(code, false);
        pressedKey = -1;
        latched.clear();
        repaint();
    }

private:
    static constexpr float spaceX = 3.0f, spaceWidth = 8.6f, arrowsX = 12.0f, fkeysX = 16.6f, unitsWide = 18.1f, margin = 10.0f;

    struct Key {
        int code, row;
        float x, width;
        juce::String legend, front;  // top face, front face
        int glyphs[2] = { -1, -1 };  // PETSCII on the front face: with C= (left), with SHIFT (right)
        bool fkey = false;
        int arrow = -1;              // an arrow key: left, up, right, down
    };

    void arrow(int code, int direction) {
        special({}, code);
        keys.back().arrow = direction;
    }

    void special(juce::String legend, int code, float width = 1.0f) {
        keys.push_back({ code, row, x, width, std::move(legend), {} });
        x += width;
    }

    // A character key: what SHIFT and C= make of it comes from the KERNAL's tables.
    void petscii(int petsciiCode, int code = -1, juce::String front = {}) {
        const uint8_t* plain = table(0);
        const int scan = int(std::find(plain, plain + 64, petsciiCode) - plain);
        const int shifted = table(1)[scan], cbm = table(2)[scan];
        const auto name = [](int p) {
            return p == 0x5C ? juce::String::fromUTF8("\xc2\xa3") : p == 0x5E ? juce::String::fromUTF8("\xe2\x86\x91")
                 : p == 0x5F ? juce::String::fromUTF8("\xe2\x86\x90") : juce::String::charToString(juce::juce_wchar(p));
        };
        const bool symbolAbove = shifted != petsciiCode && ((shifted > 0x20 && shifted < 0x40) || shifted == 0x5B || shifted == 0x5D);
        special(symbolAbove ? name(shifted) + "\n" + name(petsciiCode) : name(petsciiCode), code < 0 ? petsciiCode : code);
        keys.back().front = std::move(front);
        keys.back().glyphs[0] = cbm >= 0xA0 && cbm != shifted ? cbm : -1;
        keys.back().glyphs[1] = shifted >= 0xA0 ? shifted : -1;
    }

    // The KERNAL's keyboard decode tables, by scan code: plain, SHIFT, C=, CTRL.
    const uint8_t* table(int which) const {
        const int addr = kernal[0x0B79 + 2 * which] | kernal[0x0B7A + 2 * which] << 8;
        return kernal + (addr - 0xE000);
    }

    // A PETSCII character as an 8x8 image from the character ROM, cached.
    const juce::Image& glyph(int p) {
        auto& image = glyphs[p];
        if (image.isNull()) {
            const int screen = p >= 0xE0 ? p - 0x80 : p >= 0xC0 ? p - 0x80 : p >= 0xA0 ? p - 0x40 : p;
            image = juce::Image(juce::Image::ARGB, 8, 8, true);
            for (int py = 0; py < 8; ++py)
                for (int px = 0; px < 8; ++px)
                    if (chargen[screen * 8 + py] & (0x80 >> px)) image.setPixelAt(px, py, juce::Colours::white);
        }
        return image;
    }

    float unit() const {
        return std::min((float(getWidth()) - 2 * margin) / unitsWide, (float(getHeight()) - 2 * margin) / 5.0f);
    }
    juce::Rectangle<float> area(float kx, float krow, float kw, float rows) const {
        const float u = unit(), left = (float(getWidth()) - unitsWide * u) / 2, top = (float(getHeight()) - 5 * u) / 2;
        return { left + kx * u, top + krow * u, kw * u, rows * u };
    }
    juce::Rectangle<float> bounds(const Key& key) const { return area(key.x, float(key.row), key.width, 1); }

    void drawKey(juce::Graphics& g, const Key& key, bool held) {
        const float u = unit();
        const auto cell = bounds(key).reduced(u * 0.045f);
        const juce::Colour skirt(key.fkey ? 0xff8d7c5f : 0xff2e261f), top(key.fkey ? 0xffcfbe9b : 0xff5a4c40);
        const juce::Colour ink = held ? juce::Colour(0xff8f86e6) : key.fkey ? juce::Colour(0xff2b231c) : juce::Colour(0xfff4efe3);
        g.setColour(skirt);
        g.fillRoundedRectangle(cell, u * 0.1f);

        // the top face sits back from the front edge, and drops when the key is down
        const float frontHeight = cell.getHeight() * 0.3f;
        auto face = cell.withTrimmedBottom(frontHeight).reduced(u * 0.07f, 0).withTrimmedTop(u * 0.035f);
        const float shade = held ? 0.25f : 0.0f;
        if (held) face = face.translated(0, u * 0.06f);
        g.setGradientFill({ top.brighter(0.18f - shade), face.getX(), face.getY(), top.darker(0.08f + shade),
                            face.getX(), face.getBottom(), false });
        g.fillRoundedRectangle(face, u * 0.08f);

        g.setColour(ink);
        if (key.code == 0x0F) drawLogo(g, face.getCentre(), face.getHeight() * 0.62f, ink, ink, ink);
        if (key.arrow >= 0) {
            const float r = u * 0.12f;
            juce::Path triangle;
            triangle.addTriangle(-r, r * 0.85f, r, r * 0.85f, 0, -r * 0.85f); // pointing up
            const float turn = juce::MathConstants<float>::halfPi * float(key.arrow - 1);
            g.fillPath(triangle, juce::AffineTransform::rotation(turn).translated(face.getCentre()));
        }
        const auto lines = juce::StringArray::fromLines(key.legend);
        const bool symbols = key.legend.length() == 3 && lines.size() == 2; // e.g. ! over 1
        const float size = key.legend.length() == 1 ? 0.36f : symbols ? 0.26f : key.fkey ? 0.32f : 0.19f;
        g.setFont(juce::Font(juce::FontOptions(u * size, juce::Font::bold)));
        g.drawFittedText(key.legend, face.reduced(u * 0.03f, 0).toNearestInt(), juce::Justification::centred, 3, 0.6f);

        // the front face: PETSCII graphics, colour names or the shifted function key
        auto front = cell.withTop(cell.getBottom() - frontHeight).reduced(u * 0.08f, u * 0.02f);
        g.setColour(ink.withAlpha(0.85f));
        if (key.glyphs[0] >= 0 || key.glyphs[1] >= 0) {
            const float size8 = std::max(8.0f, std::floor(front.getHeight() * 0.85f / 8.0f) * 8.0f);
            for (int side = 0; side < 2; ++side) {
                if (key.glyphs[side] < 0) continue;
                const bool both = key.glyphs[0] >= 0 && key.glyphs[1] >= 0;
                const float cx = front.getX() + front.getWidth() * (!both ? 0.5f : side == 0 ? 0.3f : 0.7f);
                const juce::Rectangle<float> box(std::round(cx - size8 / 2), std::round(front.getCentreY() - size8 / 2), size8, size8);
                g.drawImage(glyph(key.glyphs[side]), box, juce::RectanglePlacement::stretchToFit, true);
            }
        } else if (key.front.isNotEmpty()) {
            g.setFont(juce::Font(juce::FontOptions(u * (key.fkey ? 0.2f : 0.15f), juce::Font::bold)));
            g.drawFittedText(key.front, front.toNearestInt(), juce::Justification::centred, 1, 0.6f);
        }
    }

    // The Commodore logo: a thick C open to the right, and two flags in the gap.
    static void drawLogo(juce::Graphics& g, juce::Point<float> c, float size, juce::Colour ring,
                         juce::Colour upper, juce::Colour lower) {
        const float thick = size * 0.22f, radius = size * 0.5f - thick / 2, gap = 0.75f;
        const float halfPi = juce::MathConstants<float>::halfPi, twoPi = juce::MathConstants<float>::twoPi;
        juce::Path arc;
        arc.addCentredArc(c.x, c.y, radius, radius, 0, halfPi + gap, halfPi + twoPi - gap, true);
        g.setColour(ring);
        g.strokePath(arc, juce::PathStrokeType(thick, juce::PathStrokeType::mitered, juce::PathStrokeType::butt));
        const float left = c.x + size * 0.03f, right = c.x + size * 0.5f, h = size * 0.17f, mid = size * 0.025f;
        juce::Path top, bottom;
        top.addQuadrilateral(left, c.y - mid - h, right, c.y - mid - h, right - h, c.y - mid, left, c.y - mid);
        bottom.addQuadrilateral(left, c.y + mid, right - h, c.y + mid, right, c.y + mid + h, left, c.y + mid + h);
        g.setColour(upper);
        g.fillPath(top);
        g.setColour(lower);
        g.fillPath(bottom);
    }

    void drawBadge(juce::Graphics& g, juce::Rectangle<float> badge) {
        g.setColour(juce::Colour(0xff1b1714));
        g.fillRoundedRectangle(badge, badge.getHeight() * 0.18f);
        g.setColour(juce::Colour(0xff8a8378));
        g.drawRoundedRectangle(badge, badge.getHeight() * 0.18f, 1.0f);
        const float h = badge.getHeight();
        drawLogo(g, { badge.getX() + h * 0.6f, badge.getCentreY() }, h * 0.62f, juce::Colour(0xffe8e4dc),
                 juce::Colour(0xff3f6fd8), juce::Colour(0xffd8453b));
        g.setColour(juce::Colour(0xffe8e4dc));
        g.setFont(juce::Font(juce::FontOptions(h * 0.42f)));
        g.drawFittedText("commodore 64", badge.withTrimmedLeft(h * 1.1f).toNearestInt(), juce::Justification::centredLeft, 1, 0.7f);
    }

    void drawPowerLight(juce::Graphics& g, juce::Rectangle<float> cell) {
        const float r = unit() * 0.08f;
        const auto led = juce::Point<float>(cell.getCentreX(), cell.getY() + cell.getHeight() * 0.38f);
        g.setGradientFill({ juce::Colour(0x90ff4030), led, juce::Colour(0x00ff4030), led.translated(r * 3.5f, 0), true });
        g.fillEllipse(juce::Rectangle<float>(r * 7, r * 7).withCentre(led));
        g.setColour(juce::Colour(0xffff3b2a));
        g.fillEllipse(juce::Rectangle<float>(r * 2, r * 2).withCentre(led));
        g.setColour(juce::Colour(0xff5b4f41));
        g.setFont(juce::Font(juce::FontOptions(unit() * 0.17f, juce::Font::bold)));
        g.drawText("POWER", cell.withTop(led.y + r * 2).withHeight(unit() * 0.25f), juce::Justification::centred);
    }

    const uint8_t* kernal;
    const uint8_t* chargen;
    std::function<void(int, bool)> send;
    std::vector<Key> keys;
    std::map<int, juce::Image> glyphs;
    int row = 0;
    float x = 0;
    int pressedKey = -1, pressedCode = 0;
    std::set<int> latched;
    bool shiftLocked = false;
};
