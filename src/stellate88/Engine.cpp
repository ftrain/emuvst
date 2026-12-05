#include "EngineRt.h"
#include <algorithm>
#include <cmath>
#include <cstring>

namespace s88 {

using namespace eng;

namespace {
constexpr double TAPE_SECS = 30;
} // namespace

Engine::Engine() : voices(size_t(numTracks * numVoices)), trk(numTracks),
    scratch(std::make_unique<NoteList>()), scratch2(std::make_unique<NoteList>()), liveList(std::make_unique<NoteList>()) {
    for (int t = 0; t < numTracks; ++t)
        for (int i = 0; i < numVoices; ++i) voices[size_t(t * numVoices + i)].t = t;
    for (int i = 0; i < numPerformTargets; ++i) { paramOut[i] = 0; paramDirty[i] = false; }
    for (auto& rt : trk) for (float& l : rt.lane) l = -1;
}

Engine::~Engine() {
    delete pending.exchange(nullptr);
    delete cur;
    collectGarbage();
}

void Engine::prepare(double rate, int block) {
    sr = rate;
    maxBlock = std::max(16, block);
    trackBuf.assign(size_t(numTracks * 2 * maxBlock), 0.f);
    sendBuf.assign(size_t(numFx * 2 * maxBlock), 0.f);
    fxOut.assign(size_t(2 * maxBlock), 0.f);
    recMono.assign(size_t(maxBlock), 0.f);
    for (auto& f : fx) f.prepare(sr);
    for (auto& t : inserts) for (auto& f : t) f.prepare(sr);
    stut.prepare(sr);
    limiter.prepare(sr);
    tape.assign(size_t(sr * TAPE_SECS), 0.f);
    tapePos = 0;
    tapeWrite = 0;
    tapeLen = 0;
}

void Engine::setSnapshot(std::unique_ptr<Snapshot> s) {
    delete pending.exchange(s.release());
}

void Engine::collectGarbage() {
    Snapshot* s = nullptr;
    while (retired.pop(s)) delete s;
}

void Engine::swapIn() {
    Snapshot* p = pending.exchange(nullptr);
    if (p == nullptr) return;
    if (cur != nullptr && !retired.push(cur)) { // no room to retire it: try again next block
        Snapshot* back = nullptr;
        if (!pending.compare_exchange_strong(back, p)) retired.push(p); // a newer one arrived; this one is garbage
        return;
    }
    cur = p;
    Song& S = cur->song;
    for (int i = 0; i < numParams; ++i) if (paramSet[i]) paramToSong(S, i, params[i]);
    for (int i = 0; i < numPerformTargets; ++i) if (ramps[i].on) paramToSong(S, i, paramOut[i].load(std::memory_order_relaxed));
    for (int t = 0; t < numTracks; ++t) {
        TrackRt& rt = trk[size_t(t)];
        Track& tr = S.tracks[size_t(t)];
        rt.barDirty = true; // the bar is built again from the new song, from where it is
        // MIDI CC 5 and 65 (glide time, glide on/off) hold over the patch until reset (CC 121)
        if (rt.ccGlideOn == 0) tr.patch.glide = 0;
        else if (rt.ccGlide >= 0) tr.patch.glide = rt.ccGlide;
        else if (rt.ccGlideOn == 1 && tr.patch.glide <= 0) tr.patch.glide = 80;
        // the song's pattern choice and lyric position apply when they change; between changes the engine owns them
        if (tr.cur != rt.songCur) { rt.cur = tr.cur; rt.songCur = tr.cur; }
        if (tr.word != rt.songWord) { rt.word = tr.word; rt.songWord = tr.word; }
        rt.cur = std::clamp(rt.cur, 0, int(tr.patterns.size()) - 1);
        if (rt.queued >= int(tr.patterns.size())) rt.queued = -1;
    }
}

void Engine::setParam(int i, float v) {
    if (i < 0 || i >= numParams) return;
    ramps[i].on = false;
    params[i] = v;
    paramSet[i] = true;
    if (cur != nullptr) paramToSong(cur->song, i, v);
}

Status Engine::status() const {
    const std::lock_guard<std::mutex> lock(statusMutex);
    if (sLatest.load(std::memory_order_acquire) & 4) sFront = sLatest.exchange(sFront, std::memory_order_acq_rel) & 3;
    return sbuf[sFront];
}

uint32_t Engine::rnd() {
    seed ^= seed << 13;
    seed ^= seed >> 17;
    seed ^= seed << 5;
    return seed;
}

// ====================================================================== voices
const Patch& Engine::patchOf(const Voice& v) const {
    const Track& tr = cur->song.tracks[size_t(v.t)];
    if (tr.mode == MODE_DRUMS && v.pad >= 0 && v.pad < int(tr.kit.size())) return tr.kit[size_t(v.pad)];
    return tr.patch;
}

int Engine::noteOn(int t, int note, int vel, int flags) {
    if (cur == nullptr || t < 0 || t >= numTracks) return -1;
    if (noteLog != nullptr && noteLog->size() < noteLog->capacity()) noteLog->push_back({ playing ? pos16 : -1.0, t, note, vel, flags });
    const Track& tr = cur->song.tracks[size_t(t)];
    Voice* vs = &voices[size_t(t * numVoices)];
    if (tr.mode == MODE_DRUMS) {
        const int vi = imod(note, 8);
        const Patch& P = tr.kit[size_t(vi)];
        if (P.choke)
            for (int i = 0; i < numVoices; ++i)
                if (i != vi && vs[i].on && vs[i].pad >= 0 && tr.kit[size_t(vs[i].pad)].choke == P.choke) release(vs[i], true);
        makeRoom(t, P.cost, vi);
        vs[vi].pad = vi;
        start(t, vi, P.note, vel, P, true, false, flags);
        return vi;
    }
    const Patch& P = tr.patch;
    const bool slide = (flags & NOTE_SLIDE) != 0;
    if (tr.mode != MODE_POLY) {
        // one voice: a note while one is held (legato) or a slide carries on without starting the
        // envelopes again; ALWAYS glides from any sounding note, LEGATO only between held ones, SLIDE
        // only into notes marked g
        Voice& v = vs[0];
        const bool overlap = v.on && v.held, sounding = v.on;
        bool legato = false, glide = false;
        switch (P.glideMode) {
        case GM_LEGATO: legato = overlap; glide = overlap; break;
        case GM_SLIDE: legato = (slide && sounding) || overlap; glide = slide && sounding; break;
        default: legato = overlap; glide = sounding; break;
        }
        if (legato) {
            retarget(v, note, vel, P, flags, glide);
            return 0;
        }
        makeRoom(t, P.cost, 0);
        vs[0].pad = -1;
        start(t, 0, note, vel, P, false, false, flags, glide && sounding ? v.pitch : -1);
        return 0;
    }
    int vi = 0;
    if (tr.mode == MODE_POLY) {
        double best = 1e300;
        for (int i = 0; i < numVoices; ++i) {
            const Voice& v = vs[i];
            if (!v.on) { vi = i; break; }
            const double s = (v.held ? 1e9 : 0) + double(v.age);
            if (s < best) { best = s; vi = i; }
        }
    }
    makeRoom(t, P.cost, vi);
    vs[vi].pad = -1;
    // poly glide: a new voice slides from the track's last note (ALWAYS), or only into a slide (SLIDE)
    const TrackRt& rt = trk[size_t(t)];
    bool anyHeld = false;
    for (int i = 0; i < numVoices; ++i) anyHeld = anyHeld || (vs[i].on && vs[i].held && i != vi);
    const bool glide = rt.lastPitch >= 0 && (P.glideMode == GM_ALWAYS ? P.glide > 0 : P.glideMode == GM_SLIDE ? slide : anyHeld && P.glide > 0);
    start(t, vi, note, vel, P, false, false, flags, glide ? rt.lastPitch : -1);
    return vi;
}

void Engine::makeRoom(int t, int need, int keep) { // steal the quietest voices when the chip's oscillator pool is full
    Voice* vs = &voices[size_t(t * numVoices)];
    for (int guard = 0; guard < numVoices; ++guard) {
        int used = 0;
        for (int i = 0; i < numVoices; ++i) if (vs[i].on && i != keep) used += patchOf(vs[i]).cost;
        if (used + need <= opPool) return;
        int q = -1;
        float ql = 1e30f;
        for (int i = 0; i < numVoices; ++i) {
            if (!vs[i].on || i == keep) continue;
            float l = 0;
            for (const auto& s : vs[i].ops) l = std::max(l, s.env);
            if (l < ql) { ql = l; q = i; }
        }
        if (q < 0) return;
        vs[q].on = false;
    }
}

void Engine::noteOff(int t, int note) {
    if (cur == nullptr || t < 0 || t >= numTracks) return;
    const Track& tr = cur->song.tracks[size_t(t)];
    if (tr.mode == MODE_DRUMS) return;
    for (int i = 0; i < numVoices; ++i) {
        Voice& v = voices[size_t(t * numVoices + i)];
        if (!v.on || !v.held) continue;
        if (tr.mode != MODE_POLY && v.nstack > 1) { // back to the note still held, as a mono synth does
            int w = 0;
            bool gone = false; // one key at a time: the same note struck twice in a row is two entries
            for (int j = 0; j < v.nstack; ++j) { if (!gone && v.stack[j] == note) { gone = true; continue; } v.stack[w++] = v.stack[j]; }
            if (w > 0) {
                v.nstack = w;
                if (note == v.note) {
                    v.note = v.stack[v.nstack - 1];
                    v.pitchTarget = v.note;
                    if (patchOf(v).glideMode == GM_SLIDE) v.pitch = v.note;
                }
                continue;
            }
            v.nstack = 1;
        }
        // engine.js releases a MONO voice on any note-off; that cuts a held note when an earlier one ends
        if (v.note != note) continue;
        // a sung word on a MONO track waits up to 60 ms for the next note: one that comes is sung legato
        if (tr.mode != MODE_POLY && v.spOn && !v.spDone && !v.released) {
            v.graceAt = sampleClock + uint64_t(blockPos) + uint64_t(0.06 * sr);
            v.nstack = 0;
            continue;
        }
        release(v, false);
    }
}

void Engine::allOff() { for (auto& v : voices) v.on = false; }
void Engine::allOffSoft() { for (auto& v : voices) if (v.on) release(v, false); }

void Engine::say(int t) {
    if (cur == nullptr || t < 0 || t >= numTracks) return;
    const Track& tr = cur->song.tracks[size_t(t)];
    if (tr.mode == MODE_DRUMS) return;
    Voice& v = voices[size_t(t * numVoices)];
    v.pad = -1;
    start(t, 0, 57, 100, tr.patch, false, true);
    release(v, false);
}

// ====================================================================== for the mix and the status
void Engine::renderTrackVoices(int t, int i0, int i1) {
    for (int vi = 0; vi < numVoices; ++vi) {
        Voice& v = voices[size_t(t * numVoices + vi)];
        if (!v.on) continue;
        const float pk = renderVoice(v, i0, i1);
        if (pk > peaks[t]) peaks[t] = pk;
    }
}

void Engine::voiceStatus(int t, float decay) {
    int used = 0;
    for (int vi = 0; vi < numVoices; ++vi) {
        const Voice& v = voices[size_t(t * numVoices + vi)];
        float a = 0;
        if (v.on) { used += patchOf(v).cost; a = 0.15f; for (const auto& s : v.ops) a = std::max(a, s.env); }
        else a = st.activity[t][vi] * decay;
        st.activity[t][vi] = a;
    }
    st.pool[t] = used;
    // the TABLE operator's place: on the most recent voice, else where the patch puts it
    st.tableOn[t] = false;
    if (cur == nullptr || t >= cur->song.nTracks) return;
    int vi = -1;
    uint64_t best = 0;
    for (int i = 0; i < numVoices; ++i) { const Voice& v = voices[size_t(t * numVoices + i)]; if (v.age > best) { best = v.age; vi = i; } }
    const Patch& P = vi >= 0 ? patchOf(voices[size_t(t * numVoices + vi)]) : cur->song.tracks[size_t(t)].patch;
    for (int k = 0; k < numOps; ++k) {
        const Op& o = P.ops[size_t(k)];
        if (o.type != OP_TABLE) continue;
        st.tableOn[t] = true;
        if (vi >= 0) for (int a = 0; a < 3; ++a) st.tablePos[t][a] = voices[size_t(t * numVoices + vi)].ops[k].tpos[a];
        else { st.tablePos[t][0] = clampf(o.pos, 0, 127); st.tablePos[t][1] = clampf(o.posY, 0, 127); st.tablePos[t][2] = clampf(o.posZ, 0, 127); }
        break;
    }
}

void Engine::releaseTrack(int t, bool hard) {
    for (int vi = 0; vi < numVoices; ++vi) {
        Voice& v = voices[size_t(t * numVoices + vi)];
        if (!v.on) continue;
        if (hard) v.on = false; else release(v, false);
    }
}

} // namespace s88
