/**
 * Numbers written in digits, spelled out as the language says them, so the voice reads them (the
 * front ends read words: Sing dropped every digit, and Speak in Korean, Japanese and Chinese too).
 *
 * - English: cardinals, years (1999 nineteen ninety-nine), ordinals (21st), decimals, %, $, 5:30.
 * - Turkish: cardinals (bin, not bir bin), the decimal comma (3,5 üç virgül beş), %50 yüzde elli.
 * - Korean: Sino-Korean (2026 이천이십육, 만 not 일만), native numbers before the counters that take
 *   them (3개 세 개, 20살 스무 살, 3시 세 시, 1번째 첫 번째), 6월 유월 and 10월 시월.
 * - Japanese: with the counter's sound changes (1本 いっぽん, 3本 さんぼん, 6分 ろっぷん, 1人 ひとり, 4時
 *   よじ, 20歳 はたち, 3日 みっか, 1つ ひとつ); also for kanji numerals (src/ui/japanese.ts: 一人 ひとり).
 * - Chinese: characters the Mandarin front end reads (2026 二千零二十六 → 两千零二十六, 2个 两个,
 *   2026年 二零二六年, 50% 百分之五十).
 * In Korean, Japanese or Chinese text a number among English words is read as English.
 */
import type { TextLang } from "./langs.ts";

const CJK = /[ᄀ-ᇿ㄰-㆏가-힯ぁ-ゖァ-ヺー㐀-䶿一-鿿豈-﫿]/u;
const LATIN = /[A-Za-zÀ-ɏ]/u;

// ---------------------------------------------------------------- English
const EN_ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

export function enInt(n: number): string {
  if (n < 20) return EN_ONES[n];
  if (n < 100) return EN_TENS[Math.floor(n / 10)] + (n % 10 ? " " + EN_ONES[n % 10] : "");
  if (n < 1000) return EN_ONES[Math.floor(n / 100)] + " hundred" + (n % 100 ? " " + enInt(n % 100) : "");
  for (const [v, w] of [[1e12, "trillion"], [1e9, "billion"], [1e6, "million"], [1e3, "thousand"]] as const)
    if (n >= v) return enInt(Math.floor(n / v)) + " " + w + (n % v ? " " + enInt(n % v) : "");
  return String(n);
}

/** 1999 nineteen ninety-nine, 1900 nineteen hundred, 2005 two thousand five, 2026 twenty twenty-six */
function enYear(n: number): string {
  if (n >= 2000 && n < 2010) return enInt(n);
  const hi = Math.floor(n / 100), lo = n % 100;
  return enInt(hi) + (lo === 0 ? " hundred" : lo < 10 ? " oh " + EN_ONES[lo] : " " + enInt(lo));
}

function enOrdinal(words: string): string {
  const w = words.split(" ");
  const last = w.pop()!;
  const IRREGULAR: Record<string, string> = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };
  const o = IRREGULAR[last] ?? (last.endsWith("y") ? last.slice(0, -1) + "ieth" : last + "th");
  return [...w, o].join(" ");
}

// ---------------------------------------------------------------- Turkish
const TR_ONES = ["sıfır", "bir", "iki", "üç", "dört", "beş", "altı", "yedi", "sekiz", "dokuz"];
const TR_TENS = ["", "on", "yirmi", "otuz", "kırk", "elli", "altmış", "yetmiş", "seksen", "doksan"];

export function trInt(n: number): string {
  if (n < 10) return TR_ONES[n];
  const join = (a: string, b: number, f: (x: number) => string) => (b ? a + " " + f(b) : a);
  if (n < 100) return join(TR_TENS[Math.floor(n / 10)], n % 10, (x) => TR_ONES[x]);
  if (n < 1000) return join((n >= 200 ? TR_ONES[Math.floor(n / 100)] + " " : "") + "yüz", n % 100, trInt);
  if (n < 1e6) return join((n >= 2000 ? trInt(Math.floor(n / 1000)) + " " : "") + "bin", n % 1000, trInt);
  for (const [v, w] of [[1e12, "trilyon"], [1e9, "milyar"], [1e6, "milyon"]] as const) if (n >= v) return join(trInt(Math.floor(n / v)) + " " + w, n % v, trInt);
  return String(n);
}

