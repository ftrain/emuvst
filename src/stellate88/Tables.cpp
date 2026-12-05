#include "Tables.h"
#include "Json.h"
#include <cmath>
#include <complex>
#include <cstring>

namespace s88 {

namespace {
constexpr double PI_ = 3.14159265358979323846;

void fft(std::vector<std::complex<double>>& a, bool inverse) { // radix 2, in place
    const size_t n = a.size();
    for (size_t i = 1, j = 0; i < n; ++i) {
        size_t bit = n >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) std::swap(a[i], a[j]);
    }
    for (size_t len = 2; len <= n; len <<= 1) {
        const double ang = 2 * PI_ / double(len) * (inverse ? 1 : -1);
        const std::complex<double> wl(std::cos(ang), std::sin(ang));
        for (size_t i = 0; i < n; i += len) {
            std::complex<double> w(1);
            for (size_t j = 0; j < len / 2; ++j) {
                const auto u = a[i + j], v = a[i + j + len / 2] * w;
                a[i + j] = u + v;
                a[i + j + len / 2] = u - v;
                w *= wl;
            }
        }
    }
}

// The old raw tables: 8 saws then 8 squares (2^k harmonics each), then 8 drawn
struct Raw {
    float t[24][256];
    Raw() {
        for (int k = 0; k < 16; ++k) {
            const int n = 1 << (k & 7);
            const bool odd = k >= 8;
            double peak = 0, v[256];
            for (int i = 0; i < 256; ++i) {
                double s = 0;
                for (int h = 1, c = 0; c < n && h < 128; h += odd ? 2 : 1, ++c) s += std::sin(2 * PI_ * h * i / 256) / h;
                v[i] = s;
                peak = std::max(peak, std::fabs(s));
            }
            for (int i = 0; i < 256; ++i) t[k][i] = float(v[i] / peak);
        }
        for (int k = 0; k < 8; ++k) {
            double v[256], pk = 0;
            for (int i = 0; i < 256; ++i) {
                const double w = 2 * PI_ * i / 256;
                const double sq = std::sin(w * k);
                v[i] = std::sin(w + std::sin(w * (1 + k * 0.5)) * k * 0.35) * (1 - k * 0.04) + (k > 4 ? 0.2 * (sq > 0 ? 1 : sq < 0 ? -1 : 0) : 0);
                pk = std::max(pk, std::fabs(v[i]));
            }
            for (int i = 0; i < 256; ++i) t[16 + k][i] = float(v[i] / pk);
        }
    }
};
const Raw& raw() { static const Raw r; return r; }

int b64(char c) {
    if (c >= 'A' && c <= 'Z') return c - 'A';
    if (c >= 'a' && c <= 'z') return c - 'a' + 26;
    if (c >= '0' && c <= '9') return c - '0' + 52;
    if (c == '+' || c == '-') return 62;
    if (c == '/' || c == '_') return 63;
    return -1;
}
std::vector<uint8_t> unbase64(const std::string& s) {
    std::vector<uint8_t> out;
    uint32_t acc = 0;
    int bits = 0;
    for (char c : s) {
        const int v = b64(c);
        if (v < 0) continue;
        acc = (acc << 6) | uint32_t(v);
        bits += 6;
        if (bits >= 8) { bits -= 8; out.push_back(uint8_t((acc >> bits) & 255)); }
    }
    return out;
}
} // namespace

const float* table(int i) { return raw().t[std::clamp(i, 0, 23)]; }

void dimsFor(const Json& j, int frames, int* dims) {
    dims[0] = frames; dims[1] = 1; dims[2] = 1;
    if (!j.isArray() || j.size() != 3) return;
    int d[3];
    for (size_t k = 0; k < 3; ++k) {
        const double v = j[k].num(0);
        if (!(v >= 1 && v <= WaveSet::maxFrames)) return;
        d[k] = int(v);
    }
    if (d[0] * d[1] * d[2] != frames) return;
    dims[0] = d[0]; dims[1] = d[1]; dims[2] = d[2];
}

