// Notes played live (MIDI from the host, the screen's keys) through the track's mangles; the ARP on held notes;
// MIDI controllers; recording.
#include "EngineRt.h"
#include <algorithm>
#include <cmath>

namespace s88 {

void Engine::pushLive(uint64_t at, uint8_t type, int t, int note, int vel, int flags) {
    if (numLive >= maxLive) return;
    liveQ[numLive++] = { at, type, int8_t(t), uint8_t(std::clamp(note, 0, 127)), uint8_t(std::clamp(vel, 0, 127)), uint8_t(flags) };
}

// live notes take the mangles of the pattern the track plays now
const std::vector<MangleDef>& Engine::liveMangles(int t) const {
    const Track& tr = cur->song.tracks[size_t(t)];
    return tr.patterns[size_t(std::clamp(trk[size_t(t)].cur, 0, int(tr.patterns.size()) - 1))].mangles;
}

void Engine::liveCtx(int t, MangleCtx& c) const {
    const Song& S = cur->song;
    const Track& tr = S.tracks[size_t(t)];
    c.song = &S;
    c.track = &tr;
    c.t = t;
    c.mode = tr.mode;
    c.D = DIV_STEPS[tr.div];
    c.steps = std::max(1, int(std::lround(16 / c.D)));
    c.bpm = bpm;
    const double pos = clock16();
    c.bar = mode == 1 && playing ? long(std::floor(std::fmod(pos, double(S.loop[1] - S.loop[0]) * 16) / 16)) : long(std::floor(pos / 16 + 1e-9));
    long sceneBar = 0;
    const int scene = sceneFor(c.bar, sceneBar);
    chordsForBar(S, scene, sceneBar, c);
    c.mangles = &liveMangles(t);
    c.live = true;
}

void Engine::emitLive(int t, NoteList& list, int fromStage, uint64_t at, int key) {
    const Track& tr = cur->song.tracks[size_t(t)];
    TrackRt& rt = trk[size_t(t)];
    MangleCtx c;
    liveCtx(t, c);
    for (int i = fromStage; i < int(liveMangles(t).size()); ++i)
        if (!mangleLive(liveMangles(t)[size_t(i)], i, c, list, *scratch2, rnd())) break; // a second ARP lets them by
    const double stepSamples = s16() * c.D;
    const uint64_t now = sampleClock + uint64_t(blockPos);
    const bool drum = tr.mode == MODE_DRUMS;
    for (int i = 0; i < list.n; ++i) {
        const MNote& x = list.e[i];
        const uint64_t on = at + uint64_t(std::max(0.0, double(x.t) * stepSamples));
        const int fl = x.flags & (MNote::G | MNote::A);
        if (on <= now) noteOn(t, x.n, x.v, fl);
        else pushLive(on, ev::ON, t, x.n, x.v, fl);
        if (drum) continue;
        if (x.len >= 0) pushLive(on + uint64_t(std::max(1.0, double(x.len) * stepSamples - 2)), ev::OFF, t, x.n, 0, 0);
        else if (key >= 0 && rt.nouts[key] < 12) rt.outs[key][rt.nouts[key]++] = { x.n, on };
    }
}

void Engine::liveIn(int t, int note, int vel, uint64_t at) {
    if (cur == nullptr || t < 0 || t >= cur->song.nTracks) return;
    const Track& tr = cur->song.tracks[size_t(t)];
    TrackRt& rt = trk[size_t(t)];
    note &= 127;
    if (liveMangles(t).empty()) { noteOn(t, note, vel); rt.outs[note][0] = { int16_t(note), at }; rt.nouts[note] = 1; return; }
    MangleCtx c;
    liveCtx(t, c);
    NoteList& list = *liveList;
    list.clear();
    MNote x;
    x.t = 0; x.len = -1; x.n = int16_t(note); x.v = uint8_t(std::clamp(vel, 1, 127));
    list.add(x);
    ++rt.keysDown;
    for (int i = 0; i < int(liveMangles(t).size()); ++i) {
        if (mangleLive(liveMangles(t)[size_t(i)], i, c, list, *scratch2, rnd())) continue;
        // an ARP: the notes join the held ones and play on its clock
        const MangleDef& m = liveMangles(t)[size_t(i)];
        if (rt.arpStage != i || (rt.latched && rt.keysDown == 1)) { rt.nheld = 0; rt.latched = false; }
        const bool start = rt.nheld == 0;
        rt.arpStage = i;
        rt.arpNn[note] = 0;
        rt.barDirty = true; // playing: the bar's ARP takes them in with the pattern's notes, from the next step
        for (int q = 0; q < list.n; ++q) {
            const int n = list.e[q].n;
            bool have = false;
            for (int h = 0; h < rt.nheld; ++h) have = have || rt.held[h] == n;
            if (!have && rt.nheld < 32) { rt.held[rt.nheld] = n; rt.heldV[rt.nheld++] = list.e[q].v; }
            if (rt.arpNn[note] < 8) rt.arpN[note][rt.arpNn[note]++] = n;
        }
        if (start && !playing) { // stopped: the ARP starts now, its clock from this note
            const double rate16 = DIV_STEPS[std::clamp(int(m.p[1]), 0, 4)];
            free16 = -double(blockPos) / s16();
            int out[64], ov[64], no = 0;
            arpTick(m, rt.held, rt.heldV, rt.nheld, 0, cur->song.seed, out, ov, no);
            NoteList& l2 = *scratch;
            l2.clear();
            for (int q = 0; q < no; ++q) { MNote y; y.t = 0; y.len = float(rate16 / c.D * m.p[3] / 100); y.n = int16_t(out[q]); y.v = uint8_t(ov[q]); l2.add(y); }
            emitLive(t, l2, i + 1, at, -1);
        }
        return;
    }
    emitLive(t, list, int(liveMangles(t).size()), at, note);
}

void Engine::liveUp(int t, int note, uint64_t at) {
    if (cur == nullptr || t < 0 || t >= numTracks) return;
    TrackRt& rt = trk[size_t(t)];
    note &= 127;
    rt.keysDown = std::max(0, rt.keysDown - 1);
    if (rt.arpNn[note] > 0) {
        const MangleDef* m = rt.arpStage >= 0 && rt.arpStage < int(liveMangles(t).size()) ? &liveMangles(t)[size_t(rt.arpStage)] : nullptr;
        const bool latch = m != nullptr && m->p[4] >= 0.5f;
        if (latch) { if (rt.keysDown == 0) rt.latched = true; }
        else
            for (int q = 0; q < rt.arpNn[note]; ++q) {
                const int n = rt.arpN[note][q];
                int w = 0;
                for (int h = 0; h < rt.nheld; ++h) if (rt.held[h] != n) { rt.held[w] = rt.held[h]; rt.heldV[w++] = rt.heldV[h]; }
                rt.nheld = w;
                rt.barDirty = true;
            }
        rt.arpNn[note] = 0;
    }
    for (int q = 0; q < rt.nouts[note]; ++q) {
        const auto& o = rt.outs[note][q];
        if (o.on > at) pushLive(o.on + 1, ev::OFF, t, o.n, 0, 0);
        else noteOff(t, o.n);
    }
    rt.nouts[note] = 0;
}

void Engine::arpTicks(int n) {
    if (cur == nullptr) return;
    const Song& S = cur->song;
    const double c0 = clock16(), sps = s16(), c1 = c0 + n / sps;
    for (int t = 0; t < S.nTracks; ++t) {
        TrackRt& rt = trk[size_t(t)];
        if (rt.arpStage < 0 || rt.nheld == 0) continue;
        if (playing) continue; // the transport's ARP plays them, merged with the pattern's held notes (Sequencer.cpp)
        const Track& tr = S.tracks[size_t(t)];
        if (rt.arpStage >= int(liveMangles(t).size()) || liveMangles(t)[size_t(rt.arpStage)].type != MG_ARP) { rt.arpStage = -1; rt.nheld = 0; continue; }
        const MangleDef& m = liveMangles(t)[size_t(rt.arpStage)];
        if (!m.on) continue;
        const double rate16 = DIV_STEPS[std::clamp(int(m.p[1]), 0, 4)], D = DIV_STEPS[tr.div];
        for (long k = long(std::ceil(c0 / rate16 - 1e-9)); double(k) * rate16 < c1; ++k) {
            const double p = double(k) * rate16;
            const uint64_t at = sampleClock + uint64_t(std::max(0.0, (p - c0) * sps));
            int out[64], ov[64], no = 0;
            arpTick(m, rt.held, rt.heldV, rt.nheld, k, S.seed, out, ov, no);
            NoteList& l = *liveList;
            l.clear();
            for (int q = 0; q < no; ++q) { MNote y; y.t = 0; y.len = float(rate16 / D * m.p[3] / 100); y.n = int16_t(out[q]); y.v = uint8_t(ov[q]); l.add(y); }
            emitLive(t, l, rt.arpStage + 1, at, -1);
        }
    }
}

void Engine::clearLive() {
    numLive = 0;
    for (auto& rt : trk) {
        if (rt.nheld > 0) rt.barDirty = true;
        rt.nheld = 0; rt.latched = false; rt.keysDown = 0; rt.arpStage = -1;
        for (int n = 0; n < 128; ++n) { rt.nouts[n] = 0; rt.arpNn[n] = 0; }
    }
}

// ---------------------------------------------------------------------- the screen's keys and MIDI
int Engine::liveNoteOn(int t, int n, int vel) {
    if (cur == nullptr || t < 0 || t >= numTracks) return -1;
    liveIn(t, n, vel, sampleClock + uint64_t(blockPos));
    if (!playing || !rec || mode != 0 || n < 0 || n > 127) return 0;
    TrackRt& rt = trk[size_t(t)];
    const Track& tr = cur->song.tracks[size_t(t)];
    const Pattern& p = tr.patterns[size_t(std::clamp(rt.cur, 0, int(tr.patterns.size()) - 1))];
    const double raw = (pos16 - rt.origin) / DIV_STEPS[tr.div], q = quant / 100.0;
    const double near = std::round(raw), at = raw + (near - raw) * q;
    const int s = rtmod(long(std::round(at)), p.len);
    const int off = int(std::lround((at - std::round(at)) * 100));
    const int nn = tr.mode == MODE_DRUMS ? rtmod(n, 8) : n;
    RecordEvent e;
    e.on = true; e.t = t; e.pat = rt.cur; e.s = s; e.n = nn; e.v = vel; e.o = std::clamp(off, -50, 50); e.l = 1;
    records.push(e);
    rt.recHeld[n] = true;
    rt.recAt[n] = raw;
    rt.recS[n] = s;
    rt.recPat[n] = rt.cur;
    rt.recN[n] = nn;
    return 0;
}

void Engine::liveNoteOff(int t, int n) {
    liveUp(t, n, sampleClock + uint64_t(blockPos));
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
    Song& S = cur->song;
    const int type = e.status & 0xF0, ch = (e.status & 15) + 1;
    int targets[numTracks], nt = 0;
    for (int t = 0; t < S.nTracks; ++t) if (S.tracks[size_t(t)].midiCh == ch) targets[nt++] = t;
    if (nt == 0 && follow.load(std::memory_order_relaxed)) targets[nt++] = std::clamp(selected.load(std::memory_order_relaxed), 0, S.nTracks - 1);
    for (int i = 0; i < nt; ++i) {
        const int t = targets[i];
        TrackRt& rt = trk[size_t(t)];
        Track& tr = S.tracks[size_t(t)];
        // drum pads from a keyboard or Drum Rack start at C1 (36)
        const int note = tr.mode == MODE_DRUMS ? rtmod(e.d1 - 36, 8) : e.d1;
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
            switch (e.d1) {
            case 1: rt.modWheel = float(e.d2) / 127.f; break;
            case 5: // glide time: 0..127 is 0..1.5 s, on a curve
                rt.ccGlide = 1500.f * std::pow(float(e.d2) / 127.f, 2.f);
                if (rt.ccGlideOn != 0) tr.patch.glide = rt.ccGlide;
                break;
            case 65: // glide on and off
                rt.ccGlideOn = e.d2 >= 64 ? 1 : 0;
                tr.patch.glide = rt.ccGlideOn ? (rt.ccGlide >= 0 ? rt.ccGlide : tr.baseGlide > 0 ? tr.baseGlide : 80.f) : 0.f;
                break;
            case 64:
                rt.sustain = e.d2 >= 64;
                if (!rt.sustain)
                    for (int n = 0; n < 128; ++n) if (rt.sustained[n]) { rt.sustained[n] = false; liveUp(t, n, sampleClock + uint64_t(blockPos)); }
                break;
            case 120: case 123: { // all sound off (now), all notes off (released)
                releaseTrack(t, e.d1 == 120);
                for (auto& s : rt.sustained) s = false;
                for (int n = 0; n < 128; ++n) { rt.nouts[n] = 0; rt.arpNn[n] = 0; }
                rt.nheld = 0; rt.latched = false; rt.keysDown = 0; rt.barDirty = true;
                int w = 0;
                for (int q = 0; q < numLive; ++q) if (liveQ[q].t != t) liveQ[w++] = liveQ[q];
                numLive = w;
                break;
            }
            case 121: rt.bend = 0; rt.modWheel = 0; rt.sustain = false; rt.ccGlide = -1; rt.ccGlideOn = -1; tr.patch.glide = tr.baseGlide; break;
            default: break;
            }
        }
    }
}

} // namespace s88
