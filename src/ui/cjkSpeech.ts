/**
 * Speak in Korean, Japanese and Mandarin. The engine's front ends read the text (the same
 * syllables Sing sings: Hangul rules, kana, the Mandarin lexicon with its tones and sandhi); here
 * they are timed as speech and given each language's pitch, which the gestural planner then says.
 *
 * - Korean: syllable-timed. Each word is a Seoul accentual phrase: it starts low, or high after an
 *   aspirated, tense or fricative onset, rises on its second syllable and ends high; the sentence's
 *   last syllable falls (a statement) or rises (a question).
 * - Japanese: mora-timed (a kana, ん, っ and a long vowel's second half are each a mora). Each
 *   phrase (文節) rises after its first mora and stays high, as an unaccented word does (no accent
 *   dictionary: accented words are said this way too). i and u between voiceless consonants are
 *   devoiced, and です/ます lose their u.
 * - Mandarin: the four tones and the neutral tone drawn through each syllable (a half third tone
 *   before another syllable), over a falling line.
 *
 * The planner plans everything but the pitch; its pitch gestures are replaced with these contours.
 *
 * English in the text is read as English: a sentence that is mostly English is planned as English
 * speech (its stress, its timing rules, its intonation), as EN reads it; an English word inside a
 * sentence of the language keeps the sentence's flow but has English sounds, the English duration
 * rules and its stressed syllable raised.
 */
import { lyricsToSyllables, planPhrases, plannedCounts, type BodyMix, type EnglishG2P, type Gesture, type Phrase, type Plan, type Segment, type Syllable } from "../wasm/engine.ts";
import { toKana } from "./japanese.ts";

export type CjkLang = "ko" | "ja" | "zh";
export const isCjk = (l: string | undefined): l is CjkLang => l === "ko" || l === "ja" || l === "zh";

/** A syllable (Korean, Mandarin) or a mora (Japanese) to be said. */
interface Unit {
  segs: Segment[];
  /** index in `segs` of the voiced nucleus; -1 for none (a devoiced mora, a held closure) */
  nucleus: number;
  /** end (exclusive) in `segs` of the voiced stretch: the nucleus and the sonorants after it */
  voicedEnd: number;
  text: string;
  wordEnd: boolean;
  tone?: number;
  /** extra morae its vowel is held for (Japanese long vowels) */
  long: number;
  /** index of its first segment in its phrase (set when the phrase is built) */
  at: number;
  /** an English word's syllable: English sounds and durations, pitch by its stress */
  en?: { stress: number };
}

/** One phrase to say: units drawn with the language's pitch, or (none) English speech as EN says it. */
interface Spoken {
  phrase: Phrase;
  units?: Unit[];
  question: boolean;
}

const VOICELESS = new Set(["p", "t", "k", "s", "ɕ", "ʃ", "h", "ç", "ɸ", "ts", "tɕ", "tʃ", "f", "x", "ʂ", "tʂ", "c", "q"]);
const SONORANT = new Set(["m", "n", "ŋ", "ɲ", "l", "ɾ", "ɻ", "ɹ", "j", "w", "ɥ", "ɰ"]);
const NASALS = new Set(["m", "n", "ŋ", "ɲ", "ɴ"]);
const AFFRICATES = new Set(["ts", "dz", "tɕ", "dʑ", "tʃ", "dʒ", "tʂ", "dʐ"]);
const FRICATIVES = new Set(["s", "z", "ɕ", "ʑ", "ʃ", "ʒ", "f", "v", "θ", "ð", "x", "ɣ", "ç", "ʝ", "ɸ", "β", "ʂ", "ʐ", "χ"]);

/** the bare symbol of a segment (no diacritics), for the tables above */
const bare = (ipa: string) => ipa.normalize("NFD").replace(/[̀-ͯ˭ʰʲ]/g, "");

/** a consonant's spoken length (s, at rate 1), by its manner */
function consonantDur(ipa: string, lang: CjkLang): number {
  const b = bare(ipa);
  if (AFFRICATES.has(b)) return 0.085;
  if (b === "h" || b === "ɦ") return 0.06;
  if (FRICATIVES.has(b)) return 0.085;
  if (NASALS.has(b)) return 0.06;
  if (b === "ɾ") return lang === "ja" ? 0.022 : 0.03;
  if (b === "l" || b === "ɻ" || b === "ɹ" || b === "r") return 0.05;
  if (b === "j" || b === "w" || b === "ɥ" || b === "ɰ") return 0.04;
  if (b === "ʔ") return 0.05;
  return 0.065; // stops
}

