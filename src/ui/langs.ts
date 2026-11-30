/**
 * The language typed words are in, one setting for Speak and Sing. The engine routes words by
 * script and only needs to be told what Latin script is (English or Turkish); Korean, Japanese and
 * Chinese are chosen here for what the script can't say: that Han characters are Japanese kanji
 * (read through src/ui/japanese.ts) and how speech in each language is timed and pitched
 * (src/ui/cjkSpeech.ts).
 */
import { lyricsToSyllables, type Lang, type Syllable } from "../wasm/engine.ts";
import { hasJapanese, toKana } from "./japanese.ts";
import { spellNumbers } from "./numbers.ts";

export type TextLang = "en" | "tr" | "ko" | "ja" | "zh";

export const TEXT_LANGS: { value: TextLang; label: string; name: string }[] = [
  { value: "en", label: "EN", name: "English" },
  { value: "tr", label: "TR", name: "Turkish" },
  { value: "ko", label: "KO", name: "Korean" },
  { value: "ja", label: "JA", name: "Japanese" },
  { value: "zh", label: "ZH", name: "Chinese (Mandarin)" },
];

export const isTextLang = (x: unknown): x is TextLang => TEXT_LANGS.some((l) => l.value === x);

/** What the engine reads Latin script as. */
export const engineLang = (l: TextLang): Lang => (l === "tr" ? "tr" : "en");

const count = (text: string, re: RegExp) => text.match(re)?.length ?? 0;

/**
 * The language the text is read in: the chosen one, unless English or Turkish is chosen and the
 * text is mostly Korean, Japanese or Chinese, which is then read as that (Hangul is Korean; kana
 * make it Japanese, kanji and all; Han characters alone are Chinese).
 */
export function readingLang(text: string, lang: TextLang): TextLang {
  if (lang !== "en" && lang !== "tr") return lang;
  const hangul = count(text, /[ᄀ-ᇿ㄰-㆏가-힯]/gu);
  const kana = count(text, /[ぁ-ゖァ-ヺーｦ-ﾟ]/gu);
  const han = count(text, /[㐀-䶿一-鿿豈-﫿]/gu);
  const latin = count(text, /[A-Za-zÀ-ɏ]/gu);
  if (hangul + kana + han <= latin) return lang;
  return hangul >= kana + han ? "ko" : kana ? "ja" : "zh";
}

/** Lyrics → sung syllables, Japanese kanji read as Japanese when the text is read as Japanese. */
export function readLyrics(text: string, lang: TextLang): Syllable[] {
  // numbers in digits, as words of the language (the front ends read only words)
  text = spellNumbers(text, readingLang(text, lang));
  if (readingLang(text, lang) === "ja" && hasJapanese(text)) {
    const { kana, apart } = ownNotes(toKana(text, false));
    return joinMorae(lyricsToSyllables(kana, engineLang(lang)), kana, apart);
  }
  return lyricsToSyllables(text, engineLang(lang));
}

const NQ = "んっンッﾝｯ";

/**
 * ` - ` right after ん or っ gives it a note of its own (かん - , がっ - こう) instead of holding the
 * syllable on: the mark is taken out, so the front end reads the word whole (ん before ぱ is [m], っ
 * holds the k after it), and the ん or っ is kept apart (its index in the returned kana). A second
 * ` - ` still holds what is sounding.
 */
function ownNotes(raw: string): { kana: string; apart: Set<number> } {
  const apart = new Set<number>();
  let kana = "";
  for (let i = 0; i < raw.length; i++) {
    kana += raw[i];
    if (!NQ.includes(raw[i])) continue;
    const mark = raw.slice(i + 1).match(/^\s+[-~](\s+|$)/);
    if (!mark) continue;
    apart.add(kana.length - 1);
    // the space after it goes too (the word is read whole), unless another mark follows: it holds on
    const next = raw.slice(i + 1 + mark[0].length);
    i += /^[-~](\s|$)/.test(next) ? mark[0].length - mark[1].length : mark[0].length;
  }
  return { kana, apart };
}

const isN = (t: string) => t === "ん" || t === "ン" || t === "ﾝ";
const isQ = (t: string) => t === "っ" || t === "ッ" || t === "ｯ";
const isI = (t: string) => t === "い" || t === "イ" || t === "ｲ";

/**
 * Japanese sung a syllable to a note: a long vowel, ん and っ join the mora before them (とう,
 * かん, がっ), and so does the い of a long えい, the note gliding into it (せい). The front end
 * gives each mora a note, as Japanese singing counts; here they are joined, and ` - ` between words
 * holds a syllable over more notes, as in any language. A hyphen in a word (おも-う, か-ん) keeps
 * the mora after it a note of its own, and so does ` - ` after ん or っ (`apart`, from ownNotes).
 * `kana` is what the front end read: it says where the hyphens are.
 */
export function joinMorae(syls: Syllable[], kana: string, apart = new Set<number>()): Syllable[] {
  const out: Syllable[] = [];
  let pos = 0;
  for (const s of syls) {
    const prev = out[out.length - 1];
    // a held note (` - `): the vowel of the syllable it holds, now joined
    if (s.melisma && s.text === "~") {
      const held = [...out].reverse().find((x) => !x.melisma);
      out.push(held ? { ...s, nucleus: { ...held.nucleus } } : s);
      continue;
    }
    const at = kana.indexOf(s.text, pos);
    if (at >= 0) pos = at + s.text.length;
    const own = (at > 0 && kana[at - 1] === "-") || apart.has(at);
    const join = (nucleus?: string) => {
      const j: Syllable = { ...prev, text: prev.text + s.text, wordEnd: s.wordEnd, phraseEnd: prev.phraseEnd || s.phraseEnd };
      if (nucleus) j.nucleus = { ...prev.nucleus, ipa: nucleus };
      out[out.length - 1] = j;
    };
    if (prev && !prev.wordEnd && !(prev.melisma && prev.text === "~") && !own) {
      // a long vowel (and っ's note before a consonant): the vowel before goes on
      if (s.melisma) {
        join();
        continue;
      }
      // ん: the syllable before already closes into its nasal; っ before a vowel or at the end: into its catch
      if ((isN(s.text) && prev.coda.length) || (isQ(s.text) && s.nucleus.ipa === "ʔ")) {
        join();
        continue;
      }
      // the い of a long えい: one note, gliding from e to i
      if (isI(s.text) && !s.onset.length && s.nucleus.ipa === "i" && prev.nucleus.ipa === "e" && !prev.coda.length) {
        join("eɪ");
        continue;
      }
    }
    out.push(s);
  }
  return out;
}
