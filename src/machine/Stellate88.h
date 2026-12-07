// The STELLATE 88 (spec 13): the devices, wired. CPU A (DMAOS), CPU B (SEQ-88, the command port), the VDP-88, the
// sound chips (the engine, HLE), the FDC-88 and the IO-88, on one scheduler. The SDL3 front end (main.cpp) and the
// headless runner drive it the same way: post input to the IO-88, run the scheduler to now, show the framebuffer.
#pragma once
#include "CpuA.h"
#include "Fdc88.h"
#include "Io88.h"
#include "Scheduler.h"
#include "Seq88.h"
#include "Snd88.h"
#include "Studio.h"
#include "Vdp88.h"
#include <chrono>
#include <memory>
#include <string>
#include <vector>

namespace s88m {

struct Paths {
    std::string ui;    // DMAOS and its ROM disk: ui/ (the bundle's Resources/ui, or the source tree's)
    std::string js;    // host.js
    std::string store; // localStorage's file
};

// the start-up log (spec 13.8): each device as it came up, when (the steady clock in ms, as CPU A's __s88.clock) and
// how long it took, with what it found. DMAOS's start-up screen shows these lines with its own (ui/model.js S88Boot)
struct BootLine { std::string id, label, detail, icon; double t = 0, ms = 0; bool ok = true; std::string why, fix; };
inline double steadyMs() { return std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now().time_since_epoch()).count(); }
struct Mark { double t = steadyMs(); }; // a time stamp between two devices as the machine is built

class Stellate88 {
public:
    explicit Stellate88(const Paths& p, bool headless);
    bool powerOn(); // the library and the wavetable ROM into the sound chips, RIVER, then DMAOS boots
    void runUntil(Time t) { io.hostNow = t; sched.runUntil(t); }
    Time now() const { return sched.now(); }
    bool openFloppy(const std::string& path); // a PNG (or an audio file) from the Finder or the Open menu
    int openFiles(const std::vector<std::string>& paths); // several at once (a drop): how many could be read

    // the start-up log: add a line (t: when it began; ms: how long), and the log as JSON for CPU A
    std::vector<BootLine> bootLog;
    BootLine& logBoot(const std::string& id, const std::string& label, const std::string& detail, const std::string& icon, double t, double ms);
    std::string bootLogJson() const;
    void audioOpened(bool ok); // the window opened the live audio stream (or found no device)

    Paths paths;
    Mark m0; // (the stamps between the devices time each one's construction)
    s88::Studio studio;
    Mark m1;
    Io88 io;
    Mark m2;
    Vdp88 vdp;
    Mark m3;
    Fdc88 fdc;
    Mark m4;
    Snd88 snd;
    Mark m5;
    Seq88 seq;
    Mark m6;
    std::unique_ptr<CpuA> cpuA;
    Scheduler sched;
};

} // namespace s88m
