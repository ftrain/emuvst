#include "Samples.h"
#include "Json.h"
#include <algorithm>
#include <cmath>
#include <map>

namespace s88 {

bool Bank::loadLibrary(const std::string& json, const uint8_t* bin, size_t size) {
    samples.clear();
    bool ok = false;
    const Json meta = Json::parse(json, &ok);
    if (ok && meta.isArray()) {
        for (const auto& m : meta.items()) {
            const size_t off = size_t(std::max(0, m["offset"].integer(0))), len = size_t(std::max(0, m["len"].integer(0)));
            if (bin == nullptr || off + len > size) continue;
            Sample s;
            s.name = m["name"].str("");
            s.group = m["group"].str(s.name);
            s.cat = m["cat"].str("USER");
            s.vel = m["vel"].integer(1);
            s.rr = m["rr"].integer(1);
            s.rate = m["rate"].integer(32000);
            s.root = m["root"].integer(60);
            s.loop = m["loop"].isNull() ? -1 : m["loop"].integer(-1);
            auto d = std::make_shared<std::vector<float>>(len);
            for (size_t i = 0; i < len; ++i) (*d)[i] = float(int8_t(bin[off + i])) / 127.f;
            s.data = std::move(d);
            samples.push_back(std::move(s));
        }
    }
    if (samples.empty()) { // as engine.js: a synthetic blip so sample operators still sound
        const int r = 32000;
        auto d = std::make_shared<std::vector<float>>(size_t(r * 0.3));
        for (size_t i = 0; i < d->size(); ++i) (*d)[i] = float(std::sin(2 * 3.141592653589793 * 261.6 * double(i) / r) * std::exp(-double(i) / r * 8));
        Sample s;
        s.name = s.group = "BLIP";
        s.cat = "USER";
        s.user = true;
        s.data = std::move(d);
        samples.push_back(std::move(s));
    }
    index();
    return !samples.empty() && !samples[0].user;
}

void Bank::index() {
    groups.clear();
    std::map<std::pair<std::string, bool>, int> ids;
    for (size_t i = 0; i < samples.size(); ++i) {
        auto key = std::make_pair(samples[i].group, samples[i].user);
        auto it = ids.find(key);
        if (it == ids.end()) { it = ids.emplace(key, int(groups.size())).first; groups.emplace_back(); }
        samples[i].groupIndex = it->second;
        groups[size_t(it->second)].size++;
    }
    for (size_t i = 0; i < samples.size(); ++i) {
        SampleGroup& g = groups[size_t(samples[i].groupIndex)];
        const int v = samples[i].vel;
        auto at = std::lower_bound(g.layers.begin(), g.layers.end(), v);
        if (at == g.layers.end() || *at != v) {
            const auto k = at - g.layers.begin();
            g.layers.insert(at, v);
            g.cands.insert(g.cands.begin() + k, std::vector<int>());
        }
        const auto k = size_t(std::lower_bound(g.layers.begin(), g.layers.end(), v) - g.layers.begin());
        g.cands[k].push_back(int(i));
    }
}

int Bank::find(const std::string& name) const {
    for (size_t i = 0; i < samples.size(); ++i) if (samples[i].name == name) return int(i);
    return 0;
}

int Bank::numUser() const {
    int n = 0;
    for (const auto& s : samples) n += s.user ? 1 : 0;
    return n;
}

const std::vector<int>& Bank::chop(int si, int how) {
    static const std::vector<int> none;
    if (si < 0 || size_t(si) >= samples.size()) return none;
    Sample& s = samples[size_t(si)];
    const auto& d = *s.data;
    std::vector<int> out { 0 };
    if (how == 0) { // onsets: 10 ms windows whose level jumps
        const size_t win = size_t(s.rate * 0.01);
        double prev = 0;
        size_t last = 0;
        for (size_t i = 0; win > 0 && i + win < d.size(); i += win) {
            double e = 0;
            for (size_t j = 0; j < win; ++j) e += double(d[i + j]) * d[i + j];
            e = std::sqrt(e / double(win));
            if (e > 0.05 && e > prev * 2.2 && double(i - last) > s.rate * 0.08 && i > 0) { out.push_back(int(i)); last = i; }
            prev = e * 0.6 + prev * 0.4;
            if (out.size() >= 16) break;
        }
    } else {
        const int n = how == 16 ? 16 : 8;
        for (int k = 1; k < n; ++k) out.push_back(int(double(d.size()) * k / n));
    }
    s.slices = std::move(out);
    return s.slices;
}

std::string Bank::labelFor(const std::string& base, int n) {
    std::string s = base + " " + std::to_string(n);
    return s.substr(0, 14);
}

int Bank::addSample(const float* src, size_t n, double rate, const std::string& name, size_t maxLen) {
    // engine.js picks the nearest earlier sample; this interpolates, which aliases less
    const double step = rate / 32000.0;
    size_t len = step > 0 ? size_t(double(n) / step) : 0;
    if (maxLen > 0) len = std::min(len, maxLen);
    auto out = std::make_shared<std::vector<float>>(len);
    float pk = 0;
    for (size_t i = 0; i < len; ++i) {
        const double p = double(i) * step;
        const size_t ix = size_t(p);
        const float fr = float(p - double(ix));
        const float a = src[std::min(ix, n - 1)], b = src[std::min(ix + 1, n - 1)];
        (*out)[i] = a + (b - a) * fr;
        pk = std::max(pk, std::fabs((*out)[i]));
    }
    for (auto& v : *out) v = std::round(v / (pk > 0 ? pk : 1) * 0.95f * 2047) / 2047; // 12-bit, as the chip stores it
    Sample s;
    s.name = name;
    s.group = "U" + std::to_string(samples.size());
    s.cat = "USER";
    s.user = true;
    s.data = std::move(out);
    samples.push_back(std::move(s));
    index();
    return int(samples.size()) - 1;
}

} // namespace s88
