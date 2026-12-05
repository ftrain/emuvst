// EmuVST: a synth plugin that is a Commodore 64 running MIDI software. Host
// MIDI goes into an emulated MIDI cartridge, the SID's output comes back out.
#include "BinaryData.h"
#include "Machine.h"
#include <juce_audio_utils/juce_audio_utils.h>

namespace {
struct App { const char* name; const char* data; int size; };
const App apps[] = {
    { "Cynthcart (Paul Slocum)", BinaryData::cynthcart_prg, BinaryData::cynthcart_prgSize },
    { "SID303 acid bass (SidSynth)", BinaryData::sid303_prg, BinaryData::sid303_prgSize },
    { "SID101 lead synth (SidSynth)", BinaryData::sid101_prg, BinaryData::sid101_prgSize },
};
constexpr int numApps = int(std::size(apps));
const Machine::Roms roms { BinaryData::kernal_rom, BinaryData::basic_rom, BinaryData::chargen_rom };
constexpr int screenPixels = Machine::screenWidth * Machine::screenHeight;
} // namespace

class Processor : public juce::AudioProcessor {
public:
    Processor() : AudioProcessor(BusesProperties().withOutput("Output", juce::AudioChannelSet::stereo())) {
        load(0);
    }

    // Boots a fresh C64 with a bundled app (index) or a user PRG (index -1),
    // then swaps it in. The old machine keeps playing while the new one boots.
    void load(int index, juce::MemoryBlock prg = {}, juce::String name = {}) {
        if (index >= 0) prg = juce::MemoryBlock(apps[index].data, size_t(apps[index].size));
        auto m = std::make_unique<Machine>(roms, static_cast<const uint8_t*>(prg.getData()), prg.getSize());
        m->setSampleRate(getSampleRate() > 0 ? getSampleRate() : 44100.0);
        const bool model = sid8580;
        m->setSidModel(model);
        {
            const juce::SpinLock::ScopedLockType lock(machineLock);
            std::swap(machine, m);
            appliedSid8580 = model;
        }
        appIndex = index;
        userPrg = index < 0 ? prg : juce::MemoryBlock();
        userName = index < 0 ? name : juce::String();
    }

    void pushKey(int c64Key, bool down) { // GUI thread -> audio thread
        const auto scope = keyFifo.write(1);
        if (scope.blockSize1 > 0) keyEvents[size_t(scope.startIndex1)] = c64Key | (down ? 0x100 : 0);
    }

    void prepareToPlay(double sampleRate, int) override {
        const juce::SpinLock::ScopedLockType lock(machineLock);
        machine->setSampleRate(sampleRate);
    }
    void releaseResources() override {}
    bool isBusesLayoutSupported(const BusesLayout& l) const override {
        return l.getMainOutputChannelSet() == juce::AudioChannelSet::mono()
            || l.getMainOutputChannelSet() == juce::AudioChannelSet::stereo();
    }

    void processBlock(juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi) override {
        juce::ScopedNoDenormals noDenormals;
        const juce::SpinLock::ScopedTryLockType lock(machineLock);
        const int n = buffer.getNumSamples();
        if (!lock.isLocked() || buffer.getNumChannels() == 0) { buffer.clear(); return; } // swapping apps
        auto& m = *machine;
        if (appliedSid8580 != sid8580) m.setSidModel(appliedSid8580 = sid8580);
        keyFifo.read(keyFifo.getNumReady()).forEach([&](int i) {
            m.key(keyEvents[size_t(i)] & 0xFF, keyEvents[size_t(i)] & 0x100);
        });

        float* left = buffer.getWritePointer(0);
        float* right = buffer.getNumChannels() > 1 ? buffer.getWritePointer(1) : nullptr;
        int pos = 0;
        for (const auto meta : midi) { // run the C64 up to each event, then send it
            const int t = juce::jlimit(pos, n, meta.samplePosition);
            if (t > pos) m.render(left + pos, right != nullptr ? right + pos : nullptr, t - pos);
            pos = t;
            m.midiIn(meta.data, size_t(meta.numBytes));
        }
        if (n > pos) m.render(left + pos, right != nullptr ? right + pos : nullptr, n - pos);
        for (int ch = 2; ch < buffer.getNumChannels(); ++ch) buffer.clear(ch, 0, n);

        const juce::SpinLock::ScopedTryLockType screenLock(screenMutex);
        if (screenLock.isLocked() && m.copyScreen(screen.data())) screenDirty = true;
    }

