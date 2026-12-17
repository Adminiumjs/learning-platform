/**
 * The comps' tab row (`tabs()` in `lib.mjs`): one selected tab, arrow keys
 * move along the row, and each tab names the panel it shows.
 */
import { useRef, type KeyboardEvent } from "react";

export interface TabItem<K extends string> {
  key: K;
  label: string;
}

export function Tabs<K extends string>({ id, label, items, selected, onSelect }: { id: string; label: string; items: readonly TabItem<K>[]; selected: K; onSelect: (key: K) => void }) {
  const row = useRef<HTMLDivElement>(null);
  const move = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const step = e.key === "ArrowRight" ? (rtl ? -1 : 1) : e.key === "ArrowLeft" ? (rtl ? 1 : -1) : e.key === "Home" ? -i : e.key === "End" ? items.length - 1 - i : 0;
    if (step === 0) return;
    e.preventDefault();
    const next = items[(i + step + items.length) % items.length]!;
    onSelect(next.key);
    row.current?.querySelector<HTMLButtonElement>(`#${id}-${next.key}`)?.focus();
  };
  return (
    <div className="tabs" role="tablist" aria-label={label} ref={row}>
      {items.map((it, i) => (
        <button
          key={it.key}
          type="button"
          role="tab"
          id={`${id}-${it.key}`}
          className="tab"
          aria-selected={it.key === selected}
          aria-controls={`${id}-panel`}
          tabIndex={it.key === selected ? 0 : -1}
          onClick={() => onSelect(it.key)}
          onKeyDown={(e) => move(e, i)}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

/** The panel the selected tab shows. */
export const TabPanel = ({ id, selected, children }: { id: string; selected: string; children: React.ReactNode }) => (
  <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${selected}`} className="col" style={{ gap: 8 }}>
    {children}
  </div>
);
