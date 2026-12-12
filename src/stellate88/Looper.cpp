// THE LOOPER (docs/STELLATE88.md section 61): see Looper.h.
#include "Looper.h"
#include <algorithm>
#include <cmath>
#include <cstring>

namespace s88 {

const char* const LOOP_ACT_NAMES[LA_COUNT] = { "REC", "PLAY", "DUB", "STOP", "CYCLE", "UNDO", "REDO", "CLEAR", "HALF", "DOUBLE", "REVERSE" };
const char* const LOOP_STATE_NAMES[6] = { "EMPTY", "ARMED", "REC", "PLAY", "DUB", "STOP" };

int loopActIndex(const char* name) {
    if (name == nullptr) return -1;
    for (int i = 0; i < LA_COUNT; ++i) if (std::strcmp(name, LOOP_ACT_NAMES[i]) == 0) return i;
    return -1;
}

namespace {
constexpr long JOB_CHUNK = 65536; // frames an UNDO or a REDO swaps back a block (a 30 s loop at 48 kHz: 22 blocks)
inline int16_t q16(float x) { x = x < -1.f ? -1.f : x > 1.f ? 1.f : x; return int16_t(std::lround(x * 32767.f)); }
inline float f16(int16_t v) { return float(v) * (1.f / 32767.f); }
inline bool bit(const uint64_t* b, long f) { return ((b[f >> 6] >> (f & 63)) & 1u) != 0; }
inline void setBit(uint64_t* b, long f) { b[f >> 6] |= uint64_t(1) << (f & 63); }
} // namespace

void Looper::setBuffers(int k, void* mem, long cap) {
    if (!ok(k) || mem == nullptr || cap <= 0) return;
    Loop& l = L[k];
    l.buf = static_cast<int16_t*>(mem);
    l.undo = l.buf + 2 * cap;
    l.touched = reinterpret_cast<uint64_t*>(l.buf + 4 * cap);
    l.cap = cap;
    l.state = LP_EMPTY; l.pend = -1; l.len = 0; l.steps = 0; l.job = -1;
    l.canUndo = l.canRedo = l.baseLayer = l.rev = l.free = l.oneBar = l.waitStart = false;
}

void Looper::reset() {
    for (Loop& l : L) {
        l.state = LP_EMPTY; l.pend = -1; l.len = 0; l.steps = 0; l.job = -1; l.peak = 0; l.pos = 0;
        l.canUndo = l.canRedo = l.baseLayer = l.rev = l.free = l.oneBar = l.waitStart = false;
    }
    tempoReq = 0;
}

bool Looper::hasContent() const {
    for (const Loop& l : L) if (l.state != LP_EMPTY && l.state != LP_ARMED && !(l.state == LP_REC && l.free)) return true;
    return false;
}

bool Looper::active() const {
    if (tempoReq > 0) return true;
    for (const Loop& l : L) if (l.buf != nullptr && (l.state != LP_EMPTY || l.job >= 0)) return true;
    return false;
}

void Looper::startDub(Loop& l) {
    std::memset(l.touched, 0, (size_t(l.len) / 64 + 1) * sizeof(uint64_t));
    l.state = LP_DUB; l.canUndo = true; l.canRedo = false; l.baseLayer = false;
}

// the first recording done: `frames` of it, `steps` long on the song, then `next` (PLAY, DUB or STOP)
void Looper::endRec(Loop& l, long frames, double steps, int next) {
    l.pend = -1; l.oneBar = false; l.free = false;
    if (frames <= 0 || steps < 4) { l.state = LP_EMPTY; l.len = 0; l.steps = 0; return; }
    l.len = std::min(frames, l.len);
    l.steps = steps;
    l.state = LP_PLAY; l.baseLayer = true; l.canUndo = true; l.canRedo = false;
    if (next == LP_DUB) startDub(l);
    else if (next == LP_STOP) l.state = LP_STOP;
}

// a free loop done (the transport stopped): its length a power of two of bars (a quarter bar at least) whose tempo
// falls in 80..160; the tempo asked for, the loop waiting for the transport
void Looper::finishFree(Loop& l, double sr) {
    l.pend = -1; l.oneBar = false; l.free = false;
    if (l.len < long(sr * 0.25)) { l.state = LP_EMPTY; l.len = 0; return; }
    const double secs = double(l.len) / sr;
    double steps = 16, bpm = 60.0 * (steps / 4) / secs;
    while (bpm < 80 && steps < 16 * 64) { steps *= 2; bpm *= 2; }
    while (bpm >= 160 && steps > 4) { steps /= 2; bpm /= 2; }
    bpm = std::clamp(std::round(bpm * 100) / 100, 20.0, 300.0);
    l.steps = steps;
    l.state = LP_PLAY; l.baseLayer = true; l.canUndo = true; l.canRedo = false;
    l.waitStart = true;
    tempoReq = bpm;
}

bool Looper::act(int k, int a, bool playing, bool canFree, double sr) {
    if (!ok(k)) return false;
    rate = sr;
    Loop& l = L[k];
    if (a == LA_CYCLE) a = l.state == LP_EMPTY || l.state == LP_ARMED ? LA_REC : l.state == LP_PLAY ? LA_DUB : LA_PLAY;
    const bool has = l.len > 0 && (l.state == LP_PLAY || l.state == LP_DUB || l.state == LP_STOP);
    switch (a) {
    case LA_REC:
        if (l.buf == nullptr) return false;
        if (l.state == LP_EMPTY) {
            l.pend = -1; l.oneBar = false; l.job = -1; l.rev = false; l.canUndo = l.canRedo = l.baseLayer = false; l.len = 0; l.waitStart = false;
            if (canFree && !hasContent()) { l.state = LP_REC; l.free = true; return false; } // (its length sets the tempo)
            l.state = LP_ARMED; l.free = false;
            return canFree; // (stopped, with loops playing: the transport starts, and the recording with its first bar)
        }
        if (l.state == LP_ARMED) { l.oneBar = !l.oneBar; return false; } // (pressed again before the bar: one bar of it)
        if (l.state == LP_REC) return act(k, LA_PLAY, playing, canFree, sr);
        return false;
    case LA_PLAY:
        if (l.state == LP_ARMED) { l.oneBar = true; return false; }
        if (l.state == LP_REC) {
            if (l.free) { finishFree(l, sr); return tempoReq > 0; }
            l.pend = LP_PLAY; return false;
        }
        if (l.state == LP_DUB) { l.state = LP_PLAY; l.pend = -1; return false; }
        if (l.state == LP_PLAY) { l.pend = -1; return false; } // (a STOP waiting for the bar, taken back)
        if (l.state == LP_STOP) { if (playing) l.pend = LP_PLAY; else { l.state = LP_PLAY; l.pend = -1; return canFree; } }
        return false;
    case LA_DUB:
        if (l.state == LP_REC) { if (l.free) { finishFree(l, sr); l.pend = LP_DUB; return tempoReq > 0; } l.pend = LP_DUB; return false; }
        if ((l.state == LP_PLAY || l.state == LP_STOP) && l.job < 0 && l.len > 0) { startDub(l); l.pend = -1; }
        return false;
    case LA_STOP:
        if (l.state == LP_ARMED) { l.state = LP_EMPTY; l.oneBar = false; return false; }
        if (l.state == LP_REC) { if (l.free) { finishFree(l, sr); l.pend = LP_STOP; return false; } l.pend = LP_STOP; return false; }
        if (l.state == LP_DUB) l.state = LP_PLAY;
        if (l.state == LP_PLAY) { if (playing) l.pend = LP_STOP; else l.state = LP_STOP; }
        else if (l.state == LP_STOP) l.pend = -1;
        return false;
    case LA_UNDO:
        if (l.state == LP_DUB) l.state = LP_PLAY;
        if (!l.canUndo || l.job >= 0 || !has) return false;
        l.canUndo = false; l.canRedo = true;
        if (l.baseLayer) { l.state = LP_EMPTY; l.pend = -1; } // (the first recording itself: the loop empty, its frames kept for REDO)
        else l.job = 0;
        return false;
    case LA_REDO:
        if (!l.canRedo || l.job >= 0 || l.len <= 0) return false;
        l.canRedo = false; l.canUndo = true;
        if (l.baseLayer) l.state = LP_PLAY;
        else l.job = 0;
        return false;
    case LA_CLEAR:
        l.state = LP_EMPTY; l.pend = -1; l.len = 0; l.steps = 0; l.job = -1;
        l.canUndo = l.canRedo = l.baseLayer = l.rev = l.free = l.oneBar = l.waitStart = false;
        return false;
    case LA_HALF:
        if (!has || l.job >= 0 || l.steps < 8 || l.len < 2) return false;
        if (l.state == LP_DUB) l.state = LP_PLAY;
        l.steps /= 2; l.len /= 2;
        l.canUndo = l.canRedo = false; // (the layer's undo was the whole length's)
        return false;
    case LA_DOUBLE:
        if (!has || l.job >= 0 || l.len * 2 > l.cap) return false;
        if (l.state == LP_DUB) l.state = LP_PLAY;
        std::memcpy(l.buf + 2 * l.len, l.buf, size_t(l.len) * 2 * sizeof(int16_t));
        l.len *= 2; l.steps *= 2;
        l.canUndo = l.canRedo = false;
        return false;
    case LA_REVERSE:
        if (!has) return false;
        l.rev = !l.rev;
        return false;
    default: return false;
    }
}

void Looper::transportStarted(double at) {
    for (Loop& l : L) {
        if (l.state == LP_REC && l.free) { const int next = l.pend; finishFree(l, rate); if (next == LP_DUB && l.state == LP_PLAY) startDub(l); }
        if (l.waitStart) { l.start16 = at; l.waitStart = false; if (l.pend == LP_DUB && l.state == LP_PLAY) startDub(l); if (l.pend == LP_STOP) l.state = LP_STOP; l.pend = -1; }
    }
}

void Looper::transportStopped(double at, double sps) {
    for (Loop& l : L) {
        if (l.state == LP_REC && !l.free) {
            const double bars = std::floor((at - l.start16) / 16 + 1e-9);
            if (bars >= 1) endRec(l, std::lround(bars * 16 * sps), bars * 16, LP_PLAY);
            else { l.state = LP_EMPTY; l.len = 0; l.pend = -1; l.oneBar = false; }
            continue;
        }
        if (l.state == LP_DUB) l.state = LP_PLAY;
        if (l.pend >= 0 && (l.state == LP_PLAY || l.state == LP_STOP)) { l.state = l.pend == LP_DUB ? LP_PLAY : l.pend; l.pend = -1; }
    }
}

void Looper::runJob(Loop& l) {
    const long end = std::min(l.len, l.job + JOB_CHUNK);
    for (long f = l.job; f < end; ++f)
        if (bit(l.touched, f)) { std::swap(l.buf[2 * f], l.undo[2 * f]); std::swap(l.buf[2 * f + 1], l.undo[2 * f + 1]); }
    l.job = end >= l.len ? -1 : end;
}

void Looper::process(const Ctx& c, const float* inL, const float* inR, float* const* outL, float* const* outR) {
    rate = c.sr;
    for (Loop& l : L) if (l.job >= 0) runJob(l);
    // the bar line in this block, if one is: the first sample on or past it (as the recorder punches in, section 44)
    int edge = -1;
    double edgeAt = 0;
    if (c.playing) {
        const double b = std::ceil(c.p0 / 16 - 1e-9) * 16;
        double d = (b - c.p0) * c.sps;
        if (std::fabs(d - std::round(d)) < 1e-4) d = std::round(d);
        const double i = std::ceil(d);
        if (i >= 0 && i < c.n) { edge = int(i); edgeAt = b; }
    }
    for (int k = 0; k < numLoops; ++k) {
        Loop& l = L[k];
        if (l.buf == nullptr) continue;
        float pk = 0;
        float* oL = outL[k];
        float* oR = outR[k];
        for (int i = 0; i < c.n; ++i) {
            const float xl = inL != nullptr ? inL[i] : 0.f, xr = inR != nullptr ? inR[i] : xl;
            if (i == edge) { // ---- the bar line: what waits for it
                if (l.state == LP_ARMED) { l.state = LP_REC; l.start16 = edgeAt - c.late16; l.len = 0; l.pend = l.oneBar ? LP_PLAY : -1; l.oneBar = false; }
                else if (l.state == LP_REC && !l.free) { if (l.pend >= 0) endRec(l, l.len, edgeAt - l.start16, l.pend); }
                else if (l.pend >= 0 && (l.state == LP_PLAY || l.state == LP_DUB || l.state == LP_STOP)) {
                    const int to = l.pend;
                    l.pend = -1;
                    if (to == LP_DUB) { if (l.job < 0) startDub(l); }
                    else l.state = to;
                }
            }
            if (l.state == LP_REC) {
                if (!l.free && !c.playing) continue;
                if (l.len >= l.cap) { // (full: the bars it has, or a free one as it is)
                    if (l.free) { finishFree(l, c.sr); continue; }
                    const double bars = std::floor((c.p0 + double(i) / c.sps - l.start16) / 16 + 1e-9);
                    if (bars >= 1) endRec(l, std::lround(bars * 16 * c.sps), bars * 16, LP_PLAY);
                    else { l.state = LP_EMPTY; l.len = 0; l.pend = -1; }
                    continue;
                }
                l.buf[2 * l.len] = q16(xl);
                l.buf[2 * l.len + 1] = q16(xr);
                ++l.len;
                continue;
            }
            if ((l.state != LP_PLAY && l.state != LP_DUB) || !c.playing || l.len <= 0 || l.steps <= 0 || l.waitStart) continue;
            // ---- its place: the song's, from its first bar, round its length (a tempo change is a change of speed)
            const double p = c.p0 + double(i) / c.sps;
            double q = std::fmod(p - l.start16, l.steps);
            if (q < 0) q += l.steps;
            double f = q / l.steps * double(l.len);
            if (std::fabs(f - std::round(f)) < 1e-6) f = std::round(f);
            if (l.rev) { f = double(l.len - 1) - f; if (f < 0) f += double(l.len); }
            long f0 = long(f);
            if (f0 >= l.len) f0 = l.len - 1;
            const long f1 = f0 + 1 < l.len ? f0 + 1 : 0;
            const float fr = float(f - double(f0));
            const float vl = f16(l.buf[2 * f0]) + (f16(l.buf[2 * f1]) - f16(l.buf[2 * f0])) * fr;
            const float vr = f16(l.buf[2 * f0 + 1]) + (f16(l.buf[2 * f1 + 1]) - f16(l.buf[2 * f0 + 1])) * fr;
            oL[i] += vl * l.level;
            oR[i] += vr * l.level;
            pk = std::max(pk, std::max(std::fabs(vl), std::fabs(vr)) * l.level);
            if (l.state == LP_DUB) { // ---- the layer: the frame under it faded, the input added (its old value kept for UNDO)
                long w = fr < 0.5f ? f0 : f1;
                if (c.late16 > 0) { // (the input as late as the output: written where it was heard)
                    double qw = std::fmod(p - c.late16 - l.start16, l.steps);
                    if (qw < 0) qw += l.steps;
                    double fw = qw / l.steps * double(l.len);
                    if (l.rev) { fw = double(l.len - 1) - fw; if (fw < 0) fw += double(l.len); }
                    w = std::clamp(long(std::lround(fw)), 0L, l.len - 1);
                }
                if (!bit(l.touched, w)) { l.undo[2 * w] = l.buf[2 * w]; l.undo[2 * w + 1] = l.buf[2 * w + 1]; setBit(l.touched, w); }
                l.buf[2 * w] = q16(f16(l.buf[2 * w]) * l.fade + xl);
                l.buf[2 * w + 1] = q16(f16(l.buf[2 * w + 1]) * l.fade + xr);
            }
        }
        l.peak = std::max(pk, l.peak * 0.9f);
        if ((l.state == LP_PLAY || l.state == LP_DUB) && c.playing && l.steps > 0 && !l.waitStart) {
            double q = std::fmod(c.p0 + double(c.n) / c.sps - l.start16, l.steps);
            if (q < 0) q += l.steps;
            l.pos = float(q / l.steps);
            if (l.rev) l.pos = 1 - l.pos;
        } else if (l.state == LP_REC && !l.free && c.playing) l.pos = 0;
        else if (l.state != LP_STOP) l.pos = 0;
    }
}

void Looper::status(LoopStatus* out) const {
    for (int k = 0; k < numLoops; ++k) {
        const Loop& l = L[k];
        LoopStatus& s = out[k];
        s.state = l.state; s.pend = l.state == LP_ARMED && l.oneBar ? LP_PLAY : l.pend;
        s.frames = l.len; s.steps = l.state == LP_EMPTY ? 0 : l.steps;
        s.pos = l.pos; s.level = l.level; s.fade = l.fade; s.peak = l.peak; s.track = l.track;
        s.rev = l.rev; s.canUndo = l.canUndo && l.job < 0; s.canRedo = l.canRedo && l.job < 0; s.ready = l.buf != nullptr;
    }
}

bool Looper::copy(int k, float* out, long maxFrames, long& frames) const {
    frames = 0;
    if (!ok(k)) return false;
    const Loop& l = L[k];
    if (l.buf == nullptr || l.len <= 0 || !(l.state == LP_PLAY || l.state == LP_DUB || l.state == LP_STOP)) return false;
    frames = std::min(l.len, maxFrames);
    for (long f = 0; f < frames; ++f) {
        const long s = l.rev ? l.len - 1 - f : f;
        out[2 * f] = f16(l.buf[2 * s]);
        out[2 * f + 1] = f16(l.buf[2 * s + 1]);
    }
    return frames > 0;
}

} // namespace s88
