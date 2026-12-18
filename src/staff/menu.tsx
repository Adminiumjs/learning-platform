/**
 * A row's "…" menu (the comps' `ibtn('ellipsis')`): a button that opens a short list of actions, closed by Escape or a
 * click outside. T15a (E3's lessons and modules, E7's marks).
 */
import { useEffect, useRef, useState, type ReactNode } from "react";

import type { StaffIconName } from "./icons.ts";
import { IconBtn } from "./parts.tsx";

export function RowMenu({ label, items, icon = "ellipsis", trigger }: { label: string; items: { label: string; run: () => void; danger?: boolean }[]; icon?: StaffIconName; trigger?: (open: () => void, expanded: boolean) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent | MouseEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", close);
    document.addEventListener("mousedown", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("mousedown", close);
    };
  }, [open]);
  if (items.length === 0) return null;
  return (
    <div ref={ref} style={{ position: "relative" }}>
      {trigger !== undefined ? trigger(() => setOpen(!open), open) : <IconBtn icon={icon} kind="quiet" label={label} aria-haspopup="menu" aria-expanded={open} className="btn btn-q btn-sm" onClick={() => setOpen(!open)} />}
      {open ? (
        <ul role="menu" aria-label={label} className="card" style={{ position: "absolute", insetInlineEnd: 0, top: "calc(100% + 4px)", zIndex: 30, minWidth: 200, padding: 6, listStyle: "none", margin: 0 }}>
          {items.map((i) => (
            <li key={i.label} role="none">
              <button
                type="button"
                role="menuitem"
                className="s-item linklike"
                style={{ width: "100%", ...(i.danger === true ? { color: "var(--danger)" } : {}) }}
                onClick={() => {
                  setOpen(false);
                  i.run();
                }}
              >
                {i.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
