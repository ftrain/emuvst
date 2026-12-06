// The phoneme event stream: what WORDS (the lyric, the dictionary, letter-to-sound, stress, syllables, melisma, the
// NOTES phoneme lane; branch s88-words) hands VOICE (the singing voice; branch s88-sing). Spec section 20.
//
// The unit is a NOTE. Each note the sequencer plays on a singing track gets the phonemes it sings: the onset
// consonants of its syllable, the nucleus (the vowel it holds for the note's length), the coda consonants. WORDS
// decides which phonemes a note sings (syllabification, melisma, a phoneme lane's edits); VOICE decides how they sound
// (durations it is not told, diphthong timing, coarticulation, the tract).
//
// The inventory is ARPAbet (CMUdict's 39 phonemes, stress stripped into PhonemeEvent::stress), plus:
//   DX  a tap (American "butter", the tapped R of church Latin and Italian "maria")
//   RR  a trilled R (Italian "terra" when it is wanted; sung as two or three taps)
//   E   a pure close-mid front vowel (Latin "te", "deo"), no off-glide: ARPAbet's EY glides to IY
//   O   a pure close-mid back vowel (Latin "dona", "nobis"), no off-glide: ARPAbet's OW glides to UW
//   AX  schwa (ARPAbet's reduced AH0; CMUdict writes AH0, WORDS may write either)
//   Q   a glottal stop (a hard vowel onset, "uh-oh")
//   SIL a pause (a rest inside a note's phonemes, a breath)
// Phonemes are named as here (upper case) and numbered by the enum (the numbers are stable: append only).
#pragma once
#include <cstdint>
#include <cstring>

namespace s88 {

enum PhonemeId : uint8_t {
    PH_SIL = 0,
    // vowels (ARPAbet)
    PH_AA, PH_AE, PH_AH, PH_AO, PH_AW, PH_AY, PH_EH, PH_ER, PH_EY, PH_IH, PH_IY, PH_OW, PH_OY, PH_UH, PH_UW,
    // consonants (ARPAbet)
    PH_B, PH_CH, PH_D, PH_DH, PH_F, PH_G, PH_HH, PH_JH, PH_K, PH_L, PH_M, PH_N, PH_NG, PH_P, PH_R, PH_S, PH_SH, PH_T,
    PH_TH, PH_V, PH_W, PH_Y, PH_Z, PH_ZH,
    // the extensions
    PH_DX, PH_RR, PH_E, PH_O, PH_AX, PH_Q,
    PH_COUNT
};

inline const char* phonemeName(int id) {
    static const char* const N[PH_COUNT] = {
        "SIL", "AA", "AE", "AH", "AO", "AW", "AY", "EH", "ER", "EY", "IH", "IY", "OW", "OY", "UH", "UW",
        "B", "CH", "D", "DH", "F", "G", "HH", "JH", "K", "L", "M", "N", "NG", "P", "R", "S", "SH", "T",
        "TH", "V", "W", "Y", "Z", "ZH", "DX", "RR", "E", "O", "AX", "Q",
    };
    return id >= 0 && id < PH_COUNT ? N[id] : "SIL";
}
// by name: ARPAbet with or without CMUdict's stress digit ("AH0" is AX, "AH1" is AH), and the extensions. The old
// spellings the dictionary used (H for HH, J for JH, OH for OW) are read too. -1 if unknown.
inline int phonemeId(const char* name) {
    char b[4] = {};
    int n = 0;
    for (const char* p = name; *p && n < 3; ++p) if (*p >= 'A' && *p <= 'Z') b[n++] = *p; else if (*p < '0' || *p > '9') return -1;
    const char* digit = name;
    while (*digit && !(*digit >= '0' && *digit <= '9')) ++digit;
    if (std::strcmp(b, "AH") == 0 && *digit == '0') return PH_AX;
    if (std::strcmp(b, "H") == 0) return PH_HH;
    if (std::strcmp(b, "J") == 0) return PH_JH;
    if (std::strcmp(b, "OH") == 0) return PH_OW;
    for (int i = 0; i < PH_COUNT; ++i) if (std::strcmp(b, phonemeName(i)) == 0) return i;
    return -1;
}
inline bool phonemeIsVowel(int id) { return (id >= PH_AA && id <= PH_UW) || id == PH_E || id == PH_O || id == PH_AX; }

// flags on an event
enum : uint8_t {
    PE_SYLLABLE = 1,  // the first phoneme of a syllable
    PE_WORD = 2,      // the first phoneme of a word
    PE_WORD_END = 4,  // the last phoneme of a word
    PE_NUCLEUS = 8,   // the sound the note holds (a vowel, or a syllabic L M N R when there is no vowel). One per note.
    PE_MELISMA = 16,  // this note sings no new syllable: it carries the last note's nucleus on, legato, to a new pitch
    PE_PHRASE = 32,   // the first phoneme after a rest or a comma: VOICE may breathe in before it (BREATH SYNC)
};

struct PhonemeEvent {
    uint8_t ph = PH_SIL;   // PhonemeId
    uint8_t stress = 0;    // the syllable's stress, as CMUdict: 0 none, 1 primary, 2 secondary (on every phoneme of it)
    uint8_t flags = 0;     // PE_*
    uint8_t pad = 0;
    // ms from the note's beat. The nucleus starts at 0 (on the beat); onset consonants have negative starts (they
    // anticipate the beat: VOICE starts the note that early); coda consonants come at the note's end and their start
    // is ignored (VOICE puts them before the next note, or the release). NAN or any value: VOICE may move it.
    float start = 0;
    // ms; 0: VOICE's own length for the phoneme at the track's SPEED. The nucleus's is ignored (it lasts the note).
    float dur = 0;
};

// A note's phonemes, in order. A melisma note is one event: the held nucleus's phoneme with PE_MELISMA | PE_NUCLEUS.
constexpr int maxNotePhonemes = 24;
struct NotePhonemes {
    PhonemeEvent ev[maxNotePhonemes];
    uint8_t n = 0;
    char word[24] = {}; // the word (for the screen; a melisma repeats its word)
};

} // namespace s88