    void getStateInformation(juce::MemoryBlock& dest) override {
        juce::ValueTree state("emuvst");
        state.setProperty("app", appIndex, nullptr);
        state.setProperty("sid8580", sid8580.load(), nullptr);
        state.setProperty("prg", userPrg, nullptr);
        state.setProperty("name", userName, nullptr);
        juce::MemoryOutputStream stream(dest, false);
        state.writeToStream(stream);
    }
    void setStateInformation(const void* data, int size) override {
        const auto state = juce::ValueTree::readFromData(data, size_t(size));
        if (!state.isValid()) return;
        sid8580 = bool(state.getProperty("sid8580", true));
        const int index = state.getProperty("app", 0);
        const auto* prg = state.getProperty("prg").getBinaryData();
        if (index < 0 && prg != nullptr) load(-1, *prg, state.getProperty("name").toString());
        else load(juce::jlimit(0, numApps - 1, index));
    }

    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override { return true; }
    const juce::String getName() const override { return "EmuVST"; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return false; }
    double getTailLengthSeconds() const override { return 0; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram(int) override {}
    const juce::String getProgramName(int) override { return {}; }
    void changeProgramName(int, const juce::String&) override {}

    int appIndex = 0;          // message thread
    juce::String userName;
    std::atomic<bool> sid8580 { true };
    juce::SpinLock screenMutex; // guards screen
    std::vector<uint8_t> screen = std::vector<uint8_t>(screenPixels);
    std::atomic<bool> screenDirty { false };

private:
    juce::SpinLock machineLock; // held by the audio thread while it runs the C64
    std::unique_ptr<Machine> machine;
    bool appliedSid8580 = true;
    juce::MemoryBlock userPrg;
    juce::AbstractFifo keyFifo { 64 };
    std::array<int, 64> keyEvents {};
};

// A clickable C64 keyboard, for hosts that keep the computer keyboard to
// themselves. SHIFT, C= and CTRL latch: click one, then the key to use it with.
class Keyboard : public juce::Component {
public:
    explicit Keyboard(std::function<void(int, bool)> sendKey) : send(std::move(sendKey)) {
        const auto utf8 = [](const char* text) { return juce::String::fromUTF8(text); };
        const auto left = utf8("\xe2\x86\x90"), up = utf8("\xe2\x86\x91");
        const auto right = utf8("\xe2\x86\x92"), down = utf8("\xe2\x86\x93");
        add(0, left, 0x04); chars(0, "1234567890+-"); add(0, utf8("\xc2\xa3"), '~');
        add(0, "HOME", 0x0C); add(0, "DEL", 0x01);
        add(1, "CTRL", 0x0E, 1.5f); chars(1, "QWERTYUIOP@*"); add(1, up, Machine::keyUpArrow);
        add(1, "RESTORE", 0xFF, 1.5f);
        add(2, "RUN STOP", 0x03, 1.5f); chars(2, "ASDFGHJKL:;="); add(2, "RETURN", 0x0D, 2.5f);
        add(3, "C=", 0x0F); add(3, "SHIFT", Machine::keyShift, 1.5f); chars(3, "ZXCVBNM,./");
        add(3, "SHIFT", Machine::keyShift, 1.5f); add(3, down, 0x0A); add(3, right, 0x09);
        rowX[4] = 3.5f; add(4, {}, 0x20, 9.0f); // space bar
        rowX[4] = 14.0f; add(4, up, 0x0B); add(4, left, 0x08); // the other two cursor directions
        for (int row = 0; row < 4; ++row) {
            rowX[row] = 16.5f;
            add(row, "F" + juce::String(2 * row + 1), 0xF1 + 2 * row, 1.5f);
        }
        setMouseClickGrabsKeyboardFocus(false);
    }

    void paint(juce::Graphics& g) override {
        for (const auto& key : keys) {
            const auto area = bounds(key).reduced(2.0f);
            const bool lit = key.code == pressed || latched.count(key.code) > 0;
            const bool fkey = key.code >= 0xF1 && key.code <= 0xF8;
            g.setColour(lit ? juce::Colour(0xff887ecb) : fkey ? juce::Colour(0xffc9b99a) : juce::Colour(0xff4e4640));
            g.fillRoundedRectangle(area, 3.0f);
            g.setColour(fkey && !lit ? juce::Colours::black : juce::Colours::white);
            g.setFont(juce::Font(juce::FontOptions(key.label.length() > 2 ? 10.0f : 15.0f)));
            g.drawFittedText(key.label, area.toNearestInt(), juce::Justification::centred, 2);
        }
    }

