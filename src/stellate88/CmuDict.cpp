// The CMU Pronouncing Dictionary, embedded (tools/make_cmudict.js packs it into CmuDictData.inc): sorted words,
// front-coded in blocks of 64, letters in canonical Huffman codes in the context of the letter before, and each
// pronunciation as edits to what the letter-to-sound rules say (nrlCmu: KEEP, DROP, CHANGE, ADD, END: the rest as the
// rules have it), in the context of the rules' phoneme they stand at and the edit before. A word the rules get right
// costs an END. A lookup is a binary search on the blocks' first words, then a walk through one block (the rules run
// for each word walked: the edits' contexts need them). Pure integer work: the same answer in every host.
#include "Words.h"
#include <cstring>
#include <map>
#include <mutex>

namespace s88 {
namespace {
#include "CmuDictData.inc"

const char LETTERS[] = "\0'-._0123456789abcdefghijklmnopqrstuvwxyz";
constexpr int nLetters = 41;

struct Canon { // a canonical Huffman decoder: how many codes of each length, the symbols in code order
    uint16_t count[16] = {};
    std::vector<uint8_t> sym;
};

struct Dict {
    uint32_t n = 0, block = 64, nBlocks = 0, nBytes = 0, nL = 0, nP = 0, nPre = 0, nCtx = 0, nOp = 0;
    Canon pre;
    std::vector<Canon> let, op;
    const uint32_t* index = nullptr;
    std::vector<uint32_t> idx;
    const unsigned char* bits = nullptr;
    std::vector<std::string> psym; // the phoneme symbols ("AA0" ...), END first
    std::map<std::string, int> psymIdx;
    bool ok = false;
};

uint32_t rd32(const unsigned char* p) { return uint32_t(p[0]) | uint32_t(p[1]) << 8 | uint32_t(p[2]) << 16 | uint32_t(p[3]) << 24; }

Canon makeCanon(const unsigned char*& p, uint32_t n, int& half) {
    // lengths: 4 bits each, two to a byte (continuing across tables)
    std::vector<uint8_t> len(n);
    for (uint32_t i = 0; i < n; ++i) {
        if (half == 0) { len[i] = uint8_t(*p & 15); half = 1; }
        else { len[i] = uint8_t(*p >> 4); half = 0; ++p; }
    }
    Canon c;
    for (int l = 1; l < 16; ++l)
        for (uint32_t s = 0; s < n; ++s) if (len[s] == l) { c.count[l]++; c.sym.push_back(uint8_t(s)); }
    return c;
}

const Dict& dict() {
    static Dict d;
    static std::once_flag once;
    std::call_once(once, [] {
        const unsigned char* p = CMUDICT_DATA;
        if (std::memcmp(p, "CMU2", 4) != 0) return;
        p += 4;
        d.n = rd32(p); d.block = rd32(p + 4); d.nBlocks = rd32(p + 8); d.nBytes = rd32(p + 12);
        d.nL = rd32(p + 16); d.nP = rd32(p + 20); d.nPre = rd32(p + 24); d.nCtx = rd32(p + 28); d.nOp = rd32(p + 32);
        p += 36;
        // tables pack as nibbles end to end; each table starts where the last one stopped (make_cmudict.js packs each
        // array separately: an odd count ends on a half byte, which the next array does not share)
        auto table = [&](uint32_t n) { int half = 0; Canon c = makeCanon(p, n, half); if (half) ++p; return c; };
        d.pre = table(d.nPre);
        for (uint32_t i = 0; i < d.nL; ++i) d.let.push_back(table(d.nL));
        // the edits' tables, mostly empty: a count, the symbols used, their lengths (nibbles)
        for (uint32_t i = 0; i < d.nCtx; ++i) {
            const uint32_t used = uint32_t(p[0]) | uint32_t(p[1]) << 8;
            p += 2;
            const unsigned char* syms = p;
            p += used;
            std::vector<uint8_t> len(d.nOp);
            int half = 0;
            for (uint32_t k = 0; k < used; ++k) {
                const uint8_t l = half == 0 ? uint8_t(*p & 15) : uint8_t(*p >> 4);
                if (half) ++p;
                half ^= 1;
                if (syms[k] < d.nOp) len[syms[k]] = l;
            }
            if (half) ++p;
            Canon c;
            for (int l = 1; l < 16; ++l)
                for (uint32_t sy = 0; sy < d.nOp; ++sy) if (len[sy] == l) { c.count[l]++; c.sym.push_back(uint8_t(sy)); }
            d.op.push_back(std::move(c));
        }
        d.idx.resize(d.nBlocks);
        for (uint32_t i = 0; i < d.nBlocks; ++i) d.idx[i] = rd32(p + 4 * i);
        p += 4 * d.nBlocks;
        d.bits = p;
        static const char* const BASE[] = { "AA", "AE", "AH", "AO", "AW", "AY", "B", "CH", "D", "DH", "EH", "ER", "EY", "F", "G", "HH", "IH", "IY", "JH", "K", "L", "M", "N", "NG", "OW", "OY", "P", "R", "S", "SH", "T", "TH", "UH", "UW", "V", "W", "Y", "Z", "ZH" };
        d.psym.push_back("");
        for (const char* b : BASE) {
            const bool v = std::strchr("AEIOU", b[0]) != nullptr;
            if (v) for (char s : { '0', '1', '2' }) d.psym.push_back(std::string(b) + s);
            else d.psym.push_back(b);
        }
        for (uint32_t i = 0; i < d.nP; ++i) d.psymIdx[d.psym[i]] = int(i);
        d.ok = d.psym.size() == d.nP && d.nL == uint32_t(nLetters) && d.nOp == 3 + 2 * (d.nP - 1) && d.nCtx == d.nP * 5;
    });
    return d;
}

struct Reader {
    const Dict& d;
    uint64_t pos;
    int bit() { const int b = (d.bits[pos >> 3] >> (7 - (pos & 7))) & 1; ++pos; return b; }
    int sym(const Canon& c) {
        int code = 0, first = 0, index = 0;
        for (int l = 1; l < 16; ++l) {
            code |= bit();
            const int cnt = c.count[l];
            if (code - first < cnt) return c.sym[size_t(index + code - first)];
            index += cnt; first += cnt; first <<= 1; code <<= 1;
        }
        return 0;
    }
};

// one entry from where the reader is: its word (from the word before), then its edits to what the rules say, applied
// when ph is wanted (the rules run either way: the edits' contexts are the rules' phonemes)
void entry(Reader& r, bool first, std::string& word, std::vector<std::string>* ph, bool wordOnly = false) {
    const Dict& d = r.d;
    const int pre = first ? 0 : r.sym(d.pre);
    word.resize(size_t(std::min<int>(pre, int(word.size()))));
    int ctx = pre > 0 ? int(std::strchr(LETTERS + 1, word[size_t(pre - 1)]) - LETTERS) : 0;
    for (;;) {
        const int s = r.sym(d.let[size_t(ctx)]);
        if (s == 0) break;
        word += LETTERS[s];
        ctx = s;
    }
    if (wordOnly) return; // (the binary search: the word is enough)
    // the rules' phonemes, as symbols
    std::vector<int> R;
    for (const auto& x : nrlCmu(word)) { const auto it = d.psymIdx.find(x); R.push_back(it == d.psymIdx.end() ? 0 : it->second); }
    if (ph != nullptr) ph->clear();
    const int nP = int(d.nP), CHANGE = 3, ADD = 3 + nP - 1;
    size_t i = 0;
    int prev = 0;
    for (;;) {
        const int at = i < R.size() ? R[i] : 0;
        const int op = r.sym(d.op[size_t(at * 5 + prev)]);
        if (op == 0) { // END: the rest as the rules have it
            if (ph != nullptr) for (; i < R.size(); ++i) ph->push_back(d.psym[size_t(R[i])]);
            break;
        }
        if (op == 1) { if (ph != nullptr && i < R.size()) ph->push_back(d.psym[size_t(R[i])]); ++i; prev = 1; }
        else if (op == 2) { ++i; prev = 2; }
        else if (op < ADD) { if (ph != nullptr) ph->push_back(d.psym[size_t(op - CHANGE + 1)]); ++i; prev = 3; }
        else { if (ph != nullptr) ph->push_back(d.psym[size_t(op - ADD + 1)]); prev = 4; }
    }
}
} // namespace

int cmuEntries() { return int(dict().n); }
size_t cmuBytes() { return sizeof CMUDICT_DATA; }

std::vector<std::vector<std::string>> cmuLookup(const std::string& word) {
    std::vector<std::vector<std::string>> out;
    const Dict& d = dict();
    if (!d.ok || word.empty()) return out;
    // the last block whose first word is before the word (strictly: a word whose pronunciations run across a block's start
    // has its first ones in the block before; the walk goes on into the next. Before 2026-12-06 this was "at or before",
    // and such a word lost its first pronunciations)
    uint32_t lo = 0, hi = d.nBlocks;
    std::string w;
    while (hi - lo > 1) {
        const uint32_t mid = (lo + hi) / 2;
        Reader r { d, d.idx[mid] };
        w.clear();
        entry(r, true, w, nullptr, true);
        if (w < word) lo = mid; else hi = mid;
    }
    // an entry equal to the first word of the next block can begin in this one: walk on into it
    Reader r { d, d.idx[lo] };
    w.clear();
    std::vector<std::string> ph;
    for (uint32_t i = lo * d.block; i < d.n; ++i) {
        entry(r, i % d.block == 0, w, &ph);
        if (w == word) out.push_back(ph);
        else if (w > word) break;
    }
    return out;
}

} // namespace s88
