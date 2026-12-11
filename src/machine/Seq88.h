// CPU B, "SEQ-88, the sequencer processor" (spec 13.1), and the command port between it and CPU A (spec 13.2).
// In stage 1 the sequencer is the engine's own (src/stellate88/Sequencer.cpp, run inside the sound chips' blocks);
// this device is its interface: the mailbox CPU A writes commands into, s88(cmd, ...args), exactly the protocol of
// ui/bridge.js; and the status page it posts back about 30 times a second (the s88status event). The platform's
// commands (files, dialogs) go to the FDC-88; the rest to the engine (Studio::call), as in the plugin and the browser.
// Stage 3 puts a 68000 running the sequencer ROM here, behind the same port.
#pragma once
#include "Json.h"
#include "Scheduler.h"
#include <functional>
#include <string>

namespace s88 { class Studio; }

namespace s88m {

class Fdc88;

class Seq88 : public Device {
public:
    static constexpr Time kStatusEvery = kSecond / 30;
    Seq88(s88::Studio& s, Fdc88& f) : Device("SEQ-88"), studio(s), fdc(f) {}
    // the command port: a command and its arguments (a JSON array) -> the result, as JSON text
    std::string call(const std::string& cmd, const std::string& argsJson);
    // the status page, posted to CPU A (JSON text)
    std::function<void(const std::string&)> onStatus;
    // audioInput(on): the input device on or off (the sound chips': Snd88::input), as ui/web-backend.js's microphone
    std::function<bool(bool)> audioInput;
    void runUntil(Time t) override;
    void reset() override { Device::reset(); nextStatus = 0; }
    int sampleRate = 48000;

private:
    s88::Studio& studio;
    Fdc88& fdc;
    Time nextStatus = 0;
};

} // namespace s88m
