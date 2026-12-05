#include "Io88.h"

namespace s88m {

void Io88::post(const InputEvent& e) {
    const std::lock_guard<std::mutex> g(lock);
    queue.push_back(e);
}

void Io88::midiIn(uint8_t s, uint8_t a, uint8_t b) {
    midi.push(s, a, b);
}

void Io88::runUntil(Time t) {
    for (;;) {
        InputEvent e;
        {
            const std::lock_guard<std::mutex> g(lock);
            if (queue.empty() || queue.front().t > t) break;
            e = std::move(queue.front());
            queue.pop_front();
        }
        if (toCpu) toCpu(e);
    }
    clock = t;
}

} // namespace s88m
