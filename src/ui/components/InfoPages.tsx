import { Screen } from "./Screen.tsx";

const ORIGINAL = "https://www.chimera.audio/";
const ORIGINAL_SOURCE = "https://github.com/jamesondh/chimera-vocal-synth";
const THIS_SOURCE = "https://github.com/SeokhyeonLeeMed/chimera_global";

/** The original CHIMERA, as it is at chimera.audio, inside the page (loaded only while this tab is open). */
export function OriginalSite() {
  return (
    <main className="info-page info-original">
      <Screen
        className="s-original"
        title="Original site"
        sub="chimera.audio"
        tools={
          <a className="chip" href={ORIGINAL} target="_blank" rel="noreferrer">
            Open in a new tab
          </a>
        }
      >
        <iframe className="original-frame" src={ORIGINAL} title="CHIMERA, the original site" allow="autoplay; midi; fullscreen" />
      </Screen>
    </main>
  );
}

/** What this copy changes, and what it doesn't. */
export function WhatsModified() {
  return (
    <main className="info-page info-modified">
      <Screen className="s-modified" title="What's modified">
        <article className="modified">
          <p className="modified-lead">
            CHIMERA global is a modified copy of <a href={ORIGINAL}>CHIMERA</a> by Jameson Hodge, a voice synthesizer in which every sound comes from a simulated airway. The voice engine is the
            original's, under its MIT license. These are the changes.
          </p>

          <section>
            <h3>1. Three tabs</h3>
            <p>Play, Speak and Sing. Bestiary and Beatbox are hidden.</p>
          </section>

          <section>
            <h3>2. Korean, Japanese and Chinese</h3>
            <p>KO, JA and ZH sit beside EN and TR, in Speak and in Sing.</p>
            <ul>
              <li>
                <b>Speak</b> was English and Turkish only. Korean is timed by syllable, each word rising as a Seoul phrase does. Japanese is timed by mora, each phrase rising after its first mora, with
                devoiced i and u. Mandarin draws its four tones and the neutral tone. A question rises at its end.
              </li>
              <li>
                <b>Sing</b> already sang Hangul, kana and Chinese characters. Japanese kanji are now read as Japanese, not as Chinese (kuromoji and IPADIC, 17 MB, downloaded the first time Japanese text
                needs them).
              </li>
              <li>
                <b>Japanese is sung a syllable to a note</b>, not a mora to a note: a long vowel written in kana, ん and っ join the mora before them (とう, かん, がっ), and the い of a long えい
                glides on the same note (せい). A joined ん is a hum long enough to hear, a share of its note. <code>ー</code>, and <code>-</code> with or without spaces, hold the sound before them onto
                another note (ラ ー メン, とう-きょう); after ん or っ, <code>-</code> gives it its own note (かん-ぱい, がっ-こう). Mandarin's 儿 already joined the syllable before it (一点儿).
              </li>
              <li>
                <b>Long or not</b> is told by how the word is said, from the dictionary: 学校, 東京, お母さん and 行こう are long; 思う, いい, かわいい and 子牛 are not; えい is long inside one kanji's reading (先生,
                綺麗, お礼) but not across two (毛糸 け+いと, 手入れ), which kanji read えい coming from Unicode's Unihan database. Speak uses the same judgement. Before the dictionary has loaded, the spelling decides.
              </li>
              <li>
                <b>Numbers</b> in digits are read in every language, in Speak and Sing (Sing used to drop them): Korean native numbers before counters (3개 세 개, 20살 스무 살), Japanese counters'
                sound changes (1本 いっぽん, 4時 よじ, 20歳 はたち, 3日 みっか), Chinese 两 (2个 两个), English years and ordinals (1999, 21st). Japanese kanji numerals too: 一人 ひとり, 二人 ふたり, 九時 くじ.
              </li>
              <li>English in Korean, Japanese or Chinese text is read as English: an English sentence as English speech, an English word inside a sentence with its own sounds and stress.</li>
              <li>With EN chosen, text that is mostly Hangul, kana or Chinese characters is read in its own language.</li>
            </ul>
          </section>

          <section>
            <h3>3. Labelled keys</h3>
            <p>The fixed keyboard shows the computer key that plays each key (A W S E D F …) and its note.</p>
          </section>

          <section>
            <h3>4. A scrolling keyboard</h3>
            <p>
              Keys → Scroll: big keys from C1 to C7 for phones and tablets. Drag the strip above them, or tap ‹ ›, to move along; slide a finger to play key after key. The computer keyboard doesn't play
              it. Touch screens open on it. On a wide screen (a computer, a tablet held sideways) it runs across the whole window, under the head.
            </p>
          </section>

          <section>
            <h3>Also</h3>
            <ul>
              <li>On an iPhone or iPad, a later tap wakes the sound if the first one couldn't start it, or the phone was locked.</li>
              <li>This page and the original site, as tabs.</li>
            </ul>
          </section>

          <section>
            <h3>Not done</h3>
            <ul>
              <li>No native speaker has listened to the Korean, Japanese or Chinese yet.</li>
              <li>Japanese speech has no accent dictionary: every word is said as an unaccented one.</li>
            </ul>
          </section>

          <p className="modified-links">
            <a className="chip" href={ORIGINAL}>Original site</a>
            <a className="chip" href={ORIGINAL_SOURCE}>Original source</a>
            <a className="chip" href={THIS_SOURCE}>This copy's source</a>
          </p>
        </article>
      </Screen>
    </main>
  );
}
