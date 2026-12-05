// STELLATE 88: an imaginary 1986 groovebox as an instrument plugin. The sound is the JUCE-free engine
// in this folder; the screen is the HTML in ui/, shown in a WebBrowserComponent and talking to the
// engine through ui/bridge.js (see the protocol at the top of that file).
#include "BinaryData.h"
#include "Studio.h"
#include <juce_audio_formats/juce_audio_formats.h>
#include <juce_audio_utils/juce_audio_utils.h>
#include <juce_gui_extra/juce_gui_extra.h>
#include <mutex>

namespace {
constexpr int screenW = 680, screenH = 400;

const char* findResource(const juce::String& file, int& size) {
    for (int i = 0; i < BinaryData::namedResourceListSize; ++i)
        if (file == BinaryData::originalFilenames[i]) return BinaryData::getNamedResource(BinaryData::namedResourceList[i], size);
    size = 0;
    return nullptr;
}

std::string resourceString(const char* file) {
    int size = 0;
    const char* d = findResource(file, size);
    return d != nullptr ? std::string(d, size_t(size)) : std::string();
}

juce::String mimeFor(const juce::String& path) {
    const auto ext = path.fromLastOccurrenceOf(".", false, false).toLowerCase();
    if (ext == "html" || ext == "htm") return "text/html";
    if (ext == "js" || ext == "mjs") return "text/javascript";
    if (ext == "css") return "text/css";
    if (ext == "json") return "application/json";
    if (ext == "png") return "image/png";
    if (ext == "svg") return "image/svg+xml";
    if (ext == "woff2") return "font/woff2";
    if (ext == "woff") return "font/woff";
    if (ext == "ttf") return "font/ttf";
    if (ext == "wav") return "audio/wav";
    return "application/octet-stream";
}
} // namespace

class Processor : public juce::AudioProcessor, private juce::Timer {
public:
    Processor() : AudioProcessor(buses()) {
        for (int i = 0; i < s88::numParams; ++i) {
            char id[32], name[32];
            const auto info = s88::paramInfo(i, id, name);
            auto* p = new juce::AudioParameterFloat(juce::ParameterID { id, 1 }, name, juce::NormalisableRange<float>(info.min, info.max, 1.f), info.def);
            params[size_t(i)] = p;
            addParameter(p);
        }
        studio.onParamFromSong = [this](int i, float v) {
            if (auto* p = params[size_t(i)]; p != nullptr && std::abs(p->get() - v) > 1e-4f) *p = v;
        };
        const std::string wav = resourceString("samples.wav"), tables = resourceString("tables.wav");
        studio.loadLibrary(resourceString("samples.json"), reinterpret_cast<const uint8_t*>(wav.data()), wav.size());
        studio.loadTables(resourceString("tables.json"), reinterpret_cast<const uint8_t*>(tables.data()), tables.size());
        studio.setSong(resourceString("demo_song.json"));
        lastParam.fill(std::numeric_limits<float>::quiet_NaN());
        startTimerHz(30);
    }
    ~Processor() override { stopTimer(); }

    static BusesProperties buses() {
        auto b = BusesProperties().withOutput("Main", juce::AudioChannelSet::stereo(), true);
        for (int t = 0; t < s88::numTracks; ++t) b = b.withOutput("Track " + juce::String(t + 1), juce::AudioChannelSet::stereo(), false);
        return b;
    }
    bool isBusesLayoutSupported(const BusesLayout& l) const override {
        if (l.getMainOutputChannelSet() != juce::AudioChannelSet::stereo()) return false;
        for (int i = 1; i < l.outputBuses.size(); ++i)
            if (!l.outputBuses[i].isDisabled() && l.outputBuses[i] != juce::AudioChannelSet::stereo()) return false;
        return l.inputBuses.isEmpty();
    }

    void prepareToPlay(double sampleRate, int block) override {
        const std::lock_guard<std::mutex> lock(studioLock);
        studio.prepare(sampleRate, std::max(64, block));
        lastParam.fill(std::numeric_limits<float>::quiet_NaN());
    }
    void releaseResources() override {}

