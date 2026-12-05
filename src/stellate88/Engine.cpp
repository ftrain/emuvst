#include "Engine.h"
#include "EngineRt.h"
#include <algorithm>
#include <cmath>
#include <cstring>

namespace s88 {

namespace {
constexpr int CTL = 16;            // control rate: envelopes, LFOs and routes run every 16 samples
constexpr int maxSegs = 384;       // phoneme segments a voice can hold (a whole lyric for SAY)
constexpr double TAPE_SECS = 30;
enum EvType { EV_ON, EV_OFF, EV_STEP, EV_BEAT, EV_MIDI };

struct SineTable {
    float t[4097];
    SineTable() { for (int i = 0; i <= 4096; ++i) t[i] = float(std::sin(2 * PI * i / 4096)); }
};
const SineTable sineTable;
inline float fsin(double p) { // p in cycles
    p -= std::floor(p);
    const double x = p * 4096;
    const int i = int(x);
    const float fr = float(x - i);
    return sineTable.t[i] + (sineTable.t[i + 1] - sineTable.t[i]) * fr;
}
inline float ftanh(float x) {
    if (x > 4.97f) return 1;
    if (x < -4.97f) return -1;
    const float x2 = x * x;
    return x * (135135 + x2 * (17325 + x2 * (378 + x2))) / (135135 + x2 * (62370 + x2 * (3150 + x2 * 28)));
}
inline double clampd(double v, double a, double b) { return v < a ? a : v > b ? b : v; }
inline int imod(long a, int b) { const long r = a % b; return int(r < 0 ? r + b : r); }
} // namespace

struct OpState {
    double ph[8] = {}, sp[8] = {};
    float env = 0;
    int st = 0; // 0 off, 1 attack, 2 decay/sustain, 4 release
    float o1 = 0, o2 = 0;
    uint32_t lfsr = 0x7FFFF;
    float noise = 0;
    double nph = 0;
    int smp = 0;
    float vary = 1, gain = 1;
    bool done = true, fast = false;
    double end = 0, st0 = 0;
    float drift = 0;
};

struct Engine::Voice {
    bool on = false;
    OpState ops[numOps];
    int note = 60;
    float vel = 1;
    uint64_t age = 0;
    int t = 0, pad = -1;
    float menv = 0;
    int mst = 0;
    double lfoPh[2] = {}, lfoT = 0;
    float lfoHold[4] = {}, lfoAdd[2] = {};
    float rnd = 0, panOff = 0;
    double hz = 261, hzTarget = 261;
    bool held = false, fresh = false;
    uint32_t rs = 12345;
    int crushN = 0;
    float crushL = 0, crushR = 0;
    // speech
    bool spOn = false, released = false, spDone = false;
    Seg segs[maxSegs];
    int nsegs = 0, idx = 0, hold = -1;
    double spt = 0;
    float tf[3] = { 500, 1500, 2500 }, cf[3] = { 500, 1500, 2500 };
    float av = 0, an = 0, fn = 0, asp = 0;
    double res[24] = {}, gph[8] = {}, gprev[8] = {}, rc[3][3] = {}, rcn[3] = {};
    uint32_t resN = 0;
    int stack[16] = {};
    int nstack = 0;
};

Engine::Engine() : voices(size_t(numTracks * numVoices)), trk(numTracks),
    scratch(std::make_unique<NoteList>()), scratch2(std::make_unique<NoteList>()), liveList(std::make_unique<NoteList>()) {
    for (int t = 0; t < numTracks; ++t)
        for (int i = 0; i < numVoices; ++i) voices[size_t(t * numVoices + i)].t = t;
    for (int i = 0; i < numPerformTargets; ++i) { paramOut[i] = 0; paramDirty[i] = false; }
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
    for (auto& f : inserts) f.prepare(sr);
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

int Engine::noteOn(int t, int note, int vel, int glide, int accent) {
    (void)glide; (void)accent; // slide and accent: the ISD-88's (the voice code)
    if (cur == nullptr || t < 0 || t >= numTracks) return -1;
    if (noteLog != nullptr && noteLog->size() < noteLog->capacity())
        noteLog->push_back({ playing ? pos16 : -1.0, t, note, vel, (glide ? 1 : 0) | (accent ? 2 : 0) });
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
        start(t, vi, P.note, vel, P, true);
        return vi;
    }
    const Patch& P = tr.patch;
    if (tr.mode == MODE_LEGATO && vs[0].on && vs[0].held) {
        Voice& v = vs[0];
        v.note = note;
        v.hzTarget = noteHz(note);
        if (v.nstack < 16) v.stack[v.nstack++] = note;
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
    start(t, vi, note, vel, P, false);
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

void Engine::start(int t, int vi, int note, int vel, const Patch& P, bool drum, bool sayAll) {
    Voice& v = voices[size_t(t * numVoices + vi)];
    const Track& tr = cur->song.tracks[size_t(t)];
    TrackRt& rt = trk[size_t(t)];
    const bool had = v.on;
    const double from = v.hz;
    v.on = true;
    v.held = !drum;
    v.note = note;
    v.vel = float(vel) / 127.f;
    v.age = ++ageCount;
    v.nstack = 1;
    v.stack[0] = note;
    v.hzTarget = noteHz(note);
    v.hz = (P.glide > 0 && had && tr.mode != MODE_POLY) ? from : v.hzTarget;
    v.menv = 0;
    v.mst = 1;
    v.rnd = srand();
    v.lfoT = 0;
    v.fresh = true;
    v.lfoAdd[0] = v.lfoAdd[1] = 0;
    for (int k = 0; k < 2; ++k)
        if (P.lfo[size_t(k)].retrig) { v.lfoPh[k] = 0; v.lfoHold[k] = srand(); }
    const float w = P.width / 100;
    v.panOff = P.panMode == 1 ? (rt.altPan = -rt.altPan) * w * 0.8f : P.panMode == 2 ? srand() * w : P.panMode == 3 ? clampf(float(note - 60) / 24, -1, 1) * w : 0;
    const float macroAge = tr.mode == MODE_DRUMS ? tr.patch.age : 0;
    const float ageAmt = clampf(P.age + macroAge + (rt.laneNow >= 0 && rt.laneDst == 8 ? float(rt.laneNow) : 0), 0, 127) / 127;
    const Bank& bank = cur->bank;
    bool speech = false;
    for (int i = 0; i < numOps; ++i) {
        const Op& o = P.ops[size_t(i)];
        OpState& s = v.ops[i];
        s.st = o.type == OP_OFF ? 0 : 1;
        s.env = 0;
        s.done = o.type == OP_OFF;
        s.o1 = s.o2 = 0;
        s.fast = false;
        s.drift = srand() * ageAmt * 35;
        for (int u = 0; u < 8; ++u) { s.ph[u] = o.type == OP_OSC && o.unison == 1 ? 0 : frand(); s.sp[u] = 0; }
        s.vary = 1;
        s.gain = 1;
        if (o.type == OP_SAMPLE) {
            // velocity layer, then round robin within the group
            int smp = o.sample;
            if (smp >= 0 && size_t(smp) < bank.samples.size() && o.rrMode != 0) {
                const SampleGroup& g = bank.groups[size_t(bank.samples[size_t(smp)].groupIndex)];
                if (g.size > 1) {
                    const int nl = int(g.layers.size());
                    const auto& cands = g.cands[size_t(std::min(nl - 1, int(float(vel) / 128 * float(nl))))];
                    if (o.rrMode == 2) smp = cands[size_t(rnd() % cands.size())];
                    else {
                        int& rr = rt.rr[std::max(0, v.pad)][i];
                        rr = (rr + 1) % int(cands.size());
                        smp = cands[size_t(rr)];
                    }
                }
            }
            s.smp = smp;
            if (o.rrMode == 3) { s.vary = std::pow(2.f, srand() * 30 / 1200); s.gain = 0.82f + frand() * 0.18f; }
            const Sample* sm = smp >= 0 && size_t(smp) < bank.samples.size() ? &bank.samples[size_t(smp)] : nullptr;
            const double len = sm != nullptr ? double(sm->length()) : 0;
            double st0 = std::floor(o.start / 100 * len * 0.95), end = len;
            if (sm != nullptr && !sm->slices.empty() && o.slice >= 0) {
                const size_t k = size_t(o.slice) % sm->slices.size();
                st0 = sm->slices[k];
                end = k + 1 < sm->slices.size() ? sm->slices[k + 1] : len;
            }
            s.end = end;
            s.st0 = st0;
            for (int u = 0; u < 8; ++u) s.sp[u] = o.rev ? end - 1 : st0;
        }
        if (o.type == OP_VOICE) speech = true;
    }
    v.spOn = false;
    if (speech) { // engine.js does this once per VOICE operator, stepping the lyric twice for two; once is right
        v.nsegs = 0;
        const char* word = "ah";
        if (sayAll) {
            for (const auto& g : tr.allSegs) if (v.nsegs < maxSegs) v.segs[v.nsegs++] = g;
            word = tr.words.empty() ? "ah" : tr.words[0].word.c_str();
        } else if (!tr.words.empty()) {
            const Word& wd = tr.words[size_t(rt.word % int(tr.words.size()))];
            for (const auto& g : wd.segs) if (v.nsegs < maxSegs) v.segs[v.nsegs++] = g;
            word = wd.word.c_str();
            rt.word = (rt.word + 1) % int(tr.words.size());
        }
        if (v.nsegs == 0) { phoneme("AH", v.segs[0]); v.nsegs = 1; }
        v.hold = -1;
        if (!sayAll) for (int j = 0; j < v.nsegs; ++j) if (v.segs[j].kind == 'V') v.hold = j;
        v.idx = 0;
        v.spt = 0;
        v.released = sayAll;
        v.spDone = false;
        // engine.js starts from neutral formants and only reads a segment's formants when it moves on to the
        // next one, so a word's first vowel was never heard; this starts on the first segment's
        if (v.segs[0].f1 > 0) { v.tf[0] = v.segs[0].f1; v.tf[1] = v.segs[0].f2; v.tf[2] = v.segs[0].f3; }
        else { v.tf[0] = 500; v.tf[1] = 1500; v.tf[2] = 2500; }
        v.av = v.an = v.fn = v.asp = 0;
        v.spOn = true;
        std::snprintf(st.speechWord, sizeof st.speechWord, "%s", word);
        st.speechT = t;
    }
}

void Engine::release(Voice& v, bool fast) {
    v.held = false;
    v.released = true;
    for (auto& s : v.ops) {
        if (s.st && s.st < 4) s.st = 4;
        if (fast) s.fast = true;
    }
    v.mst = 3;
}

void Engine::noteOff(int t, int note) {
    if (cur == nullptr || t < 0 || t >= numTracks) return;
    const Track& tr = cur->song.tracks[size_t(t)];
    if (tr.mode == MODE_DRUMS) return;
    for (int i = 0; i < numVoices; ++i) {
        Voice& v = voices[size_t(t * numVoices + i)];
        if (!v.on || !v.held) continue;
        if (tr.mode == MODE_LEGATO && v.nstack > 1) {
            int w = 0;
            for (int j = 0; j < v.nstack; ++j) if (v.stack[j] != note) v.stack[w++] = v.stack[j];
            v.nstack = std::max(1, w);
            if (note == v.note) { v.note = v.stack[v.nstack - 1]; v.hzTarget = noteHz(v.note); }
            continue;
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

// ====================================================================== render
namespace {
float lfoValue(const Lfo& L, float rateAdd, double* ph, float* hold, int k, double lfoT, double dt, double bpm, uint32_t r) {
    const double hz = L.sync ? bpm / 60 / SYNC_BEATS[L.sync] : 0.02 * std::pow(2.0, clampd(L.rate + rateAdd, 0, 127) / 127 * 12);
    const double prev = ph[k];
    double p = ph[k] + hz * dt;
    p -= std::floor(p);
    ph[k] = p;
    if (p < prev) { hold[k + 2] = hold[k]; hold[k] = float(r >> 8) / float(1 << 23) - 1; }
    float y = 0;
    switch (L.shape) {
    case 0: y = fsin(p); break;
    case 1: y = float(p < 0.5 ? 4 * p - 1 : 3 - 4 * p); break;
    case 2: y = float(2 * p - 1); break;
    case 3: y = float(1 - 2 * p); break;
    case 4: y = p < 0.5 ? 1.f : -1.f; break;
    case 5: y = p < 0.2 ? 1.f : -1.f; break;
    case 6: y = hold[k]; break;
    case 7: { const float a = hold[k + 2], b = hold[k], s = float(p * p * (3 - 2 * p)); y = a + (b - a) * s; break; }
    case 8: { static const float st[8] = { -1, 0.33f, -0.33f, 1, 0, -0.66f, 0.66f, -0.2f }; y = st[std::min(7, int(p * 8))]; break; }
    case 9: y = float(std::fabs(std::sin(PI * p)) * 2 - 1); break;
    case 10: y = float((std::exp(p * 4) - 1) / (std::exp(4.0) - 1) * 2 - 1); break;
    case 11: y = table(16)[std::min(255, int(p * 256))]; break;
    default: break;
    }
    if (L.uni) y = (y + 1) / 2;
    return y * (L.delay > 0 ? float(clampd(lfoT * 1000 / L.delay, 0, 1)) : 1.f);
}

inline void envStep(OpState& s, const Env& e, int n, float leak, double sr) {
    if (s.st == 1) {
        s.env += float(n / std::max(1.0, e.a * sr / 1000));
        if (s.env >= 1) { s.env = 1; s.st = 2; }
    } else if (s.st == 2) {
        const float sus = e.s / 100;
        s.env += (sus - s.env) * float(1 - std::exp(-4.6 * n / std::max(1.0, e.d * sr / 1000)));
    } else if (s.st == 4) {
        s.env -= s.env * float(1 - std::exp(-4.6 * n / std::max(1.0, (s.fast ? 12 : e.r) * sr / 1000)));
        if (s.env < 2e-4f + leak) { s.env = 0; s.st = 0; s.done = true; }
    }
}

void vowelArc(float x, float out[3]) { // -1 (IY) .. +1 (UW) along the vowel arc
    static Seg arc[5];
    static bool init = false;
    if (!init) { for (int i = 0; i < 5; ++i) phoneme(VOWEL_ARC[i], arc[i]); init = true; }
    const float p = (clampf(x, -1, 1) + 1) / 2 * 4;
    const int i = std::min(3, int(p));
    const float f = p - float(i);
    const Seg &a = arc[i], &b = arc[i + 1];
    out[0] = a.f1 + (b.f1 - a.f1) * f;
    out[1] = a.f2 + (b.f2 - a.f2) * f;
    out[2] = a.f3 + (b.f3 - a.f3) * f;
}
struct VowelArcInit { VowelArcInit() { float o[3]; vowelArc(0, o); } } vowelArcInit; // fill the table before audio runs
} // namespace

float Engine::voiceSample(Voice& v, const Patch& P, const Op& o, double hz, float vowelMod) {
    if (!v.spOn) return 0;
    const Speech& S = P.speech;
    v.spt += 1000 / sr * S.rate / 100;
    const Seg* seg = &v.segs[v.idx];
    if (v.spt >= seg->dur) {
        if (v.idx == v.hold && !v.released) v.spt = seg->dur;
        else {
            v.idx++;
            v.spt = 0;
            if (v.idx >= v.nsegs) {
                v.idx = v.nsegs - 1;
                if (!v.spDone) { v.spDone = true; for (auto& x : v.ops) if (x.st && x.st < 4) x.st = 4; }
            }
            seg = &v.segs[v.idx];
            if (seg->f1 > 0) { v.tf[0] = seg->f1; v.tf[1] = seg->f2; v.tf[2] = seg->f3; }
            std::memcpy(st.speechK, seg->k, sizeof st.speechK);
            st.speechT = v.t;
        }
    }
    const float morph = clampf(o.vowel / 64 + vowelMod, -1, 1);
    float target[3];
    if (morph != 0) vowelArc(morph, target);
    const float kf = float(1 - std::exp(-1000 / (std::max(1.f, S.glide) * sr))), ka = float(1 - std::exp(-1000 / (8 * sr)));
    const float scale = S.size / 100;
    for (int k = 0; k < 3; ++k) {
        const float tf = morph != 0 ? v.tf[k] + (target[k] - v.tf[k]) * std::fabs(morph) : v.tf[k];
        v.cf[k] += (tf * scale - v.cf[k]) * kf;
    }
    const float cons = seg->kind == 'V' || seg->kind == 'G' || seg->kind == 'S' || seg->kind == 'N' ? 1 : o.cons / 100;
    v.av += ((v.spDone ? 0 : seg->av) - v.av) * ka;
    v.an += ((v.spDone ? 0 : seg->an * cons) - v.an) * ka;
    v.fn = seg->fn;
    v.asp = seg->fn == -1 ? 1.f : 0.f;
    if (v.resN++ % 32 == 0) {
        const double T = 1 / sr;
        st.speechF1 = v.cf[0];
        st.speechF2 = v.cf[1];
        singer = clampf((v.cf[0] - 250) / 500, 0, 1) * 2 - 1;
        static const double bws[3] = { 60, 90, 150 };
        for (int k = 0; k < 3; ++k) {
            const double C = -std::exp(-2 * PI * bws[k] * T), B = 2 * std::exp(-PI * bws[k] * T) * std::cos(2 * PI * std::min(double(v.cf[k]), sr * 0.45) * T);
            v.rc[k][0] = 1 - B - C; v.rc[k][1] = B; v.rc[k][2] = C;
        }
        const double fn = v.fn > 0 ? v.fn * scale : 3000, C = -std::exp(-2 * PI * 1200 * T), B = 2 * std::exp(-PI * 1200 * T) * std::cos(2 * PI * std::min(fn, sr * 0.4) * T);
        v.rcn[0] = 1 - B - C; v.rcn[1] = B; v.rcn[2] = C;
    }
    const double vib = 1 + std::sin(v.lfoT * 2 * PI * 5.5) * S.vib / 100 * 0.012;
    double x = 0;
    const int nu = std::max(1, o.unison);
    for (int k = 0; k < nu; ++k) { // a glottal pulse per unison voice
        const double d = nu > 1 ? std::pow(2.0, (o.detune * (2.0 * k / (nu - 1) - 1)) / 1200) : 1;
        double q = v.gph[k] += hz * d * vib / sr;
        if (q >= 1) { q -= 1; v.gph[k] = q; }
        const double fl = q < 0.4 ? 0.5 * (1 - std::cos(PI * q / 0.4)) : q < 0.56 ? std::cos(PI * (q - 0.4) / 0.32) : 0;
        x += fl - v.gprev[k];
        v.gprev[k] = fl;
    }
    x /= std::sqrt(double(nu));
    v.rs = v.rs * 1664525u + 1013904223u;
    const double noise = double(v.rs) / 2147483648.0 - 1;
    const double br = o.breath / 100;
    x = x * v.av * 6 * (1 - br) + noise * (v.asp * v.an + (0.04 + br * 0.5) * v.av);
    double* r = v.res;
    for (int k = 0; k < 3; ++k) {
        const double y = v.rc[k][0] * x + v.rc[k][1] * r[16 + k * 2] + v.rc[k][2] * r[17 + k * 2];
        r[17 + k * 2] = r[16 + k * 2];
        r[16 + k * 2] = y;
        x = y;
    }
    double fr = 0;
    if (v.fn > 0 && v.an > 0.01f) {
        fr = v.rcn[0] * noise * v.an + v.rcn[1] * r[22] + v.rcn[2] * r[23];
        r[23] = r[22];
        r[22] = fr;
    }
    return ftanh(float((x * 0.5 + fr * 1.5) * 1.2));
}

float Engine::renderVoice(Voice& v, int i0, int i1) {
    const Song& S = cur->song;
    const Track& tr = S.tracks[size_t(v.t)];
    TrackRt& rt = trk[size_t(v.t)];
    const Patch& P = patchOf(v);
    const Algo& A = ALGOS[P.algo];
    const Bank& bank = cur->bank;
    const int lane = rt.laneNow, laneDst = rt.laneDst;
    float* outL = &trackBuf[size_t(v.t * 2 * maxBlock)];
    float* outR = outL + maxBlock;
    const bool drums = tr.mode == MODE_DRUMS;
    // on a drum track the track's CUTOFF, RESONANCE and AGE move every pad from where it is
    const float mCut = drums ? tr.patch.cut - 110 : 0, mRes = drums ? tr.patch.res - 10 : 0, mAge = drums ? tr.patch.age : 0;
    float peak = 0;
    float ol[4], opLv[4] = {}, opPan[4] = {}, outv[4] = {};
    double opHz[4] = {};
    for (int i = i0; i < i1; i += CTL) {
        const int n = std::min(CTL, i1 - i);
        const double dt = n / sr;
        v.lfoT += dt;
        if (v.mst == 1) { v.menv += float(n / std::max(1.0, P.menv.a * sr / 1000)); if (v.menv >= 1) { v.menv = 1; v.mst = 2; } }
        else if (v.mst == 2) v.menv += (P.menv.s / 100 - v.menv) * float(1 - std::exp(-4.6 * n / std::max(1.0, P.menv.d * sr / 1000)));
        else v.menv -= v.menv * float(1 - std::exp(-4.6 * n / std::max(1.0, P.menv.r * sr / 1000)));
        double pitch = rt.bend;
        float cut = 0, res = 0, drv = 0, tpos = 0, fm = 1, pan = 0, vol = 1, bend = 0, det = 0, pw = 0, vowel = 0, ageMod = 0, sstart = 0;
        ol[0] = ol[1] = ol[2] = ol[3] = 1;
        float amp = 0;
        for (int k = 0; k < 4; ++k) if (A.out[k]) amp = std::max(amp, v.ops[k].env);
        const float lv0 = lfoValue(P.lfo[0], v.lfoAdd[0], v.lfoPh, v.lfoHold, 0, v.lfoT, dt, bpm, rnd());
        const float lv1 = lfoValue(P.lfo[1], v.lfoAdd[1], v.lfoPh, v.lfoHold, 1, v.lfoT, dt, bpm, rnd());
        const float src[12] = { 0, v.menv, lv0, lv1, glfo, v.vel, float(v.note - 60) / 24, std::max(rt.modWheel, modWheelUi), v.rnd, amp,
                                lane < 0 ? 0.f : float(lane - 64) / 64, singer };
        float lfoRate[2] = { 0, 0 };
        for (const Route& r : P.mod) {
            if (!r.src || !r.dst || r.amt == 0) continue;
            const float x = src[r.src] * r.amt / 100;
            switch (r.dst) {
            case 1: pitch += x * 24; break;
            case 2: cut += x * 127; break;
            case 3: res += x * 127; break;
            case 4: drv += x * 127; break;
            case 5: tpos += x * 127; break;
            case 6: fm *= std::max(0.f, 1 + x * 2); break;
            case 7: case 8: case 9: case 10: ol[r.dst - 7] *= std::max(0.f, 1 + x * 2); break;
            case 11: pan += x; break;
            case 12: vol *= std::max(0.f, 1 + x); break;
            case 13: bend += x * 127; break;
            case 14: det += x * 50; break;
            case 15: sstart += x; break;
            case 16: lfoRate[0] += x * 64; break;
            case 17: lfoRate[1] += x * 64; break;
            case 18: pw += x * 50; break;
            case 19: vowel += x; break;
            case 20: ageMod += x * 127; break;
            default: break;
            }
        }
        // engine.js computes the LFO rate routes but never applies them; here they act from the next block
        v.lfoAdd[0] = lfoRate[0];
        v.lfoAdd[1] = lfoRate[1];
        // the pattern's lane sets its parameter outright
        float cutBase = P.cut + mCut, resBase = P.res + mRes, drvBase = P.drive;
        if (lane >= 0) switch (laneDst) {
            case 1: cutBase = float(lane) + mCut; break;
            case 2: resBase = float(lane) + mRes; break;
            case 3: drvBase = float(lane); break;
            case 4: tpos += float(lane - 64); break;
            case 5: fm *= float(lane) / 64; break;
            case 6: bend += float(lane); break;
            case 7: vowel += float(lane - 64) / 64; break;
            case 8: ageMod += float(lane); break;
            case 9: pan += float(lane - 64) / 64; break;
            default: break;
            }
        const float age = clampf(P.age + mAge + ageMod, 0, 127) / 127;
        if (v.hz != v.hzTarget) {
            const double g = P.glide > 0 ? 1 - std::exp(-n / (P.glide * sr / 1000)) : 1;
            v.hz += (v.hzTarget - v.hz) * g;
            if (std::fabs(v.hz - v.hzTarget) < 0.01) v.hz = v.hzTarget;
        }
        const double pmul = std::pow(2.0, pitch / 12);
        const double baseHz = v.hz * pmul;
        double a1 = 0, a2 = 0, a3 = 0, kq = 2;
        const bool grit = P.grit || age > 0.35f;
        if (P.filter) {
            const double c = clampd(cutBase + cut + P.fenv * v.menv + P.keytrack / 100 * float(v.note - 60), 0, 127);
            double fc = std::min(20 * std::pow(2.0, c / 127 * 9.8), sr * 0.45);
            if (grit) fc = 20 * std::pow(2.0, std::round(std::log2(fc / 20) * 8) / 8);
            const double g = std::tan(PI * fc / sr);
            kq = 2 - clampd(resBase + res, 0, 127) / 127 * 1.92;
            a1 = 1 / (1 + g * (g + kq));
            a2 = g * a1;
            a3 = g * a2;
        }
        const float drive = 1 + clampf(drvBase + drv, 0, 127) / 127 * 6;
        bool alive = false;
        const float leak = age * 0.004f;
        for (int k = 0; k < 4; ++k) {
            const Op& o = P.ops[size_t(k)];
            OpState& s = v.ops[k];
            if (o.type == OP_OFF) { opLv[k] = 0; continue; }
            envStep(s, o.env, n, leak, sr);
            if (!s.done && A.out[k]) alive = true;
            const double ratio = RATIOS[o.ratio] * std::pow(2.0, (o.fine + s.drift) / 1200);
            opHz[k] = o.fixed ? o.hz * pmul * std::pow(2.0, s.drift / 1200) : (o.keytrack ? baseHz : 261.63 * pmul) * ratio;
            opLv[k] = o.level / 100 * std::max(s.env, s.done ? 0 : leak * 4) * (1 - o.vel / 100 * (1 - v.vel)) * ol[k] * s.gain;
            opPan[k] = clampf(o.pan / 64 + pan + v.panOff, -1, 1);
        }
        if (!alive) { v.on = false; break; }
        if (v.fresh) { // SAMPLE START routes move the start point of a new note (unused in engine.js)
            v.fresh = false;
            if (sstart != 0)
                for (int k = 0; k < 4; ++k) {
                    OpState& s = v.ops[k];
                    if (P.ops[size_t(k)].type != OP_SAMPLE || P.ops[size_t(k)].rev) continue;
                    const double off = clampd(sstart, -1, 1) * (s.end - s.st0);
                    for (double& p : s.sp) p = clampd(p + off, 0, std::max(0.0, s.end - 2));
                }
        }
        const float vlev = P.level / 100 * vol; // the track's level, pan and mute are the strip's (Process.cpp)
        const int bitsN = std::min(P.bits, int(std::lround(12 - age * 8)));
        const float bits = bitsN < 12 ? std::pow(2.f, float(bitsN - 1)) : 0;
        const int crush = std::max(P.crush > 0 ? int(P.crush / 127 * 40) : 0, int(age * age * 24));
        const float vowelMod = vowel;
        // per-block operator constants
        double inc[4][8] = {}, srate[4][8] = {};
        int nus[4] = {};
        float wp[4] = {}, pwv[4] = {};
        const Sample* smp[4] = {};
        for (int k = 0; k < 4; ++k) {
            const Op& o = P.ops[size_t(k)];
            const OpState& s = v.ops[k];
            if (o.type == OP_OFF) continue;
            const int nu = o.type == OP_VOICE ? 1 : o.unison;
            nus[k] = nu;
            wp[k] = clampf(o.bend + bend, 0, 127);
            pwv[k] = clampf(o.pw + pw, 2, 98) / 100;
            if (o.type == OP_SAMPLE) smp[k] = s.smp >= 0 && size_t(s.smp) < bank.samples.size() ? &bank.samples[size_t(s.smp)] : nullptr;
            for (int u = 0; u < nu; ++u) {
                const double dc = nu > 1 ? (o.detune + det) * (2.0 * u / (nu - 1) - 1) : 0;
                const double dm = std::pow(2.0, dc / 1200);
                inc[k][u] = opHz[k] * dm / sr;
                if (o.type == OP_SAMPLE && smp[k] != nullptr)
                    srate[k][u] = smp[k]->rate / sr * (o.keytrack ? opHz[k] / noteHz(smp[k]->root) : RATIOS[o.ratio] * std::pow(2.0, o.fine / 1200)) * dm * s.vary;
            }
        }
        double* r = v.res;
        for (int j = 0; j < n; ++j) {
            float L = 0, R = 0;
            for (int k = 0; k < 4; ++k) {
                const Op& o = P.ops[size_t(k)];
                OpState& s = v.ops[k];
                if (o.type == OP_OFF || (opLv[k] == 0 && s.done)) { outv[k] = 0; continue; }
                float pm = 0;
                for (int m = 0; m < A.numMods[k]; ++m) pm += outv[A.mods[k][m]];
                pm *= fm;
                const float fbk = o.fb != 0 ? (s.o1 + s.o2) * 0.5f * o.fb / 100 * 1.5f : 0;
                const int nu = nus[k];
                float sumL = 0, sumR = 0, mono = 0;
                if (o.type == OP_VOICE) mono = voiceSample(v, P, o, opHz[k], vowelMod);
                else for (int u = 0; u < nu; ++u) {
                    float w = 0;
                    if (o.type == OP_SAMPLE) {
                        const Sample* sm = smp[k];
                        if (sm == nullptr || sm->length() < 2) break;
                        const float* d = sm->data->data();
                        const double end = std::min(s.end, double(sm->length()));
                        double p = s.sp[u];
                        const double rate = srate[k][u];
                        if (o.rev) {
                            if (p <= s.st0) { w = 0; if (u == 0 && sm->loop < 0) { s.done = true; s.st = 0; } }
                            else { w = d[size_t(std::max(0.0, p))]; s.sp[u] = p - rate; }
                        } else {
                            if (p >= end - 1) {
                                if (sm->loop < 0 || o.slice >= 0 || sm->loop >= int(end) - 1) { if (u == 0) { s.done = true; s.st = 0; } continue; }
                                p = sm->loop + std::fmod(p - (end - 1), std::max(1.0, end - 1 - sm->loop));
                            }
                            if (p < 0) p = 0; // FM can push the read point backwards; engine.js reads past the start (NaN)
                            const size_t ix = size_t(p);
                            const float fr = float(p - double(ix));
                            const size_t nx = std::min(ix + 1, size_t(end) - 1);
                            w = d[ix] + (d[nx] - d[ix]) * fr;
                            s.sp[u] = p + rate * (1 + pm * 0.04);
                        }
                    } else if (o.wave == W_NOISE || o.wave == W_METAL) {
                        const bool white = o.wave == W_NOISE;
                        s.nph += inc[k][u] * 8;
                        while (s.nph >= 1) {
                            s.nph -= 1;
                            uint32_t b;
                            if (white) { b = ((s.lfsr >> 22) ^ (s.lfsr >> 17)) & 1u; s.lfsr = ((s.lfsr << 1) | b) & ((1u << 23) - 1); if (!s.lfsr) s.lfsr = 1; s.noise = float((s.lfsr >> 18) & 31) / 15.5f - 1; }
                            else { b = ((s.lfsr >> 4) ^ (s.lfsr >> 2)) & 1u; s.lfsr = ((s.lfsr << 1) | b) & 31u; if (!s.lfsr) s.lfsr = 1; s.noise = float(s.lfsr & 31) / 15.5f - 1; }
                        }
                        w = s.noise;
                    } else {
                        double ph = s.ph[u] += inc[k][u];
                        if (ph >= 1) { ph -= std::floor(ph); s.ph[u] = ph; }
                        double p = ph + pm + fbk;
                        p -= std::floor(p);
                        if (wp[k] > 0) { const double b = (128 - wp[k]) / 256; p = p < b ? p * 0.5 / b : 0.5 + (p - b) * 0.5 / (1 - b); }
                        if (o.wave >= W_TABLE_SAW) w = tableAt(o.wave, o.pos + tpos, int(p * 256));
                        else switch (o.wave) {
                            case W_SINE: w = fsin(p); break;
                            case W_TRIANGLE: w = float(p < 0.5 ? 4 * p - 1 : 3 - 4 * p); break;
                            case W_SAW: w = float(2 * p - 1); break;
                            case W_PULSE: w = p < pwv[k] ? 1.f : -1.f; break;
                            case W_TRISAW: { const int a = int((p < 0.5 ? p * 2 : 2 - p * 2) * 4095), b = int(p * 4095); w = float(a & b) / 2047.5f - 1; break; }
                            case W_PULSESAW: { const int a = p < pwv[k] ? 4095 : 0, b = int(p * 4095); w = float(a & b) / 2047.5f - 1; break; }
                            default: break;
                            }
                    }
                    mono += w;
                    if (nu > 1) {
                        const float pp = clampf(opPan[k] + (2.f * float(u) / float(nu - 1) - 1) * P.width / 100, -1, 1);
                        sumL += w * (1 - pp);
                        sumR += w * (1 + pp);
                    }
                }
                const float lv2 = opLv[k], outm = mono / float(nu) * lv2;
                s.o2 = s.o1;
                s.o1 = mono / float(nu);
                outv[k] = outm * 2.2f;
                if (A.out[k]) {
                    if (nu > 1) { L += sumL / float(nu) * lv2; R += sumR / float(nu) * lv2; }
                    else { const float pp = opPan[k]; L += outm * (1 - pp); R += outm * (1 + pp); }
                }
            }
            if (bits > 0) { L = std::round(L * bits) / bits; R = std::round(R * bits) / bits; }
            if (crush) { if (v.crushN-- <= 0) { v.crushN = crush; v.crushL = L; v.crushR = R; } L = v.crushL; R = v.crushR; }
            if (P.filter) {
                const float isd = 1.4f / std::sqrt(drive);
                L = ftanh(L * drive) * isd;
                R = ftanh(R * drive) * isd;
                for (int c = 0; c < 2; ++c) {
                    double x = c ? R : L;
                    for (int stg = 0; stg < (P.filter == 2 ? 2 : 1); ++stg) {
                        const int q = c * 8 + stg * 4;
                        const double ic1 = r[q], ic2 = r[q + 1];
                        const double v3 = x - ic2, v1 = a1 * ic1 + a2 * v3, v2 = ic2 + a2 * ic1 + a3 * v3;
                        r[q] = 2 * v1 - ic1;
                        r[q + 1] = 2 * v2 - ic2;
                        if (grit) { r[q] = std::round(r[q] * 2048) / 2048; r[q + 1] = std::round(r[q + 1] * 2048) / 2048; }
                        x = P.filter <= 2 ? v2 : P.filter == 3 ? v1 : P.filter == 4 ? x - kq * v1 - v2 : x - kq * v1;
                    }
                    if (c) R = float(x); else L = float(x);
                }
            } else if (P.drive > 0) {
                const float isd = 1 / std::sqrt(drive);
                L = ftanh(L * drive) * isd;
                R = ftanh(R * drive) * isd;
            }
            L *= vlev * 0.3f;
            R *= vlev * 0.3f;
            const int ix = i + j;
            outL[ix] += L;
            outR[ix] += R;
            const float a = std::fabs(L) + std::fabs(R);
            if (a > peak) peak = a;
        }
    }
    return peak;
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
}

void Engine::releaseTrack(int t, bool hard) {
    for (int vi = 0; vi < numVoices; ++vi) {
        Voice& v = voices[size_t(t * numVoices + vi)];
        if (!v.on) continue;
        if (hard) v.on = false; else release(v, false);
    }
}

} // namespace s88
