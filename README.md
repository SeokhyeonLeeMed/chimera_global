# CHIMERA global

**A modified copy of [CHIMERA](https://github.com/jamesondh/chimera-vocal-synth) by Jameson Hodge (MIT),
published at <https://seokhyeonleemed.github.io/chimera_global/>.** What it changes:

- **Play, Speak and Sing only** (Bestiary and Beatbox are hidden; their code is still here).
- **Korean, Japanese and Chinese** in Speak and Sing, chosen with KO / JA / ZH beside EN / TR.
  - Speak reads them through the engine's own front ends (Hangul rules, kana, the Mandarin lexicon,
    which now also hands out each syllable's tone) and times and pitches them as speech
    (`src/ui/cjkSpeech.ts`): Korean syllable timing with Seoul accentual phrases, Japanese mora timing
    with phrase-initial rises and devoiced vowels, Mandarin's four tones and the neutral tone.
  - Japanese kanji are read as Japanese (not Mandarin) through kuromoji and IPADIC
    (`src/ui/japanese.ts`), fetched (17 MB) only when Japanese is chosen; particles は and へ are read
    wa and e. Japanese speech has no accent dictionary: every phrase is said unaccented.
- **Keys labelled**: the fixed keyboard shows the computer key that plays each key, and its note.
- **A scrolling keyboard** for phones and tablets (Keys → Scroll): big keys, a strip above them to
  move along the range (C1–C7), a finger sliding across keys plays each one; the computer keyboard
  doesn't play it. Touch screens open on it. Where the wall has two columns (wider than 1100 px) it
  runs across the whole window under the head and the right column (`useWideKeys`), with bigger keys.
- Japanese is sung a syllable to a note: a long vowel written in kana, ん and っ join the mora before
  them (とう, かん, がっ) and the い of a long えい glides on the same note (せい). A joined ん is a nasal
  of 40 % of its note (80-300 ms; `fitJoinedN`), not the 80 ms closing it was. ー, and - or ~ with or
  without spaces, hold the sound before them onto another note (ラ ー メン, とう-きょう; a vowel after
  the hold is read as written, おも-う), and - right after ん or っ gives it a note of its own
  (かん-ぱい, がっ - こう; `holdMarks`, `ownNotes`, `joinMorae` in `src/ui/langs.ts`).
  Whether a vowel is long comes from the dictionary's pronunciation (学校 long, 思う いい 子牛 not;
  kana-only guesses fall back to the spelling), for Speak too. えい is long inside one kanji's reading
  (先生 お礼), not across two (毛糸 け+いと): which kanji read which えい is a table made from the
  Unicode Han Database (`tools/gen-ei-kanji.ts` → `src/ui/eiKanji.generated.ts`, Unicode License v3).
- Numbers in digits are read in every language, in Speak and Sing (`src/ui/numbers.ts`; Sing had
  dropped them, and Speak in Korean, Japanese and Chinese): Korean Sino-Korean or native by the
  counter (3개 세 개, 20살 스무 살, 6월 유월), Japanese with each counter's sound changes (1本 いっぽん, 3本
  さんぼん, 4時 よじ, 20歳 はたち, 3日 みっか), Chinese characters (2个 两个, 2026年 二零二六年, 百分之), English
  years, ordinals, decimals, %, $ and the clock, Turkish yüzde and virgül. Japanese kanji numerals the
  dictionary splits from their counter are read the same way (一人 ひとり, 二人 ふたり, 九時 くじ); words
  it knows whole keep its reading (一人暮らし, 三日月), and 十分 is じゅうぶん.
- English inside Korean, Japanese or Chinese text is read as English: a mostly English sentence as
  English speech (as EN says it), an English word inside a sentence with its own sounds, the English
  duration rules and its stressed syllable raised.
- Named **CHIMERA global**, with two more tabs: **Original site** (chimera.audio, inside the page) and
  **What's modified** (this list, for visitors). `#original` and `#modified` open them directly.
- Builds for a sub-path (`CHIMERA_PAGES=chimera_global`) and deploys to GitHub Pages with
  `tools/deploy-pages.sh` (the `gh-pages` branch). The original's CI workflows are removed.

Everything below is the original README.

---

A physical-modeling voice synthesizer in the browser. Every sound comes from a simulated
airway (lungs, vocal folds or syrinx, a branched vocal tract, lips, nose), not from samples.
The engine is Rust, compiled to WebAssembly for an AudioWorklet; the same code runs natively
for tests and the `chimera` CLI.

## Vision & scope

1. **One instrument**: a physically modeled voice (lungs, vocal folds, throat, mouth). No
   samples, no neural audio.
2. **The web app is the primary surface**: anyone should be able to make songs in it without
   an LLM's help. Mobile is the likely next surface. The plugin (CLAP/VST3/AU) still ships, but
   it's secondary.
