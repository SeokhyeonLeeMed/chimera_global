/**
 * The language typed words are in, one setting for Speak and Sing. The engine routes words by
 * script and only needs to be told what Latin script is (English or Turkish); Korean, Japanese and
 * Chinese are chosen here for what the script can't say: that Han characters are Japanese kanji
 * (read through src/ui/japanese.ts) and how speech in each language is timed and pitched
 * (src/ui/cjkSpeech.ts).
 */
import { lyricsToSyllables, type Lang, type Syllable } from "../wasm/engine.ts";
import { hasJapanese, toKana } from "./japanese.ts";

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
  if (readingLang(text, lang) === "ja" && hasJapanese(text)) {
    const kana = toKana(text, false);
    return joinMorae(lyricsToSyllables(kana, engineLang(lang)), kana);
  }
  return lyricsToSyllables(text, engineLang(lang));
}

const isN = (t: string) => t === "ん" || t === "ン" || t === "ﾝ";
const isQ = (t: string) => t === "っ" || t === "ッ" || t === "ｯ";
const isI = (t: string) => t === "い" || t === "イ" || t === "ｲ";

/**
 * Japanese sung a syllable to a note: a long vowel, ん and っ join the mora before them (とう,
 * かん, がっ), and so does the い of a long えい, the note gliding into it (せい). The front end
 * gives each mora a note, as Japanese singing counts; here they are joined, and ` - ` between words
 * holds a syllable over more notes, as in any language. A hyphen in a word (おも-う, か-ん) keeps
 * the mora after it a note of its own. `kana` is what the front end read: it says where the hyphens are.
 */
export function joinMorae(syls: Syllable[], kana: string): Syllable[] {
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
    const apart = at > 0 && kana[at - 1] === "-";
    const join = (nucleus?: string) => {
      const j: Syllable = { ...prev, text: prev.text + s.text, wordEnd: s.wordEnd, phraseEnd: prev.phraseEnd || s.phraseEnd };
      if (nucleus) j.nucleus = { ...prev.nucleus, ipa: nucleus };
      out[out.length - 1] = j;
    };
    if (prev && !prev.wordEnd && !(prev.melisma && prev.text === "~") && !apart) {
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
