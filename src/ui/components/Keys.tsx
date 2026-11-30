import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { create } from "zustand";
import { useStore } from "../store.ts";
import { midiSupported } from "../midi.ts";
import { nearestBody, type BodyMix } from "../body.ts";
import { Chip } from "./Screen.tsx";
import { Segmented } from "./Controls.tsx";

/** Computer-keyboard layout: two rows like a piano (A W S E D F T G Y H U J K O L P ;). */
const KEYMAP: Record<string, number> = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15, ";": 16 };
/** the computer key that plays each step above the lowest key, as printed on the key */
const KEY_LABEL: string[] = [];
for (const [k, i] of Object.entries(KEYMAP)) KEY_LABEL[i] = k.toUpperCase();
const BASES: Record<string, number> = { male: 48, female: 57, child: 60 };
/** the lowest key, from the nearest preset body (so the keys stay on whole octaves of C/A) */
const BASE = (b: BodyMix) => BASES[nearestBody(b)];

const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const pc = (m: number) => ((m % 12) + 12) % 12;
const isBlack = (m: number) => [1, 3, 6, 8, 10].includes(pc(m));
/** a key's note name, the octave on every C (C3 is MIDI 48, as the pitch roll counts) */
const noteLabel = (m: number) => (pc(m) === 0 ? `C${Math.floor(m / 12) - 1}` : NAMES[pc(m)]);

/**
 * Which keyboard the Keys screen shows: the fixed 25 keys the computer keyboard also plays, or big
 * keys that scroll, for touch screens (the computer keyboard doesn't play them). Kept on the device;
 * touch screens start on the scrolling one.
 */
export type KeysLayout = "fixed" | "scroll";
const KEPT = "chimera-keys-layout";
function keptLayout(): KeysLayout {
  try {
    const k = localStorage.getItem(KEPT);
    if (k === "fixed" || k === "scroll") return k;
  } catch {
    // no storage (a private window): the default
  }
  return typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches ? "scroll" : "fixed";
}
export const useKeysLayout = create<{ layout: KeysLayout; setLayout: (l: KeysLayout) => void }>((set) => ({
  layout: keptLayout(),
  setLayout: (layout) => {
    set({ layout });
    try {
      localStorage.setItem(KEPT, layout);
    } catch {
      // not kept: the session still works
    }
  },
}));

/** the wall's two columns: wider than this, the keys screen sits in the right one */
const TWO_COLUMNS = "(min-width: 1101px)";

/**
 * Whether the scrolling keyboard runs the window's whole width, under the head and the right column:
 * where the wall has two columns. Narrower (a phone, a tablet upright) the keys screen is as wide as
 * the window already, and stays where it is, right under the head on a phone.
 */
