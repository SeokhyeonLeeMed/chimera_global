// Speak in Korean, Japanese and Mandarin (src/ui/cjkSpeech.ts): the front ends' syllables timed as
// speech, and each language's pitch drawn over the plan in place of the planner's.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { initEngine } from "./harness.ts";

await initEngine();
const { call } = await import("../src/wasm/chimera.ts");
const { EnglishG2P, lyricsToSyllables } = await import("../src/wasm/engine.ts");
const { cjkSpeech } = await import("../src/ui/cjkSpeech.ts");
const gz = (f: string) => gunzipSync(readFileSync(new URL(`../public/data/${f}`, import.meta.url))).toString("utf8");
call("zhLoad", { text: gz("mandarin.txt.gz") });
const g2p = new EnglishG2P();
g2p.setDictionaryText(gz("cmudict.txt.gz"));

const BODY = { female: 0, child: 0 };
const F0 = 110;
function speak(text: string, lang: "ko" | "ja" | "zh") {
  const sp = cjkSpeech(text, lang, g2p);
  const plan = sp.plan({ body: BODY, rate: 1, f0: F0 });
  const pitch = plan.gestures.filter((g) => "f0" in g.targets).map((g) => ({ t: g.t0, hz: g.targets.f0! }));
  return { sp, plan, pitch };
}
/** the pitch points inside [a, b] */
const within = (pitch: { t: number; hz: number }[], a: number, b: number) => pitch.filter((p) => p.t >= a && p.t <= b).map((p) => p.hz);

describe("Mandarin syllables carry their tone", () => {
  test("after sandhi: 你好 is ni2 hao3, 不会 bu2 hui4", () => {
    expect(lyricsToSyllables("你好").map((s) => s.tone)).toEqual([2, 3]);
    expect(lyricsToSyllables("不会").map((s) => s.tone)).toEqual([2, 4]);
    expect(lyricsToSyllables("hello")[0].tone).toBeUndefined();
  });
});

describe("Speak in Mandarin", () => {
  test("each tone has its shape: 1 level and high, 2 rising, 4 falling", () => {
    const { plan, pitch } = speak("妈麻马骂", "zh");
    const vowels = plan.segments.filter((s) => s.kind === "vowel");
    expect(vowels).toHaveLength(4);
    const [ma1, ma2, , ma4] = vowels.map((v) => within(pitch, v.t0, v.t1));
    expect(Math.min(...ma1)).toBeGreaterThan(F0 * 1.2);
    expect(Math.max(...ma1) / Math.min(...ma1)).toBeLessThan(1.05);
    expect(ma2[ma2.length - 1]).toBeGreaterThan(ma2[0] * 1.2);
    expect(ma4[ma4.length - 1]).toBeLessThan(ma4[0] * 0.75);
  });

  test("the planner's own pitch is replaced, and a question ends higher than a statement", () => {
    const q = speak("你好吗？", "zh"), s = speak("你好吗。", "zh");
    expect(q.plan.gestures.filter((g) => "f0" in g.targets).every((g) => g.label === "pitch" && g.t0 === g.t1)).toBe(true);
    expect(q.sp.phrases[0].intonation).toBe("question");
    expect(q.pitch[q.pitch.length - 1].hz).toBeGreaterThan(s.pitch[s.pitch.length - 1].hz * 1.2);
  });
});

describe("Speak in Korean", () => {
  test("words are phrases: the transcription's words, and a statement falls at its end", () => {
    const { sp, pitch } = speak("오늘 날씨가 정말 좋네요.", "ko");
    expect(sp.phrases[0].words).toEqual(["오늘", "날씨가", "정말", "좋네요"]);
    expect(pitch[pitch.length - 1].hz).toBeLessThan(F0);
  });

  test("a question rises at its end", () => {
    const { pitch } = speak("어디 가세요?", "ko");
    expect(pitch[pitch.length - 1].hz).toBeGreaterThan(F0 * 1.3);
  });
});

describe("Speak in Japanese", () => {
  test("a mora each: っ holds the closure after it, a long vowel is held, です ends on its s", () => {
    const { sp } = speak("がっこうです", "ja");
    const segs = sp.phrases[0].segments;
    expect(segs.map((s) => s.ipa).join(" ")).toBe("g a k o d e s");
    const k = segs[2], o = segs[3], a = segs[1];
    expect(k.dur!).toBeGreaterThan(0.15); // the geminate's closure
    expect(o.dur!).toBeGreaterThan(a.dur! * 2); // こう: a long o
  });

  test("i and u between voiceless consonants are short and breathy", () => {
    const { sp } = speak("きた", "ja");
    const i = sp.phrases[0].segments.find((s) => s.ipa === "i")!;
    expect(i.dur!).toBeLessThan(0.05);
    expect(i.breathy).toBe(true);
  });

  test("a phrase rises after its first mora", () => {
    const { plan, pitch } = speak("わたしの なまえ", "ja");
    const v = plan.segments.filter((s) => s.kind === "vowel");
    const first = within(pitch, v[0].t0, v[0].t1), second = within(pitch, v[1].t0, v[1].t1);
    expect(Math.max(...second)).toBeGreaterThan(Math.max(...first) * 1.15);
  });
});

describe("English in Korean, Japanese and Chinese text is read as English", () => {
  test("a sentence of English is English speech: its words, its stress, the English duration rules", () => {
    const { sp, plan } = speak("안녕하세요. Nice to meet you!", "ko");
    expect(sp.phrases).toHaveLength(2);
    const en = sp.phrases[1];
    expect(en.words).toEqual(["nice", "to", "meet", "you"]);
    expect(en.segments.some((x) => x.stress === 1)).toBe(true);
    expect(en.segments.every((x) => x.dur === undefined)).toBe(true);
    // the planner's English intonation stays: pitch gestures that hold through a vowel, not points
    const enStart = plan.segments.find((x, i) => i > 0 && x.ipa === "n" && plan.segments[i + 1]?.ipa === "a")!.t0;
    expect(plan.gestures.some((g) => "f0" in g.targets && g.t0 >= enStart && g.t1 > g.t0)).toBe(true);
  });

  test("an English word inside a sentence keeps its sounds and its stress, raised in pitch", () => {
    for (const [text, lang] of [["저는 Apple에서 일해요", "ko"], ["わたしは Apple で はたらきます", "ja"], ["我在Apple工作", "zh"]] as const) {
      const { sp, plan, pitch } = speak(text, lang);
      expect(sp.phrases).toHaveLength(1);
      const segs = sp.phrases[0].segments.map((x) => x.ipa).join(" ");
      expect(segs).toContain("æ p ə");
      const ae = plan.segments.find((x) => x.ipa === "æ")!, schwa = plan.segments.find((x, i) => x.ipa === "ə" && plan.segments[i - 1]?.ipa === "p")!;
      expect(Math.max(...within(pitch, ae.t0, ae.t1))).toBeGreaterThan(Math.max(...within(pitch, schwa.t0, schwa.t1)));
    }
  });

  test("toned pinyin stays Mandarin", () => {
    const { sp } = speak("你好 nǐhǎo", "zh");
    expect(sp.phrases[0].segments.filter((x) => x.dur !== undefined)).toHaveLength(sp.phrases[0].segments.length);
  });
});
