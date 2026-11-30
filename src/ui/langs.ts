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
  if (readingLang(text, lang) === "ja" && hasJapanese(text)) text = toKana(text, false);
  return lyricsToSyllables(text, engineLang(lang));
}
