#include "Json.h"
#include <cmath>
#include <cstdio>
#include <clocale>
#include <cstdlib>
#include <cstdint>
#include <cstring>

namespace s88 {

namespace {
const Json nullJson;

struct Parser {
    const std::string& s;
    size_t i = 0;
    bool ok = true;

    void ws() { while (i < s.size() && (s[i] == ' ' || s[i] == '\n' || s[i] == '\r' || s[i] == '\t')) ++i; }
    bool lit(const char* w) {
        size_t n = 0;
        while (w[n] != 0) ++n;
        if (s.compare(i, n, w) != 0) return false;
        i += n;
        return true;
    }
    static void utf8(std::string& out, unsigned cp) {
        if (cp < 0x80) out += char(cp);
        else if (cp < 0x800) { out += char(0xC0 | (cp >> 6)); out += char(0x80 | (cp & 0x3F)); }
        else if (cp < 0x10000) { out += char(0xE0 | (cp >> 12)); out += char(0x80 | ((cp >> 6) & 0x3F)); out += char(0x80 | (cp & 0x3F)); }
        else { out += char(0xF0 | (cp >> 18)); out += char(0x80 | ((cp >> 12) & 0x3F)); out += char(0x80 | ((cp >> 6) & 0x3F)); out += char(0x80 | (cp & 0x3F)); }
    }
    unsigned hex4() {
        if (i + 4 > s.size()) { ok = false; return 0; }
        unsigned v = unsigned(std::strtoul(s.substr(i, 4).c_str(), nullptr, 16));
        i += 4;
        return v;
    }
    std::string string() {
        std::string out;
        ++i; // opening quote
        while (i < s.size() && s[i] != '"') {
            { // a run without escapes, at once
                size_t e = i;
                while (e < s.size() && s[e] != '"' && s[e] != '\\') ++e;
                if (e > i) { out.append(s, i, e - i); i = e; continue; }
            }
            char c = s[i++];
            if (c != '\\') { out += c; continue; }
            if (i >= s.size()) break;
            char e = s[i++];
            switch (e) {
            case 'n': out += '\n'; break;
            case 't': out += '\t'; break;
            case 'r': out += '\r'; break;
            case 'b': out += '\b'; break;
            case 'f': out += '\f'; break;
            case 'u': {
                unsigned cp = hex4();
                if (cp >= 0xD800 && cp < 0xDC00 && i + 1 < s.size() && s[i] == '\\' && s[i + 1] == 'u') {
                    i += 2;
                    unsigned lo = hex4();
                    cp = 0x10000 + ((cp - 0xD800) << 10) + (lo - 0xDC00);
                }
                utf8(out, cp);
                break;
            }
            default: out += e;
            }
        }
        if (i >= s.size()) ok = false;
        ++i;
        return out;
    }
    Json value(int depth) {
        ws();
        if (i >= s.size() || depth > 200) { ok = false; return {}; }
        char c = s[i];
        if (c == '{') {
            Json o = Json::object();
            ++i; ws();
            if (i < s.size() && s[i] == '}') { ++i; return o; }
            o.members().reserve(8);
            while (ok) {
                ws();
                if (i >= s.size() || s[i] != '"') { ok = false; break; }
                std::string k = string();
                ws();
                if (i >= s.size() || s[i] != ':') { ok = false; break; }
                ++i;
                o.members().emplace_back(std::move(k), value(depth + 1));
                ws();
                if (i < s.size() && s[i] == ',') { ++i; continue; }
                if (i < s.size() && s[i] == '}') { ++i; break; }
                ok = false;
            }
            return o;
        }
        if (c == '[') {
            Json a = Json::array();
            ++i; ws();
            if (i < s.size() && s[i] == ']') { ++i; return a; }
            while (ok) {
                a.items().push_back(value(depth + 1));
                ws();
                if (i < s.size() && s[i] == ',') { ++i; continue; }
                if (i < s.size() && s[i] == ']') { ++i; break; }
                ok = false;
            }
            return a;
        }
        if (c == '"') return Json(string());
        if (lit("true")) return Json(true);
        if (lit("false")) return Json(false);
        if (lit("null")) return {};
        // a number, by JSON's grammar only (strtod alone also takes nan, inf and hex, and a number too big is inf):
        // -?(0|[1-9][0-9]*)(.[0-9]+)?([eE][+-]?[0-9]+)?, finite
        const size_t b = i;
        auto digits = [&] { const size_t a = i; while (i < s.size() && s[i] >= '0' && s[i] <= '9') ++i; return i > a; };
        if (i < s.size() && s[i] == '-') ++i;
        if (!digits()) { ok = false; return {}; }
        if (i < s.size() && s[i] == '.') { ++i; if (!digits()) { ok = false; return {}; } }
        if (i < s.size() && (s[i] == 'e' || s[i] == 'E')) {
            ++i;
            if (i < s.size() && (s[i] == '+' || s[i] == '-')) ++i;
            if (!digits()) { ok = false; return {}; }
        }
        const size_t n = i - b;
        { // the common case, exactly as strtod reads it (Clinger's fast path): at most 15 significant digits, no exponent,
          // at most 22 after the point: the digits are an exact integer and 10^k exact, so one division rounds correctly
            size_t k = b;
            const bool neg = s[k] == '-';
            if (neg) ++k;
            uint64_t m = 0;
            int digits = 0, frac = 0;
            bool fast = true, point = false;
            for (; k < i; ++k) {
                const char ch = s[k];
                if (ch == '.') { point = true; continue; }
                if (ch < '0' || ch > '9') { fast = false; break; }
                if (point) ++frac;
                if (m == 0 && ch == '0') continue; // (leading zeros are not significant)
                if (++digits > 15) { fast = false; break; }
                m = m * 10 + uint64_t(ch - '0');
            }
            if (fast && frac <= 22) {
                static const double P10[23] = { 1e0, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15, 1e16,
                                                1e17, 1e18, 1e19, 1e20, 1e21, 1e22 };
                double d = frac ? double(m) / P10[frac] : double(m);
                if (neg) d = -d;
                return Json(d > 1e12 ? 1e12 : d < -1e12 ? -1e12 : d);
            }
        }
        char buf[64];
        std::string big;
        char* text = buf;
        if (n >= sizeof buf) { big.assign(s, b, n); text = &big[0]; }
        else { std::memcpy(buf, s.data() + b, n); buf[n] = 0; }
        // the C library reads the decimal point of the process's locale (a host may set one with a comma)
        const char dp = std::localeconv() != nullptr && std::localeconv()->decimal_point != nullptr ? std::localeconv()->decimal_point[0] : '.';
        if (dp != '.' && dp != 0) for (size_t k = 0; k < n; ++k) if (text[k] == '.') text[k] = dp;
        const double d = std::strtod(text, nullptr);
        if (!std::isfinite(d)) { ok = false; return {}; }
        // nothing in a song needs more: kept in range, every number fits a float and an int's neighbourhood
        return Json(d > 1e12 ? 1e12 : d < -1e12 ? -1e12 : d);
    }
};
} // namespace

int Json::integer(int fallback) const {
    if (!isNumber() || !std::isfinite(num_)) return fallback;
    if (num_ >= 2147483647.0) return 2147483647; // (lround of a huge number, then int: undefined)
    if (num_ <= -2147483648.0) return -2147483647 - 1;
    return int(std::lround(num_));
}

const Json& Json::operator[](size_t i) const { return isArray() && i < arr_.size() ? arr_[i] : nullJson; }

void Json::push(Json v) {
    if (type_ != Type::Array) { *this = array(); }
    arr_.push_back(std::move(v));
}

const Json& Json::operator[](const std::string& key) const {
    if (!isObject()) return nullJson;
    for (const auto& kv : obj_) if (kv.first == key) return kv.second;
    return nullJson;
}

bool Json::has(const std::string& key) const {
    if (!isObject()) return false;
    for (const auto& kv : obj_) if (kv.first == key) return true;
    return false;
}

Json* Json::find(const std::string& key) {
    if (!isObject()) return nullptr;
    for (auto& kv : obj_) if (kv.first == key) return &kv.second;
    return nullptr;
}

Json& Json::set(const std::string& key, Json v) {
    if (type_ != Type::Object) *this = object();
    for (auto& kv : obj_) if (kv.first == key) { kv.second = std::move(v); return kv.second; }
    obj_.emplace_back(key, std::move(v));
    return obj_.back().second;
}

Json Json::parse(const std::string& text, bool* ok) {
    Parser p { text };
    Json v = p.value(0);
    p.ws();
    if (p.i != text.size()) p.ok = false;
    if (ok != nullptr) *ok = p.ok;
    return p.ok ? v : Json();
}

std::string Json::dump() const {
    std::string out;
    out.reserve(4096);
    write(out);
    return out;
}

static void writeString(std::string& out, const std::string& s) {
    out += '"';
    for (unsigned char c : s) {
        switch (c) {
        case '"': out += "\\\""; break;
        case '\\': out += "\\\\"; break;
        case '\n': out += "\\n"; break;
        case '\r': out += "\\r"; break;
        case '\t': out += "\\t"; break;
        default:
            if (c < 0x20) { char b[8]; std::snprintf(b, sizeof b, "\\u%04x", c); out += b; }
            else out += char(c);
        }
    }
    out += '"';
}

void Json::write(std::string& out) const {
    switch (type_) {
    case Type::Null: out += "null"; break;
    case Type::Bool: out += num_ != 0 ? "true" : "false"; break;
    case Type::Number: {
        if (!std::isfinite(num_)) { out += "null"; break; }
        char b[32];
        if (num_ == std::floor(num_) && std::fabs(num_) < 1e15) std::snprintf(b, sizeof b, "%lld", (long long)num_);
        else {
            std::snprintf(b, sizeof b, "%.10g", num_);
            for (char* c = b; *c != 0; ++c) if (*c == ',') *c = '.'; // (a locale's decimal comma)
            // (ten digits can round a fraction away: 55555555550.5 to 5.555555555e+10, a whole number, which dumps as
            // one; written as that whole number now, so what is written reads back and writes the same)
            const double r = std::strtod(b, nullptr);
            if (r == std::floor(r) && std::fabs(r) < 1e15) std::snprintf(b, sizeof b, "%lld", (long long)r);
        }
        out += b;
        break;
    }
    case Type::String: writeString(out, str_); break;
    case Type::Array:
        out += '[';
        for (size_t k = 0; k < arr_.size(); ++k) { if (k) out += ','; arr_[k].write(out); }
        out += ']';
        break;
    case Type::Object:
        out += '{';
        for (size_t k = 0; k < obj_.size(); ++k) {
            if (k) out += ',';
            writeString(out, obj_[k].first);
            out += ':';
            obj_[k].second.write(out);
        }
        out += '}';
        break;
    }
}

} // namespace s88
