#include "Scheduler.h"
#include <algorithm>

namespace s88m {

void Scheduler::runUntil(Time t) {
    if (devices.empty()) { at = std::max(at, t); return; }
    for (;;) {
        Device* behind = devices.front();
        for (auto* d : devices) if (d->clock < behind->clock) behind = d;
        if (behind->clock >= t) break;
        behind->runUntil(std::min(t, behind->clock + slice));
    }
    at = std::max(at, t);
}

void Scheduler::reset() {
    for (auto* d : devices) d->reset();
    at = 0;
}

std::vector<uint8_t> Scheduler::saveState() const {
    std::vector<uint8_t> out;
    for (auto* d : devices) {
        out.insert(out.end(), d->name.begin(), d->name.end());
        out.push_back(0);
        std::vector<uint8_t> b;
        d->serialize(b);
        const uint32_t n = uint32_t(b.size());
        for (int k = 0; k < 4; ++k) out.push_back(uint8_t(n >> (8 * k)));
        out.insert(out.end(), b.begin(), b.end());
    }
    return out;
}

} // namespace s88m