const vowelOf = (s: Syllable) => s.nucleus.ipa;
const isNasalNucleus = (s: Syllable) => NASALS.has(bare(s.nucleus.ipa));
const isSokuon = (t: string) => t === "っ" || t === "ッ" || t === "ｯ";
const isHatsuon = (t: string) => t === "ん" || t === "ン" || t === "ﾝ";

/** One phrase's syllables → units: melisma notes fold into the vowel before (a long vowel), っ into the consonant after. */
function toUnits(syls: Syllable[], lang: CjkLang): Unit[] {
  const out: Unit[] = [];
  let geminate = false;
  syls.forEach((s, i) => {
    const prev = out[out.length - 1];
    if (lang === "ja" && isSokuon(s.text)) {
      // っ: the closure after it is held a mora longer; before a vowel or at the end it is a catch
      if (s.nucleus.ipa === "ʔ") {
        const c = prev?.segs[prev.segs.length - 1];
        if (c && c.ipa === "ʔ") c.dur = 0.09;
        else if (prev) prev.segs.push({ ipa: "ʔ", dur: 0.09 });
      } else geminate = true;
      if (s.wordEnd && prev) prev.wordEnd = true;
      if (prev) prev.text += s.text;
      return;
    }
    if (s.melisma) {
      if (prev) {
        prev.long++;
        prev.text += s.text === "~" ? "" : s.text;
        if (s.wordEnd) prev.wordEnd = true;
      }
      return;
    }
    const onset = s.onset.map((x) => ({ ...x }));
    let coda = s.coda.map((x) => ({ ...x }));
    // a closing hum into ん is ん's own mora
    const next = syls[i + 1];
    if (lang === "ja" && next && isHatsuon(next.text) && coda.length && NASALS.has(bare(coda[coda.length - 1].ipa))) coda = coda.slice(0, -1);
    if (geminate && onset.length) {
      (onset[0] as Segment & { geminate?: boolean }).geminate = true;
      geminate = false;
    }
    const segs = [...onset, { ...s.nucleus }, ...coda];
    const nucleus = onset.length;
    let voicedEnd = nucleus + 1;
    while (voicedEnd < segs.length && SONORANT.has(bare(segs[voicedEnd].ipa))) voicedEnd++;
    out.push({ segs, nucleus: s.nucleus.ipa === "ʔ" ? -1 : nucleus, voicedEnd, text: s.text, wordEnd: s.wordEnd, tone: s.tone, long: 0, at: 0 });
  });
  return out;
}

/** Durations, in place: each language's timing, with the phrase's last syllable drawn out. */
function time(units: Unit[], lang: CjkLang): void {
  const MORA = 0.13;
  units.forEach((u, k) => {
    // English keeps the English duration rules (the planner's, for segments given no length)
    if (u.en) return;
    const last = k === units.length - 1 || units.slice(k + 1).every((x) => x.nucleus < 0);
    let onsetSum = 0;
    for (let i = 0; i < Math.max(0, u.nucleus); i++) {
      const s = u.segs[i] as Segment & { geminate?: boolean };
      // after っ the closure is held a mora longer, out of the mora before (not this one)
      s.dur = consonantDur(s.ipa, lang) + (s.geminate ? 0.11 : 0);
      delete s.geminate;
      onsetSum += consonantDur(s.ipa, lang);
    }
    if (u.nucleus < 0) {
      for (const s of u.segs) s.dur ??= consonantDur(s.ipa, lang);
      return;
    }
    const v = u.segs[u.nucleus];
    const onset0 = u.segs[0];
    // aspiration eats into the vowel: give it back
    const aspiration = u.nucleus > 0 && onset0.aspirated ? (onset0.vot ?? 0.05) * 0.6 : 0;
    let dur: number;
    if (lang === "ja") {
      if (NASALS.has(bare(v.ipa))) dur = 0.1;
      else dur = u.nucleus > 0 ? Math.max(0.06, MORA - onsetSum) : 0.115;
      dur += u.long * 0.12 + aspiration * 0.5;
      if (last) dur *= 1.35;
    } else if (lang === "ko") {
      dur = 0.105 + (u.segs.length === u.nucleus + 1 ? 0.025 : 0) + aspiration + u.long * 0.12;
      if (last) dur *= 1.6;
    } else {
      const parts = v.ipa.normalize("NFD").replace(/[̀-ͯ]/g, "").length;
      dur = u.tone === 5 ? 0.085 : parts >= 3 ? 0.19 : parts === 2 ? 0.17 : 0.15;
      dur += aspiration + u.long * 0.12;
      if (last) dur *= u.tone === 3 ? 1.55 : 1.4;
    }
    v.dur = dur;
    for (let i = u.nucleus + 1; i < u.segs.length; i++) {
      const c = u.segs[i];
      if (c.dur !== undefined && c.ipa === "ʔ") continue;
      c.dur = (NASALS.has(bare(c.ipa)) ? 0.075 : consonantDur(c.ipa, lang)) * (last ? 1.3 : 1);
    }
  });
  if (lang === "ja") devoice(units);
}

