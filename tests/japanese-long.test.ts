// Japanese sung a syllable to a note (src/ui/langs.ts joinMorae), and long vowels told from short
// ones by the dictionary's pronunciation (src/ui/japanese.ts), with kuromoji built from node_modules
// as the page builds it from public/kuromoji.
import { beforeAll, describe, expect, test } from "bun:test";
import kuromoji from "kuromoji";
import { initEngine } from "./harness.ts";

await initEngine();
const { readLyrics, fitJoinedN } = await import("../src/ui/langs.ts");
const { toKana, setJapaneseTokenizer } = await import("../src/ui/japanese.ts");

/** the notes the lyrics are sung on, as their text */
const notes = (text: string) => readLyrics(text, "ja").map((s) => s.text);

describe("without the dictionary: the spelling rules, a syllable to a note", () => {
  test("a long vowel written in kana, ん and っ join the mora before them; ` - ` holds a syllable over more notes", () => {
    expect(notes("とうきょう")).toEqual(["とう", "きょう"]);
    expect(notes("がっこう")).toEqual(["がっ", "こう"]);
    expect(notes("かんぱい")).toEqual(["かん", "ぱ", "い"]);
    expect(notes("あっ")).toEqual(["あっ"]);
    const held = readLyrics("とう - きょう", "ja");
    expect(held.map((s) => s.text)).toEqual(["とう", "~", "きょう"]);
    expect(held[1].melisma).toBe(true);
    expect(held[1].nucleus.ipa).toBe(held[0].nucleus.ipa); // とう's o goes on
  });

  test("ー, and - or ~ written onto a word, hold the sound before them onto another note", () => {
    expect(notes("ラーメン")).toEqual(["ラ", "ー", "メン"]);
    expect(notes("あーー")).toEqual(["あ", "ー", "ー"]);
    const held = readLyrics("とう-きょう", "ja");
    expect(held.map((x) => x.text)).toEqual(["とう", "〜", "きょう"]);
    expect(held[1].melisma).toBe(true);
    expect(held[1].nucleus.ipa).toBe(held[0].nucleus.ipa);
    expect(notes("とう--きょう")).toEqual(["とう", "〜", "〜", "きょう"]);
    expect(notes("さくら-")).toEqual(["さ", "く", "ら", "〜"]);
    // a vowel after a hold is read as written: も held, then う (not a long o)
    const omou = readLyrics("おも-う", "ja");
    expect(omou.map((x) => x.text)).toEqual(["お", "も", "〜", "う"]);
    expect(omou[3].melisma).toBeFalsy();
    // English keeps its hyphens
    expect(notes("ti-ger")).toEqual(["ti", "ger"]);
  });

  test("a joined ん is a nasal long enough to hear: a share of its note in a tune", () => {
    const kan = readLyrics("かんぱい", "ja");
    expect(kan[0].coda[0].dur).toBeGreaterThanOrEqual(0.15); // was an 80 ms closing at the note's end
    const notesOf = (bpm: number) => fitJoinedN(kan.map((syl) => ({ midi: 60, beats: 1, syl })), bpm)[0].syl.coda[0].dur!;
    expect(notesOf(120)).toBeCloseTo(0.2, 5); // 40 % of a 0.5 s note
    expect(notesOf(180)).toBeLessThan(0.15); // a fast note keeps its vowel
    expect(notesOf(60)).toBe(0.3); // at most 0.3 s
  });

  test("- after ん or っ, written onto it or apart, gives it a note of its own, the word read whole", () => {
    expect(notes("かん - ")).toEqual(["か", "ん"]);
    expect(notes("かん-ぱい")).toEqual(["か", "ん", "ぱ", "い"]);
    expect(notes("かん--")).toEqual(["か", "ん", "〜"]);
    const kanpai = readLyrics("かん - ぱい", "ja");
    expect(kanpai.map((x) => x.text)).toEqual(["か", "ん", "ぱ", "い"]);
    expect(kanpai[1].nucleus.ipa).toBe("m"); // the hum of ん before p, as in かんぱい
    const gakkou = readLyrics("がっ - こう", "ja");
    expect(gakkou.map((x) => x.text)).toEqual(["が", "っ", "こう"]);
    expect(gakkou[1].melisma).toBe(true); // the vowel goes on into っ's note
    expect(gakkou[2].onset[0].dur!).toBeGreaterThan(0.3); // and the k after it is held
    // a second mark holds what is sounding: ん's hum
    const held = readLyrics("かん - - ", "ja");
    expect(held.map((x) => x.text)).toEqual(["か", "ん", "~"]);
    expect(held[2].nucleus.ipa).toBe(held[1].nucleus.ipa);
  });

  test("the い of えい joins as a glide on one note", () => {
    const s = readLyrics("せんせい", "ja");
    expect(s.map((x) => x.text)).toEqual(["せん", "せい"]);
    expect(s[1].nucleus.ipa).toBe("eɪ");
  });
});

describe("with the dictionary: long or not as the word is said", () => {
  beforeAll(async () => {
    const t = await new Promise<unknown>((ok, no) => kuromoji.builder({ dicPath: "node_modules/kuromoji/dict" }).build((e: unknown, t: unknown) => (e ? no(e) : ok(t))));
    setJapaneseTokenizer(t as Parameters<typeof setJapaneseTokenizer>[0]);
  });

  test("long vowels join: 学校 東京 お母さん 夕方, and the volitional 行こう しましょう", () => {
    expect(notes("学校")).toEqual(["がっ", "こう"]);
    expect(notes("東京")).toEqual(["とう", "きょう"]);
    expect(notes("お母さん")).toEqual(["お", "かあ", "さん"]);
    expect(notes("夕方")).toEqual(["ゆう", "が", "た"]);
    expect(notes("行こう")).toEqual(["い", "こう"]);
    expect(notes("しましょう")).toEqual(["し", "ま", "しょう"]);
  });

  test("what only looks long stays apart: 思う 追う いい かわいい 子牛", () => {
    expect(notes("思う")).toEqual(["お", "も", "う"]);
    expect(notes("追う")).toEqual(["お", "う"]);
    expect(notes("いい")).toEqual(["い", "い"]);
    expect(notes("かわいい")).toEqual(["か", "わ", "い", "い"]);
    expect(notes("子牛")).toEqual(["こ", "う", "し"]);
  });

  test("えい is long inside one kanji's reading (先生 綺麗 時計 お礼 丁寧), not across two (毛糸 手入れ 目医者)", () => {
    expect(notes("先生")).toEqual(["せん", "せい"]);
    expect(notes("綺麗")).toEqual(["き", "れい"]);
    expect(notes("時計")).toEqual(["と", "けい"]);
    expect(notes("お礼")).toEqual(["お", "れい"]);
    expect(notes("丁寧")).toEqual(["てい", "ねい"]);
    expect(notes("毛糸")).toEqual(["け", "い", "と"]);
    expect(notes("手入れ")).toEqual(["て", "い", "れ"]);
    expect(notes("目医者")).toEqual(["め", "い", "しゃ"]);
  });

  test("kana-only words the dictionary splits by guesswork keep the spelling's long vowels", () => {
    expect(notes("とうきょう")).toEqual(["とう", "きょう"]);
    expect(notes("ゆうき")).toEqual(["ゆう", "き"]);
    expect(notes("おもう")).toEqual(["お", "も", "う"]);
  });

  test("Speak hears the same: long vowels as ー, えい as a long e, 思う as three morae", () => {
    expect(toKana("学校の先生と思う", true)).toBe("がっこーの せんせーと おも-う");
  });
});
