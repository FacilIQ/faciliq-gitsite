/** @jsxImportSource preact */
import { Search } from "lucide-preact";

interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  class?: string;
}

/** The reports' "search all" box. */
export function SearchField({ value, onChange, placeholder, class: className = "" }: SearchFieldProps) {
  return (
    <div class={"ap-desktop-toolbar__search ap-search-field" + (className ? " " + className : "")}>
      <Search class="ap-search-field__icon" size={16} strokeWidth={2} aria-hidden={true} />
      <input
        type="text"
        placeholder={placeholder}
        aria-label={placeholder}
        value={value}
        onInput={(e) => onChange((e.currentTarget as HTMLInputElement).value)}
        class="ap-search-field__input"
      />
    </div>
  );
}

/** True when any of `texts` contains `query`, ignoring case. A blank query matches every row. */
export function matchesSearch(query: string, texts: ReadonlyArray<unknown>): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return texts.some((text) => text != null && String(text).toLowerCase().includes(q));
}
