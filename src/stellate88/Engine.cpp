#include "EngineImpl.h"
#include <algorithm>
#include <cmath>
#include <cstring>

namespace s88 {

using namespace eng;

namespace {
constexpr double TAPE_SECS = 30;
enum EvType { EV_ON, EV_OFF, EV_STEP, EV_BEAT, EV_MIDI };
} // namespace

Engine::Engine() : voices(size_t(numTracks * numVoices)), trk(numTracks) {
    for (int t = 0; t < numTracks; ++t)
        for (int i = 0; i < numVoices; ++i) voices[size_t(t * numVoices + i)].t = t;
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
    for (int t = 0; t < numTracks; ++t) {
        TrackRt& rt = trk[size_t(t)];
        Track& tr = S.tracks[size_t(t)];
        // the song's pattern choice and lyric position apply when they change; between changes the engine owns them
        if (tr.cur != rt.songCur) { rt.cur = tr.cur; rt.songCur = tr.cur; }
        if (tr.word != rt.songWord) { rt.word = tr.word; rt.songWord = tr.word; }
        rt.cur = std::clamp(rt.cur, 0, int(tr.patterns.size()) - 1);
        if (rt.queued >= int(tr.patterns.size())) rt.queued = -1;
    }
}

void Engine::setParam(int i, float v) {
    if (i < 0 || i >= numParams) return;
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
        if (v.note == note) release(v, false);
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

// ====================================================================== sequencer
void Engine::queuePattern(int t, int p) {
    if (cur == nullptr || t < 0 || t >= numTracks) return;
    TrackRt& rt = trk[size_t(t)];
    p = std::clamp(p, 0, int(cur->song.tracks[size_t(t)].patterns.size()) - 1);
    if (!playing) { rt.cur = p; rt.queued = -1; return; }
    rt.queued = p;
    rt.queuedAt = (std::floor(pos16 / 16 + 1e-9) + 1) * 16;
}

void Engine::play() {
    if (playing || cur == nullptr) return;
    playing = true;
    pos16 = 0;
    relocate(0);
    for (auto& rt : trk) if (rt.queued >= 0) rt.queuedAt = 0;
}

void Engine::stop() {
    if (!playing) return;
    playing = false;
    allOffSoft();
    numPending = 0;
    for (auto& rt : trk) { rt.laneNow = -1; rt.laneDst = 0; rt.playStep = -1; }
    if (rs.state == 1) rs.state = 0; // an armed resample that never started
}

void Engine::relocate(double pos) {
    const Song& S = cur->song;
    if (numPending > 0 || pos != 0) allOffSoft();
    numPending = 0;
    const double loopLen = double(S.loop[1] - S.loop[0]) * 16;
    for (int t = 0; t < numTracks; ++t) {
        TrackRt& rt = trk[size_t(t)];
        const Track& tr = S.tracks[size_t(t)];
        const double D = DIV_STEPS[tr.div];
        rt.origin = mode == 1 ? std::floor(pos / loopLen + 1e-9) * loopLen : 0;
        rt.k = long(std::ceil((pos - rt.origin) / D - 1e-6));
        if (rt.k < 0) rt.k = 0;
        const int len = tr.patterns[size_t(rt.cur)].len;
        rt.pass = mode == 1 ? 0 : int(rt.k / len);
        if (rt.queued >= 0) rt.queuedAt = std::floor(pos / 16 + 1e-9) * 16 + (std::fmod(pos, 16) > 1e-9 ? 16 : 0);
    }
    barNext = std::ceil(pos / 4 - 1e-9);
}

double Engine::stepPos(int t, long k) const { // swing, groove and offsets, in sixteenths
    const Song& S = cur->song;
    const Track& tr = S.tracks[size_t(t)];
    const double D = DIV_STEPS[tr.div], local16 = double(k) * D;
    double at = trk[size_t(t)].origin + local16;
    const double sw = (S.swing - 50) / 50; // 50% = straight
    const double r = std::round(local16);
    if (std::fabs(local16 - r) < 1e-6) {
        const long ri = long(r);
        if (S.swingDiv == 16 && imod(ri, 2) == 1) at += sw * 0.5;
        if (S.swingDiv == 8 && imod(ri, 4) == 2) at += sw;
    }
    at += tr.groove / 100 * 0.5; // the track played early (negative) or late
    return at;
}

bool Engine::patternFor(int t, long k, int& pat, int& local) const {
    const Song& S = cur->song;
    const Track& tr = S.tracks[size_t(t)];
    if (mode == 0) {
        pat = trk[size_t(t)].cur;
        local = int(k % tr.patterns[size_t(pat)].len);
        return true;
    }
    const double D = DIV_STEPS[tr.div];
    const double p16 = double(k) * D + S.loop[0] * 16;
    const int bar = int(std::floor(p16 / 16 + 1e-9));
    for (const Clip& c : S.clips) {
        if (c.t != t || bar < c.bar || bar >= c.bar + c.len) continue;
        if (c.p < 0 || c.p >= int(tr.patterns.size())) return false;
        pat = c.p;
        const long into = long(std::lround((p16 - c.bar * 16) / D));
        local = int(into % tr.patterns[size_t(pat)].len);
        return true;
    }
    return false;
}

void Engine::schedule(double pos, uint8_t type, int t, int note, int vel, int flags) {
    if (numPending >= maxPending) return;
    pend[numPending++] = { pos, type, int8_t(t), uint8_t(note & 127), uint8_t(std::clamp(vel, 0, 127)), uint8_t(flags) };
}

void Engine::sequence(double p1) {
    const Song& S = cur->song;
    const double loopLen = double(S.loop[1] - S.loop[0]) * 16;
    for (int t = 0; t < numTracks; ++t) {
        TrackRt& rt = trk[size_t(t)];
        const Track& tr = S.tracks[size_t(t)];
        const double D = DIV_STEPS[tr.div];
        for (int guard = 0; guard < 4096; ++guard) {
            const double nominal = rt.origin + double(rt.k) * D;
            if (rt.queued >= 0 && nominal >= rt.queuedAt - 1e-9) { // a queued pattern starts at its bar
                rt.cur = rt.queued;
                rt.queued = -1;
                rt.origin = rt.queuedAt;
                rt.k = 0;
                rt.pass = 0;
                continue;
            }
            if (mode == 1 && double(rt.k) * D >= loopLen - 1e-9) { rt.origin += loopLen; rt.k = 0; continue; }
            const double at = stepPos(t, rt.k);
            if (at >= p1 + D) break;
            int pat = 0, local = 0;
            if (patternFor(t, rt.k, pat, local)) {
                const Pattern& P = tr.patterns[size_t(pat)];
                if (local == 0 && rt.k > 0) rt.pass++;
                const int laneV = P.lane.dst ? P.lane.vals[size_t(local)] : -1;
                // a step event sets the track's lane value; its destination rides in the type's high bits
                if (numPending < maxPending)
                    pend[numPending++] = { at, uint8_t(EV_STEP | (std::clamp(P.lane.dst, 0, 31) << 3)), int8_t(t), uint8_t(local & 255), uint8_t(laneV < 0 ? 255 : std::min(laneV, 127)), 0 };
                for (const NoteEv& nt : P.notes) {
                    if (nt.s != local) continue;
                    if (nt.p < 100 && frand() * 100 >= float(nt.p)) continue;
                    if (nt.c >= 1 && nt.c <= 3 && rt.pass % (nt.c + 1) != 0) continue;
                    if (nt.c == 4 && !fill) continue;
                    if (nt.c == 5 && fill) continue;
                    const double hum = tr.human / 100;
                    const double nAt = at + nt.o / 100 * D + (hum > 0 ? srand() * hum * D * 0.15 : 0);
                    const int vel = std::clamp(int(std::lround(nt.v + (hum > 0 ? srand() * hum * 22 : 0))), 1, 127);
                    const int reps = std::max(1, nt.r);
                    for (int q = 0; q < reps; ++q)
                        schedule(nAt + q * D / reps, EV_ON, t, nt.n, std::clamp(int(std::lround(vel * (1 - q * 0.12))), 1, 127),
                                 (q == 0 && nt.g ? NOTE_SLIDE : 0) | (nt.a ? NOTE_ACCENT : 0));
                    if (tr.mode != MODE_DRUMS) schedule(nAt + nt.l * D - 2 / s16(), EV_OFF, t, nt.n, 0);
                }
            }
            rt.k++;
        }
    }
}

// ====================================================================== commands, MIDI
void Engine::runCommand(const Command& c) {
    switch (c.type) {
    case Command::Play: play(); break;
    case Command::Stop: stop(); break;
    case Command::NoteOn: noteOn(c.a, c.b, c.c); break;
    case Command::NoteOff: noteOff(c.a, c.b); break;
    case Command::LiveNoteOn: liveNoteOn(c.a, c.b, c.c); break;
    case Command::LiveNoteOff: liveNoteOff(c.a, c.b); break;
    case Command::Queue: queuePattern(c.a, c.b); break;
    case Command::SetCur: if (c.a >= 0 && c.a < numTracks) { trk[size_t(c.a)].cur = c.b; trk[size_t(c.a)].queued = -1; } break;
    case Command::Say: say(c.a); break;
    case Command::AllOff: allOff(); break;
    case Command::AllOffSoft: allOffSoft(); break;
    case Command::SetMode:
        if (c.a != mode) { mode = c.a; if (playing) relocate(pos16); }
        break;
    case Command::SetRec: rec = c.a != 0; break;
    case Command::SetMetro: metro = c.a != 0; break;
    case Command::SetQuant: quant = std::clamp(c.a, 0, 100); break;
    case Command::SetFill: fill = c.a != 0; break;
    case Command::SetModWheel: modWheelUi = clampf(c.x, 0, 1); break;
    case Command::StartResample:
        if (rs.state == 0 && c.buf != nullptr) {
            rs = { 1, c.a, c.buf, c.cap, 0 };
            rsDone = false;
            if (!playing) play();
        }
        break;
    case Command::FinishResample:
        if (rs.state != 0) { rsLen = rs.len; rsTrack = rs.track; rs.state = 0; rsDone.store(true, std::memory_order_release); }
        break;
    }
}

bool Engine::resampleDone(size_t& len, int& track) {
    if (!rsDone.exchange(false, std::memory_order_acquire)) return false;
    len = rsLen;
    track = rsTrack;
    return true;
}

int Engine::liveNoteOn(int t, int n, int vel) {
    const int vi = noteOn(t, n, vel);
    if (vi < 0 || !playing || !rec || mode != 0 || n < 0 || n > 127) return vi;
    TrackRt& rt = trk[size_t(t)];
    const Track& tr = cur->song.tracks[size_t(t)];
    const Pattern& p = tr.patterns[size_t(rt.cur)];
    const double raw = (pos16 - rt.origin) / DIV_STEPS[tr.div], q = quant / 100.0;
    const double near = std::round(raw), at = raw + (near - raw) * q;
    const int s = imod(long(std::round(at)), p.len);
    const int off = int(std::lround((at - std::round(at)) * 100));
    const int nn = tr.mode == MODE_DRUMS ? imod(n, 8) : n;
    RecordEvent e;
    e.on = true; e.t = t; e.pat = rt.cur; e.s = s; e.n = nn; e.v = vel; e.o = std::clamp(off, -50, 50); e.l = 1;
    records.push(e);
    rt.recHeld[n] = true;
    rt.recAt[n] = raw;
    rt.recS[n] = s;
    rt.recPat[n] = rt.cur;
    rt.recN[n] = nn;
    return vi;
}

void Engine::liveNoteOff(int t, int n) {
    noteOff(t, n);
    recordOff(t, n);
}

void Engine::recordOff(int t, int n) {
    if (t < 0 || t >= numTracks || n < 0 || n > 127 || cur == nullptr) return;
    TrackRt& rt = trk[size_t(t)];
    if (!rt.recHeld[n]) return;
    rt.recHeld[n] = false;
    const Track& tr = cur->song.tracks[size_t(t)];
    const int pat = std::clamp(rt.recPat[n], 0, int(tr.patterns.size()) - 1);
    const double now = (pos16 - rt.origin) / DIV_STEPS[tr.div];
    RecordEvent e;
    e.on = false; e.t = t; e.pat = pat; e.s = rt.recS[n]; e.n = rt.recN[n];
    e.l = std::clamp(int(std::lround(now - rt.recAt[n])), 1, tr.patterns[size_t(pat)].len);
    records.push(e);
}

void Engine::handleMidi(const MidiEvent& e) {
    if (cur == nullptr) return;
    const int type = e.status & 0xF0, ch = (e.status & 15) + 1;
    int targets[numTracks], nt = 0;
    for (int t = 0; t < numTracks; ++t) if (cur->song.tracks[size_t(t)].midiCh == ch) targets[nt++] = t;
    if (nt == 0 && follow.load(std::memory_order_relaxed)) targets[nt++] = std::clamp(selected.load(std::memory_order_relaxed), 0, numTracks - 1);
    for (int i = 0; i < nt; ++i) {
        const int t = targets[i];
        TrackRt& rt = trk[size_t(t)];
        // drum pads from a keyboard or Drum Rack start at C1 (36), not at note 0 as in engine.js
        const int note = cur->song.tracks[size_t(t)].mode == MODE_DRUMS ? imod(e.d1 - 36, 8) : e.d1;
        if (type == 0x90 && e.d2 > 0) {
            rt.sustained[note] = false;
            liveNoteOn(t, note, e.d2);
        } else if (type == 0x80 || type == 0x90) {
            if (rt.sustain) { // the key is up: its length is recorded now, the sound waits for the pedal
                rt.sustained[note] = true;
                recordOff(t, note);
            } else liveNoteOff(t, note);
        } else if (type == 0xE0) {
            rt.bend = float(((e.d2 << 7) | e.d1) - 8192) / 8192.f * 2;
        } else if (type == 0xB0) {
            if (e.d1 == 1) rt.modWheel = float(e.d2) / 127.f;
            else if (e.d1 == 64) {
                rt.sustain = e.d2 >= 64;
                if (!rt.sustain)
                    for (int n = 0; n < 128; ++n) if (rt.sustained[n]) { rt.sustained[n] = false; noteOff(t, n); }
            } else if (e.d1 == 123 || e.d1 == 120) {
                for (int v = 0; v < numVoices; ++v) {
                    Voice& vo = voices[size_t(t * numVoices + v)];
                    if (!vo.on) continue;
                    if (e.d1 == 120) vo.on = false; else release(vo, false);
                }
                for (auto& s : rt.sustained) s = false;
            } else if (e.d1 == 121) { rt.bend = 0; rt.modWheel = 0; rt.sustain = false; }
        }
    }
}

// ====================================================================== process
void Engine::setHostClock(bool isPlaying, double hostBpm, double hostPos16) {
    host.valid = true;
    host.playing = isPlaying;
    host.bpm = hostBpm;
    host.pos16 = hostPos16;
}

void Engine::renderSpan(int i0, int i1) {
    if (i1 <= i0) return;
    for (int t = 0; t < numTracks; ++t) {
        for (int vi = 0; vi < numVoices; ++vi) {
            Voice& v = voices[size_t(t * numVoices + vi)];
            if (!v.on) continue;
            const float pk = renderVoice(v, i0, i1);
            if (pk > peaks[t]) peaks[t] = pk;
        }
        // sends, with the lane's offset when it drives one
        const Track& tr = cur->song.tracks[size_t(t)];
        const TrackRt& rt = trk[size_t(t)];
        const float* L = &trackBuf[size_t(t * 2 * maxBlock)];
        const float* R = L + maxBlock;
        for (int k = 0; k < numFx; ++k) {
            const float s = clampf(tr.sends[k] + (rt.laneNow >= 0 && rt.laneDst == 10 + k ? float(rt.laneNow - 64) : 0), 0, 100) / 100;
            if (s <= 0) continue;
            float* sl = &sendBuf[size_t(k * 2 * maxBlock)];
            float* sr2 = sl + maxBlock;
            for (int i = i0; i < i1; ++i) { sl[i] += L[i] * s; sr2[i] += R[i] * s; }
        }
    }
}

void Engine::process(float* mainL, float* mainR, float* const* trackOuts, int n, const MidiEvent* midi, int numMidi) {
    // long blocks run in pieces
    int done = 0, mi = 0;
    while (n - done > maxBlock) {
        const int end = done + maxBlock;
        int m0 = mi;
        while (mi < numMidi && midi[mi].offset < end) ++mi;
        MidiEvent local[256];
        int nl = 0;
        for (int k = m0; k < mi && nl < 256; ++k) { local[nl] = midi[k]; local[nl++].offset -= done; }
        float* to[16];
        if (trackOuts != nullptr) for (int c = 0; c < 16; ++c) to[c] = trackOuts[c] != nullptr ? trackOuts[c] + done : nullptr;
        process(mainL + done, mainR + done, trackOuts != nullptr ? to : nullptr, maxBlock, local, nl);
        done = end;
        if (host.valid) host.pos16 += maxBlock / s16();
    }
    if (done > 0) {
        MidiEvent local[256];
        int nl = 0;
        for (int k = mi; k < numMidi && nl < 256; ++k) { local[nl] = midi[k]; local[nl++].offset -= done; }
        float* to[16];
        if (trackOuts != nullptr) for (int c = 0; c < 16; ++c) to[c] = trackOuts[c] != nullptr ? trackOuts[c] + done : nullptr;
        process(mainL + done, mainR + done, trackOuts != nullptr ? to : nullptr, n - done, local, nl);
        return;
    }

    swapIn();
    if (cur == nullptr || maxBlock == 0) {
        std::fill(mainL, mainL + n, 0.f);
        std::fill(mainR, mainR + n, 0.f);
        if (trackOuts != nullptr) for (int c = 0; c < 16; ++c) if (trackOuts[c] != nullptr) std::fill(trackOuts[c], trackOuts[c] + n, 0.f);
        return;
    }
    const Song& S = cur->song;
    Command c;
    while (commands.pop(c)) runCommand(c);

    // the clock: the host's when it plays and we follow it, our own otherwise
    const bool follow_ = host.valid && host.playing && syncToHost.load(std::memory_order_relaxed);
    if (follow_) {
        bpm = std::clamp(host.bpm, 20.0, 400.0);
        if (!playing) { playing = true; pos16 = host.pos16; relocate(pos16); }
        else if (!hostWasPlaying || std::fabs(host.pos16 - expectedPos) > 0.05) { pos16 = host.pos16; relocate(pos16); }
        else pos16 = host.pos16;
    } else {
        if (hostWasPlaying && host.valid && syncToHost.load(std::memory_order_relaxed)) stop(); // the host stopped
        bpm = S.bpm;
    }
    hostWasPlaying = follow_;

    for (int t = 0; t < numTracks; ++t) std::fill_n(&trackBuf[size_t(t * 2 * maxBlock)], 2 * maxBlock, 0.f);
    std::fill(sendBuf.begin(), sendBuf.end(), 0.f);
    for (auto& p : peaks) p = 0;
    anySolo = false;
    for (const auto& tr : S.tracks) anySolo = anySolo || tr.solo;
    glfoPh += n / sr * bpm / 60 / 4;
    glfoPh -= std::floor(glfoPh);
    glfo = fsin(glfoPh);

    const double sps = s16();
    const double p0 = pos16, p1 = playing ? p0 + n / sps : p0;
    int nd = 0;
    if (playing) {
        sequence(p1);
        // beats: the metronome, and an armed resample starts on a bar
        for (; barNext * 4 < p1 && numPending < maxPending; barNext += 1) pend[numPending++] = { barNext * 4, EV_BEAT, 0, uint8_t(imod(long(barNext), 4) == 0 ? 1 : 0), 0, 0 };
        // take the events that fall in this block
        for (int i = 0; i < numPending;) {
            if (pend[i].pos < p1) {
                const Pending& e = pend[i];
                due[nd++] = { std::clamp(int(std::floor((e.pos - p0) * sps)), 0, n - 1), e.type, e.t, e.note, e.vel, e.pos, e.flags };
                pend[i] = pend[--numPending];
            } else ++i;
        }
        std::sort(due, due + nd, [](const Due& a, const Due& b) { return a.pos < b.pos; });
    }

    int pos = 0, di = 0, mj = 0;
    const int recT = rs.state > 0 && rs.track >= 0 ? rs.track : -1;
    for (;;) {
        const int nextDue = di < nd ? due[di].off : n;
        const int nextMidi = mj < numMidi ? std::clamp(midi[mj].offset, 0, n - 1) : n;
        const int next = std::min(nextDue, nextMidi);
        if (next >= n) break;
        renderSpan(pos, next);
        pos = std::max(pos, next);
        if (playing) pos16 = p0 + pos / sps; // so live notes record at the right place
        if (nextMidi <= nextDue) { handleMidi(midi[mj++]); continue; }
        const Due& e = due[di++];
        const int type = e.type & 7;
        TrackRt& rt = trk[size_t(std::clamp(int(e.t), 0, numTracks - 1))];
        switch (type) {
        case EV_ON: noteOn(e.t, e.note, e.vel, e.flags); break;
        case EV_OFF: noteOff(e.t, e.note); break;
        case EV_STEP:
            rt.laneDst = e.type >> 3;
            rt.laneNow = e.vel != 255 ? int(e.vel) : (rt.laneDst ? rt.laneNow : -1);
            rt.playStep = e.note;
            break;
        case EV_BEAT:
            if (e.note && rs.state == 1) { rs.state = 2; rs.len = 0; recStartAt = pos; }
            if (metro) click = e.note ? 2 : 1;
            if (click) clickAt = pos;
            break;
        default: break;
        }
    }
    renderSpan(pos, n);
    if (playing) pos16 = p1;
    expectedPos = p1;

    // the mix: tracks, effect returns, master, limiter
    float* fl = fxOut.data();
    float* fr = fl + maxBlock;
    std::fill_n(mainL, n, 0.f);
    std::fill_n(mainR, n, 0.f);
    for (int t = 0; t < numTracks; ++t) {
        const float* L = &trackBuf[size_t(t * 2 * maxBlock)];
        const float* R = L + maxBlock;
        for (int i = 0; i < n; ++i) { mainL[i] += L[i]; mainR[i] += R[i]; }
        if (trackOuts != nullptr) {
            if (trackOuts[t * 2] != nullptr) std::copy(L, L + n, trackOuts[t * 2]);
            if (trackOuts[t * 2 + 1] != nullptr) std::copy(R, R + n, trackOuts[t * 2 + 1]);
        }
    }
    for (int k = 0; k < numFx; ++k) {
        const FxSlot& slot = S.fx[size_t(k)];
        fx[k].set(slot, bpm);
        if (slot.type == FX_OFF) continue;
        const float* sl = &sendBuf[size_t(k * 2 * maxBlock)];
        fx[k].process(sl, sl + maxBlock, fl, fr, n);
        const float g = slot.ret / 100 * 1.4f;
        for (int i = 0; i < n; ++i) { mainL[i] += fl[i] * g; mainR[i] += fr[i] * g; }
    }
    if (click) {
        const float a = click == 2 ? 0.25f : 0.15f, w = click == 2 ? 0.25f : 0.18f;
        for (int i = clickAt; i < std::min(n, clickAt + 400); ++i) {
            const float s = std::sin(float(i - clickAt) * w) * a * (1 - float(i - clickAt) / 400);
            mainL[i] += s;
            mainR[i] += s;
        }
        click = 0;
    }
    const float mg = S.master / 100 * 1.3f;
    for (int i = 0; i < n; ++i) { mainL[i] *= mg; mainR[i] *= mg; }
    limiter.process(mainL, mainR, n);

    // capture: the tape, and a resample of the master or one track
    if (!tape.empty()) {
        for (int i = 0; i < n; ++i) {
            tape[tapePos] = (mainL[i] + mainR[i]) * 0.5f;
            if (++tapePos == tape.size()) tapePos = 0;
        }
        tapeWrite.store(tapePos, std::memory_order_release);
        tapeLen.store(std::min(tape.size(), tapeLen.load(std::memory_order_relaxed) + size_t(n)), std::memory_order_release);
    }
    if (rs.state == 2) {
        const int from = recStartAt >= 0 ? recStartAt : 0;
        for (int i = from; i < n && rs.len < rs.cap; ++i) {
            float x;
            if (recT >= 0) { const float* L = &trackBuf[size_t(recT * 2 * maxBlock)]; x = L[i] + L[i + maxBlock]; }
            else x = (mainL[i] + mainR[i]) * 0.5f;
            rs.buf[rs.len++] = x;
        }
        if (rs.len >= rs.cap) { rsLen = rs.len; rsTrack = rs.track; rs.state = 0; rsDone.store(true, std::memory_order_release); }
    }
    recStartAt = -1;

    // status
    Status& o = sbuf[sBack];
    const float decay = std::pow(0.85f, float(n) / 2048);
    float mp = 0;
    for (int i = 0; i < n; ++i) mp = std::max(mp, std::max(std::fabs(mainL[i]), std::fabs(mainR[i])));
    st.meters[8] = std::max(st.meters[8] * decay, mp);
    for (int t = 0; t < numTracks; ++t) {
        st.meters[t] = std::max(st.meters[t] * decay, peaks[t]);
        int used = 0;
        for (int vi = 0; vi < numVoices; ++vi) {
            const Voice& v = voices[size_t(t * numVoices + vi)];
            float a = 0;
            if (v.on) { used += patchOf(v).cost; a = 0.15f; for (const auto& s : v.ops) a = std::max(a, s.env); }
            else a = st.activity[t][vi] * decay;
            st.activity[t][vi] = a;
        }
        st.pool[t] = used;
        st.playStep[t] = trk[size_t(t)].playStep;
        st.cur[t] = trk[size_t(t)].cur;
        st.queued[t] = trk[size_t(t)].queued;
    }
    st.playing = playing;
    st.rec = rec;
    st.fill = fill;
    st.metro = metro;
    st.mode = mode;
    st.bpm = bpm;
    const double loopLen = double(S.loop[1] - S.loop[0]) * 16;
    st.posSteps = playing ? (mode == 1 ? std::fmod(pos16, loopLen) : pos16) : 0;
    st.bar = int(std::floor(st.posSteps / 16));
    st.resample = rs.state;
    st.reduction = limiter.reductionDb();
    o = st;
    sBack = sLatest.exchange(sBack | 4, std::memory_order_acq_rel) & 3;
}

void Engine::readTape(double secsBack, double secsLen, std::vector<float>& out) const {
    out.clear();
    if (tape.empty()) return;
    const size_t total = tape.size(), have = tapeLen.load(std::memory_order_acquire), w = tapeWrite.load(std::memory_order_acquire);
    const size_t n = std::min(size_t(std::max(0.0, secsLen) * sr), have), back = std::min(size_t(std::max(0.0, secsBack) * sr), have);
    out.resize(n);
    for (size_t i = 0; i < n; ++i) out[i] = tape[(w + total - back + i) % total];
}

void Engine::tapeEnvelope(float* out, int cols) const { // peaks of the tape, oldest first, for drawing
    std::fill(out, out + cols, 0.f);
    if (tape.empty() || cols <= 0) return;
    const size_t total = tape.size(), w = tapeWrite.load(std::memory_order_acquire), per = total / size_t(cols);
    for (int c = 0; c < cols; ++c) {
        float pk = 0;
        const size_t s0 = w + size_t(c) * per;
        for (size_t i = 0; i < per; i += 64) pk = std::max(pk, std::fabs(tape[(s0 + i) % total]));
        out[c] = pk;
    }
}

} // namespace s88
