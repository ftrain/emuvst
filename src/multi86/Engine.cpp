#include "Engine.h"
#include <algorithm>
#include <cmath>
#include <cstring>

namespace m86 {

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

struct Engine::TrackRt {
    int cur = 0, songCur = -1, queued = -1;
    double queuedAt = 0, origin = 0;
    long k = 0;
    int pass = 0;
    int laneDst = 0, laneNow = -1, playStep = -1;
    int word = 0, songWord = -1;
    float bend = 0, modWheel = 0;
    bool sustain = false;
    bool sustained[128] = {};
    float altPan = 1;
    int rr[8][numOps] = {};
    // notes being recorded
    bool recHeld[128] = {};
    double recAt[128] = {};
    int recS[128] = {}, recPat[128] = {}, recN[128] = {};
};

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

int Engine::noteOn(int t, int note, int vel) {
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
    const bool silent = tr.mute || (anySolo && !tr.solo);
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
        const float vlev = P.level / 100 * vol * (silent ? 0 : 1) * (tr.level / 100);
        const int bitsN = std::min(P.bits, int(std::lround(12 - age * 8)));
        const float bits = bitsN < 12 ? std::pow(2.f, float(bitsN - 1)) : 0;
        const int crush = std::max(P.crush > 0 ? int(P.crush / 127 * 40) : 0, int(age * age * 24));
        const float tp = clampf(tr.pan / 100, -1, 1), tl = std::min(1.f, 1 - tp), trr = std::min(1.f, 1 + tp);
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
            L *= vlev * 0.3f * tl;
            R *= vlev * 0.3f * trr;
            const int ix = i + j;
            outL[ix] += L;
            outR[ix] += R;
            const float a = std::fabs(L) + std::fabs(R);
            if (a > peak) peak = a;
        }
    }
    return peak;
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

void Engine::schedule(double pos, uint8_t type, int t, int note, int vel) {
    if (numPending >= maxPending) return;
    pend[numPending++] = { pos, type, int8_t(t), uint8_t(note & 127), uint8_t(std::clamp(vel, 0, 127)) };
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
                    pend[numPending++] = { at, uint8_t(EV_STEP | (std::clamp(P.lane.dst, 0, 31) << 3)), int8_t(t), uint8_t(local & 255), uint8_t(laneV < 0 ? 255 : std::min(laneV, 127)) };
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
                        schedule(nAt + q * D / reps, EV_ON, t, nt.n, std::clamp(int(std::lround(vel * (1 - q * 0.12))), 1, 127));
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
        for (; barNext * 4 < p1 && numPending < maxPending; barNext += 1) pend[numPending++] = { barNext * 4, EV_BEAT, 0, uint8_t(imod(long(barNext), 4) == 0 ? 1 : 0), 0 };
        // take the events that fall in this block
        for (int i = 0; i < numPending;) {
            if (pend[i].pos < p1) {
                const Pending& e = pend[i];
                due[nd++] = { std::clamp(int(std::floor((e.pos - p0) * sps)), 0, n - 1), e.type, e.t, e.note, e.vel, e.pos };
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
        case EV_ON: noteOn(e.t, e.note, e.vel); break;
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

} // namespace m86