/** Japanese: a high vowel between voiceless consonants is devoiced; です/ます end on the s. */
function devoice(units: Unit[]): void {
  units.forEach((u, k) => {
    if (u.nucleus <= 0 || u.long || u.en) return;
    const v = bare(u.segs[u.nucleus].ipa);
    if (v !== "i" && v !== "ɯ" && v !== "u") return;
    if (!u.segs.slice(0, u.nucleus).every((s) => VOICELESS.has(bare(s.ipa)) || bare(s.ipa) === "j")) return;
    if (u.segs.length > u.nucleus + 1) return;
    const next = units[k + 1];
    const finalSu = !next && v === "ɯ" && bare(u.segs[0].ipa) === "s" && k > 0;
    if (finalSu) {
      u.segs = u.segs.slice(0, u.nucleus);
      u.segs[u.segs.length - 1].dur = 0.11;
      u.nucleus = -1;
      u.voicedEnd = 0;
      return;
    }
    const after = next?.segs[0];
    if (next && next.nucleus > 0 && after && VOICELESS.has(bare(after.ipa))) {
      const s = u.segs[u.nucleus];
      s.dur = 0.035;
      s.breathy = true;
    }
  });
}

const PUNCT = /([.!?。！？…\n]+|[,，、;；:：]+)/;

/** the first letter of a vowel's IPA (English G2P marks every segment's stress, so that can't say) */
const VOWEL_START = /^[aeiouyæɑɒɔəɛɜɝɚɪʊʌɤɯøœɐɨʉɘɵɞʏɶɿʅ]/u;
const LATIN = /[A-Za-zÀ-ɏ]/gu;
const CJK = /[ᄀ-ᇿ㄰-㆏가-힯ぁ-ゖァ-ヺーｦ-ﾟ㐀-䶿一-鿿豈-﫿]/gu;
/** a Latin-script word: English, or pinyin (ni3, nǐhǎo) */
const LATIN_WORD = /[A-Za-zÀ-ɏ'][A-Za-zÀ-ɏ'0-9]*/gu;

/** toned pinyin (nǐhǎo, ni3): Mandarin's, which the router claims before English */
const isPinyin = (word: string) => lyricsToSyllables(word, "en").some((x) => x.tone);

/** An English word → a unit per vowel, its consonants going to the vowel after them (the last keeps the word's end). */
function englishUnits(word: string, g2p: EnglishG2P): Unit[] {
  const segs = g2p.word(word.toLowerCase(), true).map((x) => ({ ...x }));
  const out: Unit[] = [];
  let pending: Segment[] = [];
  for (const x of segs) {
    if (!VOWEL_START.test(x.ipa)) {
      pending.push(x);
      continue;
    }
    out.push({ segs: [...pending, x], nucleus: pending.length, voicedEnd: pending.length + 1, text: "", wordEnd: false, long: 0, at: 0, en: { stress: x.stress ?? 0 } });
    pending = [];
  }
  if (!out.length) {
    if (!pending.length) return [];
    return [{ segs: pending, nucleus: -1, voicedEnd: 0, text: word, wordEnd: true, long: 0, at: 0, en: { stress: 0 } }];
  }
  const last = out[out.length - 1];
  last.segs.push(...pending);
  while (last.voicedEnd < last.segs.length && SONORANT.has(bare(last.segs[last.voicedEnd].ipa))) last.voicedEnd++;
  out[0].text = word;
  last.wordEnd = true;
  return out;
}

