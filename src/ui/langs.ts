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
    const { kana, apart } = ownNotes(toKana(holdMarks(text), false));
    return joinMorae(lyricsToSyllables(kana, engineLang(lang)), kana, apart);
  }
  return lyricsToSyllables(text, engineLang(lang));
}

const NQ = "んっンッﾝｯ";
/** a character of Japanese text: kana, the long marks, kanji */
const JA_CHAR = /[\u3041-\u3096\u30a1-\u30fa\u30fc\u301c\uff5e\uff66-\uff9f\u3400-\u9fff\uf900-\ufaff々]/u;
/** the marks that hold the sound before them onto another note */
const isHold = (t: string) => t === "ー" || t === "ｰ" || t === "〜" || t === "～" || t === "~";

/**
 * Japanese: - or ~ after a sound holds it onto another note, as ー does, written apart or not
 * (とう-きょう, とう - きょう: とう on two notes). Written onto the word, it becomes the front end's
 * 〜, which holds the vowel before it as ー does; after ん or っ it stays, for ownNotes.
 */
function holdMarks(text: string): string {
  let out = "";
  /** whether the last mark written was the one after ん or っ, kept for ownNotes */
  let afterNQ = false;
  for (const c of text) {
    const before = out[out.length - 1];
    if ((c === "-" || c === "~") && before) {
      if (NQ.includes(before)) {
        out += c;
        afterNQ = true;
        continue;
      }
      // a run of marks holds once for each: とう-- (and ん-- holds ん's hum on a third note)
      if (JA_CHAR.test(before) || afterNQ) {
        out += "〜";
        afterNQ = false;
        continue;
      }
    }
    // a vowel after a hold is read as written, not as the held vowel going on (おも-う: も held, then う)
    if ("あいうえおアイウエオ".includes(c) && (before === "〜")) out += "-";
    out += c;
    afterNQ = false;
  }
  return out;
}

/**
 * - right after ん or っ, written onto it or apart (かん-ぱい, かん - , がっ - こう), gives it a note of
 * its own instead of holding the syllable on: the mark is taken out, so the front end reads the word
 * whole (ん before ぱ is [m], っ holds the k after it), and the ん or っ is kept apart (its index in the
 * returned kana). A second mark still holds what is sounding.
 */
function ownNotes(raw: string): { kana: string; apart: Set<number> } {
  const apart = new Set<number>();
  let kana = "";
  for (let i = 0; i < raw.length; i++) {
    kana += raw[i];
    if (!NQ.includes(raw[i])) continue;
    const rest = raw.slice(i + 1);
    const attached = rest.match(/^[-~]/);
    const spaced = rest.match(/^\s+[-~](\s+|$)/);
    if (!attached && !spaced) continue;
    apart.add(kana.length - 1);
    if (attached) {
      i += 1;
      continue;
    }
    // the space after it goes too (the word is read whole), unless another mark follows: it holds on
    const next = rest.slice(spaced![0].length);
    i += /^[-~](\s|$)/.test(next) ? spaced![0].length - spaced![1].length : spaced![0].length;
  }
  return { kana, apart };
}

const isN = (t: string) => t === "ん" || t === "ン" || t === "ﾝ";
const NASAL = new Set(["m", "n", "ŋ", "ɲ", "ɴ"]);
/** a joined ん's nasal on a live key (released when the key is): a tune gives it its share of the note */
const N_CODA = 0.16;

/** A sung syllable that ends in a joined ん (かん): its nasal coda is the ん. */
export const endsInN = (s: Syllable): boolean => !s.melisma && /[んンﾝ]$/.test(s.text) && s.text.length > 1 && s.coda.some((c) => NASAL.has(c.ipa));

/**
 * A joined ん's share of its note in a tune: 40 % of the note (or of the last note of its run, where
 * the coda is sung), 80-300 ms. A fixed length took the whole vowel of a fast note (at 180 bpm the
 * a of かん fell to 50 ms, 22 dB down).
 */
export function fitJoinedN<T extends { beats: number; syl: Syllable }>(notes: T[], bpm: number): T[] {
  return notes.map((n, i) => {
    if (!endsInN(n.syl)) return n;
    let k = i;
    while (notes[k + 1]?.syl.melisma) k++;
    const dur = Math.min(0.3, Math.max(0.08, 0.4 * notes[k].beats * (60 / bpm)));
    return { ...n, syl: { ...n.syl, coda: n.syl.coda.map((c) => (NASAL.has(c.ipa) ? { ...c, dur } : c)) } };
  });
}
const isQ = (t: string) => t === "っ" || t === "ッ" || t === "ｯ";
const isI = (t: string) => t === "い" || t === "イ" || t === "ｲ";

/**
 * Japanese sung a syllable to a note: a long vowel written in kana, ん and っ join the mora before
 * them (とう, かん, がっ), and so does the い of a long えい, the note gliding into it (せい). The
 * front end gives each mora a note, as Japanese singing counts; here they are joined. ー, and - or ~
 * (holdMarks), hold the syllable before them onto another note (ラ ー メン); after ん or っ a mark
 * gives it a note of its own (`apart`, from ownNotes). A joined ん is a nasal long enough to hear
 * (singing.ts gives it its share of the note). `kana` is what the front end read: it says where the
 * hyphens the dictionary put in are (思う おも-う: not long).
 */
export function joinMorae(syls: Syllable[], kana: string, apart = new Set<number>()): Syllable[] {
  const out: Syllable[] = [];
  let pos = 0;
  for (const s of syls) {
    const prev = out[out.length - 1];
    // a held note (ー, -, ~): the vowel of the syllable it holds, now joined
    if (s.melisma && isHold(s.text)) {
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
    if (prev && !prev.wordEnd && !(prev.melisma && isHold(prev.text)) && !own) {
      // a long vowel (and っ's note before a consonant): the vowel before goes on
      if (s.melisma) {
        join();
        continue;
      }
      // ん: the syllable before already closes into its nasal, now long enough to be heard (it was a
      // short closing at the note's very end, the hum's own note gone)
      if (isN(s.text) && prev.coda.length) {
        join();
        const j = out[out.length - 1];
        j.coda = j.coda.map((c) => (NASAL.has(c.ipa) ? { ...c, dur: N_CODA } : c));
        j.nasalLead = 0.4;
        continue;
      }
      // っ before a vowel or at the end: into its catch
      if (isQ(s.text) && s.nucleus.ipa === "ʔ") {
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
