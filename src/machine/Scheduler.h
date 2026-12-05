// The STELLATE 88 as a machine (spec 13): devices on a bus, kept in time by a scheduler. Every device keeps its own
// clock in machine time (nanoseconds since power on); the scheduler always runs the device furthest behind, a slice at
// a time, so no device ever gets more than a slice ahead of another (as ares keeps its chips in step). Stage 1 has
// CPU A (DMAOS in QuickJS), CPU B (the sequencer, the engine's), the VDP-88, the sound chips (the engine, HLE), the
// FDC-88 and the IO-88. Stage 3 swaps CPU A and B for 68000s without touching the others.
#pragma once
#include <cstdint>
#include <string>
#include <vector>

namespace s88m {

using Time = int64_t; // machine time, ns
constexpr Time kNs = 1, kUs = 1000, kMs = 1000000, kSecond = 1000000000;
inline double toMs(Time t) { return double(t) / double(kMs); }

class Device {
public:
    explicit Device(std::string n) : name(std::move(n)) {}
    virtual ~Device() = default;
    const std::string name;
    Time clock = 0; // how far this device has run

    virtual void reset() { clock = 0; }
    // run up to t (the device's clock is then t); a device with nothing to do before t just moves its clock
    virtual void runUntil(Time t) { clock = t; }
    // save states (stage 2): each device writes its registers and memory; stage 1 has the shape, not the state
    virtual void serialize(std::vector<uint8_t>& out) const { (void)out; }
    virtual bool deserialize(const uint8_t*& p, const uint8_t* end) { (void)p; (void)end; return false; }
};

class Scheduler {
public:
    void add(Device* d) { devices.push_back(d); }
    // run every device to t, the one furthest behind first, a slice at a time
    void runUntil(Time t);
    Time now() const { return at; }
    Time slice = 1 * kMs;
    void reset();
    const std::vector<Device*>& all() const { return devices; }
    // a save state: every device's serialize, in order, framed by name (stage 2 fills the devices in)
    std::vector<uint8_t> saveState() const;

private:
    std::vector<Device*> devices;
    Time at = 0;
};

} // namespace s88m
