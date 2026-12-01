// Numbers in digits spelled out as each language says them (src/ui/numbers.ts), and Japanese kanji
// numerals read with their counters (src/ui/japanese.ts).
import { describe, expect, test } from "bun:test";
import kuromoji from "kuromoji";
import { initEngine } from "./harness.ts";

await initEngine();
const { spellNumbers } = await import("../src/ui/numbers.ts");
const { toKana, setJapaneseTokenizer } = await import("../src/ui/japanese.ts");
const { readLyrics } = await import("../src/ui/langs.ts");

describe("digits, spelled out", () => {
  test("English: years, ordinals, decimals, percent, dollars, the clock, minus, thousands", () => {
    expect(spellNumbers("born in 1999, 2005 and 2026", "en")).toBe("born in nineteen ninety nine, two thousand five and twenty twenty six");
    expect(spellNumbers("the 1st, 2nd, 3rd and 21st", "en")).toBe("the first, second, third and twenty first");
    expect(spellNumbers("3.5% for $5 at 5:30", "en")).toBe("three point five percent for five dollars at five thirty");
    expect(spellNumbers("-4 and 1,000,000", "en")).toBe("minus four and one million");
  });

  test("Turkish: bin, the decimal comma, yüzde", () => {
    expect(spellNumbers("%50 ve 3,5 ve 1.000 ve 2026", "tr")).toBe("yüzde elli ve üç virgül beş ve bin ve iki bin yirmi altı");
  });

  test("Korean: Sino-Korean, native before the counters that take it, 유월 and 시월", () => {
    expect(spellNumbers("2026년 6월 10일", "ko")).toBe("이천이십육년 유월 십일");
    expect(spellNumbers("사과 3개, 20살, 3시 30분, 학생 25명, 1번째", "ko")).toBe("사과 세개, 스무살, 세시 삼십분, 학생 스물다섯명, 첫번째");
    expect(spellNumbers("10월, 10000원, 3.14, 100%", "ko")).toBe("시월, 만원, 삼 점 일사, 백 퍼센트");
  });

  test("Japanese: each counter's sound changes", () => {
    expect(spellNumbers("1人 2人 4人 1つ 3つ", "ja")).toBe("ひとり ふたり よにん ひとつ みっつ");
    expect(spellNumbers("1本 3本 6本 10本 100本 1000本", "ja")).toBe("いっぽん さんぼん ろっぽん じゅっぽん ひゃっぽん せんぼん");
    expect(spellNumbers("4時 7時 9時 4月 9月 20歳 8歳", "ja")).toBe("よじ しちじ くじ しがつ くがつ はたち はっさい");
    expect(spellNumbers("3月1日 1日 3日 14日 20日 1分 3分 10分", "ja")).toBe("さんがつついたち いちにち みっか じゅうよっか はつか いっぷん さんぷん じゅっぷん");
    expect(spellNumbers("2026年 4円 50% 3階", "ja")).toBe("にせんにじゅうろくねん よえん ごじゅっぱあせんと さんがい");
  });

  test("Chinese: characters, 两 before a measure word, years digit by digit", () => {
    expect(spellNumbers("2个苹果, 2人, 2026年, 2026", "zh")).toBe("两个苹果, 两人, 二零二六年, 两千零二十六");
    expect(spellNumbers("3.5, 50%, 10005, 12点, 20000", "zh")).toBe("三点五, 百分之五十, 一万零五, 十二点, 两万");
  });

  test("a number among English words in Korean, Japanese or Chinese text is English", () => {
    expect(spellNumbers("I have 3 apples. 사과 3개", "ko")).toBe("I have three apples. 사과 세개");
  });

  test("Sing reads them (the front ends had dropped every digit)", () => {
    expect(readLyrics("I have 3", "en").map((s) => s.text)).toEqual(["I", "have", "three"]);
    expect(readLyrics("사과 3개", "ko").map((s) => s.text)).toEqual(["사", "과", "세", "개"]);
  });
});

describe("Japanese kanji numerals with the dictionary", () => {
  test("一人 二人 are ひとり ふたり; counters change the numbers; words keep their readings", async () => {
    const t = await new Promise<unknown>((ok, no) => kuromoji.builder({ dicPath: "node_modules/kuromoji/dict" }).build((e: unknown, t: unknown) => (e ? no(e) : ok(t))));
    setJapaneseTokenizer(t as Parameters<typeof setJapaneseTokenizer>[0]);
    const read = (t: string) => toKana(t, false);
    expect(read("一人")).toBe("ひとり");
    expect(read("二人")).toBe("ふたり");
    expect(read("一人で")).toBe("ひとりで");
    expect(read("三人")).toBe("さんにん");
    expect(read("三百本")).toBe("さんびゃっぽん");
    expect(read("九時")).toBe("くじ");
    expect(read("二十歳")).toBe("はたち");
    expect(read("三月一日")).toBe("さんがつついたち");
    expect(read("三十分")).toBe("さんじゅっぷん");
    // whole words the dictionary knows, and 十分 enough
    expect(read("一人暮らし")).toBe("ひとりぐらし");
    expect(read("三日月")).toBe("みかづき");
    expect(read("十分")).toBe("じゅうぶん");
  });
});