// ---------------------------------------------------------------- Korean
const KO_DIG = ["영", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
const KO_NATIVE_ONES = ["", "한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉"];
const KO_NATIVE_TENS = ["", "열", "스물", "서른", "마흔", "쉰", "예순", "일흔", "여든", "아흔"];
/** counters counted in native numbers (up to 99) */
const KO_NATIVE = ["개", "명", "사람", "살", "마리", "권", "잔", "병", "장", "대", "그루", "송이", "켤레", "벌", "가지", "군데", "곳", "채", "척", "통", "자루", "시간", "달", "번째", "줄", "쌍", "끼", "판", "봉지", "접시", "그릇", "분이"];

export function koSino(n: number): string {
  if (n === 0) return "영";
  const four = (g: number) => {
    let s = "";
    for (const [v, u] of [[1000, "천"], [100, "백"], [10, "십"]] as const) {
      const d = Math.floor(g / v) % 10;
      if (d) s += (d === 1 ? "" : KO_DIG[d]) + u;
    }
    return s + (g % 10 ? KO_DIG[g % 10] : "");
  };
  let s = "";
  const UNITS = ["", "만", "억", "조"];
  for (let k = UNITS.length - 1; k >= 0; k--) {
    const g = Math.floor(n / 10 ** (4 * k)) % 10000;
    if (!g) continue;
    s += (k === 1 && g === 1 ? "" : four(g)) + UNITS[k];
  }
  return s;
}

/** native numbers as they stand before a counter: 한 두 세 네 … 스무 (20) … 아흔아홉 */
function koNative(n: number): string {
  if (n === 20) return "스무";
  return KO_NATIVE_TENS[Math.floor(n / 10)] + KO_NATIVE_ONES[n % 10];
}

/** a number and the counter after it (the counter is left as typed) */
function koCounted(n: number, counter: string): string {
  if (Number.isInteger(n) && n >= 1 && n <= 99) {
    if (counter === "번째") return n === 1 ? "첫" : koNative(n);
    if (KO_NATIVE.includes(counter)) return koNative(n);
    // an hour of the clock (1-12): 세 시; 13시 and later are read as 24-hour time, 십삼 시
    if (counter === "시" && n <= 12) return koNative(n);
  }
  if (counter === "월" && n === 6) return "유";
  if (counter === "월" && n === 10) return "시";
  return koSino(n);
}

// ---------------------------------------------------------------- Chinese
const ZH_DIG = "零一二三四五六七八九";
/** measure words a 2 stands before as 两 */
const ZH_LIANG = ["个", "人", "位", "本", "只", "张", "次", "件", "条", "天", "年", "岁", "点", "斤", "杯", "碗", "双", "种", "片", "块", "辆", "台", "名", "家", "句", "首", "遍", "回", "分钟", "小时", "周", "顿", "份", "把", "间", "座", "棵", "朵", "匹", "头", "部", "场", "支", "枚", "对", "公里", "米", "千克", "万", "亿", "千", "倍", "层", "趟", "下"];

export function zhInt(n: number): string {
  if (n === 0) return "零";
  const four = (g: number, lead: boolean) => {
    let s = "";
    let zero = false;
    for (const [v, u] of [[1000, "千"], [100, "百"], [10, "十"], [1, ""]] as const) {
      const d = Math.floor(g / v) % 10;
      if (!d) {
        if (s) zero = true;
        continue;
      }
      if (zero) s += "零";
      zero = false;
      // 十 for 10-19 at the head of the number (十五, not 一十五); 两 before 千
      s += (v === 10 && d === 1 && !s && lead ? "" : v === 1000 && d === 2 ? "两" : ZH_DIG[d]) + u;
    }
    return s;
  };
  let s = "";
  const UNITS = ["", "万", "亿"];
  let started = false;
  for (let k = UNITS.length - 1; k >= 0; k--) {
    const g = Math.floor(n / 10 ** (4 * k)) % 10000;
    if (!g) continue;
    // a group under 1000 after a higher one starts with 零 (一万零五)
    if (started && g < 1000) s += "零";
    const head = four(g, !started);
    s += (k > 0 && g === 2 ? "两" : head) + UNITS[k];
    started = true;
  }
  return s;
}

// ---------------------------------------------------------------- Japanese
const JA_ONES = ["", "いち", "に", "さん", "よん", "ご", "ろく", "なな", "はち", "きゅう"];
const JA_HUNDREDS = ["", "ひゃく", "にひゃく", "さんびゃく", "よんひゃく", "ごひゃく", "ろっぴゃく", "ななひゃく", "はっぴゃく", "きゅうひゃく"];
const JA_THOUSANDS = ["", "せん", "にせん", "さんぜん", "よんせん", "ごせん", "ろくせん", "ななせん", "はっせん", "きゅうせん"];

export function jaInt(n: number): string {
  if (n === 0) return "ぜろ";
  const four = (g: number) => {
    const d = [Math.floor(g / 1000) % 10, Math.floor(g / 100) % 10, Math.floor(g / 10) % 10, g % 10];
    return JA_THOUSANDS[d[0]] + JA_HUNDREDS[d[1]] + (d[2] ? (d[2] === 1 ? "" : JA_ONES[d[2]]) + "じゅう" : "") + JA_ONES[d[3]];
  };
  let s = "";
  for (const [k, u] of [[3, "ちょう"], [2, "おく"], [1, "まん"], [0, ""]] as const) {
    const g = Math.floor(n / 10 ** (4 * k)) % 10000;
    if (!g) continue;
    // 一万 いちまん, 一千万 いっせんまん
    s += (k > 0 && g % 1000 === 0 && Math.floor(g / 1000) === 1 ? "いっせん" : four(g)) + u;
  }
  return s;
}

/**
 * How a counter changes the number before it and itself. kind h (本 ほん: 1 いっぽん, 3 さんぼん, 6
 * ろっぽん), k (個: いっこ), s (冊: いっさつ, はっさつ), t (頭: いっとう), p (パーセント: いっぱあせんと),
 * plain (枚: いちまい). `forms`: plain, after a voicing number (3, 千, 万), after っ. `four`, `seven`,
 * `nine`: the digit's reading before it when not the usual (時: よ, しち, く).
 */
interface JaCounter {
  kind: "h" | "k" | "s" | "t" | "p" | "plain";
  forms: [string, string?, string?];
  four?: string;
  seven?: string;
  nine?: string;
  /** 3 voices it (階 さんがい, 足 さんぞく) though it isn't an h-row counter */
  three?: string;
}
const H = (a: string, b: string, c: string): JaCounter => ({ kind: "h", forms: [a, b, c] });
const K = (a: string, three?: string): JaCounter => ({ kind: "k", forms: [a], three });
const S = (a: string, three?: string): JaCounter => ({ kind: "s", forms: [a], three });
const T = (a: string): JaCounter => ({ kind: "t", forms: [a] });
const P = (a: string, extra: Partial<JaCounter> = {}): JaCounter => ({ kind: "plain", forms: [a], ...extra });
export const JA_COUNTERS: Record<string, JaCounter> = {
  本: H("ほん", "ぼん", "ぽん"), 匹: H("ひき", "びき", "ぴき"), 杯: H("はい", "ばい", "ぱい"), 歩: H("ほ", "ぼ", "ぽ"), 発: H("はつ", "ぱつ", "ぱつ"), 泊: H("はく", "ぱく", "ぱく"),
  個: K("こ"), 回: K("かい"), 階: K("かい", "がい"), か月: K("かげつ"), ヶ月: K("かげつ"), カ月: K("かげつ"), ケ月: K("かげつ"), 曲: K("きょく"), 件: K("けん"), 軒: K("けん", "げん"), 缶: K("かん"), 課: K("か"), 機: K("き"),
  冊: S("さつ"), 歳: S("さい"), 才: S("さい"), 週間: S("しゅうかん"), 週: S("しゅう"), 足: S("そく", "ぞく"), 隻: S("せき"), 試合: S("しあい"),
  頭: T("とう"), 通: T("つう"), 着: T("ちゃく"), 点: T("てん"), 丁目: T("ちょうめ"),
  枚: P("まい"), 台: P("だい"), 番: P("ばん"), 度: P("ど"), 秒: P("びょう"), 位: P("い"), 倍: P("ばい"), 号: P("ごう"), 名: P("めい"), 行: P("ぎょう"), 部: P("ぶ"), 割: P("わり"), 等: P("とう"), 列: P("れつ"), 色: P("しょく"), 番目: P("ばんめ"),
  円: P("えん", { four: "よ" }), 年: P("ねん", { four: "よ" }), 時: P("じ", { four: "よ", seven: "しち", nine: "く" }), 時間: P("じかん", { four: "よ", seven: "しち", nine: "く" }), 月: P("がつ", { four: "し", seven: "しち", nine: "く" }),
  "%": { kind: "p", forms: ["ぱあせんと"] }, "％": { kind: "p", forms: ["ぱあせんと"] },
};
const JA_TSU = ["", "ひとつ", "ふたつ", "みっつ", "よっつ", "いつつ", "むっつ", "ななつ", "やっつ", "ここのつ", "とお"];
const JA_DAYS: Record<number, string> = { 2: "ふつか", 3: "みっか", 4: "よっか", 5: "いつか", 6: "むいか", 7: "なのか", 8: "ようか", 9: "ここのか", 10: "とおか", 14: "じゅうよっか", 20: "はつか", 24: "にじゅうよっか" };
const JA_FUN = ["", "いっぷん", "にふん", "さんぷん", "よんぷん", "ごふん", "ろっぷん", "ななふん", "はっぷん", "きゅうふん"];

/** The counters a number may be followed by, longest first (時間 before 時). */
export const JA_COUNTER_NAMES = [...Object.keys(JA_COUNTERS), "人", "つ", "日", "分"].sort((a, b) => b.length - a.length);

/**
 * A number with its counter, in kana: the counter's sound changes on the number's last part.
 * `date`: 日 is a day of the month (after 月: 一日 ついたち), not a span (いちにち).
 */
export function jaCounted(n: number, counter: string, date = false): string {
  if (!Number.isInteger(n) || n < 0) return jaInt(Math.abs(n)) + (JA_COUNTERS[counter]?.forms[0] ?? counter);
  // the number's last part decides: n = head + last, last a digit, a ten, a hundred, a thousand
  const part = n % 10 ? 1 : n % 100 ? 10 : n % 1000 ? 100 : n % 10000 ? 1000 : 0;
  const d = part ? Math.floor((n % (part * 10)) / part) : 0;
  const head = part ? jaInt(n - d * part).replace(/^ぜろ$/, "") : "";
  if (counter === "人") {
    if (n === 1) return "ひとり";
    if (n === 2) return "ふたり";
    return (part === 1 ? head + (d === 4 ? "よ" : JA_ONES[d]) : jaInt(n)) + "にん";
  }
  if (counter === "つ" && n >= 1 && n <= 10) return JA_TSU[n];
  if (counter === "日") {
    if (n === 1) return date ? "ついたち" : "いちにち";
    if (JA_DAYS[n]) return JA_DAYS[n];
    if (part === 1 && d === 4) return head + "よっか";
    return (part === 1 ? head + (d === 7 ? "しち" : d === 9 ? "く" : JA_ONES[d]) : jaInt(n)) + "にち";
  }
  if (counter === "分") {
    if (part === 1) return head + JA_FUN[d];
    if (part === 10) return head + (d === 1 ? "" : JA_ONES[d]) + "じゅっぷん";
    if (part === 100) return head + JA_HUNDREDS[d].replace(/く$/, "っ") + "ぷん";
    return jaInt(n) + "ぷん";
  }
  if ((counter === "歳" || counter === "才") && n === 20) return "はたち";
  const c = JA_COUNTERS[counter];
  if (!c) return jaInt(n) + counter;
  const gem = c.kind !== "plain";
  // the number's last part as the counter says it, and whether that ends in っ or voices the counter
  let last: string;
  let geminated = false;
  let voiced = false;
  if (part === 1) {
    const g = gem && (d === 1 || d === 8 || ((c.kind === "h" || c.kind === "k" || c.kind === "p") && d === 6));
    last = g ? ["", "いっ", "", "", "", "", "ろっ", "", "はっ", ""][d] : d === 4 && c.four ? c.four : d === 7 && c.seven ? c.seven : d === 9 && c.nine ? c.nine : JA_ONES[d];
    geminated = g;
    voiced = d === 3;
  } else if (part === 10) {
    last = (d === 1 ? "" : JA_ONES[d]) + (gem ? "じゅっ" : "じゅう");
    geminated = gem;
  } else if (part === 100) {
    const g = c.kind === "h" || c.kind === "k" || c.kind === "p";
    last = g ? JA_HUNDREDS[d].replace(/く$/, "っ") : JA_HUNDREDS[d];
    geminated = g;
  } else if (part === 1000) {
    last = JA_THOUSANDS[d];
    voiced = true;
  } else {
    last = "";
    voiced = true; // 万, 億
  }
  const base = part ? head + last : jaInt(n);
  let form = c.forms[0];
  if (c.kind === "h") form = geminated ? c.forms[2]! : voiced ? c.forms[1]! : c.forms[0];
  else if (c.three && part === 1 && d === 3) form = c.three;
  return base + form;
}

// ---------------------------------------------------------------- the text

/** full-width digits and percent signs as ASCII (full-width punctuation stays: it ends phrases) */
const ascii = (s: string) => s.replace(/[０-９％]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

/** the counter a number is followed by, if the language has it there (spaces allowed in Korean) */
function counterAfter(rest: string, names: string[]): string | null {
  for (const n of names) if (rest.startsWith(n)) return n;
  return null;
}

/** digits after a point, one by one */
const each = (digits: string, f: (d: number) => string, sep = " ") => [...digits].map((d) => f(+d)).join(sep);

/**
 * Text with its numbers spelled out in `lang` (the reading language: src/ui/langs.ts readingLang).
 * Japanese kanji numerals are read in src/ui/japanese.ts, where the dictionary says which are words.
 */
export function spellNumbers(text: string, lang: TextLang): string {
  if (!/[0-9０-９]/.test(text)) return text;
  const t = ascii(text);
  // Turkish writes 1.000,5; the others 1,000.5
  const NUM = lang === "tr" ? /(\$)?(-)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?(:\d{2})?(st|nd|rd|th)?(%)?/g : /(\$)?(-)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(:\d{2})?(st|nd|rd|th)?(%)?/g;
  let out = "";
  let i = 0;
  for (const m of t.matchAll(NUM)) {
    const at = m.index!;
    const before = t.slice(0, at), after = t.slice(at + m[0].length);
    // a minus only where a word can't end before it (010-1234 is not minus 1234)
    const minus = !!m[2] && !/[\w)]$/u.test(before);
    const [, dollar, , intPart, frac, clock, ord, pct] = m;
    const n = Number(intPart.replace(/[.,]/g, ""));
    // a percent sign before the number (Turkish %50)
    const pctBefore = lang === "tr" && before.endsWith("%");
    // the language this number is read in: English among English words in Korean, Japanese or Chinese
    let l: TextLang = lang;
    if (lang === "ko" || lang === "ja" || lang === "zh") {
      const prev = before.trimEnd().slice(-1), next = after.trimStart().slice(0, 1);
      if (!CJK.test(prev) && !CJK.test(next) && (LATIN.test(prev) || LATIN.test(next))) l = "en";
    }
    let said = "";
    let consumed = 0;
    if (l === "en") {
      if (clock) {
        const mm = +clock.slice(1);
        said = enInt(n) + (mm === 0 ? " o'clock" : mm < 10 ? " oh " + EN_ONES[mm] : " " + enInt(mm));
      } else {
        const year = !frac && !pct && !dollar && !ord && !intPart.includes(",") && intPart.length === 4 && n >= 1100 && n < 2100;
        said = year ? enYear(n) : enInt(n);
        if (frac) said += " point " + each(frac, (d) => EN_ONES[d]);
        if (ord) said = enOrdinal(said);
        if (pct) said += " percent";
        if (dollar) said += n === 1 && !frac ? " dollar" : " dollars";
      }
      if (minus) said = "minus " + said;
    } else if (l === "tr") {
      said = (clock ? trInt(n) + " " + trInt(+clock.slice(1)) : trInt(n)) + (frac ? " virgül " + each(frac, (d) => TR_ONES[d]) : "");
      if (pct || pctBefore) said = "yüzde " + said;
      if (minus) said = "eksi " + said;
    } else if (l === "ko") {
      if (clock) said = koCounted(n, "시") + " 시 " + (+clock.slice(1) ? koSino(+clock.slice(1)) + " 분" : "");
      else {
        const counter = !frac ? counterAfter(after.trimStart(), [...KO_NATIVE, "시", "월"].sort((a, b) => b.length - a.length)) : null;
        said = counter ? koCounted(n, counter) : koSino(n);
        if (frac) said += " 점 " + each(frac, (d) => KO_DIG[d], "");
        if (pct) said += " 퍼센트";
      }
      if (minus) said = "마이너스 " + said;
    } else if (l === "ja") {
      if (clock) said = jaCounted(n, "時") + " " + (+clock.slice(1) ? jaCounted(+clock.slice(1), "分") : "");
      else if (frac) said = (n === 0 ? "れい" : jaInt(n)) + "てん" + each(frac, (d) => (d ? JA_ONES[d] : "ぜろ"), "") + (pct ? "ぱあせんと" : "");
      else if (pct) said = jaCounted(n, "%");
      else {
        const counter = counterAfter(after, JA_COUNTER_NAMES);
        if (counter) {
          said = jaCounted(n, counter, /月\s*$/.test(before));
          consumed = counter.length;
        } else said = jaInt(n);
      }
      if (minus) said = "まいなす" + said;
    } else {
      // Chinese: characters
      if (clock) said = zhInt(n) + "点" + (+clock.slice(1) ? zhInt(+clock.slice(1)) + "分" : "");
      else if (/^年/.test(after) && intPart.length === 4) said = each(intPart, (d) => ZH_DIG[d], "");
      else {
        said = n === 2 && !frac && ZH_LIANG.some((w) => after.startsWith(w)) ? "两" : zhInt(n);
        if (frac) said += "点" + each(frac, (d) => ZH_DIG[d], "");
        if (pct) said = "百分之" + said;
      }
      if (minus) said = "负" + said;
    }
    const gap = pctBefore ? t.slice(i, at - 1) : t.slice(i, at);
    out += gap + (minus || !m[2] ? "" : "-") + (l === "en" || l === "tr" ? ` ${said} ` : said);
    i = at + m[0].length + consumed;
  }
  let r = (out + t.slice(i)).replace(/ {2,}/g, " ").replace(/ ([,.;:!?])/g, "$1");
  // the spaces put around English and Turkish words, not at the text's ends
  if (!/^\s/.test(text)) r = r.replace(/^\s+/, "");
  if (!/\s$/.test(text)) r = r.replace(/\s+$/, "");
  return r;
}

const KANJI_DIGIT: Record<string, number> = { 〇: 0, 零: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const KANJI_UNIT: Record<string, number> = { 十: 10, 百: 100, 千: 1000 };
const KANJI_BIG: Record<string, number> = { 万: 1e4, 億: 1e8, 兆: 1e12 };
export const KANJI_NUMERAL = /^[〇零一二三四五六七八九十百千万億兆]+$/u;

/** A kanji numeral's value: 三百五十 350, 二十 20, 一万 10000, and digit by digit 二〇二六 2026. */
export function kanjiNumber(s: string): number | null {
  const cs = [...s];
  if (cs.every((c) => c in KANJI_DIGIT)) return cs.length > 1 ? Number(cs.map((c) => KANJI_DIGIT[c]).join("")) : KANJI_DIGIT[s];
  let total = 0, section = 0, digit = 0;
  for (const c of cs) {
    if (c in KANJI_DIGIT) digit = KANJI_DIGIT[c];
    else if (c in KANJI_UNIT) {
      section += (digit || 1) * KANJI_UNIT[c];
      digit = 0;
    } else if (c in KANJI_BIG) {
      total += (section + digit || 1) * KANJI_BIG[c];
      section = 0;
      digit = 0;
    } else return null;
  }
  return total + section + digit;
}
