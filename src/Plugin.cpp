// EmuVST: a synth plugin that is a Commodore 64 running MIDI software. Host
// MIDI goes into an emulated MIDI cartridge, the SID's output comes back out.
#include "BinaryData.h"
#include "Keyboard.h"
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
        setResizable(true, true); // at the C64's aspect ratio, from half size to double
        getConstrainer()->setFixedAspectRatio(double(width) / height);
        setResizeLimits(width / 2, height / 2, width * 2, height * 2);
        setSize(width, height);
        startTimerHz(50);
    }

    void resized() override {
        const float scale = float(getWidth()) / float(width);
        auto area = getLocalBounds();
        auto bar = area.removeFromTop(juce::roundToInt(barHeight * scale)).reduced(4);
        screenArea = area.removeFromTop(juce::roundToInt(screenHeight * scale));
        keyboard.setBounds(area);
        sidBox.setBounds(bar.removeFromRight(bar.getHeight() * 4));
        appBox.setBounds(bar.removeFromLeft(bar.getHeight() * 12));
    }

    void paint(juce::Graphics& g) override {
        g.fillAll(juce::Colours::black);
        g.setImageResamplingQuality(juce::Graphics::lowResamplingQuality);
        g.drawImage(image, screenArea.toFloat());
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
    static constexpr int barHeight = 32, screenHeight = Machine::screenHeight * 2, keyboardHeight = 232;
    static constexpr int width = Machine::screenWidth * 2, height = barHeight + screenHeight + keyboardHeight;
    static constexpr int loadItem = 100;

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
    Keyboard keyboard { BinaryData::kernal_rom, BinaryData::chargen_rom,
                        [this](int code, bool down) { proc.pushKey(code, down); } };
    juce::Rectangle<int> screenArea;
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
