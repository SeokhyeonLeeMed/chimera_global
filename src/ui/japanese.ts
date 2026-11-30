/**
 * Japanese text → kana for the Japanese front end, which reads kana only. kuromoji (IPADIC) splits
 * the text into words and gives each its reading, so kanji are read as Japanese (not Mandarin), the
 * particles は へ are read wa e, and the phrases (文節) are spaced apart as the front end's words.
 * It is fetched (17 MB) only when Japanese is chosen and the text is Japanese; until it is ready,
 * kana are read as typed and kanji are left out.
 */

import { EI_KANJI } from "./eiKanji.generated.ts";
import { JA_COUNTER_NAMES, KANJI_NUMERAL, jaCounted, jaInt, kanjiNumber } from "./numbers.ts";

interface Token {
  surface_form: string;
  /** part of speech: 名詞 動詞 助詞 助動詞 記号 … */
  pos: string;
  pos_detail_1: string;
  /** katakana, as written (学校 ガッコウ) */
  reading?: string;
  /** katakana, as said (学校 ガッコー, は ワ) */
  pronunciation?: string;
}
interface Tokenizer {
  tokenize(text: string): Token[];
}
interface Kuromoji {
  builder(o: { dicPath: string }): { build(cb: (err: unknown, t: Tokenizer) => void): void };
}

let tokenizer: Tokenizer | null = null;
let loading: Promise<void> | null = null;

const KANJI = /[㐀-䶿一-鿿豈-﫿々〆ヶ]/u;
const KANA = /[ぁ-ゖァ-ヺーｦ-ﾟ]/u;

export const hasKanji = (text: string): boolean => KANJI.test(text);
/** Text the Japanese reader has something to do with: kana or kanji. */
export const hasJapanese = (text: string): boolean => KANJI.test(text) || KANA.test(text);
export const kanjiReady = (): boolean => tokenizer !== null;

/** Use this tokenizer (kuromoji's, built elsewhere: the tests build it from node_modules). */
export function setJapaneseTokenizer(t: Tokenizer): void {
  tokenizer = t;
  cache.clear();
}

/** Fetch kuromoji and its dictionary (once; a failure may be retried). */
export function loadJapanese(): Promise<void> {
  if (tokenizer) return Promise.resolve();
  if (loading) return loading;
  const base = `${import.meta.env.BASE_URL}kuromoji/`;
  loading = new Promise<void>((resolve, reject) => {
    const build = () => {
      const k = (window as unknown as { kuromoji?: Kuromoji }).kuromoji;
      if (!k) return reject(new Error("kuromoji did not load"));
      k.builder({ dicPath: `${base}dict/` }).build((err, t) => {
        if (err) return reject(err instanceof Error ? err : new Error(String(err)));
        tokenizer = t;
        cache.clear();
        resolve();
      });
    };
    if ((window as unknown as { kuromoji?: Kuromoji }).kuromoji) return build();
    const s = document.createElement("script");
    s.src = `${base}kuromoji.js`;
    s.onload = build;
    s.onerror = () => reject(new Error(`${base}kuromoji.js`));
    document.head.append(s);
  });
  loading.catch(() => (loading = null));
  return loading;
}