3. **As realistic as we can make it**: the main push is to see how close the simulation gets to
   a real voice. The robotic, Vocaloid-like sound people like today stays playable as a preset
   ([#93](https://github.com/jamesondh/chimera-vocal-synth/issues/93)).
4. **Languages enter through one shared front-end design**, not one-off hacks. Each needs a
   native speaker's check and must leave English unchanged.
5. **The design language (the vector display) is settled**; the look within it can still evolve.
6. **Nothing copyrighted in git**; MIT; a deterministic, real-time-safe engine.
7. **The 3D head can be worn by a body** ([docs/rig.md](docs/rig.md)), for the videos people
   make with the voice, posed by joint angles or moved by other tools' motion (Mixamo, BVH,
   glTF): a small library, not animation software (no timeline, no renderer).
8. **Not now**: a DAW or sequencer, a light theme, multi-voice dialogue, translating the
   interface (the voice speaks and sings many languages; the labels stay in English).

## What it does

- **Play**: drag the tongue, lips and jaw in a live cutaway of the head; vowel pad, encoders,
  computer keyboard and Web MIDI.
- **Speak**: English text (CMUdict with a letter-to-sound fallback), Turkish text (EN/TR) or
  IPA, turned into gestures and prosody, with the gestural score and a consonant chart on screen.
  In IPA mode a notice under the box lists the symbols and marks the voice doesn't say
  (`chimera render speech` prints the same as warnings).
- **Sing**: type words and the **Sing** button sings them to a tune picked by its mood, each line
  fitted to a phrase of it (Tempo and Key on the Voice screen); **Record video** sings it again into a
  9:16 clip to share. The keys sing the same words a syllable at a time, legato or not, onto a
  pitch roll; consonants land before the beat. Lyrics can be English, Turkish (chosen with EN/TR:
  Latin script can't tell them apart), Korean (Hangul: one block per note, with Korean sound
  rules), Japanese (kana, one mora per note) or Russian; each language is a front end
  ([docs/language-front-ends.md](docs/language-front-ends.md)).
- **Beatbox**: pads and a step sequencer, every drum an articulatory gesture.
- **Bestiary**: songbird (two-voice syrinx), seal, alligator and elephant.
- **Duet** (`?show=<id>`): two 3D heads replay a pre-rendered song.

Male, female and child bodies blend continuously. Everything on screen animates from live
engine state: pressure in the airway, airflow, the vocal folds, spectra and formants.

## Run it

Needs Rust with the `wasm32-unknown-unknown` target, and Bun.

```sh
bun install
bun run dev        # builds the wasm, then Vite on 127.0.0.1:5317
bun run test       # wasm build, cargo test --workspace, bun test tests
```

The AudioWorklet needs a secure context, so open it on localhost or over HTTPS (for example
`tailscale serve`). Vercel builds it with `vercel.json`.

## As a plugin

Early: a CLAP, VST3 and AU instrument for macOS, and CLAP and VST3 for Windows, with the same UI in
a webview, in a window you can resize. On Linux (CLAP and VST3) the same UI opens in your web browser.
MIDI notes sing the lyrics, one syllable per note (Sing); play the posture you've set (Play); say
the next line of text (Speak); or play mouth drums and hum, with a beat that follows the host's tempo
(Beatbox). Everything saves with the project, and the voice parameters can be automated.

On a Mac (signed and notarised) or on Linux (x86_64), the release installs with one command (or
download it from [chimera.audio/plugin](https://chimera.audio/plugin/)):

```sh
curl -fsSL https://chimera.audio/install.sh | sh
```

To build it yourself, with Xcode's command line tools as well as the above:

```sh
crates/chimera-plugin/macos/build.sh --install
```

Or, with GitHub's `gh` logged in, install CI's newest build without building anything:

```sh
crates/chimera-plugin/macos/update.sh
```

To build it on Linux: `crates/chimera-plugin/linux/build.sh --install`. On Windows, in Git Bash with
Rust's MSVC toolchain: `crates/chimera-plugin/windows/build.sh --install`. The Windows build isn't
released yet. See [docs/plugin.md](docs/plugin.md), "Releases".

Offline renders and measurement:

```sh
cargo run --release -p chimera-cli -- render speech|text|song|notes|beatbox|creature|vowels …
cargo run --release -p chimera-cli -- diagnose       # nasal leakage, formants, bandwidths, pitch
cargo run --release -p chimera-cli -- compare csd    # against a real singer (docs/csd-comparison.md)
cargo run --release -p chimera-cli -- compare tsp    # against 23 real speakers (docs/speech-comparison.md)
bun tools/spectrogram.ts in.wav out.png
bun tools/musicxml-to-notes.ts score.mxl P1 --out p1.json   # a score's part → `render notes` melody
```

## Docs

- [docs/architecture.md](docs/architecture.md): the acoustic model (FDTD airway, sources,
  anatomy, gestures), and its [references and credits](docs/architecture.md#references-and-credits).
- [docs/rust-engine.md](docs/rust-engine.md): the engine's real-time and determinism contract,
  and the browser boundary.
- [docs/ui-redesign.md](docs/ui-redesign.md) and [docs/mockups/](docs/mockups/): the vector
  display look.
- [docs/csd-comparison.md](docs/csd-comparison.md): scoring the voice against the Children's
  Song Dataset.
- [docs/speech-comparison.md](docs/speech-comparison.md): scoring the speech against real
  speakers, phone by phone (the TSP speech database).
- [docs/russian.md](docs/russian.md): how Russian text is read, and what is approximate.
- [docs/turkish.md](docs/turkish.md): how Turkish text is read: k, g and l, ğ, stress.
- [docs/hill-climb/](docs/hill-climb/): the rules and log for tuning the voice one measured
  step at a time.
- [docs/rig.md](docs/rig.md): the body rig the 3D head can be worn on.

Contributing: see [CONTRIBUTING.md](CONTRIBUTING.md). Agents: see [AGENTS.md](AGENTS.md).

## License

[MIT](LICENSE). Bundled third-party files keep their own licenses: the CMU Pronouncing
Dictionary ([public/data/CMUDICT-LICENSE.txt](public/data/CMUDICT-LICENSE.txt)), the fonts
([public/fonts/](public/fonts/)), kuromoji and IPADIC (copied into `public/kuromoji/` with their
licenses at build time), the えい table from Unicode's Unihan (`src/ui/eiKanji.generated.ts`) and the body rig's mesh (CC0, MakeHuman and MPFB2:
[docs/rig.md](docs/rig.md#provenance)).