    void processBlock(juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi) override {
        juce::ScopedNoDenormals noDenormals;
        auto& e = studio.engine();
        const int n = buffer.getNumSamples();
        for (int i = 0; i < s88::numParams; ++i) { // host automation into the song
            const float v = params[size_t(i)]->get();
            if (!(std::abs(v - lastParam[size_t(i)]) < 1e-6f)) { lastParam[size_t(i)] = v; e.setParam(i, v); } // NaN at first: always set
        }
        if (auto* ph = getPlayHead()) {
            if (auto pos = ph->getPosition()) {
                const auto ppq = pos->getPpqPosition();
                const auto bpm = pos->getBpm();
                if (ppq && bpm && *bpm > 0) e.setHostClock(pos->getIsPlaying(), *bpm, *ppq * 4);
                else e.clearHostClock();
            } else e.clearHostClock();
        } else e.clearHostClock();

        int nm = 0;
        for (const auto meta : midi) {
            if (nm >= int(midiEvents.size()) || meta.numBytes < 2) continue;
            const uint8_t s = meta.data[0];
            if (s < 0x80 || s >= 0xF0) continue;
            midiEvents[size_t(nm++)] = { meta.samplePosition, s, meta.data[1], meta.numBytes > 2 ? meta.data[2] : uint8_t(0) };
        }

        auto main = getBusBuffer(buffer, false, 0);
        float* outs[16] = {};
        bool anyTrack = false;
        for (int t = 0; t < s88::numTracks; ++t) {
            if (t + 1 >= getBusCount(false) || !getBus(false, t + 1)->isEnabled()) continue;
            auto b = getBusBuffer(buffer, false, t + 1);
            if (b.getNumChannels() < 2) continue;
            outs[t * 2] = b.getWritePointer(0);
            outs[t * 2 + 1] = b.getWritePointer(1);
            anyTrack = true;
        }
        e.process(main.getWritePointer(0), main.getWritePointer(1), anyTrack ? outs : nullptr, n, midiEvents.data(), nm);
    }

    // ------------------------------------------------------------------ state
    void getStateInformation(juce::MemoryBlock& dest) override {
        const std::lock_guard<std::mutex> lock(studioLock);
        juce::ValueTree state("stellate88");
        state.setProperty("song", juce::String(studio.songJson(true)), nullptr);
        state.setProperty("follow", studio.engine().follow.load(), nullptr);
        state.setProperty("syncToHost", studio.engine().syncToHost.load(), nullptr);
        state.setProperty("selected", studio.engine().selected.load(), nullptr);
        state.setProperty("mode", studio.mode, nullptr);
        state.setProperty("quant", studio.quant, nullptr);
        state.setProperty("metro", studio.metro, nullptr);
        juce::ValueTree samples("samples");
        const auto& bank = studio.bank();
        for (size_t i = 0; i < bank.samples.size(); ++i) {
            const auto& s = bank.samples[i];
            juce::String slices;
            for (int x : s.slices) slices << x << ' ';
            if (!s.user && s.slices.empty()) continue;
            juce::ValueTree v(s.user ? "user" : "chopped");
            v.setProperty("index", int(i), nullptr);
            v.setProperty("slices", slices.trim(), nullptr);
            if (s.user) {
                v.setProperty("name", juce::String(s.name), nullptr);
                v.setProperty("root", s.root, nullptr);
                v.setProperty("loop", s.loop, nullptr);
                juce::MemoryBlock pcm(s.length() * 2);
                auto* d = static_cast<int16_t*>(pcm.getData());
                for (size_t k = 0; k < s.length(); ++k) d[k] = int16_t(juce::roundToInt(juce::jlimit(-1.f, 1.f, (*s.data)[k]) * 32767));
                v.setProperty("pcm", pcm, nullptr);
            }
            samples.appendChild(v, nullptr);
        }
        state.appendChild(samples, nullptr);
        juce::MemoryOutputStream stream(dest, false);
        state.writeToStream(stream);
    }