/** katakana → hiragana (ー and anything else stay) */
function hiragana(s: string): string {
  return s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

/** a word that starts a new phrase (文節): a content word not attached to the one before */
function startsPhrase(t: Token, prev: Token | undefined): boolean {
  if (!prev || prev.pos === "記号" || prev.pos === "接頭詞") return false;
  if (["助詞", "助動詞", "記号"].includes(t.pos)) return false;
  if (t.pos_detail_1 === "接尾" || t.pos_detail_1 === "非自立") return false;
  // a compound noun (東京 大学) is one phrase
  if (t.pos === "名詞" && prev.pos === "名詞") return false;
  return true;
}

const cache = new Map<string, string>();

/** the e-row kana an えい's kanji may be read with: its own, and its voiced or plain twin (rendaku) */
const E_TWINS: Record<string, string> = { け: "けげ", げ: "けげ", せ: "せぜ", ぜ: "せぜ", て: "てで", で: "てで", へ: "へべぺ", べ: "へべぺ", ぺ: "へべぺ" };
/** Whether one of these kanji is read as this e-row kana + い (先生: 生 せい; 毛糸: neither 毛 nor 糸 けい). */
const readsEi = (kanji: string, mora: string) => [...(E_TWINS[mora] ?? mora)].some((m) => [...kanji].some((k) => EI_KANJI[m]?.includes(k)));

/** each kana's vowel (hiragana; small kana too: きょ ends in o) */
const VOWEL_OF: Record<string, string> = {};
for (const [v, row] of [
  ["a", "あかさたなはまやらわがざだばぱぁゃゎ"],
  ["i", "いきしちにひみりぎじぢびぴぃゐ"],
  ["u", "うくすつぬふむゆるぐずづぶぷぅゅゔ"],
  ["e", "えけせてねへめれげぜでべぺぇゑ"],
  ["o", "おこそとのほもよろをごぞどぼぽぉょ"],
] as const)
  for (const k of row) VOWEL_OF[k] = v;
const PLAIN_VOWEL = "あいうえお";
/** one katakana → hiragana */
const hira1 = (c: string) => (c >= "ァ" && c <= "ヶ" ? String.fromCharCode(c.charCodeAt(0) - 0x60) : c);

/**
 * Whether each vowel after a mora is a long vowel, as the dictionary says it (学校 ガッコー: long;
 * 思う オモウ, いい イイ, 子牛 コ+ウシ: not), written so the Japanese front end reads it so. The front
 * end can't tell from the spelling alone: it reads a vowel kana that repeats the vowel before it, or
 * う after an o, as long. Where that is wrong a hyphen gives the kana its own mora (おも-う). えい
 * in a Sino-Japanese word is long too (先生 センセー, 綺麗, 映画), as most speakers say it, though the
 * dictionary writes イ: said (Speak) as a long e; sung, the い stays written and the note glides
 * into it (src/ui/langs.ts joins it). It is long only inside one kanji's reading: a kanji of the
 * word is read as that えい (生 せい, 計 けい, 礼 れい; the Unihan table in eiKanji.generated.ts),
 * so not 毛糸 (け + いと), 手入れ (て + いれ) or 目医者 (め + いしゃ), nor across two words: a hyphen
 * keeps those apart. A noun in kana has no kanji to ask, and is taken as Sino-Japanese (せんせい).
 * In kana-only text the dictionary's split is a guess (とうきょう came out 副詞 とう + 今日, ゆうき as
 * 結う + き), so its "not long" is believed only for an adjective (いい, かわいい) or a verb or noun of
 * three morae or more (おもう); between two kana pieces the spelling rules decide, and next to
 * kanji the split is a word's edge (子 + 牛). The volitional う and よう (行こう, しましょう) are long.
 * `said`: the token's pronunciation, mora for mora with `kana` (else the spelling rules decide).
 * `t`: what the token says of itself: `ei(mora)` whether mora + い inside it is long, `short` its
 * "not long" is to be believed, `edge` its start is a word's edge, `kanji` it has kanji. `state`: the
 * vowel and kana of the mora before and whether the token before had kanji, inside one word of the
 * front end's (v null: none).
 */
function markLong(kana: string, said: string | undefined, spoken: boolean, t: { ei: (mora: string) => boolean; short: boolean; edge: boolean; kanji: boolean }, state: { v: string | null; mora: string; kanji: boolean }): string {
  const ref = said && said.length === kana.length && t.short ? said : undefined;
  let out = "";
  for (let j = 0; j < kana.length; j++) {
    const c = kana[j];
    const h = hira1(c);
    const v = VOWEL_OF[h];
    if (PLAIN_VOWEL.includes(h) && state.v) {
      // at a token's first kana: a word's edge only next to kanji
      const edge = j === 0 && t.edge && (t.kanji || state.kanji);
      const long = !edge && (j > 0 && ref ? ref[j] === "ー" : true);
      const merges = state.v === v || (v === "u" && state.v === "o");
      if (merges && !long) out += "-";
      else if (v === "i" && state.v === "e") {
        if (j === 0 || !t.ei(state.mora)) out += "-";
        else if (spoken) {
          out += "ー";
          continue;
        }
      }
    }
    out += c;
    if (h === "ー") continue;
    state.v = h === "ん" || h === "っ" ? null : (v ?? null);
    state.mora = h;
  }
  state.kanji = t.kanji;
  return out;
}

/**
 * Japanese text as kana the front end reads. `spoken`: as said (long vowels as ー, せんせい as
 * せんせー: Speak); otherwise as written, kanji by their reading (Sing, whose singers sing the い).
 * Before kuromoji is ready: kana as typed, kanji left out.
 */
export function toKana(text: string, spoken: boolean): string {
  if (!tokenizer) return text.replace(new RegExp(KANJI.source, "gu"), " ");
  const key = `${spoken ? 1 : 0}${text}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let out = "";
  let prev: Token | undefined;
  /** the vowel of the mora before, inside one word of the front end's */
  const state: { v: string | null; mora: string; kanji: boolean } = { v: null, mora: "", kanji: false };
  const toks = tokenizer.tokenize(text);
  for (let ti = 0; ti < toks.length; ti++) {
    const t = toks[ti];
    const s = t.surface_form;
    // a kanji numeral the dictionary split from its counter (一 + 人, 九 + 時, 三 + 百 + 本): read with
    // the counter's sound changes (ひとり, くじ, さんびゃっぽん). A word it knows whole keeps its reading
    // (一人暮らし, 三日月, 一つ); 十分 alone is じゅうぶん, enough.
    if (KANJI_NUMERAL.test(s)) {
      let run = s;
      while (ti + 1 < toks.length && KANJI_NUMERAL.test(toks[ti + 1].surface_form)) run += toks[++ti].surface_form;
      const n = kanjiNumber(run);
      if (n !== null) {
        let rest = "";
        for (let k = ti + 1; k < Math.min(toks.length, ti + 4); k++) rest += toks[k].surface_form;
        let counter = JA_COUNTER_NAMES.find((c) => rest.startsWith(c)) ?? null;
        // the counter must end where a token does
        let take = 0;
        if (counter) {
          let len = 0;
          while (len < counter.length && ti + 1 + take < toks.length) len += toks[ti + 1 + take++].surface_form.length;
          if (len !== counter.length) counter = null;
        }
        const date = !!prev && /月$/.test(prev.surface_form);
        const kana = run === "十" && counter === "分" ? "じゅうぶん" : counter ? jaCounted(n, counter, date) : jaInt(n);
        if (counter) ti += take;
        if (startsPhrase(t, prev) && out && !/\s$/.test(out)) {
          out += " ";
          state.v = null;
        }
        out += markLong(kana, undefined, spoken, { ei: () => false, short: false, edge: true, kanji: true }, state);
        prev = t;
        continue;
      }
    }
    if (!hasJapanese(s)) {
      // spaces, punctuation, Latin words and numbers pass through
      out += s;
      prev = t.pos === "記号" || /^\s+$/.test(s) ? undefined : t;
      state.v = null;
      continue;
    }
    const said = t.pronunciation && t.pronunciation !== "*" ? t.pronunciation : undefined;
    const written = t.reading && t.reading !== "*" ? t.reading : undefined;
    let kana: string;
    if (spoken) kana = said ?? written ?? s;
    else if (hasKanji(s)) kana = written ?? said ?? s;
    else if (t.pos === "助詞" && (s === "は" || s === "へ") && said) kana = said; // wa, e
    else kana = s;
    if (t.pos !== "記号" && !/[ァ-ヺ]/.test(s)) kana = hiragana(kana);
    // whatever is still kanji (no reading) is left out, not read as Mandarin
    kana = kana.replace(new RegExp(KANJI.source, "gu"), "");
    if (startsPhrase(t, prev) && out && !/\s$/.test(out)) {
      out += " ";
      state.v = null;
    }
    const kanji = hasKanji(s);
    const morae = s.replace(/[ゃゅょぁぃぅぇぉャュョァィゥェォ]/gu, "").length;
    out += markLong(kana, said, spoken, {
      // えい is long inside one kanji's reading (先生 綺麗 お礼, not 毛糸 手入れ); a noun in kana is taken as Sino-Japanese
      ei: (mora) => (kanji ? t.pos !== "動詞" && t.pos !== "助動詞" && readsEi(s, mora) : t.pos === "名詞"),
      short: t.pos !== "助動詞" && (kanji || t.pos === "形容詞" || ((t.pos === "動詞" || t.pos === "名詞") && morae >= 3)),
      edge: t.pos !== "助動詞",
      kanji,
    }, state);
    prev = t;
  }
  cache.set(key, out);
  return out;
}
