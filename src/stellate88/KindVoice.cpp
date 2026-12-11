// The kinds of section 55 in a voice (Kinds.h): what the engine tells a kind's model at a note's start and once a
// control block. The model's memory is the operator's string (OpState::pl.buf), its state OpState::kind.
#include "EngineImpl.h"
#include "Tables.h"

namespace s88 {

namespace {
// the operator's sample and wavetable set, for the kinds that read one
void lend(kind::Ctl& c, const Op& o, const Bank& bank, int note) {
    c.op = &o;
    c.wave = o.wave;
    if (o.type == OP_ADD || o.type == OP_SPECTRA || o.type == OP_LA || o.type == OP_FORMANT) { // (the zone under the key, as a SAMPLE's)
        int rr = 0;
        const int at = bank.pick(o.sample, note, 100, 0, rr, 0);
        const Sample* sm = at >= 0 && size_t(at) < bank.samples.size() ? &bank.samples[size_t(at)] : nullptr;
        c.smp = sm != nullptr && sm->data != nullptr && sm->length() >= 2 ? sm : nullptr;
    }
    if (o.type == OP_VECTOR) c.tab = o.tab != nullptr ? o.tab : &builtinTableRom()->sets[0];
}
} // namespace

void Engine::kindStart(OpState& s, const Op& o, int note, float vel, uint32_t seed) {
    kind::Ctl c;
    lend(c, o, cur->bank, note);
    c.hz = o.fixed ? double(o.hz) : noteHz(note) * RATIOS[o.ratio] * s88m::pow(2.0, o.fine / 1200);
    c.sr = sr;
    c.bpm = bpm;
    c.note = note;
    c.vel = vel;
    c.seed = seed;
    c.pos = kind::clip(o.pos / 127, 0, 1);
    c.posY = kind::clip(o.posY / 127, 0, 1);
    c.posZ = kind::clip(o.posZ / 127, 0, 1);
    kind::noteOn(s.kind, s.pl.buf, c);
}

void Engine::kindBlock(OpState& s, const Op& o, const Voice& v, double hz, int n, float pos, float posY, float posZ) {
    kind::Ctl c;
    lend(c, o, cur->bank, v.note);
    c.hz = hz;
    c.sr = sr;
    c.bpm = bpm;
    c.n = n;
    c.note = v.note;
    c.vel = v.vel;
    c.seed = uint32_t(v.age * 2654435761u + 1);
    c.pos = pos;
    c.posY = posY;
    c.posZ = posZ;
    c.env = s.env;
    c.held = s.st == 1 || s.st == 2;
    kind::control(s.kind, s.pl.buf, c);
}

} // namespace s88
