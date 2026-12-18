/**
 * The comps' `checkbox` and `radio` (`designs/plan-92/build/lib.mjs:174–175`) for the staff side: the same marks as the
 * customer side's (`.pick`, `.box`, `.radio`), drawn with the staff icon map, and able to be shown locked (`disabled`)
 * for a role that may read a setting but not change it (T15a).
 */
import { useId } from "react";

import { Icon } from "./parts.tsx";

export function Check({ checked, onChange, label, sub, disabled = false }: { checked: boolean; onChange: (on: boolean) => void; label: string; sub?: string; disabled?: boolean }) {
  const id = useId();
  return (
    <label htmlFor={id} className="pick" style={disabled ? { cursor: "default", opacity: 0.75 } : undefined}>
      <input type="checkbox" id={id} className="vh" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="box" aria-hidden="true">
        {checked ? <Icon name="check" size={14} /> : null}
      </span>
      <span>
        <span style={{ fontWeight: 600 }}>{label}</span>
        {sub !== undefined ? (
          <span className="tiny" style={{ display: "block" }}>
            {sub}
          </span>
        ) : null}
      </span>
    </label>
  );
}

export function Radio({ name, checked, onChange, label, sub, disabled = false }: { name: string; checked: boolean; onChange: () => void; label: string; sub?: string; disabled?: boolean }) {
  return (
    <label className="pick" style={disabled ? { cursor: "default", opacity: 0.75 } : undefined}>
      <input type="radio" name={name} className="vh" checked={checked} disabled={disabled} onChange={onChange} />
      <span className="radio" aria-hidden="true" />
      <span>
        <span style={{ fontWeight: 600 }}>{label}</span>
        {sub !== undefined ? (
          <span className="tiny" style={{ display: "block" }}>
            {sub}
          </span>
        ) : null}
      </span>
    </label>
  );
}