void cornersOf(const WaveSet& s, const float* p, Corners& out) {
    out.n = 0;
    int i0[3], i1[3];
    float f[3];
    for (int a = 0; a < 3; ++a) {
        const int n = std::max(1, s.dims[a]);
        const float x = std::isfinite(p[a]) ? std::clamp(p[a], 0.f, float(n - 1)) : 0.f;
        i0[a] = std::min(n - 1, int(x));
        i1[a] = std::min(n - 1, i0[a] + 1);
        f[a] = x - float(i0[a]);
        if (i1[a] == i0[a]) f[a] = 0;
    }
    for (int c = 0; c < 8; ++c) {
        const float w = ((c & 1) ? f[0] : 1 - f[0]) * ((c & 2) ? f[1] : 1 - f[1]) * ((c & 4) ? f[2] : 1 - f[2]);
        if (w <= 0) continue;
        const int fr = s.frameAt((c & 1) ? i1[0] : i0[0], (c & 2) ? i1[1] : i0[1], (c & 4) ? i1[2] : i0[2]);
        out.frame[out.n] = std::clamp(fr, 0, std::max(0, s.frames - 1));
        out.w[out.n++] = w;
    }
    if (out.n == 0) { out.frame[0] = 0; out.w[0] = 1; out.n = 1; }
}

WaveSet makeWaveSet(const std::string& name, const std::string& cat, const std::vector<std::vector<float>>& frames, const int* dims) {
    WaveSet w;
    w.name = name;
    w.cat = cat;
    w.frames = std::min(int(frames.size()), WaveSet::maxFrames);
    w.dims[0] = w.frames; w.dims[1] = 1; w.dims[2] = 1;
    if (dims != nullptr && dims[0] >= 1 && dims[1] >= 1 && dims[2] >= 1 && dims[0] * dims[1] * dims[2] == w.frames)
        for (int k = 0; k < 3; ++k) w.dims[k] = dims[k];
    auto mips = std::make_shared<std::vector<float>>(size_t(w.frames) * WaveSet::perFrame, 0.f);
    auto rw = std::make_shared<std::vector<float>>(size_t(w.frames) * WaveSet::points, 0.f);
    std::vector<std::complex<double>> spec(WaveSet::points), buf;
    for (int f = 0; f < w.frames; ++f) {
        const auto& src = frames[size_t(f)];
        for (int i = 0; i < WaveSet::points; ++i) spec[size_t(i)] = i < int(src.size()) ? double(src[size_t(i)]) : 0.0;
        fft(spec, false);
        spec[0] = 0; // no DC
        // normalise on the full-band waveform's peak
        double peak = 0;
        for (int l = 0; l < WaveSet::levels; ++l) {
            const int n = WaveSet::size(l), H = 128 >> l;
            buf.assign(size_t(n), 0);
            for (int h = 1; h <= H && h < WaveSet::points / 2; ++h) {
                buf[size_t(h)] = spec[size_t(h)] * (double(n) / WaveSet::points);
                buf[size_t(n - h)] = spec[size_t(WaveSet::points - h)] * (double(n) / WaveSet::points);
            }
            fft(buf, true);
            float* out = mips->data() + size_t(f) * WaveSet::perFrame + WaveSet::offset(l);
            for (int i = 0; i < n; ++i) out[i] = float(buf[size_t(i)].real() / n);
            if (l == 0) for (int i = 0; i < n; ++i) peak = std::max(peak, std::fabs(double(out[i])));
        }
        const float g = peak > 1e-9 ? float(1 / peak) : 0.f;
        float* m = mips->data() + size_t(f) * WaveSet::perFrame;
        for (int i = 0; i < WaveSet::perFrame; ++i) m[i] *= g;
        double rp = 0;
        for (int i = 0; i < WaveSet::points && i < int(src.size()); ++i) rp = std::max(rp, std::fabs(double(src[size_t(i)])));
        for (int i = 0; i < WaveSet::points && i < int(src.size()); ++i) (*rw)[size_t(f * WaveSet::points + i)] = rp > 0 ? float(src[size_t(i)] / rp) : 0.f;
    }
    w.mips = std::move(mips);
    w.raw = std::move(rw);
    return w;
}

const WaveSet* TableRom::find(const std::string& name) const {
    for (const auto& s : sets) if (s.name == name) return &s;
    return nullptr;
}

std::shared_ptr<const TableRom> builtinTableRom() {
    static const std::shared_ptr<const TableRom> rom = [] {
        auto r = std::make_shared<TableRom>();
        static const char* const names[3] = { "SAW", "SQUARE", "DRAWN" };
        for (int s = 0; s < 3; ++s) {
            std::vector<std::vector<float>> fr;
            for (int k = 0; k < 8; ++k) fr.emplace_back(raw().t[s * 8 + k], raw().t[s * 8 + k] + 256);
            r->sets.push_back(makeWaveSet(names[s], "BASIC", fr));
        }
        return r;
    }();
    return rom;
}