/** A phrase of the language, English words inside it read as English (pinyin stays Mandarin). */
function phraseUnits(piece: string, lang: CjkLang, g2p: EnglishG2P): Unit[] {
  const units: Unit[] = [];
  let other = "";
  const flush = () => {
    if (other.trim()) units.push(...toUnits(lyricsToSyllables(other, "en"), lang));
    other = "";
  };
  let i = 0;
  for (const m of piece.matchAll(LATIN_WORD)) {
    other += piece.slice(i, m.index);
    i = m.index! + m[0].length;
    if (isPinyin(m[0])) {
      other += m[0];
      continue;
    }
    flush();
    units.push(...englishUnits(m[0], g2p));
  }
  other += piece.slice(i);
  flush();
  return units;
}

/** Text → the phrases to say (punctuation ends a phrase; ? makes it a question). */
function readPhrases(text: string, lang: CjkLang, g2p: EnglishG2P): Spoken[] {
  const t = lang === "ja" ? toKana(text, true) : text;
  const parts = t.split(PUNCT);
  const out: Spoken[] = [];
  for (let i = 0; i < parts.length; i += 2) {
    const piece = parts[i];
    const mark = parts[i + 1] ?? "";
    if (!piece.trim()) continue;
    const question = /[?？]/.test(mark);
    // mostly English: English speech, as EN says it (pinyin is not English)
    const english = [...piece.matchAll(LATIN_WORD)].filter((m) => !isPinyin(m[0])).reduce((n, m) => n + (m[0].match(LATIN)?.length ?? 0), 0);
    if (english > (piece.match(CJK)?.length ?? 0)) {
      for (const p of g2p.toPhrases(piece + (question ? "?" : "."))) out.push({ phrase: p, question: p.intonation === "question" });
      continue;
    }
    const units = phraseUnits(piece, lang, g2p);
    if (!units.length) continue;
    units[units.length - 1].wordEnd = true;
    time(units, lang);
    if (!units.some((u) => u.nucleus >= 0)) continue;
    const segments: Segment[] = [];
    const words: string[] = [];
    let word = "";
    for (const u of units) {
      u.at = segments.length;
      u.segs.forEach((x, j) => segments.push(j === u.segs.length - 1 && u.wordEnd ? { ...x, wordEnd: true } : x));
      word += u.text;
      if (u.wordEnd) {
        words.push(word);
        word = "";
      }
    }
    out.push({ phrase: { segments, intonation: question ? "question" : "statement", pause: 0.32, words }, units, question });
  }
  if (out.length) out[out.length - 1].phrase.pause = 0.3;
  return out;
}

// ---- pitch

/** A pitch point inside a unit's voiced stretch: `f` 0..1 along it, `st` semitones from the base. */
type Pt = [f: number, st: number];

/** Mandarin: Chao's five levels as semitones from the base pitch */
const chao = (l: number) => (l - 2.6) * 2.3;

function mandarinPitch(units: Unit[], question: boolean): Pt[][] {
  const voiced = units.map((u) => u.nucleus >= 0);
  let prevTone = 0;
  return units.map((u, k) => {
    if (!voiced[k]) return [];
    const last = !voiced.slice(k + 1).some(Boolean);
    let pts: [number, number][];
    switch (u.tone) {
      case 1:
        pts = [[0, 5], [1, 4.8]];
        break;
      case 2:
        pts = [[0, 3], [0.3, 2.8], [1, 5]];
        break;
      case 3:
        pts = last ? [[0, 2], [0.45, 1], [1, 3.6]] : [[0, 2.2], [0.55, 1], [1, 1]];
        break;
      case 4:
        pts = [[0, 5], [0.15, 5], [1, last ? 1 : 1.6]];
        break;
      default: {
        // the neutral tone sits where the tone before leaves it
        const l = prevTone === 1 ? 2.2 : prevTone === 2 ? 3 : prevTone === 3 ? 4 : prevTone === 4 ? 1.6 : 2.6;
        pts = [[0, l], [1, l - 0.3]];
      }
    }
    if (u.tone) prevTone = u.tone === 5 ? prevTone : u.tone;
    let out: Pt[] = pts.map(([f, l]) => [f, chao(l)]);
    if (last && question) out = out.map(([f, st]) => [f, st + 2 + 2 * f]);
    return out;
  });
}

