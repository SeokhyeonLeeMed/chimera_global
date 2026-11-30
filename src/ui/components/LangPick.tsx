import { TEXT_LANGS, type TextLang } from "../langs.ts";
import { Chip } from "./Screen.tsx";

/** The language typed words are read in: a chip per language for a screen's tools. `off` lights none (IPA input). */
export function LangPick(props: { value: TextLang; onChange: (l: TextLang) => void; off?: boolean }) {
  return (
    <div className="lang-pick" role="group" aria-label="Language">
      {TEXT_LANGS.map((l) => (
        <Chip key={l.value} on={!props.off && props.value === l.value} onClick={() => props.onChange(l.value)} title={l.name} aria-label={l.name}>
          {l.label}
        </Chip>
      ))}
    </div>
  );
}