    void setStateInformation(const void* data, int size) override {
        const auto state = juce::ValueTree::readFromData(data, size_t(size));
        if (!state.hasType("stellate88")) return;
        const std::lock_guard<std::mutex> lock(studioLock);
        auto& bank = studio.bankForRestore();
        bank.samples.erase(std::remove_if(bank.samples.begin(), bank.samples.end(), [](const s88::Sample& s) { return s.user; }), bank.samples.end());
        for (auto& s : bank.samples) s.slices.clear();
        for (const auto& v : state.getChildWithName("samples")) {
            std::vector<int> slices;
            for (const auto& tok : juce::StringArray::fromTokens(v.getProperty("slices").toString(), " ", "")) if (tok.isNotEmpty()) slices.push_back(tok.getIntValue());
            if (v.hasType("chopped")) {
                const int i = v.getProperty("index");
                if (i >= 0 && size_t(i) < bank.samples.size() && !bank.samples[size_t(i)].user) bank.samples[size_t(i)].slices = slices;
                continue;
            }
            const auto* pcm = v.getProperty("pcm").getBinaryData();
            s88::Sample s;
            s.name = v.getProperty("name").toString().toStdString();
            s.group = "U" + std::to_string(bank.samples.size());
            s.cat = "USER";
            s.user = true;
            s.root = v.getProperty("root", 60);
            s.loop = v.getProperty("loop", -1);
            auto d = std::make_shared<std::vector<float>>(pcm != nullptr ? pcm->getSize() / 2 : 0);
            if (pcm != nullptr) {
                const auto* p = static_cast<const int16_t*>(pcm->getData());
                for (size_t k = 0; k < d->size(); ++k) (*d)[k] = float(p[k]) / 32767.f;
            }
            s.data = std::move(d);
            s.slices = slices;
            bank.samples.push_back(std::move(s));
        }
        bank.index();
        auto& e = studio.engine();
        e.follow = bool(state.getProperty("follow", true));
        e.syncToHost = bool(state.getProperty("syncToHost", true));
        e.selected = int(state.getProperty("selected", 0));
        studio.setTransport(state.getProperty("mode", 0), 0, state.getProperty("metro", 0), state.getProperty("quant", 100));
        studio.setSong(state.getProperty("song").toString().toStdString());
        studio.samplesChanged();
    }

    // ------------------------------------------------------------------ the rest
    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override { return true; }
    const juce::String getName() const override { return "STELLATE 88"; }
    bool acceptsMidi() const override { return true; }
    bool producesMidi() const override { return false; }
    double getTailLengthSeconds() const override { return 6; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram(int) override {}
    const juce::String getProgramName(int) override { return {}; }
    void changeProgramName(int, const juce::String&) override {}

    s88::Studio studio;
    std::mutex studioLock; // between the message thread and hosts that save or load state on other threads; never on the audio thread
    juce::Point<int> editorSize { screenW * 2, screenH * 2 };

private:
    void timerCallback() override {
        const std::lock_guard<std::mutex> lock(studioLock);
        for (int i = 0; i < s88::numParams; ++i) studio.paramFromHost(i, params[size_t(i)]->get());
        studio.idle();
    }

    std::array<juce::AudioParameterFloat*, s88::numParams> params {};
    std::array<float, s88::numParams> lastParam {};
    std::array<s88::MidiEvent, 1024> midiEvents {};
};

// =============================================================================== editor
class ScaleConstrainer : public juce::ComponentBoundsConstrainer { // the screen at 1x, 1.5x, 2x, 2.5x ...
public:
    void checkBounds(juce::Rectangle<int>& b, const juce::Rectangle<int>& old, const juce::Rectangle<int>& limits,
                     bool top, bool left, bool bottom, bool right) override {
        const double sw = double(b.getWidth()) / screenW, sh = double(b.getHeight()) / screenH;
        const double s = juce::jlimit(1.0, 4.0, std::round(std::max(sw, sh) * 2) / 2);
        const int w = juce::roundToInt(screenW * s), h = juce::roundToInt(screenH * s);
        if (left) b.setX(b.getRight() - w);
        if (top) b.setY(b.getBottom() - h);
        b.setSize(w, h);
        juce::ignoreUnused(old, limits, bottom, right);
    }
};

class Editor : public juce::AudioProcessorEditor, private juce::Timer {
public:
    explicit Editor(Processor& p) : AudioProcessorEditor(p), proc(p), web(options()) {
        addAndMakeVisible(web);
        web.goToURL(juce::WebBrowserComponent::getResourceProviderRoot());
        setConstrainer(&constrainer);
        setResizable(true, true);
        setResizeLimits(screenW, screenH, screenW * 4, screenH * 4);
        setSize(proc.editorSize.x, proc.editorSize.y);
        startTimerHz(30);
    }

    void resized() override {
        web.setBounds(getLocalBounds());
        proc.editorSize = { getWidth(), getHeight() };
    }

private:
    using Args = juce::Array<juce::var>;
    using Done = juce::WebBrowserComponent::NativeFunctionCompletion;