/** Korean: each word an accentual phrase (T H … L H), the sentence ending in L% or H%. */
function koreanPitch(units: Unit[], question: boolean): Pt[][] {
  const LO = -1.5, HI = 2.5;
  const out: Pt[][] = units.map(() => []);
  const lastVoiced = units.map((u) => u.nucleus >= 0).lastIndexOf(true);
  let start = 0;
  for (let k = 0; k < units.length; k++) {
    if (!units[k].wordEnd && k < units.length - 1) continue;
    const ap = units.slice(start, k + 1).map((u, i) => ({ u, i: start + i })).filter((x) => x.u.nucleus >= 0);
    start = k + 1;
    if (!ap.length) continue;
    const first = ap[0].u.segs[0];
    const b = bare(first.ipa);
    const high = ap[0].u.nucleus > 0 && (first.aspirated === false || (first.vot ?? 0) >= 0.07 || b === "s" || b === "h" || b === "ɕ");
    const T = high ? 2 : -1;
    const n = ap.length;
    ap.forEach(({ i }, j) => {
      let pts: Pt[];
      if (n === 1) pts = [[0, T], [1, HI]];
      else if (j === 0) pts = [[0.3, T]];
      else if (j === 1 && n >= 3) pts = [[0.5, HI]];
      else if (j < n - 1) pts = [[0.5, HI + ((LO - HI) * (j - 1)) / Math.max(1, n - 3)]];
      else pts = [[0.15, n >= 4 ? LO : n === 2 ? (T + HI) / 2 - 0.5 : HI - 0.5], [1, HI + 0.5]];
      if (i === lastVoiced) {
        const from = pts[0][1];
        pts = question ? [[0.1, Math.min(from, LO + 0.5)], [1, 7]] : [[0.1, from], [1, -3.5]];
      }
      out[i] = pts;
    });
  }
  return out;
}

/** Japanese: each phrase rises after its first mora and stays high (unaccented), the end falling or rising. */
function japanesePitch(units: Unit[], question: boolean): Pt[][] {
  const out: Pt[][] = units.map(() => []);
  const lastVoiced = units.map((u) => u.nucleus >= 0).lastIndexOf(true);
  let start = 0;
  for (let k = 0; k < units.length; k++) {
    if (!units[k].wordEnd && k < units.length - 1) continue;
    const ap = units.slice(start, k + 1).map((u, i) => ({ u, i: start + i })).filter((x) => x.u.nucleus >= 0);
    start = k + 1;
    ap.forEach(({ u, i }, j) => {
      // a heavy first syllable (its vowel long, or ん after it) starts higher
      const heavy = u.long > 0 || (ap[1] && NASALS.has(bare(ap[1].u.segs[ap[1].u.nucleus].ipa)));
      let level: number;
      if (ap.length === 1) level = 0;
      else if (j === 0) level = heavy ? 0.5 : -1.5;
      else level = Math.max(0.5, 2.5 - 0.25 * (j - 1));
      let pts: Pt[] = j === 0 && u.long > 0 ? [[0.2, level], [1, level + 1.5]] : [[0.4, level]];
      if (i === lastVoiced) pts = question ? [[0.3, level], [1, level + 5]] : [[0.2, level], [1, level - 3.5]];
      out[i] = pts;
    });
  }
  return out;
}

/** English syllables inside the phrase: the stressed one raised, the phrase's end as the language ends it. */
function englishPitch(units: Unit[], pitch: Pt[][], question: boolean): Pt[][] {
  const lastVoiced = units.map((u) => u.nucleus >= 0).lastIndexOf(true);
  return pitch.map((pts, k) => {
    const u = units[k];
    if (!u.en || u.nucleus < 0) return pts;
    const level = u.en.stress === 1 ? 3 : u.en.stress === 2 ? 1.5 : 0;
    if (k === lastVoiced) return question ? [[0.1, Math.min(level, 0)], [1, 6]] : [[0.1, level], [1, -3.5]];
    return u.en.stress === 1 ? [[0.15, level], [0.8, level - 0.5]] : [[0.4, level]];
  });
}

