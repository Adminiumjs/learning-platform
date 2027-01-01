/**
 * The small parts every customer screen is drawn from, one to one with the
 * comps' helpers in `designs/plan-92/build/lib.mjs` (chip, btn, ibtn, note, av,
 * field, checkbox, radio, mono). Classes are Classroom's (`classroom.css`).
 */
import type { ButtonHTMLAttributes, ReactNode } from "react";

import { FLIPPED, ICONS, type IconName } from "./icons.ts";

export type Tone = "t-pos" | "t-warn" | "t-danger" | "t-info" | "t-acc" | "t-n";

export function Icon({ name, size = 16, className, style }: { name: IconName; size?: number; className?: string; style?: React.CSSProperties }) {
  const Glyph = ICONS[name];
  return <Glyph size={size} strokeWidth={2} aria-hidden="true" className={className} style={{ flexShrink: 0, display: "block", ...style }} {...(FLIPPED.has(name) ? { "data-flip": "" } : {})} />;
}

/** Figures, codes, dates and times: mono, kept left-to-right inside any text, never wrapped (CD200). */
export const Mono = ({ children }: { children: ReactNode }) => (
  <bdi dir="ltr" className="m">
    {children}
  </bdi>
);

type BtnKind = "primary" | "danger" | "quiet" | "plain";
const KIND: Record<BtnKind, string> = { primary: "btn-p", danger: "btn-d", quiet: "btn-q", plain: "" };

export function Btn({ kind = "plain", small = false, icon, children, className = "", type = "button", ...rest }: { kind?: BtnKind; small?: boolean; icon?: IconName; children?: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={`btn ${KIND[kind]} ${small ? "btn-sm" : ""} ${className}`.trim()} {...rest}>
      {icon !== undefined ? <Icon name={icon} size={16} /> : null}
      {children !== undefined ? <span>{children}</span> : null}
    </button>
  );
}

/** A link drawn as a button: an e-mail to the school. */
export const LinkBtn = ({ kind = "plain", small = false, icon, href, children }: { kind?: BtnKind; small?: boolean; icon?: IconName; href: string; children: ReactNode }) => (
  <a className={`btn ${KIND[kind]} ${small ? "btn-sm" : ""}`.trim()} href={href}>
    {icon !== undefined ? <Icon name={icon} size={16} /> : null}
    <span>{children}</span>
  </a>
);

export function IconBtn({ icon, label, kind = "plain", ...rest }: { icon: IconName; label: string; kind?: BtnKind } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`btn btn-icon ${KIND[kind]}`.trim()} aria-label={label} {...rest}>
      <Icon name={icon} size={17} />
    </button>
  );
}

export const Chip = ({ tone = "t-n", icon, children }: { tone?: Tone; icon?: IconName; children: ReactNode }) => (
  <span className={`chip ${tone}`}>
    {icon !== undefined ? <Icon name={icon} size={13} /> : null}
    {children}
  </span>
);

export function Note({ tone = "t-info", icon = "info", children, alert = false, id }: { tone?: Tone; icon?: IconName; children: ReactNode; alert?: boolean; id?: string }) {
  return (
    <div className={`note ${tone}`} role={alert ? "alert" : "note"} id={id}>
      <Icon name={icon} size={17} />
      <div>{children}</div>
    </div>
  );
}

export const initialsOf = (name: string): string =>
  name
    .split(/\s+/)
    .filter((w) => w !== "")
    .map((w) => w[0]!)
    .slice(0, 2)
    .join("")
    .toUpperCase();

export const Avatar = ({ name, size = 32 }: { name: string; size?: number }) => (
  <span className="av" aria-hidden="true" style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}>
    {initialsOf(name)}
  </span>
);

export function Field({ id, label, hint, children }: { id: string; label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="fld">
      <label className="lbl" htmlFor={id}>
        {label}
      </label>
      {children}
      {hint !== undefined ? (
        <span className="tiny" id={`${id}-h`}>
          {hint}
        </span>
      ) : null}
    </div>
  );
}

export function Check({ id, checked, onChange, label, sub }: { id: string; checked: boolean; onChange: (on: boolean) => void; label: string; sub?: string }) {
  return (
    <label htmlFor={id} className="pick">
      <input type="checkbox" id={id} className="vh" checked={checked} onChange={(e) => onChange(e.target.checked)} />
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

export function Radio({ name, checked, onChange, label, sub }: { name: string; checked: boolean; onChange: () => void; label: string; sub?: string }) {
  return (
    <label className="pick">
      <input type="radio" name={name} className="vh" checked={checked} onChange={onChange} />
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