bool wavData(const uint8_t* b, size_t size, const uint8_t*& data, size_t& len, int& bits, int& channels, int& rate) {
    if (b == nullptr || size < 12 || std::memcmp(b, "RIFF", 4) != 0 || std::memcmp(b + 8, "WAVE", 4) != 0) return false;
    auto u32 = [&](size_t o) { return uint32_t(b[o]) | uint32_t(b[o + 1]) << 8 | uint32_t(b[o + 2]) << 16 | uint32_t(b[o + 3]) << 24; };
    auto u16 = [&](size_t o) { return uint32_t(b[o]) | uint32_t(b[o + 1]) << 8; };
    bool fmt = false;
    size_t o = 12;
    while (o + 8 <= size) {
        const uint32_t sz = u32(o + 4);
        if (std::memcmp(b + o, "fmt ", 4) == 0 && o + 8 + 16 <= size) {
            if (u16(o + 8) != 1) return false; // PCM only
            channels = int(u16(o + 10));
            rate = int(u32(o + 12));
            bits = int(u16(o + 22));
            fmt = true;
        } else if (std::memcmp(b + o, "data", 4) == 0) {
            if (!fmt) return false;
            data = b + o + 8;
            len = std::min(size_t(sz), size - (o + 8));
            return bits == 16 || bits == 8;
        }
        o += 8 + size_t(sz) + (sz & 1); // (in 32 bits, a size of 0xFFFFFFF8 came back to o: a loop forever)
    }
    return false;
}

std::shared_ptr<const TableRom> loadTableRom(const std::string& json, const uint8_t* wav, size_t size) {
    bool ok = false;
    const Json meta = Json::parse(json, &ok);
    const uint8_t* data = nullptr;
    size_t len = 0;
    int bits = 0, ch = 0, rate = 0;
    if (!ok || !meta.isArray() || !wavData(wav, size, data, len, bits, ch, rate) || bits != 16 || ch != 1) return builtinTableRom();
    const size_t total = len / 2;
    auto r = std::make_shared<TableRom>();
    for (const auto& m : meta.items()) {
        if (!m.isObject()) continue;
        const int frames = std::clamp(m["frames"].integer(0), 0, WaveSet::maxFrames);
        const double offd = m["offset"].num(0);
        if (!(offd >= 0 && offd < 1e9)) continue;
        const size_t off = size_t(offd);
        if (frames == 0 || (off + size_t(frames)) * WaveSet::points > total) continue;
        std::vector<std::vector<float>> fr(static_cast<size_t>(frames), std::vector<float>(static_cast<size_t>(WaveSet::points)));
        for (int f = 0; f < frames; ++f)
            for (int i = 0; i < WaveSet::points; ++i) {
                const size_t k = ((off + size_t(f)) * WaveSet::points + size_t(i)) * 2;
                fr[size_t(f)][size_t(i)] = float(int16_t(uint16_t(data[k] | data[k + 1] << 8))) / 32768.f;
            }
        int dims[3];
        dimsFor(m["dims"], frames, dims);
        r->sets.push_back(makeWaveSet(m["name"].str("TABLE"), m["cat"].str("ROM"), fr, dims));
    }
    if (r->sets.empty()) return builtinTableRom();
    // the old sets stay reachable by name for version 1 songs, after the ROM's own
    for (const auto& b : builtinTableRom()->sets)
        if (r->find(b.name) == nullptr) r->sets.push_back(b);
    return r;
}

WaveSet waveSetFromJson(const Json& j) {
    std::vector<std::vector<float>> fr;
    for (const auto& f : j["frames"].items()) {
        if (fr.size() >= size_t(WaveSet::maxFrames)) break;
        std::vector<float> v(WaveSet::points, 0.f);
        if (f.isString()) {
            const auto bytes = unbase64(f.str());
            for (size_t i = 0; i < v.size() && i < bytes.size(); ++i) v[i] = float(int8_t(bytes[i])) / 127.f;
        } else if (f.isArray()) { // numbers -1..1, as a convenience
            for (size_t i = 0; i < v.size() && i < f.size(); ++i) v[i] = float(f[i].num(0));
        }
        fr.push_back(std::move(v));
    }
    if (fr.empty()) return {};
    int dims[3];
    dimsFor(j["dims"], int(fr.size()), dims);
    return makeWaveSet(j["name"].str("USER"), "USER", fr, dims);
}

} // namespace s88