    void mouseDown(const juce::MouseEvent& e) override {
        if (auto* parent = getParentComponent()) parent->grabKeyboardFocus();
        const auto key = std::find_if(keys.begin(), keys.end(), [&](const Key& k) { return bounds(k).contains(e.position); });
        if (key == keys.end()) return;
        if (key->code == Machine::keyShift || key->code == 0x0F || key->code == 0x0E) { // latch
            const bool on = latched.insert(key->code).second;
            if (!on) latched.erase(key->code);
            send(key->code, on);
        } else {
            pressed = key->code;
            send(pressed, true);
        }
        repaint();
    }

    void mouseUp(const juce::MouseEvent&) override {
        if (pressed == 0) return;
        send(pressed, false); // then let go of the latched SHIFT, C= and CTRL
        for (int code : latched) send(code, false);
        pressed = 0;
        latched.clear();
        repaint();
    }

private:
    struct Key { juce::String label; int code; float width; int row; float x; };
    void add(int row, juce::String label, int code, float width = 1.0f) {
        keys.push_back({ std::move(label), code, width, row, rowX[row] });
        rowX[row] += width;
    }
    void chars(int row, const char* text) {
        for (; *text != 0; ++text) add(row, juce::String::charToString(*text), *text);
    }
    juce::Rectangle<float> bounds(const Key& key) const { // 18 units across, 5 rows
        const float unit = float(getWidth()) / 18.0f, height = float(getHeight()) / 5.0f;
        return { key.x * unit, float(key.row) * height, key.width * unit, height };
    }

    std::function<void(int, bool)> send;
    std::vector<Key> keys;
    float rowX[5] = {};
    int pressed = 0;
    std::set<int> latched;
};

class Editor : public juce::AudioProcessorEditor, private juce::Timer {
public:
    explicit Editor(Processor& p) : AudioProcessorEditor(p), proc(p) {
        for (int i = 0; i < numApps; ++i) appBox.addItem(apps[i].name, i + 1);
        appBox.addItem("Load PRG...", loadItem);
        appBox.onChange = [this] { pickApp(); };
        sidBox.addItem("SID 6581", 1);
        sidBox.addItem("SID 8580", 2);
        sidBox.onChange = [this] { proc.sid8580 = sidBox.getSelectedId() == 2; };
        for (auto* box : { &appBox, &sidBox }) {
            box->setWantsKeyboardFocus(false);
            addAndMakeVisible(*box);
        }
        addAndMakeVisible(keyboard);
        refresh();
        setWantsKeyboardFocus(true);
        setSize(Machine::screenWidth * 2, barHeight + Machine::screenHeight * 2 + keyboardHeight);
        startTimerHz(50);
    }

    void resized() override {
        keyboard.setBounds(getLocalBounds().removeFromBottom(keyboardHeight).reduced(6, 4));
        auto bar = getLocalBounds().removeFromTop(barHeight).reduced(4);
        sidBox.setBounds(bar.removeFromRight(110));
        appBox.setBounds(bar.removeFromLeft(320));
    }

    void paint(juce::Graphics& g) override {
        g.fillAll(juce::Colours::black);
        g.setImageResamplingQuality(juce::Graphics::lowResamplingQuality);
        g.drawImage(image, getLocalBounds().withTrimmedTop(barHeight).withTrimmedBottom(keyboardHeight).toFloat());
    }

    void mouseDown(const juce::MouseEvent&) override { grabKeyboardFocus(); }

    // The computer keyboard is the C64 keyboard (Esc = RUN/STOP).
    bool keyPressed(const juce::KeyPress& key) override {
        const int code = key.getKeyCode(), c64 = toC64(key);
        if (c64 < 0) return false;
        if (held.emplace(code, c64).second) proc.pushKey(c64, true);
        return true;
    }
    bool keyStateChanged(bool) override {
        for (auto it = held.begin(); it != held.end();) {
            if (juce::KeyPress::isKeyCurrentlyDown(it->first)) { ++it; continue; }
            proc.pushKey(it->second, false);
            it = held.erase(it);
        }
        return false;
    }

private:
    static constexpr int barHeight = 32, keyboardHeight = 190, loadItem = 100;

