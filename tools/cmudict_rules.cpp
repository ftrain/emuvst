// What the letter-to-sound rules (NRL, with the stress guessed: src/stellate88/Words.cpp) say for every word of the
// CMU dictionary, for tools/make_cmudict.js, which keeps only what the rules get wrong:
//   build/s88cmurules cmudict.dict > rules.txt   (a line a word: the word, a tab, the rules' phonemes as CMUdict
//   spells them)
#include "../src/stellate88/Words.h"
#include <cstdio>
#include <fstream>
#include <set>
#include <string>

int main(int argc, char** argv) {
    if (argc < 2) { std::fprintf(stderr, "usage: s88cmurules cmudict.dict\n"); return 1; }
    std::ifstream in(argv[1]);
    if (!in) { std::fprintf(stderr, "can't read %s\n", argv[1]); return 1; }
    std::set<std::string> seen;
    std::string line;
    while (std::getline(in, line)) {
        const size_t sp = line.find(' ');
        if (sp == std::string::npos) continue;
        std::string w = line.substr(0, sp);
        const size_t par = w.find('(');
        if (par != std::string::npos) w.resize(par);
        if (!seen.insert(w).second) continue;
        std::string s;
        for (const auto& x : s88::nrlCmu(w)) s += (s.empty() ? "" : " ") + x;
        std::printf("%s\t%s\n", w.c_str(), s.c_str());
    }
    return 0;
}