    juce::WebBrowserComponent::Options options() {
        return juce::WebBrowserComponent::Options {}
#if JUCE_WINDOWS
            .withBackend(juce::WebBrowserComponent::Options::Backend::webview2)
            .withWinWebView2Options(juce::WebBrowserComponent::Options::WinWebView2 {}.withUserDataFolder(
                juce::File::getSpecialLocation(juce::File::tempDirectory).getChildFile("STELLATE 88")))
#endif
            .withNativeIntegrationEnabled()
            .withKeepPageLoadedWhenBrowserIsHidden()
            .withResourceProvider([](const juce::String& url) { return resource(url); })
            .withNativeFunction("s88", [this](const Args& a, Done done) { done(call(a)); });
    }

    static std::optional<juce::WebBrowserComponent::Resource> resource(const juce::String& url) {
        auto path = url.upToFirstOccurrenceOf("?", false, false).fromLastOccurrenceOf("/", false, false);
        if (path.isEmpty()) path = "index.html";
        int size = 0;
        const char* d = findResource(path, size);
        if (d == nullptr) return std::nullopt;
        juce::WebBrowserComponent::Resource r;
        r.data.resize(size_t(size));
        std::memcpy(r.data.data(), d, size_t(size));
        r.mimeType = mimeFor(path);
        return r;
    }

    static juce::var parsed(const std::string& json) { return juce::JSON::parse(juce::String(json)); }

    juce::var sampleMeta(int i) {
        const auto& s = proc.studio.bank().samples[size_t(i)];
        auto* o = new juce::DynamicObject();
        o->setProperty("index", i);
        o->setProperty("name", juce::String(s.name));
        o->setProperty("group", juce::String(s.group));
        o->setProperty("cat", juce::String(s.cat));
        o->setProperty("vel", s.vel);
        o->setProperty("rr", s.rr);
        o->setProperty("rate", s.rate);
        o->setProperty("root", s.root);
        o->setProperty("loop", s.loop >= 0 ? juce::var(s.loop) : juce::var());
        o->setProperty("len", int(s.length()));
        o->setProperty("user", s.user);
        juce::Array<juce::var> sl;
        for (int x : s.slices) sl.add(x);
        o->setProperty("slices", s.slices.empty() ? juce::var() : juce::var(sl));
        return juce::var(o);
    }