    static int toC64(const juce::KeyPress& key) { // chips' C64 key codes
        using K = juce::KeyPress;
        const std::pair<int, int> special[] = {
            { K::F1Key, 0xF1 }, { K::F2Key, 0xF2 }, { K::F3Key, 0xF3 }, { K::F4Key, 0xF4 },
            { K::F5Key, 0xF5 }, { K::F6Key, 0xF6 }, { K::F7Key, 0xF7 }, { K::F8Key, 0xF8 },
            { K::returnKey, 0x0D }, { K::backspaceKey, 0x01 }, { K::deleteKey, 0x01 },
            { K::escapeKey, 0x03 }, { K::homeKey, 0x0C }, { K::spaceKey, 0x20 },
            { K::leftKey, 0x08 }, { K::rightKey, 0x09 }, { K::downKey, 0x0A }, { K::upKey, 0x0B },
        };
        for (auto [juceKey, c64] : special)
            if (key.getKeyCode() == juceKey) return c64;
        const auto c = key.getTextCharacter();
        if (c >= 'a' && c <= 'z') return int(c - 'a' + 'A'); // unshifted C64 letters
        if (c >= 'A' && c <= 'Z') return int(c - 'A' + 'a'); // shifted
        return c > 32 && c < 127 ? int(c) : -1;
    }

    void refresh() { // show the processor's app and SID, e.g. after the host restored a state
        shownApp = proc.appIndex;
        shownName = proc.userName;
        shownSid8580 = proc.sid8580;
        sidBox.setSelectedId(proc.sid8580 ? 2 : 1, juce::dontSendNotification);
        if (proc.appIndex >= 0) appBox.setSelectedId(proc.appIndex + 1, juce::dontSendNotification);
        else appBox.setText(proc.userName, juce::dontSendNotification);
    }

    void pickApp() {
        const int id = appBox.getSelectedId();
        if (id >= 1 && id <= numApps) {
            proc.load(id - 1);
            grabKeyboardFocus();
            return;
        }
        if (id != loadItem) return;
        chooser = std::make_unique<juce::FileChooser>("Load a C64 program", juce::File(), "*.prg");
        chooser->launchAsync(juce::FileBrowserComponent::openMode | juce::FileBrowserComponent::canSelectFiles,
            [this](const juce::FileChooser& fc) {
                juce::MemoryBlock prg;
                const auto file = fc.getResult();
                if (file.loadFileAsData(prg) && prg.getSize() > 2) proc.load(-1, prg, file.getFileName());
                refresh();
                grabKeyboardFocus();
            });
    }

    void timerCallback() override {
        if (shownApp != proc.appIndex || shownName != proc.userName || shownSid8580 != proc.sid8580) refresh();
        if (!proc.screenDirty.exchange(false)) return;
        {
            const juce::SpinLock::ScopedLockType lock(proc.screenMutex);
            pixels = proc.screen;
        }
        const uint32_t* palette = Machine::palette();
        juce::Image::BitmapData bitmap(image, juce::Image::BitmapData::writeOnly);
        for (int y = 0; y < Machine::screenHeight; ++y)
            for (int x = 0; x < Machine::screenWidth; ++x) {
                const uint32_t c = palette[pixels[size_t(y * Machine::screenWidth + x)] & 15];
                bitmap.setPixelColour(x, y, juce::Colour(uint8_t(c), uint8_t(c >> 8), uint8_t(c >> 16)));
            }
        repaint();
    }

    Processor& proc;
    juce::ComboBox appBox, sidBox;
    Keyboard keyboard { [this](int code, bool down) { proc.pushKey(code, down); } };
    juce::Image image { juce::Image::RGB, Machine::screenWidth, Machine::screenHeight, true };
    std::vector<uint8_t> pixels;
    std::map<int, int> held; // pressed host key code -> C64 key code
    int shownApp = 0;
    juce::String shownName;
    bool shownSid8580 = true;
    std::unique_ptr<juce::FileChooser> chooser;
};

juce::AudioProcessorEditor* Processor::createEditor() { return new Editor(*this); }

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new Processor(); }
