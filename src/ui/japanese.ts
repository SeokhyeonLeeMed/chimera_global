/**
 * Japanese text → kana for the Japanese front end, which reads kana only. kuromoji (IPADIC) splits
 * the text into words and gives each its reading, so kanji are read as Japanese (not Mandarin), the
 * particles は へ are read wa e, and the phrases (文節) are spaced apart as the front end's words.
 * It is fetched (17 MB) only when Japanese is chosen and the text is Japanese; until it is ready,
 * kana are read as typed and kanji are left out.
 */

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
  for (const t of tokenizer.tokenize(text)) {
    const s = t.surface_form;
    if (!hasJapanese(s)) {
      // spaces, punctuation, Latin words and numbers pass through
      out += s;
      prev = t.pos === "記号" || /^\s+$/.test(s) ? undefined : t;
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
    if (startsPhrase(t, prev) && out && !/\s$/.test(out)) out += " ";
    out += kana;
    prev = t;
  }
  cache.set(key, out);
  return out;
}