    // Every call the screen makes, by name: see ui/bridge.js.
    juce::var call(const Args& a) {
        const std::lock_guard<std::mutex> lock(proc.studioLock);
        auto& st = proc.studio;
        auto& e = st.engine();
        const juce::String cmd = a.size() > 0 ? a[0].toString() : juce::String();
        auto I = [&](int k, int d = 0) { return a.size() > k && !a[k].isVoid() && !a[k].isUndefined() ? int(a[k]) : d; };
        auto D = [&](int k, double d = 0) { return a.size() > k && !a[k].isVoid() && !a[k].isUndefined() ? double(a[k]) : d; };
        using C = s88::Command;
        if (cmd == "setSong") return st.setSong(a[1].toString().toStdString());
        if (cmd == "getSong") return juce::String(st.songJson(true));
        if (cmd == "status") return juce::String(st.statusJson(true));
        if (cmd == "play") { st.command({ C::Play }); return true; }
        if (cmd == "stop") { st.command({ C::Stop }); return true; }
        if (cmd == "allOff") { st.command({ C::AllOff }); return true; }
        if (cmd == "allOffSoft") { st.command({ C::AllOffSoft }); return true; }
        if (cmd == "noteOn" || cmd == "liveNoteOn") { st.command({ cmd == "noteOn" ? C::NoteOn : C::LiveNoteOn, I(1), I(2, 60), I(3, 100) }); return true; }
        if (cmd == "noteOff" || cmd == "liveNoteOff") { st.command({ cmd == "noteOff" ? C::NoteOff : C::LiveNoteOff, I(1), I(2, 60) }); return true; }
        if (cmd == "queuePattern") { st.command({ C::Queue, I(1), I(2) }); return true; }
        if (cmd == "say") { st.command({ C::Say, I(1) }); return true; }
        if (cmd == "transport") {
            const auto o = a[1];
            auto field = [&](const char* k) { return o.hasProperty(k) ? int(o[k]) : -1; };
            const int mode = o.hasProperty("mode") ? (o["mode"].toString() == "SONG" ? 1 : 0) : -1;
            st.setTransport(mode, o.hasProperty("rec") ? int(bool(o["rec"])) : -1, o.hasProperty("metro") ? int(bool(o["metro"])) : -1, field("quant"));
            return true;
        }
        if (cmd == "fill") { st.command({ C::SetFill, int(bool(a[1])) }); return true; }
        if (cmd == "modWheel") { C c { C::SetModWheel }; c.x = float(D(1)); st.command(c); return true; }
        if (cmd == "select") { e.selected = juce::jlimit(0, s88::numTracks - 1, I(1)); return true; }
        if (cmd == "settings") {
            if (a.size() > 1 && a[1].isObject()) {
                if (a[1].hasProperty("follow")) e.follow = bool(a[1]["follow"]);
                if (a[1].hasProperty("syncToHost")) e.syncToHost = bool(a[1]["syncToHost"]);
                if (a[1].hasProperty("selected")) e.selected = juce::jlimit(0, s88::numTracks - 1, int(a[1]["selected"]));
            }
            auto* o = new juce::DynamicObject();
            o->setProperty("follow", e.follow.load());
            o->setProperty("syncToHost", e.syncToHost.load());
            o->setProperty("selected", e.selected.load());
            o->setProperty("mode", st.mode == 1 ? "SONG" : "PATTERN");
            o->setProperty("rec", st.rec != 0);
            o->setProperty("metro", st.metro != 0);
            o->setProperty("quant", st.quant);
            o->setProperty("plugin", true);
            o->setProperty("wrapper", juce::String(juce::AudioProcessor::getWrapperTypeDescription(proc.wrapperType)));
            return juce::var(o);
        }
        if (cmd == "startResample") return st.startResample(I(1, -1), I(2, 2));
        if (cmd == "finishResample") { st.finishResample(); return true; }
        if (cmd == "grabTape") return st.grabTape(D(1, 4), D(2, 4));
        if (cmd == "chop") {
            const auto how = a[2].toString();
            juce::Array<juce::var> out;
            for (int x : st.chop(I(1), how == "AUTO" ? 0 : how.getIntValue() == 16 ? 16 : 8)) out.add(x);
            return out;
        }
        if (cmd == "slicesToKit") return st.slicesToKit(I(1), I(2));
        if (cmd == "importSample") {
            juce::MemoryOutputStream bytes;
            if (!juce::Base64::convertFromBase64(bytes, a[1].toString())) return -1;
            juce::AudioFormatManager fm;
            fm.registerBasicFormats();
            std::unique_ptr<juce::AudioFormatReader> r(fm.createReaderFor(std::make_unique<juce::MemoryInputStream>(bytes.getMemoryBlock(), false)));
            if (r == nullptr || r->lengthInSamples <= 0) return -1;
            const int len = int(std::min<juce::int64>(r->lengthInSamples, juce::int64(r->sampleRate * 12) + 16));
            juce::AudioBuffer<float> buf(int(r->numChannels), len);
            r->read(&buf, 0, len, 0, true, true);
            std::vector<float> mono(size_t(len), 0.f);
            for (int c = 0; c < buf.getNumChannels(); ++c)
                for (int i = 0; i < len; ++i) mono[size_t(i)] += buf.getSample(c, i) / float(buf.getNumChannels());
            return st.importSample(mono.data(), mono.size(), r->sampleRate, a[2].toString().toStdString());
        }
        if (cmd == "getSamples") {
            juce::Array<juce::var> out;
            for (int i = 0; i < int(st.bank().samples.size()); ++i) out.add(sampleMeta(i));
            return out;
        }
        if (cmd == "getSample") {
            const int i = I(1, -1);
            if (i < 0 || size_t(i) >= st.bank().samples.size()) return {};
            juce::var meta = sampleMeta(i);
            const auto& s = st.bank().samples[size_t(i)];
            std::vector<int16_t> pcm(s.length());
            for (size_t k = 0; k < pcm.size(); ++k) pcm[k] = int16_t(juce::roundToInt(juce::jlimit(-1.f, 1.f, (*s.data)[k]) * 32767)); // little-endian on every target JUCE builds for
            meta.getDynamicObject()->setProperty("pcm", juce::Base64::toBase64(pcm.data(), pcm.size() * 2));
            return meta;
        }
        return juce::var();
    }

    void timerCallback() override {
        std::string s;
        {
            const std::lock_guard<std::mutex> lock(proc.studioLock);
            s = proc.studio.statusJson(true);
        }
        web.emitEventIfBrowserIsVisible("s88status", juce::var(juce::String(s)));
    }

    Processor& proc;
    ScaleConstrainer constrainer;
    juce::WebBrowserComponent web;
};

juce::AudioProcessorEditor* Processor::createEditor() { return new Editor(*this); }

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new Processor(); }