export function useWideKeys(): boolean {
  const layout = useKeysLayout((s) => s.layout);
  const query = () => typeof matchMedia === "function" && matchMedia(TWO_COLUMNS).matches;
  const [wide, setWide] = useState(query);
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const mq = matchMedia(TWO_COLUMNS);
    const on = () => setWide(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return layout === "scroll" && wide;
}

export function Keys() {
  const layout = useKeysLayout((s) => s.layout);
  return layout === "scroll" ? <ScrollKeys /> : <FixedKeys />;
}

/** The Keys screen's tools: which keyboard, and the MIDI keyboard. */
export function KeysTools() {
  const layout = useKeysLayout((s) => s.layout);
  const setLayout = useKeysLayout((s) => s.setLayout);
  return (
    <div className="keys-tools">
      <Segmented<KeysLayout>
        label="Keyboard"
        value={layout}
        onChange={setLayout}
        options={[
          { value: "fixed", label: "Fixed" },
          { value: "scroll", label: "Scroll" },
        ]}
      />
      <MidiButton />
    </div>
  );
}

/** The fixed keyboard: 25 keys from the body's lowest note; the computer keys printed on them play them too. */
function FixedKeys() {
  const body = useStore((s) => s.body);
  const held = useStore((s) => s.heldNotes);
  const noteOn = useStore((s) => s.noteOn);
  const noteOff = useStore((s) => s.noteOff);
  const start = useStore((s) => s.start);
  // the key handler reads the ref (it is set up once); the state redraws the keys on Z and X
  const octave = useRef(0);
  const [shownOctave, setShownOctave] = useState(0);
  const base = BASE(body) + shownOctave * 12;
  /**
   * on-screen key held by a pointer → the note it played, released when that pointer lifts
   * anywhere: Z, X or a body change can redraw the keys under a held finger and drop its button
   */
  const byPointer = useRef(new Map<number, number>());

  useEffect(() => {
    /** pressed key → the note it played (released as that note, whatever the body or octave now) */
    const down = new Map<string, number>();
    const onDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement;
      if (target && target.tagName === "SELECT") return;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        if ((target as HTMLInputElement).type !== "range" && (target as HTMLInputElement).type !== "checkbox") return;
      }
      const k = e.key.toLowerCase();
      if (k === "z" || k === "x") {
        octave.current = Math.max(-2, Math.min(2, octave.current + (k === "z" ? -1 : 1)));
        setShownOctave(octave.current);
      }
      if (!(k in KEYMAP) || down.has(k)) return;
      const midi = BASE(useStore.getState().body) + octave.current * 12 + KEYMAP[k];
      down.set(k, midi);
      void start();
      noteOn(midi);
      e.preventDefault();
    };
    const onUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const midi = down.get(k);
      if (midi === undefined) return;
      down.delete(k);
      noteOff(midi);
    };
    const onBlur = () => {
      for (const midi of down.values()) noteOff(midi);
      down.clear();
    };
    const onPointerUp = (e: PointerEvent) => {
      const midi = byPointer.current.get(e.pointerId);
      if (midi === undefined) return;
      byPointer.current.delete(e.pointerId);
      noteOff(midi);
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      // the keys still sounding stop with the keyboard (switching to Scroll mid-note)
      onBlur();
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [noteOn, noteOff, start]);

  const notes = Array.from({ length: 25 }, (_, i) => base + i);
  const whites = notes.filter((m) => !isBlack(m));
  const press = (m: number) => (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    byPointer.current.set(e.pointerId, m);
    void start();
    noteOn(m);
  };
  /** the computer key printed on a note's key, if one plays it */
  const typed = (m: number) => KEY_LABEL[m - base];
  return (
    <div className="keys-row">
      <div className="keys labeled" data-layout="layered" aria-label="Keyboard. Computer keys A to semicolon play notes, as printed on the keys; Z and X change octave.">
        <div className="white-row">
          {whites.map((m) => (
            <button key={m} className={`key white${held.includes(m) ? " down" : ""}`} onPointerDown={press(m)} aria-label={`Note ${noteLabel(m)}${typed(m) ? `, key ${typed(m)}` : ""}`}>
              {typed(m) && <span className="key-typed">{typed(m)}</span>}
              <span className="key-note">{noteLabel(m)}</span>
            </button>
          ))}
        </div>
        <div className="black-row">
          {whites.map((m, i) => {
            const b = m + 1;
            const hasBlack = isBlack(b) && i < whites.length - 1;
            return hasBlack ? (
              <button key={b} className={`key black${held.includes(b) ? " down" : ""}`} style={{ left: `calc(${((i + 1) / whites.length) * 100}% - 1.7%)` }} onPointerDown={press(b)} aria-label={`Note ${noteLabel(b)}${typed(b) ? `, key ${typed(b)}` : ""}`}>
                {typed(b) && <span className="key-typed">{typed(b)}</span>}
              </button>
            ) : null;
          })}
        </div>
      </div>
    </div>
  );
}

/** the scrolling keyboard's range: C1 to C7 */
const LOW = 24, HIGH = 96;
const SCROLL_NOTES = Array.from({ length: HIGH - LOW + 1 }, (_, i) => LOW + i);
const SCROLL_WHITES = SCROLL_NOTES.filter((m) => !isBlack(m));
/** where the scrolling keyboard was left (its left edge, as a share of the whole), across tabs */
let scrolledTo: number | null = null;

/**
 * Big keys that scroll, as on a tablet's piano app: the strip above shows the whole range and the
 * part on screen; drag it (or scroll with a wheel or trackpad) to move along. A finger sliding over
 * the keys plays each key it reaches. The computer keyboard doesn't play these keys.
 */