/** Hat-shaped pitch gestures through the points: the blend of neighbours is a cosine glide from one to the next. */
function pitchGestures(points: { t: number; hz: number }[]): Gesture[] {
  const p = points.filter((x, i, a) => i === a.length - 1 || a[i + 1].t - x.t > 0.012);
  return p.map((x, i) => ({
    t0: x.t,
    t1: x.t,
    rampIn: i > 0 ? x.t - p[i - 1].t : 0.04,
    rampOut: i < p.length - 1 ? p[i + 1].t - x.t : 0.1,
    strength: 6,
    targets: { f0: x.hz },
    label: "pitch",
  }));
}

export interface CjkSpeech {
  phrases: Phrase[];
  /** plan the phrases from time 0: the language's with its own pitch, English ones as English speech */
  plan: (o: { body: BodyMix; rate: number; f0: number }) => Plan;
}

/** This block of phrases' plan with the language's pitch in place of the planner's. */
function drawPitch(plan: Plan, block: Spoken[], lang: CjkLang, f0: number): Plan {
  const counts = plannedCounts(block.flatMap((p) => p.phrase.segments.map((x) => x.ipa)));
  const first: number[] = [];
  let j = 0;
  for (const c of counts) {
    first.push(j);
    j += c;
  }
  const t0 = (i: number) => plan.segments[first[i]]?.t0;
  const t1 = (i: number) => plan.segments[first[i] + counts[i] - 1]?.t1;
  const gestures = plan.gestures.filter((g) => !("f0" in g.targets));
  let off = 0;
  for (const p of block) {
    const units = p.units!;
    const base = off;
    off += p.phrase.segments.length;
    const own = lang === "zh" ? mandarinPitch(units, p.question) : lang === "ko" ? koreanPitch(units, p.question) : japanesePitch(units, p.question);
    const pitch = englishPitch(units, own, p.question);
    const begin = t0(base);
    const end = t1(base + p.phrase.segments.length - 1);
    if (begin === undefined || end === undefined) continue;
    const span = Math.max(0.2, end - begin);
    const points: { t: number; hz: number }[] = [];
    units.forEach((u, k) => {
      if (u.nucleus < 0 || !pitch[k].length) return;
      const a = t0(base + u.at + u.nucleus);
      const b = t1(base + u.at + u.voicedEnd - 1);
      if (a === undefined || b === undefined) return;
      for (const [f, st] of pitch[k]) {
        const t = a + f * (b - a);
        // a falling line through the phrase
        const decl = -2 * ((t - begin) / span);
        points.push({ t, hz: f0 * 2 ** ((st + decl) / 12) });
      }
    });
    if (!points.length) continue;
    points.sort((x, y) => x.t - y.t);
    // the onset before the first vowel and the tail after the last one keep their ends' pitch
    points.unshift({ t: begin - 0.03, hz: points[0].hz });
    points.push({ t: Math.max(end, points[points.length - 1].t) + 0.08, hz: points[points.length - 1].hz });
    gestures.push(...pitchGestures(points));
  }
  return { ...plan, gestures };
}

/** Korean, Japanese or Mandarin text (English in it read as English) → phrases, and how to plan them. */
export function cjkSpeech(text: string, lang: CjkLang, g2p: EnglishG2P): CjkSpeech {
  const read = readPhrases(text, lang, g2p);
  // runs of phrases planned alike: the language's, or English speech
  const blocks: Spoken[][] = [];
  for (const p of read) {
    const last = blocks[blocks.length - 1];
    if (last && !!last[0].units === !!p.units) last.push(p);
    else blocks.push([p]);
  }
  const plan = (o: { body: BodyMix; rate: number; f0: number }): Plan => {
    const all: Plan = { gestures: [], segments: [], end: 0 };
    let t = 0;
    for (const b of blocks) {
      const english = !b[0].units;
      let p = planPhrases(b.map((x) => x.phrase), { body: o.body, rate: o.rate, f0: o.f0, t0: t, englishSpeech: english });
      if (!english) p = drawPitch(p, b, lang, o.f0);
      all.gestures.push(...p.gestures);
      all.segments.push(...p.segments);
      all.end = p.end;
      t = p.end + b[b.length - 1].phrase.pause;
    }
    return all;
  };
  return { phrases: read.map((p) => p.phrase), plan };
}