function ScrollKeys() {
  const body = useStore((s) => s.body);
  const held = useStore((s) => s.heldNotes);
  const noteOn = useStore((s) => s.noteOn);
  const noteOff = useStore((s) => s.noteOff);
  const start = useStore((s) => s.start);
  const strip = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ left: 0, width: 1 });
  /** pointer → the note it is holding (a slide moves it from key to key) */
  const byPointer = useRef(new Map<number, number>());
  const preset = nearestBody(body);

  const measure = () => {
    const el = strip.current;
    if (!el || !el.scrollWidth) return;
    setView({ left: el.scrollLeft / el.scrollWidth, width: Math.min(1, el.clientWidth / el.scrollWidth) });
    scrolledTo = el.scrollLeft / el.scrollWidth;
  };
  // open where it was left, or with the body's lowest key at the left edge
  useLayoutEffect(() => {
    const el = strip.current;
    if (!el) return;
    const from = scrolledTo ?? SCROLL_WHITES.indexOf(BASES[preset]) / SCROLL_WHITES.length;
    el.scrollLeft = from * el.scrollWidth;
    measure();
  }, []);
  // a new body: its own lowest key at the left edge
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const el = strip.current;
    if (!el) return;
    el.scrollLeft = (SCROLL_WHITES.indexOf(BASES[preset]) / SCROLL_WHITES.length) * el.scrollWidth;
    measure();
  }, [preset]);
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // whatever is still held when the keyboard goes (another layout, another tab) is let go
  useEffect(
    () => () => {
      for (const m of new Set(byPointer.current.values())) noteOff(m);
      byPointer.current.clear();
    },
    [noteOff],
  );

  const keyAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const m = el?.closest<HTMLElement>("[data-midi]")?.dataset.midi;
    return m === undefined ? null : Number(m);
  };
  const holding = (m: number) => [...byPointer.current.values()].includes(m);
  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    const m = keyAt(e.clientX, e.clientY);
    if (m === null) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const already = holding(m);
    byPointer.current.set(e.pointerId, m);
    void start();
    if (!already) noteOn(m);
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const was = byPointer.current.get(e.pointerId);
    if (was === undefined) return;
    const m = keyAt(e.clientX, e.clientY);
    if (m === null || m === was) return;
    // the next key starts before the last one stops: a sung slide is legato
    const already = holding(m);
    byPointer.current.set(e.pointerId, m);
    if (!already) noteOn(m);
    if (!holding(was)) noteOff(was);
  };
  const up = (e: React.PointerEvent<HTMLDivElement>) => {
    const m = byPointer.current.get(e.pointerId);
    if (m === undefined) return;
    byPointer.current.delete(e.pointerId);
    if (!holding(m)) noteOff(m);
  };

  /** the navigation strip: put the part on screen where it is pointed at */
  const nav = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = strip.current;
    if (!el) return;
    if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId);
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const r = e.currentTarget.getBoundingClientRect();
    const at = (e.clientX - r.left) / r.width;
    el.scrollLeft = at * el.scrollWidth - el.clientWidth / 2;
    measure();
  };
  const octave = (dir: number) => {
    const el = strip.current;
    if (!el) return;
    el.scrollBy({ left: (dir * 7 * el.scrollWidth) / SCROLL_WHITES.length, behavior: "smooth" });
  };

  return (
    <div className="skeys">
      <div className="skeys-nav-row">
        <button type="button" className="skeys-step" onClick={() => octave(-1)} aria-label="An octave lower">
          ‹
        </button>
        <div className="skeys-nav" onPointerDown={nav} onPointerMove={nav} role="scrollbar" aria-orientation="horizontal" aria-label="Where the keys are: drag to move along" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(view.left * 100)}>
          {SCROLL_WHITES.map((m) => (
            <span key={m} className={`skeys-nav-key${held.includes(m) ? " down" : ""}`}>
              {pc(m) === 0 && <span className="skeys-nav-c">{noteLabel(m)}</span>}
            </span>
          ))}
          <span className="skeys-window" style={{ left: `${view.left * 100}%`, width: `${view.width * 100}%` }} />
        </div>
        <button type="button" className="skeys-step" onClick={() => octave(1)} aria-label="An octave higher">
          ›
        </button>
      </div>
      <div className="skeys-strip" ref={strip} onScroll={measure}>
        <div className="skeys-bed" style={{ width: `calc(${SCROLL_WHITES.length} * var(--wk))` }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()}>
          {SCROLL_WHITES.map((m) => (
            <div key={m} data-midi={m} className={`skey white${held.includes(m) ? " down" : ""}`} role="button" aria-label={`Note ${noteLabel(m)}`}>
              <span className={`key-note${pc(m) === 0 ? " c" : ""}`}>{noteLabel(m)}</span>
            </div>
          ))}
          {SCROLL_WHITES.map((m, i) =>
            isBlack(m + 1) && m + 1 <= HIGH ? (
              <div key={m + 1} data-midi={m + 1} className={`skey black${held.includes(m + 1) ? " down" : ""}`} style={{ left: `calc(${i + 1} * var(--wk) - var(--bk) / 2)` }} role="button" aria-label={`Note ${noteLabel(m + 1)}`} />
            ) : null,
          )}
        </div>
      </div>
    </div>
  );
}

/** Connect a MIDI keyboard (a chip in the keys screen's header); says what is connected. */
export function MidiButton() {
  const midi = useStore((s) => s.midi);
  const setMidi = useStore((s) => s.setMidi);
  if (!midiSupported()) return null;
  const on = midi.status === "on";
  const status =
    midi.status === "connecting"
      ? "Connecting…"
      : midi.status === "denied"
        ? "Blocked by the browser"
        : on
          ? midi.inputs.length
            ? midi.inputs.join(", ")
            : "Plug one in"
          : "Off";
  return (
    <Chip on={on} onClick={() => setMidi(!on)} className="midi-chip" title={`MIDI keyboard: ${status}. ${on ? "Press to disconnect." : "Press to connect (the browser asks for access)."}`}>
      MIDI{midi.status === "off" ? "" : `: ${status}`}
    </Chip>
  );
}
